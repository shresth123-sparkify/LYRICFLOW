import { expect, test } from 'bun:test';
import { detectFormat, parseLrc, parseLyrics, parsePlain, parseSrt, parseTimestamp, toLrc, toSrt } from '../src/lib/lyrics/parse';
import { activeLineIndex, distributeWords, estimateTiming, resolveLines, shiftLines, splitLongLine } from '../src/lib/lyrics/sync';
import { decodeSpeechWav } from '../src/lib/lyrics/local';
import { chooseBuild, pickRunnable, findLocalModel, LOCAL_MODELS } from '../src/lib/lyrics/local-models';
import { linesFromResponse, resolveTranscriber } from '../src/lib/lyrics/transcribe';
import type { LyricLine } from '../src/lib/types';

const L = (text: string, start: number | null = null, end: number | null = null): LyricLine => ({ id: text, text, start, end, words: null });

test('timestamps', () => {
	expect(parseTimestamp('1:23.45')).toBeCloseTo(83.45);
	expect(parseTimestamp('00:01:02,500')).toBeCloseTo(62.5);
	expect(parseTimestamp('abc')).toBeNaN();
});

test('LRC: metadata, repeated stamps, offset and gap markers', () => {
	const r = parseLrc('[ti:Song]\n[ar:Band]\n[offset:500]\n[00:10.00]First line\n[00:15.50][00:40.00]Chorus\n[00:20.00]\n[00:30.00]Second');
	expect(r.title).toBe('Song');
	expect(r.artist).toBe('Band');
	expect(r.lines.map((l) => l.text)).toEqual(['First line', 'Chorus', 'Second', 'Chorus']);
	expect(r.lines[0].start).toBeCloseTo(9.5);
	// the empty [00:20.00] stamp closes the chorus that started at 15.5
	expect(r.lines[1].end).toBeCloseTo(19.5);
	expect(r.lines[2].end).toBeNull();
});

test('enhanced LRC yields word timings', () => {
	const r = parseLrc('[00:05.00]<00:05.00>Hello <00:05.60>bright <00:06.10>world<00:07.00>');
	expect(r.lines).toHaveLength(1);
	const words = r.lines[0].words!;
	expect(words.map((w) => w.text)).toEqual(['Hello', 'bright', 'world']);
	expect(words[1].start).toBeCloseTo(5.6);
	expect(words[2].end).toBeCloseTo(7);
	expect(r.lines[0].text).toBe('Hello bright world');
});

test('SRT: multi-row cues and markup', () => {
	const r = parseSrt('1\n00:00:01,000 --> 00:00:03,500\n<i>Hello</i>\nthere\n\n2\n00:00:04,000 --> 00:00:06,000\n{\\an8}Again\n');
	expect(r.lines.map((l) => [l.text, l.start, l.end])).toEqual([
		['Hello there', 1, 3.5],
		['Again', 4, 6]
	]);
});

test('plain text drops section headers; format detection', () => {
	expect(parsePlain('[Verse 1]\nOne\n\nChorus:\nTwo\n(Bridge)\nThree').lines.map((l) => l.text)).toEqual(['One', 'Two', 'Three']);
	// sung lines in brackets or parentheses are lyrics; only section names are dropped
	expect(parsePlain('(ooh, ooh)\n[Hey!]\nVerse 2:\n(Chorus x2)\nreal line').lines.map((l) => l.text)).toEqual(['(ooh, ooh)', '[Hey!]', 'real line']);
	expect(detectFormat('[00:01.00]a')).toBe('lrc');
	expect(detectFormat('1\n00:00:01,000 --> 00:00:02,000\na')).toBe('srt');
	expect(detectFormat('just words')).toBe('plain');
	expect(parseLyrics('x', 'song.lrc').source).toBe('lrc');
});

test('resolveLines derives ends, skips untimed lines and keeps word order', () => {
	const lines = [L('second line here', 5), L('untimed'), L('first', 1), L('late', 500)];
	const timed = resolveLines(lines, 60);
	expect(timed.map((l) => l.text)).toEqual(['first', 'second line here']);
	expect(timed[0].end).toBeLessThanOrEqual(5);
	expect(timed[1].end).toBeLessThanOrEqual(60);
	for (const l of timed) {
		expect(l.end).toBeGreaterThan(l.start);
		for (let i = 0; i < l.words.length; i++) {
			expect(l.words[i].start).toBeGreaterThanOrEqual(l.start - 1e-9);
			expect(l.words[i].end).toBeLessThanOrEqual(l.end + 1e-9);
			if (i) expect(l.words[i].start).toBeCloseTo(l.words[i - 1].end);
		}
	}
	expect(activeLineIndex(timed, 1.2)).toBe(0);
	expect(activeLineIndex(timed, 0.5)).toBe(-1);
});

test('explicit word timings are used only when they match the text', () => {
	const words = [
		{ text: 'a', start: 1, end: 1.2 },
		{ text: 'b', start: 1.5, end: 1.9 }
	];
	expect(resolveLines([{ ...L('a b', 1, 2), words }], 10)[0].words[1].start).toBe(1.5);
	expect(resolveLines([{ ...L('a b c', 1, 2), words }], 10)[0].words).toHaveLength(3);
});

test('words do not stretch across a long gap', () => {
	const words = distributeWords('hey you', 0, 30);
	expect(words[1].end).toBeLessThan(4);
});

test('estimateTiming is monotonic, inside the song and skips silence', () => {
	const lines = Array.from({ length: 12 }, (_, i) => L(`line number ${i} with some words`));
	const plain = estimateTiming(lines, 120);
	const starts = plain.map((l) => l.start!);
	expect(starts.every((s, i) => s >= 0 && s < 120 && (i === 0 || s > starts[i - 1]))).toBe(true);
	// first half silent: nearly every line should land in the second half
	const energy = new Float32Array(120 * 10).map((_, i) => (i < 600 ? 0 : 0.8));
	const gated = estimateTiming(lines, 120, { energy, rate: 10 });
	expect(gated.filter((l) => l.start! >= 58).length).toBeGreaterThanOrEqual(11);
});

test('shiftLines moves lines and words, clamping at zero', () => {
	const [l] = shiftLines([{ ...L('a', 0.2, 1), words: [{ text: 'a', start: 0.2, end: 1 }] }], -0.5);
	expect(l.start).toBe(0);
	expect(l.end).toBeCloseTo(0.5);
	expect(l.words![0].end).toBeCloseTo(0.5);
	expect(shiftLines([L('untimed')], 1)[0].start).toBeNull();
});

test('LRC and SRT round-trip', () => {
	const timed = resolveLines([L('one', 1, 3), L('two', 10, 12.5)], 20);
	const lrc = parseLrc(toLrc(timed, { title: 'T' }));
	expect(lrc.title).toBe('T');
	expect(lrc.lines.map((l) => [l.text, l.start, l.end])).toEqual([
		['one', 1, 3],
		['two', 10, 12.5]
	]);
	expect(parseSrt(toSrt(timed)).lines.map((l) => [l.text, l.start, l.end])).toEqual([
		['one', 1, 3],
		['two', 10, 12.5]
	]);
});

test('transcription responses become lines', () => {
	const words = 'never gonna give you up never gonna let you down never gonna run around'.split(' ').map((word, i) => ({ word: ` ${word}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
	const seg = linesFromResponse({ language: 'en', segments: [{ start: 0, end: 7, text: ' never gonna give you up never gonna let you down never gonna run around' }], words });
	expect(seg.wordLevel).toBe(true);
	// the 14-word segment is split into readable lines
	expect(seg.lines.length).toBeGreaterThan(1);
	expect(seg.lines.every((l) => l.words!.length <= 9)).toBe(true);
	expect(seg.lines.map((l) => l.text).join(' ')).toBe('never gonna give you up never gonna let you down never gonna run around');

	const untimed = linesFromResponse({ text: 'Hello there. General greeting!' });
	expect(untimed.timed).toBe(false);
	expect(untimed.lines.map((l) => l.text)).toEqual(['Hello there.', 'General greeting!']);

	const mismatch = linesFromResponse({ segments: [{ start: 0, end: 2, text: "it's fine" }], words: [{ word: 'its', start: 0, end: 1 }] });
	expect(mismatch.lines[0].words).toBeNull();
	expect(mismatch.lines[0].start).toBe(0);
});

test('splitLongLine leaves short and untimed lines alone', () => {
	expect(splitLongLine(L('a b c d e f g h i j k l m n', 0, 5))).toHaveLength(1);
});

test('word-only transcripts break on pauses and phrase punctuation', () => {
	const w = (word: string, start: number) => ({ word, start, end: start + 0.3 });
	const out = linesFromResponse({ language: 'en', words: [w('Hello', 0), w('there.', 0.4), w('General', 0.8), w('greeting', 1.2), w('after', 3), w('a', 3.4), w('pause', 3.8)] });
	expect(out.lines.map((l) => l.text)).toEqual(['Hello there.', 'General greeting', 'after a pause']);
	expect(out.wordLevel).toBe(true);
	expect(out.lines[2].start).toBe(3);
});

test('local speech models: build choice follows what the browser offers', () => {
	const turbo = findLocalModel('turbo');
	const small = findLocalModel('small');
	expect(chooseBuild(turbo, { webgpu: true, f16: true })).toMatchObject({ ok: true, device: 'webgpu' });
	expect(chooseBuild(turbo, { webgpu: true, f16: false }).ok).toBe(false);
	expect(chooseBuild(turbo, { webgpu: false, f16: false }).ok).toBe(false);
	expect(chooseBuild(small, { webgpu: true, f16: false })).toMatchObject({ ok: true, device: 'webgpu' });
	expect(chooseBuild(small, { webgpu: false, f16: false })).toMatchObject({ ok: true, device: 'wasm', build: small.wasm });
	expect(findLocalModel('nope')).toBe(LOCAL_MODELS[0]);
	// Parakeet (English only, its own runtime): GPU build needs half floats, otherwise the int8 CPU build
	const parakeet = findLocalModel('parakeet');
	expect(parakeet).toMatchObject({ engine: 'parakeet', multilingual: false });
	expect(chooseBuild(parakeet, { webgpu: true, f16: true })).toMatchObject({ ok: true, device: 'webgpu' });
	expect(chooseBuild(parakeet, { webgpu: true, f16: false })).toMatchObject({ ok: true, device: 'wasm' });
	expect(pickRunnable('parakeet', { webgpu: false, f16: false })).toMatchObject({ model: parakeet, device: 'wasm', insteadOf: null });
	// it is never the automatic fallback: that stays the lightest model
	expect(pickRunnable('turbo', { webgpu: false, f16: false }).model.id).toBe('base');
	expect(LOCAL_MODELS.filter((m) => m.engine === 'whisper').every((m) => m.multilingual)).toBe(true);
});

test('transcription is always the in-browser provider', () => {
	expect(resolveTranscriber({ localModel: 'small', language: '' }).name).toContain('browser');
	// settings saved by an older version may still carry an endpoint; it must be ignored
	const legacy = { localModel: 'small', language: '', engine: 'remote', baseUrl: 'https://example.com/v1', apiKey: 'k' } as never;
	expect(resolveTranscriber(legacy).name).toContain('browser');
});

test('decodeSpeechWav reads 16-bit mono PCM', () => {
	const view = new DataView(new ArrayBuffer(44 + 6));
	const ascii = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
	ascii(0, 'RIFF');
	ascii(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, 16000, true);
	view.setUint16(34, 16, true);
	ascii(36, 'data');
	view.setUint32(40, 6, true);
	[0, 16384, -32768].forEach((v, i) => view.setInt16(44 + i * 2, v, true));
	const { samples, sampleRate } = decodeSpeechWav(view.buffer);
	expect(sampleRate).toBe(16000);
	expect([...samples]).toEqual([0, 0.5, -1]);
	expect(() => decodeSpeechWav(new ArrayBuffer(10))).toThrow();
});

test('without WebGPU the automatic fallback is the lightest model, never a heavier one', () => {
	const none = { webgpu: false, f16: false };
	// the default (Turbo) cannot run on the CPU: Base is used, not the 2 GB Small build
	const auto = pickRunnable('turbo', none);
	expect(auto.model.id).toBe('base');
	expect(auto.device).toBe('wasm');
	expect(auto.insteadOf?.id).toBe('turbo');
	// an explicit choice that can run is respected
	expect(pickRunnable('small', none)).toMatchObject({ device: 'wasm', insteadOf: null });
	expect(pickRunnable('small', none).model.id).toBe('small');
	// with a capable GPU the preferred model runs as chosen
	expect(pickRunnable('turbo', { webgpu: true, f16: true })).toMatchObject({ device: 'webgpu', insteadOf: null });
	// a GPU without half-float support cannot run Turbo; Base on that GPU is the fallback
	expect(pickRunnable('turbo', { webgpu: true, f16: false }).model.id).toBe('base');
});
