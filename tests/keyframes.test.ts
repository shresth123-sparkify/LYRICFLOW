import { expect, test } from 'bun:test';
import { applyKeyframes, cleanTracks, easeValue, keyAt, mixHex, moveKey, neighbourKey, patchKey, removeKey, setKey, valueAt } from '../src/lib/animation/keyframes';
import { DEFAULT_STYLE } from '../src/lib/engine/presets';
import { createProject, normaliseProject } from '../src/lib/project';
import type { KeyframeTrack, Project } from '../src/lib/types';

const track = (keys: [number, number | string, string?][], prop = 'textScale'): KeyframeTrack =>
	({ prop, keys: keys.map(([t, value, ease], i) => ({ id: `k${i}`, t, value, ease: ease ?? 'linear' })) }) as KeyframeTrack;

test('keyframes: interpolation, holds outside the range, easing', () => {
	const tr = track([[2, 1], [4, 3]]);
	expect(valueAt(tr, 0)).toBe(1);
	expect(valueAt(tr, 2)).toBe(1);
	expect(valueAt(tr, 3)).toBe(2);
	expect(valueAt(tr, 9)).toBe(3);

	expect(valueAt(track([[0, 0, 'hold'], [10, 8]]), 9.99)).toBe(0);
	expect(valueAt(track([[0, 0, 'ease-in'], [10, 100]]), 5)).toBeCloseTo(25);
	expect(valueAt(track([[0, 0, 'ease-out'], [10, 100]]), 5)).toBeCloseTo(75);
	expect(valueAt(track([[0, 0, 'ease-in-out'], [10, 100]]), 5)).toBeCloseTo(50);
	for (const ease of ['linear', 'ease-in', 'ease-out', 'ease-in-out'] as const) {
		expect(easeValue(ease, 0)).toBe(0);
		expect(easeValue(ease, 1)).toBe(1);
	}
	// the ease belongs to the segment that starts at the key
	const three = track([[0, 0, 'hold'], [1, 10, 'linear'], [2, 20]]);
	expect(valueAt(three, 0.5)).toBe(0);
	expect(valueAt(three, 1.5)).toBe(15);
});

test('keyframes: colours blend in RGB', () => {
	expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
	expect(mixHex('#ff0000', '#0000ff', 0)).toBe('#ff0000');
	expect(valueAt(track([[0, '#000000'], [2, '#00ff00']], 'color'), 1)).toBe('#008000');
});

test('keyframes: applyKeyframes leaves untouched styles alone', () => {
	expect(applyKeyframes(DEFAULT_STYLE, [], 3)).toBe(DEFAULT_STYLE);
	const out = applyKeyframes(DEFAULT_STYLE, [track([[0, 1], [2, 2]]), track([[0, 0], [4, 1]], 'glow')], 1);
	expect(out.textScale).toBe(1.5);
	expect(out.glow).toBe(0.25);
	expect(out.fontSize).toBe(DEFAULT_STYLE.fontSize);
	expect(DEFAULT_STYLE.textScale).toBe(1);
});

test('keyframes: editing keeps tracks sorted and never empty', () => {
	let tracks = setKey([], 'glow', 5, 0.5, 'a');
	tracks = setKey(tracks, 'glow', 1, 0.1, 'b');
	tracks = setKey(tracks, 'glow', 3, 0.3, 'c');
	expect(tracks[0].keys.map((k) => k.id)).toEqual(['b', 'c', 'a']);

	// setting at an existing time replaces the value instead of stacking a second key
	tracks = setKey(tracks, 'glow', 3.005, 0.9, 'd');
	expect(tracks[0].keys).toHaveLength(3);
	expect(keyAt(tracks[0], 3)?.value).toBe(0.9);

	tracks = moveKey(tracks, 'glow', 'b', 4);
	expect(tracks[0].keys.map((k) => k.id)).toEqual(['c', 'b', 'a']);
	// a key cannot be dropped onto another one
	expect(moveKey(tracks, 'glow', 'b', 5)[0].keys.map((k) => k.t)).toEqual([3, 4, 5]);

	tracks = patchKey(tracks, 'glow', 'c', { ease: 'hold' });
	expect(valueAt(tracks[0], 3.9)).toBe(0.9);

	expect(neighbourKey(tracks[0], 4, -1)).toBe(3);
	expect(neighbourKey(tracks[0], 4, 1)).toBe(5);
	expect(neighbourKey(tracks[0], 5, 1)).toBeNull();

	tracks = removeKey(removeKey(tracks, 'glow', 'a'), 'glow', 'b');
	expect(tracks[0].keys).toHaveLength(1);
	expect(removeKey(tracks, 'glow', 'c')).toEqual([]);
});

test('keyframes: stored data is cleaned on load', () => {
	const cleaned = cleanTracks([
		{ prop: 'glow', keys: [{ id: 'b', t: 4, value: 1, ease: 'linear' }, { id: 'a', t: 1, value: 0, ease: 'wobble' }, { id: 'x', t: 2, value: 'red', ease: 'linear' }] },
		{ prop: 'fontSize', keys: [{ id: 'z', t: 0, value: 1, ease: 'linear' }] },
		{ prop: 'color', keys: [{ id: 'c', t: 0, value: '#ff0000', ease: 'hold' }, { id: 'n', t: 1, value: 5, ease: 'hold' }] },
		{ prop: 'bokeh', keys: [] },
		null
	]);
	expect(cleaned.map((t) => t.prop)).toEqual(['glow', 'color']);
	expect(cleaned[0].keys.map((k) => [k.id, k.ease])).toEqual([['a', 'linear'], ['b', 'linear']]);
	expect(cleaned[1].keys).toHaveLength(1);
	expect(cleanTracks('nope')).toEqual([]);
});

test('projects saved before keyframes, clips and tracks existed still load', () => {
	const old = createProject('Old') as unknown as Record<string, unknown>;
	delete old.keyframes;
	delete old.clips;
	delete old.tracks;
	delete (old.style as Record<string, unknown>).textScale;
	const p = normaliseProject(old as unknown as Project);
	expect(p.keyframes).toEqual([]);
	expect(p.clips).toEqual([]);
	expect(p.tracks.T2).toEqual({ hidden: false, locked: false });
	expect(p.style.textScale).toBe(1);

	const withClips = normaliseProject({ ...(old as unknown as Project), clips: [{ id: 'c', track: 'T9', text: 'Hi', start: 1, end: 3 }, { id: 'bad', start: 5, end: 2 }] as never });
	expect(withClips.clips).toHaveLength(1);
	expect(withClips.clips[0]).toMatchObject({ track: 'T2', posX: 0.5, presetId: null });
});

test('custom bezier eases', async () => {
	const { bezierValue, cleanCurve, cleanTracks, valueAt } = await import('../src/lib/animation/keyframes');
	// the straight diagonal is linear, and the ends are exact
	for (const p of [0, 0.2, 0.5, 0.9, 1]) expect(bezierValue([0.25, 0.25, 0.75, 0.75], p)).toBeCloseTo(p, 4);
	// CSS "ease-in-out" reference values
	expect(bezierValue([0.42, 0, 0.58, 1], 0.5)).toBeCloseTo(0.5, 4);
	expect(bezierValue([0.42, 0, 0.58, 1], 0.25)).toBeCloseTo(0.1292, 3);
	// an overshooting curve passes 1 before settling
	let peak = 0;
	for (let i = 0; i <= 100; i++) peak = Math.max(peak, bezierValue([0.34, 1.56, 0.64, 1], i / 100));
	expect(peak).toBeGreaterThan(1.05);
	// stays monotone in time even with extreme x handles
	let last = -1;
	for (let i = 0; i <= 50; i++) {
		const v = bezierValue([1, 0, 0, 1], i / 50);
		expect(v).toBeGreaterThanOrEqual(last - 1e-6);
		last = v;
	}
	const track = { prop: 'textScale' as const, keys: [{ id: 'a', t: 0, value: 1, ease: 'custom' as const, curve: [0.34, 1.56, 0.64, 1] as [number, number, number, number] }, { id: 'b', t: 2, value: 2, ease: 'linear' as const }] };
	expect(valueAt(track, 0)).toBe(1);
	expect(valueAt(track, 2)).toBe(2);
	expect(valueAt(track, 1.4) as number).toBeGreaterThan(2);
	// colours clamp instead of overshooting
	const colours = { prop: 'color' as const, keys: [{ ...track.keys[0], value: '#000000' }, { ...track.keys[1], value: '#ffffff' }] };
	expect(valueAt(colours, 1.4)).toBe('#ffffff');
	// stored data: x is clamped, a broken curve falls back to linear, a curve on a non-custom key is dropped
	expect(cleanCurve([2, 5, -1, -9])).toEqual([1, 2, 0, -1]);
	expect(cleanCurve([0, 0, NaN, 1])).toBeNull();
	const cleaned = cleanTracks([{ prop: 'glow', keys: [{ id: 'a', t: 0, value: 0, ease: 'custom', curve: 'x' }, { id: 'b', t: 1, value: 1, ease: 'custom', curve: [0.2, 0, 3, 1] }, { id: 'c', t: 2, value: 0, ease: 'linear', curve: [0, 0, 1, 1] }] }]);
	expect(cleaned[0].keys.map((k) => k.ease)).toEqual(['linear', 'custom', 'linear']);
	expect(cleaned[0].keys[1].curve).toEqual([0.2, 0, 1, 1]);
	expect(cleaned[0].keys[2].curve).toBeUndefined();
});

test('clip transforms and their keyframes survive storage and travel with the clip', async () => {
	const { cleanMotion, shiftTracks } = await import('../src/lib/animation/keyframes');
	expect(cleanMotion(null)).toEqual({ textX: 0, textY: 0, textScale: 1, textRotation: 0, textOpacity: 1, textBlur: 0 });
	expect(cleanMotion({ textScale: 99, textOpacity: 'x', textX: -0.2 })).toMatchObject({ textScale: 3, textOpacity: 1, textX: -0.2 });
	const tracks: KeyframeTrack[] = [{ prop: 'textY', keys: [{ id: 'a', t: 1, value: 0, ease: 'linear' }, { id: 'b', t: 2, value: 0.1, ease: 'linear' }] }];
	let n = 0;
	const moved = shiftTracks(tracks, 1.5, () => `n${n++}`);
	expect(moved[0].keys.map((k) => [k.id, k.t])).toEqual([['n0', 2.5], ['n1', 3.5]]);
	expect(shiftTracks(tracks, -5)[0].keys.map((k) => k.t)).toEqual([0, 0]);
	expect(tracks[0].keys[0].t).toBe(1);
	// a stored project: clip keyframes are cleaned, and only transform properties are kept on a clip
	const project = createProject('p', 'Song');
	const raw = { ...project, clips: [{ id: 'c', track: 'T2', text: 'Hi', start: 1, end: 3, motion: { textRotation: 12 }, react: 'yes', keyframes: [...tracks, { prop: 'glow', keys: [{ id: 'g', t: 1, value: 1, ease: 'linear' }] }, { prop: 'textX', keys: [{ id: 'x', t: NaN, value: 1 }] }] }] };
	const clip = normaliseProject(raw as unknown as Project).clips[0];
	expect(clip.motion?.textRotation).toBe(12);
	expect(clip.react).toBe(false);
	expect(clip.keyframes?.map((k) => k.prop)).toEqual(['textY']);
});
