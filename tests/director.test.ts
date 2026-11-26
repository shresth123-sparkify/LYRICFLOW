import { expect, test } from 'bun:test';
import { planLocal } from '../src/lib/director/local';
import { validatePlan } from '../src/lib/director/schema';
import { PRESETS } from '../src/lib/engine/presets';
import { resolveLines } from '../src/lib/lyrics/sync';
import type { AudioAnalysis, DirectorRequest, LyricLine } from '../src/lib/types';
import { accentFrom, analyseFrame } from '../src/lib/vision/frame';

const RATE = 50;

/** Quiet intro, verse, loud chorus, verse, loud chorus, quiet outro: 20 s each. */
function song(levels = [0.1, 0.4, 0.9, 0.4, 0.9, 0.1], each = 20): AudioAnalysis {
	const energy = new Float32Array(levels.length * each * RATE);
	levels.forEach((v, i) => energy.fill(v, i * each * RATE, (i + 1) * each * RATE));
	return { duration: levels.length * each, sampleRate: 44100, peaks: new Float32Array(0), peakRate: 100, energy, energyRate: RATE, beats: new Float32Array(0), bpm: 120 };
}

const request: DirectorRequest = { mood: 'energetic', animation: 0.8, complexity: 0.5, typography: 0.5, colour: 'natural', transition: 0.8 };

function lines(): LyricLine[] {
	const out: LyricLine[] = [];
	for (let t = 22; t < 100; t += 4) out.push({ id: `l${t}`, text: `line at ${t}`, start: t, end: null, words: null });
	return out;
}

test('director: sections follow loudness changes', () => {
	const plan = planLocal({ analysis: song(), duration: 120, lines: resolveLines(lines(), 120), hasBackground: false, request, now: 1 });
	expect(plan.source).toBe('local-heuristic');
	expect(plan.sections.map((s) => s.start)).toEqual([0, 20, 40, 60, 80, 100]);
	expect(plan.sections.map((s) => s.label)).toEqual(['intro', 'pre-chorus', 'chorus', 'pre-chorus', 'chorus', 'outro']);
	expect(plan.sections[plan.sections.length - 1].end).toBe(120);
});

test('director: chorus lines get a livelier preset, verses keep the base', () => {
	const timed = resolveLines(lines(), 120);
	const plan = planLocal({ analysis: song(), duration: 120, lines: timed, hasBackground: false, request: { ...request, mood: 'romantic', animation: 0.2, transition: 0.6 }, now: 1 });
	const ids = Object.keys(plan.linePresets);
	expect(ids.length).toBeGreaterThan(0);
	for (const id of ids) {
		const line = timed.find((l) => l.id === id)!;
		expect((line.start >= 40 && line.start < 60) || (line.start >= 80 && line.start < 100)).toBe(true);
		expect(plan.linePresets[id]).not.toBe(plan.style.presetId);
	}
	// with no contrast requested nothing is overridden
	const flat = planLocal({ analysis: song(), duration: 120, lines: timed, hasBackground: false, request: { ...request, transition: 0 }, now: 1 });
	expect(flat.linePresets).toEqual({});
});

test('director: deterministic, and every mood yields a valid plan', () => {
	const input = { analysis: song(), duration: 120, lines: resolveLines(lines(), 120), hasBackground: false, now: 5 };
	expect(planLocal({ ...input, request })).toEqual(planLocal({ ...input, request }));
	for (const mood of ['cinematic', 'melancholic', 'dreamy', 'romantic', 'dark', 'energetic', 'aggressive', 'nostalgic', 'minimal', 'experimental'] as const) {
		for (const level of [0, 0.5, 1]) {
			const plan = planLocal({ ...input, request: { ...request, mood, animation: level, transition: level, complexity: level, typography: level } });
			expect(PRESETS.some((p) => p.id === plan.style.presetId)).toBe(true);
			expect(plan.style.bgMotion).toBe('none');
		}
	}
});

test('director: a short or flat song is a single section', () => {
	const plan = planLocal({ analysis: song([0.5], 12), duration: 12, lines: [], hasBackground: false, request, now: 1 });
	expect(plan.sections).toHaveLength(1);
	expect(plan.sections[0]).toMatchObject({ start: 0, end: 12 });
});

test('director: calmer and louder requests choose different presets', () => {
	const input = { analysis: song(), duration: 120, lines: [], hasBackground: false, now: 1 };
	const calm = planLocal({ ...input, request: { ...request, animation: 0, transition: 0 } });
	const loud = planLocal({ ...input, request: { ...request, animation: 1, transition: 1 } });
	expect(calm.style.presetId).not.toBe(loud.style.presetId);
	expect(calm.style.beatPulse!).toBeLessThan(loud.style.beatPulse!);
});

test('plan validation rejects anything outside the schema', () => {
	const good = planLocal({ analysis: song(), duration: 120, lines: [], hasBackground: false, request, now: 1 });
	const bad = (patch: object) => () => validatePlan({ ...good, ...patch }, 120);
	expect(bad({ source: 'magic' })).toThrow('source');
	expect(bad({ style: { ...good.style, presetId: 'nope' } })).toThrow('presetId');
	expect(bad({ style: { ...good.style, onload: 'alert(1)' } })).toThrow('not a style setting');
	expect(bad({ style: { ...good.style, color: 'red' } })).toThrow('#rrggbb');
	expect(bad({ sections: [{ start: 5, end: 2, label: 'verse', energy: 0.5, lineCount: 0 }] })).toThrow('start < end');
	expect(bad({ sections: [{ start: 0, end: 500, label: 'verse', energy: 0.5, lineCount: 0 }] })).toThrow('after the song');
	expect(bad({ linePresets: { a: 'scroll' } })).toThrow('scrolling');
	expect(bad({ request: { ...request, mood: 'sleepy' } })).toThrow('mood');
	// out-of-range numbers are clamped rather than rejected
	expect(validatePlan({ ...good, style: { ...good.style, glow: 9 } }, 120).style.glow).toBe(1);
});

/** Frame whose rows in [from, to) are a checkerboard and the rest flat `base` grey. */
function frame(w: number, h: number, from: number, to: number, base = 40, tint?: [number, number, number]): Uint8ClampedArray {
	const data = new Uint8ClampedArray(w * h * 4);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const busy = y >= from && y < to;
			const v = busy ? ((x + y) % 2 ? 230 : 20) : base;
			const p = (y * w + x) * 4;
			const c = !busy && tint ? tint : [v, v, v];
			data.set([c[0], c[1], c[2], 255], p);
		}
	return data;
}

test('frame analysis: finds the calm band, brightness and dominant colour', () => {
	const busyTop = analyseFrame(frame(48, 27, 0, 18), 48, 27);
	expect(busyTop.calmest).toBe('bottom');
	expect(busyTop.confident).toBe(true);
	expect(busyTop.detail.top).toBeGreaterThan(busyTop.detail.bottom);

	const flat = analyseFrame(frame(48, 27, 0, 0, 200), 48, 27);
	expect(flat.confident).toBe(false);
	expect(flat.brightness).toBeCloseTo(200 / 255, 1);
	expect(flat.dominant).toBeNull();

	const blue = analyseFrame(frame(48, 27, 0, 0, 0, [20, 40, 200]), 48, 27);
	expect(blue.dominant).toBe('#1428c8');
	const accent = accentFrom(blue.dominant!);
	expect(accent).toMatch(/^#[0-9a-f]{6}$/);
	// blue stays the strongest channel, but the tint is light enough to read
	expect(parseInt(accent.slice(5, 7), 16)).toBeGreaterThan(parseInt(accent.slice(1, 3), 16));
	expect(parseInt(accent.slice(1, 3), 16)).toBeGreaterThan(90);
});

test('director: text moves to the calm part of the background', () => {
	const input = { analysis: song(), duration: 120, lines: [], hasBackground: true, request: { ...request, mood: 'romantic' as const }, now: 1 };
	const plan = planLocal({ ...input, frame: analyseFrame(frame(48, 27, 9, 27), 48, 27) });
	expect(plan.placement?.posY).toBeLessThan(0.3);
	expect(plan.style.posY).toBe(plan.placement!.posY);
	expect(plan.style.bgMotion).not.toBe('none');
});

test('per-line presets survive line resolution', () => {
	const timed = resolveLines([{ id: 'a', text: 'hello there', start: 1, end: null, words: null, presetId: 'pop' }, { id: 'b', text: 'again', start: 4, end: null, words: null }], 10);
	expect(timed.map((l) => l.presetId)).toEqual(['pop', null]);
});
