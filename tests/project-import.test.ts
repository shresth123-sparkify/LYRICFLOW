import { expect, test } from 'bun:test';
import { cleanStyle, normaliseProject, parseProjectFile, createProject, serialiseProject } from '../src/lib/project';
import { DEFAULT_STYLE } from '../src/lib/engine/presets';

test('cleanStyle keeps values of the default type and falls back for the rest', () => {
	const style = cleanStyle({ fontSize: 'huge', posX: Number.NaN, color: '#ff0000', uppercase: 1, unknownKey: 5, fontWeight: 900 });
	expect(style.fontSize).toBe(DEFAULT_STYLE.fontSize);
	expect(style.posX).toBe(DEFAULT_STYLE.posX);
	expect(style.uppercase).toBe(DEFAULT_STYLE.uppercase);
	expect(style.color).toBe('#ff0000');
	expect(style.fontWeight).toBe(900);
	expect(style).not.toHaveProperty('unknownKey');
	expect(cleanStyle(null)).toEqual(DEFAULT_STYLE);
});

test('normaliseProject repairs malformed line timings and word timings', () => {
	const p = createProject('t');
	p.lines = [
		{ id: 'a', text: 'ok', start: 1, end: 2, words: [{ text: 'ok', start: 1, end: 2 }], presetId: null },
		{ id: 'b', text: 'bad', start: '3' as unknown as number, end: Number.POSITIVE_INFINITY, words: [{ text: 'x', start: 'q' as unknown as number, end: 1 }], presetId: null }
	];
	const [a, b] = normaliseProject(p).lines;
	expect(a.start).toBe(1);
	expect(a.words).toEqual([{ text: 'ok', start: 1, end: 2 }]);
	expect(b.start).toBeNull();
	expect(b.end).toBeNull();
	expect(b.words).toBeNull();
});

test('a project file with damaged values still loads with usable settings', () => {
	const p = createProject('song');
	const text = serialiseProject(p).replace('"fontSize": 7', '"fontSize": "NaN"').replace('"posX": 0.5', '"posX": null');
	const loaded = parseProjectFile(text);
	expect(loaded.style.fontSize).toBe(DEFAULT_STYLE.fontSize);
	expect(loaded.style.posX).toBe(DEFAULT_STYLE.posX);
	expect(loaded.id).not.toBe(p.id);
});
