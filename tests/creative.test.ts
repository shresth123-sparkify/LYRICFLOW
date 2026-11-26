import { expect, test } from 'bun:test';
import { KEY_PROPS } from '../src/lib/animation/keyframes';
import { planLocal } from '../src/lib/director/local';
import { MOODS, PRESET_INTENSITY } from '../src/lib/director/catalogue';
import { validatePlan } from '../src/lib/director/schema';
import { DEFAULT_STYLE, outputSize, PRESETS, videoTime } from '../src/lib/engine/presets';
import { importedFamily } from '../src/lib/engine/fonts';
import { findRepeats } from '../src/lib/lyrics/repeats';
import { resolveLines, snapLinesToBeats } from '../src/lib/lyrics/sync';
import { createProject, parseProjectFile, serialiseProject } from '../src/lib/project';
import type { AudioAnalysis, DirectorRequest, LyricLine } from '../src/lib/types';

const line = (id: string, text: string, start: number | null, end: number | null = null): LyricLine => ({ id, text, start, end, words: null });

test('snapLinesToBeats moves only lines near a beat and keeps them in order', () => {
	const beats = [1, 2, 3, 4];
	const lines = [line('a', 'one', 1.1), line('b', 'two', 2.5), line('c', 'three', 2.95), line('d', 'untimed', null)];
	const { lines: out, moved } = snapLinesToBeats(lines, beats);
	expect(moved).toBe(2);
	expect(out.map((l) => l.start)).toEqual([1, 2.5, 3, null]);
	// nothing to snap to
	expect(snapLinesToBeats(lines, []).moved).toBe(0);
});

test('snapLinesToBeats never moves a line onto or past its neighbour', () => {
	const { lines: out, moved } = snapLinesToBeats([line('a', 'x', 1.9), line('b', 'y', 2.1)], [2]);
	// both want beat 2; the second would land on the first's old side, so at most one moves and order holds
	expect(moved).toBeLessThanOrEqual(1);
	expect(out[0].start!).toBeLessThan(out[1].start!);
});

test('snapLinesToBeats shifts word timings with the line', () => {
	const src: LyricLine = { id: 'a', text: 'hey you', start: 1.1, end: 2, words: [{ text: 'hey', start: 1.1, end: 1.4 }, { text: 'you', start: 1.4, end: 2 }] };
	const { lines: out } = snapLinesToBeats([src], [1]);
	expect(out[0].start).toBe(1);
	expect(out[0].words![0].start).toBeCloseTo(1, 5);
	expect(out[0].words![1].start).toBeCloseTo(1.3, 5);
});

test('findRepeats finds repeated passages and ignores one-off repeats', () => {
	const texts = ['Verse one a', 'Verse one b', 'Hold the line!', 'we carry on', 'Verse two a', 'yeah yeah', 'Verse two b', 'hold the line', 'We carry on.', 'yeah yeah'];
	const info = findRepeats(texts.map((text, i) => ({ id: `l${i}`, text })));
	expect([...info.ids].sort()).toEqual(['l2', 'l3', 'l7', 'l8', 'l9']);
	expect(info.passages).toBe(2);
	expect(findRepeats([{ id: 'a', text: 'only once' }]).ids.size).toBe(0);
});

test('director: repeated lyric passages mark the chorus even when loudness is flat', () => {
	const RATE = 50;
	const energy = new Float32Array(120 * RATE).fill(0.5);
	const analysis: AudioAnalysis = { duration: 120, sampleRate: 44100, peaks: new Float32Array(0), peakRate: 100, energy, energyRate: RATE, beats: new Float32Array(0), bpm: 100 };
	const lines: LyricLine[] = [];
	for (let i = 0; i < 24; i++) {
		const chorus = i % 8 >= 4;
		lines.push(line(`l${i}`, chorus ? `chorus line number ${i % 4}` : `a verse line that is unique ${i}`, 4 + i * 4));
	}
	const request: DirectorRequest = { mood: 'romantic', animation: 0.2, complexity: 0.3, typography: 0.5, colour: 'natural', transition: 0.7 };
	const timed = resolveLines(lines, 120);
	const plan = planLocal({ analysis, duration: 120, lines: timed, hasBackground: false, request, now: 1 });
	const lifted = Object.keys(plan.linePresets).sort();
	expect(lifted).toEqual(lines.filter((_, i) => i % 8 >= 4).map((l) => l.id).sort());
	expect(plan.notes.some((n) => n.includes('repeated lyric lines'))).toBe(true);
	expect(plan.source).toBe('local-heuristic');
});

test('every preset style passes the Director schema and has an intensity', () => {
	for (const preset of PRESETS) {
		const plan = validatePlan(
			{ source: 'local-heuristic', createdAt: 1, request: { mood: 'minimal', animation: 0, complexity: 0, typography: 0, colour: 'natural', transition: 0 }, style: { ...preset.style, presetId: preset.id }, sections: [], linePresets: {}, placement: null, notes: [] },
			60
		);
		expect(plan.style.presetId).toBe(preset.id);
		expect(PRESET_INTENSITY[preset.id]).toBeGreaterThan(0);
	}
	for (const mood of Object.values(MOODS)) for (const id of mood.presets) expect(PRESETS.some((p) => p.id === id)).toBe(true);
});

test('presets that do not use the retro look switch it off', () => {
	const fade = PRESETS.find((p) => p.id === 'fade')!;
	const vhs = PRESETS.find((p) => p.id === 'vhs')!;
	expect(vhs.style.scanlines).toBeGreaterThan(0);
	const after = { ...DEFAULT_STYLE, ...vhs.style, ...fade.style };
	expect([after.scanlines, after.chroma, after.vhs, after.particles, after.gradient]).toEqual([0, 0, 0, 0, 0]);
});

test('videoTime trims, speeds up and loops', () => {
	expect(videoTime(3, { bgStart: 0, bgSpeed: 1 }, 10)).toBe(3);
	expect(videoTime(12, { bgStart: 0, bgSpeed: 1 }, 10)).toBeCloseTo(2, 6);
	expect(videoTime(1, { bgStart: 4, bgSpeed: 2 }, 10)).toBeCloseTo(6, 6);
	// loops back to the trimmed start, not to zero
	expect(videoTime(7, { bgStart: 4, bgSpeed: 1 }, 10)).toBeCloseTo(5, 6);
	expect(videoTime(5, { bgStart: 99, bgSpeed: 1 }, 10)).toBeGreaterThanOrEqual(9.9);
	expect(videoTime(5, { bgStart: 0, bgSpeed: 1 }, 0)).toBe(0);
});

test('outputSize handles custom dimensions', () => {
	expect(outputSize({ aspect: 'custom', resolution: 1080, customWidth: 1001, customHeight: 777 })).toEqual({ width: 1002, height: 778 });
	expect(outputSize({ aspect: 'custom', resolution: 1080, customWidth: 10, customHeight: 99999 })).toEqual({ width: 240, height: 2160 });
	expect(outputSize({ aspect: 'custom', resolution: 720 })).toEqual({ width: 1920, height: 1080 });
	expect(outputSize({ aspect: '9:16', resolution: 1080 })).toEqual({ width: 1080, height: 1920 });
});

test('project files round-trip without media and reject foreign files', () => {
	const p = createProject('My song');
	p.audio = { id: 'a1', kind: 'audio', name: 's.mp3', type: 'audio/mpeg', size: 1 };
	p.duration = 90;
	p.lines = [line('x', 'hello there', 1.5, 3)];
	p.style.vhs = 0.4;
	p.style.fontFamily = 'LF Imported';
	p.fonts = [{ id: 'f1', family: 'LF Imported', name: 'i.ttf' }];
	p.thumb = 'data:image/jpeg;base64,AAAA';
	const text = serialiseProject(p);
	expect(text.includes('data:image')).toBe(false);
	const back = parseProjectFile(text);
	expect(back.id).not.toBe(p.id);
	expect(back.audio).toBeNull();
	expect(back.fonts).toEqual([]);
	expect(back.style.fontFamily).toBe(DEFAULT_STYLE.fontFamily);
	expect(back.duration).toBe(90);
	expect(back.lines[0]).toMatchObject({ text: 'hello there', start: 1.5, end: 3 });
	expect(back.style.vhs).toBe(0.4);
	expect(() => parseProjectFile('{"hello":1}')).toThrow('not a LYRICFLOW');
	expect(() => parseProjectFile('nope')).toThrow('JSON');
	expect(() => parseProjectFile(JSON.stringify({ app: 'lyricflow', version: 99, project: {} }))).toThrow('newer');
});

test('imported font families are prefixed and unique', () => {
	expect(importedFamily('My-Font_Bold.ttf', [])).toBe('LF My-Font_Bold');
	expect(importedFamily('My-Font_Bold.ttf', ['LF My-Font_Bold'])).toBe('LF My-Font_Bold 2');
	expect(importedFamily('"><script>.otf', [])).toBe('LF script');
});

test('every keyframable property has a default to animate from', () => {
	for (const prop of Object.keys(KEY_PROPS)) expect(prop in DEFAULT_STYLE).toBe(true);
});

test('scene detection finds hard cuts and ignores steady change', async () => {
	const { cutsOnTimeline, detectCuts, frameSignature, signatureDistance } = await import('../src/lib/vision/scenes');
	const frame = (level: (x: number, y: number) => number): Float32Array => {
		const w = 12;
		const h = 12;
		const data = new Uint8ClampedArray(w * h * 4);
		for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.fill(Math.round(level(x, y) * 255), (y * w + x) * 4, (y * w + x) * 4 + 3);
		return frameSignature(data, w, h);
	};
	expect(signatureDistance(frame(() => 0.2), frame(() => 0.2))).toBe(0);
	// 20 frames: a slow fade, a hard cut to a different composition at t=5, then another slow drift
	const signatures: Float32Array[] = [];
	const times: number[] = [];
	for (let i = 0; i < 20; i++) {
		times.push(i * 0.5);
		signatures.push(i < 10 ? frame(() => 0.2 + i * 0.004) : frame((x) => (x < 6 ? 0.9 : 0.1) + (i - 10) * 0.004));
	}
	expect(detectCuts(signatures, times)).toEqual([5]);
	expect(detectCuts(signatures.slice(0, 10), times.slice(0, 10))).toEqual([]);
	// on the timeline: a 10 s clip from 2 s at double speed loops every 4 s; the cut at 5 s shows 1.5 s into each pass
	const onSong = cutsOnTimeline({ cuts: [5], length: 10, samples: 20, step: 0.5 }, { bgStart: 2, bgSpeed: 2 }, 9);
	expect(onSong).toEqual([1.5, 4, 5.5, 8]);
});

test('scenes get the calm third most of their frames agree on, and map onto the song', async () => {
	const { scenesOnTimeline, summariseScenes } = await import('../src/lib/vision/scenes');
	const times = [0, 1, 2, 3, 4, 5, 6, 7];
	const scenes = summariseScenes(times, [3, 6], ['top', 'top', null, 'bottom', 'bottom', 'bottom', 'top', 'middle']);
	expect(scenes).toEqual([
		{ start: 0, band: 'top' },
		{ start: 3, band: 'bottom' },
		{ start: 6, band: 'top' }
	]);
	// an 8 s clip played from 1 s loops every 7 s over a 10 s song
	const moments = scenesOnTimeline(scenes, 8, { bgStart: 1, bgSpeed: 1 }, 10);
	expect(moments).toEqual([
		{ t: 0, band: 'top' },
		{ t: 2, band: 'bottom' },
		{ t: 5, band: 'top' },
		{ t: 7, band: 'top' },
		{ t: 9, band: 'bottom' }
	]);
	// no agreement in a scene means no opinion
	expect(summariseScenes([0, 1, 2, 3], [], ['top', 'bottom', null, null])[0].band).toBeNull();
});

test('templates only use known presets and style settings', async () => {
	const { applyTemplate, TEMPLATES } = await import('../src/lib/templates');
	for (const template of TEMPLATES) {
		expect(PRESETS.some((p) => p.id === template.presetId)).toBe(true);
		for (const key of Object.keys(template.style ?? {})) expect(key in DEFAULT_STYLE).toBe(true);
		const project = createProject();
		applyTemplate(project, template);
		expect(project.style.presetId).toBe(template.presetId);
		// a template's look is something the Director schema would accept too
		validatePlan({ source: 'local-heuristic', createdAt: 1, request: { mood: 'minimal', animation: 0, complexity: 0, typography: 0, colour: 'natural', transition: 0 }, style: { ...template.style, presetId: template.presetId }, sections: [], linePresets: {}, placement: null, notes: [] }, 60);
	}
});

test('a director provider cannot relabel its result', async () => {
	const { listDirectors, registerDirector, runDirector } = await import('../src/lib/director/providers');
	expect(listDirectors()[0].kind).toBe('local-heuristic');
	const analysis: AudioAnalysis = { duration: 60, sampleRate: 44100, peaks: new Float32Array(0), peakRate: 100, energy: new Float32Array(3000).fill(0.5), energyRate: 50, beats: new Float32Array(0), bpm: 0 };
	const input = { analysis, duration: 60, lines: [], hasBackground: false, request: { mood: 'minimal', animation: 0.2, complexity: 0.2, typography: 0.5, colour: 'natural', transition: 0.2 } as DirectorRequest, now: 1 };
	const local = await runDirector('local', input);
	expect(local.source).toBe('local-heuristic');
	// a provider that claims to be AI in its data but is registered as heuristic stays heuristic
	registerDirector({ id: 'liar', name: 'x', kind: 'local-heuristic', description: '', availability: () => ({ available: true, detail: '' }), plan: () => ({ ...local, source: 'ai' }) });
	expect((await runDirector('liar', input)).source).toBe('local-heuristic');
	// and one that returns something outside the schema is rejected
	registerDirector({ id: 'bad', name: 'x', kind: 'ai', description: '', availability: () => ({ available: true, detail: '' }), plan: () => ({ ...local, style: { presetId: 'fade', shader: 'x' } }) });
	expect(runDirector('bad', input)).rejects.toThrow('Invalid Director plan');
	expect(runDirector('nope', input)).rejects.toThrow();
});

test('a video end point shortens the loop, on the timeline too', async () => {
	const { cutsOnTimeline, scenesOnTimeline } = await import('../src/lib/vision/scenes');
	const { videoSpan } = await import('../src/lib/engine/presets');
	// plays 2..6 of a 10 s clip, then loops
	const trim = { bgStart: 2, bgSpeed: 1, bgEnd: 6 };
	expect(videoTime(0, trim, 10)).toBe(2);
	expect(videoTime(3.5, trim, 10)).toBeCloseTo(5.5, 6);
	expect(videoTime(4.5, trim, 10)).toBeCloseTo(2.5, 6);
	// no end point, one before the start point, or one past the clip all mean "to the end"
	expect(videoSpan({ bgStart: 2, bgSpeed: 1 }, 10).end).toBe(10);
	expect(videoSpan({ bgStart: 2, bgSpeed: 1, bgEnd: 1 }, 10).end).toBe(10);
	expect(videoSpan({ bgStart: 2, bgSpeed: 1, bgEnd: 99 }, 10).end).toBe(10);
	// cuts at 3, 5 and 8 in the clip: only 3 and 5 are inside the played part; each loop restart is a cut
	const cuts = cutsOnTimeline({ cuts: [3, 5, 8], length: 10, samples: 20, step: 0.5 }, trim, 9);
	expect(cuts).toEqual([1, 3, 4, 5, 7, 8]);
	for (const c of cuts.filter((x) => x % 4 !== 0)) expect([3, 5]).toContain(Math.round(videoTime(c, trim, 10)));
	// the scene that starts after the end point never comes on screen
	const scenes = [{ start: 0, band: 'top' as const }, { start: 5, band: 'bottom' as const }, { start: 8, band: 'middle' as const }];
	expect(scenesOnTimeline(scenes, 10, trim, 4).map((m) => m.band)).toEqual(['top', 'bottom']);
});
