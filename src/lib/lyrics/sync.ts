import type { LyricLine, TimedLine, WordTiming } from '../types';
import { clamp } from '../utils/format';

// Timing maths for lyrics: resolving partially-timed lines into concrete ones, spreading words
// inside a line, and the rough automatic estimate offered in the Sync step.

export const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/** Rough singing weight of a word: vowel groups for Latin text, length otherwise. */
export function wordWeight(word: string): number {
	const latin = word.toLowerCase().match(/[aeiouyà-ɏ]+/g);
	const syllables = latin ? latin.length : Math.ceil(Array.from(word).length / 2);
	return Math.max(1, syllables) + 0.4;
}

export const lineWeight = (text: string): number => splitWords(text).reduce((sum, w) => sum + wordWeight(w), 0);

/** Slowest plausible delivery, in seconds per weight unit; stops words stretching over a long gap. */
const MAX_SECONDS_PER_WEIGHT = 0.6;

/** Spreads the words of a line across its time span in proportion to their weight. */
export function distributeWords(text: string, start: number, end: number): WordTiming[] {
	const words = splitWords(text);
	if (!words.length) return [];
	const weights = words.map(wordWeight);
	const total = weights.reduce((a, b) => a + b, 0);
	const span = Math.min(Math.max(0.05, end - start), total * MAX_SECONDS_PER_WEIGHT);
	let t = start;
	return words.map((w, i) => {
		const d = (weights[i] / total) * span;
		const word = { text: w, start: t, end: t + d };
		t += d;
		return word;
	});
}

/** How long a line plausibly lasts when nothing says where it ends. */
const naturalLength = (text: string): number => clamp(lineWeight(text) * 0.42 + 1.2, 1.5, 9);

/**
 * Turns stored lines into fully-timed ones for the renderer, timeline and exporters. Lines without
 * a start time are skipped; missing end times are derived from the next line.
 */
export function resolveLines(lines: LyricLine[], duration: number): TimedLine[] {
	const limit = duration > 0 ? duration : Infinity;
	const timed = lines
		.filter((l): l is LyricLine & { start: number } => l.start !== null && l.text.trim() !== '' && l.start < limit)
		.sort((a, b) => a.start - b.start);
	return timed.map((l, index) => {
		const next = timed[index + 1]?.start ?? limit;
		let end = l.end !== null && l.end > l.start ? l.end : Math.min(next, l.start + naturalLength(l.text));
		end = Math.min(end, next, limit);
		if (end - l.start < 0.2) end = l.start + 0.2;
		const count = splitWords(l.text).length;
		const explicit = l.words && l.words.length === count ? l.words : null;
		const words = explicit
			? explicit.map((w) => ({ text: w.text, start: clamp(w.start, l.start, end), end: clamp(w.end, l.start, end) }))
			: distributeWords(l.text, l.start, end);
		return { id: l.id, index, text: l.text.trim(), start: l.start, end, words, presetId: l.presetId ?? null };
	});
}

/** Index of the line being sung at `t`, or -1. Lines must be sorted by start. */
export function activeLineIndex(lines: TimedLine[], t: number): number {
	let lo = 0;
	let hi = lines.length - 1;
	let found = -1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (lines[mid].start <= t) {
			found = mid;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return found >= 0 && t < lines[found].end ? found : -1;
}

export interface Activity {
	/** Loudness envelope, 0..1. */
	energy: Float32Array;
	/** Envelope values per second. */
	rate: number;
}

/**
 * Rough automatic timing: spreads lines over the song in proportion to their length, skipping
 * quiet stretches when a loudness envelope is available. This is an estimate to refine by
 * tapping or dragging, not forced alignment.
 */
export function estimateTiming(lines: LyricLine[], duration: number, activity?: Activity): LyricLine[] {
	const target = lines.filter((l) => l.text.trim());
	if (!target.length || duration <= 0) return lines;

	// cumulative "active" time: quiet frames barely advance the clock
	const rate = activity?.rate ?? 10;
	const n = Math.max(2, Math.floor(duration * rate));
	const cumulative = new Float64Array(n + 1);
	for (let i = 0; i < n; i++) {
		const e = activity ? (activity.energy[Math.min(activity.energy.length - 1, i)] ?? 0) : 1;
		cumulative[i + 1] = cumulative[i] + (e > 0.12 ? 1 : 0.04);
	}
	const total = cumulative[n];
	const timeAt = (fraction: number): number => {
		const want = fraction * total;
		let lo = 0;
		let hi = n;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (cumulative[mid] < want) lo = mid + 1;
			else hi = mid;
		}
		return lo / rate;
	};

	// leave an intro and an outro; each line also gets a breath after it
	const weights = target.map((l) => lineWeight(l.text) + 1.5);
	const sum = weights.reduce((a, b) => a + b, 0);
	const from = 0.06;
	const to = 0.96;
	let acc = 0;
	const starts = new Map<string, number>();
	target.forEach((l, i) => {
		starts.set(l.id, Math.min(duration - 0.3, timeAt(from + (acc / sum) * (to - from))));
		acc += weights[i];
	});
	return lines.map((l) => (starts.has(l.id) ? { ...l, start: Math.round(starts.get(l.id)! * 100) / 100, end: null, words: null } : l));
}

/** Moves every timed line (and its word timings) by `delta` seconds. */
export function shiftLines(lines: LyricLine[], delta: number): LyricLine[] {
	const move = (t: number) => Math.max(0, Math.round((t + delta) * 1000) / 1000);
	return lines.map((l) =>
		l.start === null
			? l
			: {
					...l,
					start: move(l.start),
					end: l.end === null ? null : move(l.end),
					words: l.words?.map((w) => ({ ...w, start: move(w.start), end: move(w.end) })) ?? null
				}
	);
}

/** Splits a word-timed line that is too long to read into shorter ones at the widest pauses. */
export function splitLongLine(line: LyricLine, maxWords = 9): LyricLine[] {
	const words = line.words;
	if (!words || words.length <= maxWords) return [line];
	// widest gap in the middle half of the line
	let cut = Math.floor(words.length / 2);
	let best = -1;
	for (let i = Math.floor(words.length / 4); i < Math.ceil((words.length * 3) / 4); i++) {
		if (i < 1) continue;
		const gap = words[i].start - words[i - 1].end;
		if (gap > best) {
			best = gap;
			cut = i;
		}
	}
	const part = (ws: WordTiming[], n: number): LyricLine => ({
		id: `${line.id}-${n}`,
		text: ws.map((w) => w.text).join(' '),
		start: ws[0].start,
		end: ws[ws.length - 1].end,
		words: ws
	});
	return [...splitLongLine(part(words.slice(0, cut), 0), maxWords), ...splitLongLine(part(words.slice(cut), 1), maxWords)];
}

/**
 * Moves line starts onto the nearest beat when one lies within `tolerance` seconds. A line never
 * moves past its neighbours, and its word timings travel with it. Returns the new lines and how
 * many moved.
 */
export function snapLinesToBeats(lines: LyricLine[], beats: ArrayLike<number>, tolerance = 0.18): { lines: LyricLine[]; moved: number } {
	if (!beats.length) return { lines, moved: 0 };
	const nearest = (t: number): number => {
		let lo = 0;
		let hi = beats.length - 1;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (beats[mid] < t) lo = mid + 1;
			else hi = mid;
		}
		return lo > 0 && t - beats[lo - 1] <= beats[lo] - t ? beats[lo - 1] : beats[lo];
	};
	// in song order, so each line is checked against where the line before it ended up
	const order = lines.map((l, i) => ({ i, start: l.start })).filter((x): x is { i: number; start: number } => x.start !== null).sort((a, b) => a.start - b.start);
	const out = [...lines];
	let moved = 0;
	let before = -Infinity;
	order.forEach(({ i, start }, k) => {
		const line = lines[i];
		const target = Math.round(nearest(start) * 100) / 100;
		const delta = target - start;
		const after = order[k + 1]?.start ?? Infinity;
		const ok = Math.abs(delta) >= 0.005 && Math.abs(delta) <= tolerance && target > before + 0.05 && target < after - 0.05 && (line.end === null || target < line.end - 0.1);
		if (ok) {
			moved++;
			out[i] = { ...line, start: target, words: line.words?.map((w) => ({ ...w, start: Math.max(target, w.start + delta), end: Math.max(target, w.end + delta) })) ?? null };
		}
		before = ok ? target : start;
	});
	return { lines: out, moved };
}
