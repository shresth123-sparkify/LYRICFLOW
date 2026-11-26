import { findPreset } from '../engine/presets';
import type { AudioAnalysis, DirectorPlan, DirectorRequest, DirectorSection, SectionLabel, StyleSettings, TimedLine } from '../types';
import { clamp } from '../utils/format';
import { accentFrom, BAND_POS, type FrameAnalysis } from '../vision/frame';
import { COLOURS, MOODS, PRESET_INTENSITY } from './catalogue';
import { findRepeats } from '../lyrics/repeats';
import { validatePlan } from './schema';

/**
 * Deterministic, rule-based Director. It uses the real audio analysis (loudness envelope, tempo)
 * and the timed lyrics to split the song into sections and to choose a style. It is NOT AI, and
 * the plan says so in `source`.
 */

export interface LocalInput {
	analysis: AudioAnalysis;
	duration: number;
	lines: TimedLine[];
	hasBackground: boolean;
	/** Pixel statistics of the background as it is framed, when one is loaded. */
	frame?: FrameAnalysis | null;
	/** True when `frame` came from a single frame of a video. */
	frameIsVideo?: boolean;
	/** Scene changes found in the background video, when it has been scanned. */
	videoCuts?: number;
	request: DirectorRequest;
	now?: number;
}

/** Shortest section the planner will produce, in seconds. */
const MIN_SECTION = 8;
/** Window used to compare loudness before and after a candidate boundary. */
const WINDOW = 4;
/** Minimum change in windowed loudness that counts as a boundary. */
const CUT_THRESHOLD = 0.12;

export function planLocal(input: LocalInput): DirectorPlan {
	const { analysis, request, hasBackground, lines } = input;
	const duration = Math.max(input.duration, 1);
	const energy = perSecond(analysis.energy, analysis.energyRate, duration);

	const cuts = findCuts(energy);
	const bounds = [0, ...cuts, duration];
	const spans = bounds.slice(0, -1).map((start, i) => ({ start, end: bounds[i + 1] }));
	const means = spans.map((s) => average(energy, s.start, s.end));
	const counts = spans.map((s) => lines.filter((l) => l.start >= s.start && l.start < s.end).length);
	const labels = labelSections(means, counts, lines.length > 0);
	// without lyrics, a stretch with little going on in the voice range is called instrumental
	if (!lines.length && analysis.vocal && analysis.bandRate) {
		const voice = perSecond(analysis.vocal, analysis.bandRate, duration);
		spans.forEach((s, i) => {
			if (labels[i] !== 'intro' && labels[i] !== 'outro' && average(voice, s.start, s.end) < 0.18) labels[i] = 'instrumental';
		});
	}

	// repeated lyric passages are a stronger sign of a chorus than loudness: a section made mostly of them is one
	const repeats = findRepeats(lines);
	const useRepeats = repeats.passages >= 2 && repeats.ids.size >= 4;
	if (useRepeats) {
		spans.forEach((s, i) => {
			const own = lines.filter((l) => l.start >= s.start && l.start < s.end);
			if (!own.length) return;
			const share = own.filter((l) => repeats.ids.has(l.id)).length / own.length;
			if (share >= 0.6) labels[i] = 'chorus';
			else if (labels[i] === 'chorus' && share < 0.2) labels[i] = 'verse';
		});
	}

	const sections: DirectorSection[] = spans.map((s, i) => ({
		start: round2(s.start),
		end: round2(s.end),
		label: labels[i],
		energy: round2(means[i]),
		lineCount: counts[i]
	}));

	const notes = ['Sections are estimated from loudness changes. Labels are approximate.'];
	const mood = MOODS[request.mood];
	const avgEnergy = average(energy, 0, duration);
	const preset = choosePreset(mood.presets, request, avgEnergy);
	const style = buildStyle(preset.id, mood.style, request, hasBackground);


	// choruses get the mood's most energetic compatible preset, when the user asked for contrast
	const linePresets: Record<string, string> = {};
	const lift = chooseLift(mood.presets, preset.id);
	if (lift && request.transition >= 0.3) {
		if (useRepeats) {
			// the repeated lines themselves, wherever the loudness boundaries fell
			for (const l of lines) if (repeats.ids.has(l.id)) linePresets[l.id] = lift.id;
		} else {
			sections.forEach((s) => {
				if (s.label !== 'chorus') return;
				for (const l of lines) if (l.start >= s.start && l.start < s.end) linePresets[l.id] = lift.id;
			});
		}
	}
	if (useRepeats) notes.push(`Chorus found from ${repeats.ids.size} repeated lyric lines in ${repeats.passages} passages.`);
	const lifted = Object.keys(linePresets).length;
	notes.push(
		lifted
			? `Base animation "${preset.name}"; ${lifted} chorus line${lifted === 1 ? '' : 's'} use "${lift!.name}".`
			: `Animation "${preset.name}" is used for every line.`
	);

	// placement and colour from the background picture
	let placement: DirectorPlan['placement'] = null;
	const frame = hasBackground ? input.frame : null;
	if (frame) {
		const where = frame.confident ? frame.calmest : null;
		if (where && preset.layout !== 'scroll') {
			style.posY = BAND_POS[where];
			placement = { posY: style.posY, reason: `The ${where} third of the background has the least detail.` };
		} else {
			placement = { posY: style.posY ?? 0.5, reason: 'No part of the background is clearly calmer, so the preset position is kept.' };
		}
		style.bgDim = round2(clamp(0.25 + 0.45 * frame.brightness, 0, 1));
		if (request.colour === 'natural' && frame.dominant) style.accent = accentFrom(frame.dominant);
		notes.push(
			input.frameIsVideo
				? input.videoCuts
					? `The background video has ${input.videoCuts} scene change${input.videoCuts === 1 ? '' : 's'} (found by comparing frames). Text placement is based on one frame; Style → Position → Follow video scenes can move the lyrics per scene.`
					: 'Background analysis used one video frame (brightness and edge detail only); other scenes may differ.'
				: 'Background analysis measures brightness and edge detail. It does not recognise subjects.'
		);
	}
	if (analysis.bpm > 0 && analysis.tempo && !analysis.tempo.steady) notes.push(`The tempo changes during the song (about ${analysis.tempo.low} to ${analysis.tempo.high} BPM); beat effects follow the detected beats, not a fixed grid.`);
	else if (analysis.bpm > 0) notes.push(`Tempo about ${Math.round(analysis.bpm)} BPM; beat pulse follows the animation setting.`);
	else notes.push('No steady tempo was found, so beat-synchronised effects are weaker.');
	if (!hasBackground) notes.push('No background image or video: background motion is off.');
	if (lines.length === 0) notes.push('No timed lyrics yet: section labels come from audio only and text shows placeholder lines.');

	return validatePlan(
		{ source: 'local-heuristic', createdAt: input.now ?? Date.now(), request, style, sections, linePresets, placement, notes },
		input.duration
	);
}

/** Loudness per second, normalised so the 95th percentile is 1. */
function perSecond(values: Float32Array, rate: number, duration: number): number[] {
	const n = Math.max(1, Math.ceil(duration));
	const sums = new Array<number>(n).fill(0);
	const counts = new Array<number>(n).fill(0);
	for (let i = 0; i < values.length; i++) {
		const sec = Math.floor(i / rate);
		if (sec >= n) break;
		sums[sec] += values[i];
		counts[sec]++;
	}
	const out = sums.map((s, i) => (counts[i] ? s / counts[i] : 0));
	const sorted = [...out].sort((a, b) => a - b);
	const peak = sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1] || 1;
	return out.map((v) => clamp(v / (peak || 1), 0, 1));
}

function average(values: number[], from: number, to: number): number {
	const a = clamp(Math.floor(from), 0, values.length);
	const b = clamp(Math.ceil(to), a, values.length);
	if (b <= a) return 0;
	let sum = 0;
	for (let i = a; i < b; i++) sum += values[i];
	return sum / (b - a);
}

/** Boundaries where loudness changes sharply, strongest first, kept at least MIN_SECTION apart. */
function findCuts(energy: number[]): number[] {
	const n = energy.length;
	if (n < 2 * MIN_SECTION) return [];
	const scores: { t: number; score: number }[] = [];
	for (let t = MIN_SECTION; t <= n - MIN_SECTION; t++) {
		const score = Math.abs(average(energy, t - WINDOW, t) - average(energy, t, t + WINDOW));
		const isPeak = score >= CUT_THRESHOLD && score >= Math.abs(average(energy, t - WINDOW - 1, t - 1) - average(energy, t - 1, t + WINDOW - 1)) && score >= Math.abs(average(energy, t - WINDOW + 1, t + 1) - average(energy, t + 1, t + WINDOW + 1));
		if (isPeak) scores.push({ t, score });
	}
	scores.sort((a, b) => b.score - a.score);
	const accepted: number[] = [];
	for (const { t } of scores) {
		if (accepted.every((c) => Math.abs(c - t) >= MIN_SECTION)) accepted.push(t);
	}
	return accepted.sort((a, b) => a - b);
}

function median(values: number[]): number {
	const s = [...values].sort((a, b) => a - b);
	return s[Math.floor(s.length / 2)] ?? 0;
}

function labelSections(means: number[], counts: number[], hasLines: boolean): SectionLabel[] {
	const n = means.length;
	const mid = median(means);
	const top = [...means].sort((a, b) => b - a)[Math.floor(n / 3)] ?? 0;
	const chorus = means.map((m) => n > 1 && m >= top && m > mid + 0.05);
	const labels: SectionLabel[] = [];
	let seenChorus = false;
	for (let i = 0; i < n; i++) {
		let label: SectionLabel;
		if (i === 0 && means[i] < mid) label = 'intro';
		else if (i === n - 1 && means[i] < mid && !chorus[i]) label = 'outro';
		else if (hasLines && counts[i] === 0) label = 'instrumental';
		else if (chorus[i]) label = 'chorus';
		else if (i + 1 < n && chorus[i + 1] && means[i] >= mid) label = 'pre-chorus';
		else if (seenChorus && means[i] < mid) label = 'bridge';
		else label = 'verse';
		if (label === 'chorus') seenChorus = true;
		labels.push(label);
	}
	return labels;
}

/** Picks the mood's preset whose intensity best matches the request; a quiet song pulls the choice down. */
function choosePreset(candidates: string[], request: DirectorRequest, avgEnergy: number) {
	// the request is mapped onto the range the mood offers, so the sliders matter for every mood
	const wanted = clamp((0.6 * request.animation + 0.4 * request.transition) * (0.6 + 0.4 * avgEnergy) * 1.25, 0, 1);
	const levels = candidates.map((id) => PRESET_INTENSITY[id] ?? 0.5);
	const lo = Math.min(...levels);
	const target = lo + wanted * (Math.max(...levels) - lo);
	let best = candidates[0];
	let bestScore = Infinity;
	candidates.forEach((id, rank) => {
		const score = Math.abs((PRESET_INTENSITY[id] ?? 0.5) - target) + 0.01 * rank;
		if (score < bestScore) {
			best = id;
			bestScore = score;
		}
	});
	return findPreset(best);
}

/** The most energetic non-scrolling preset of the mood that differs from the base, if it is livelier. */
function chooseLift(candidates: string[], baseId: string) {
	if (findPreset(baseId).layout === 'scroll') return null;
	const base = PRESET_INTENSITY[baseId] ?? 0.5;
	const options = candidates
		.filter((id) => id !== baseId && findPreset(id).layout !== 'scroll' && (PRESET_INTENSITY[id] ?? 0.5) > base)
		.sort((a, b) => (PRESET_INTENSITY[b] ?? 0.5) - (PRESET_INTENSITY[a] ?? 0.5));
	return options.length ? findPreset(options[0]) : null;
}

function buildStyle(presetId: string, moodStyle: Partial<StyleSettings>, request: DirectorRequest, hasBackground: boolean): Partial<StyleSettings> {
	const preset = findPreset(presetId);
	const colour = COLOURS[request.colour];
	return {
		...preset.style,
		...moodStyle,
		...colour,
		presetId: preset.id,
		speed: round2(0.8 + 0.7 * request.animation),
		beatPulse: round2(clamp(0.05 + 0.85 * request.animation, 0, 1)),
		grain: round2(clamp((moodStyle.grain ?? 0) + 0.2 * request.complexity, 0, 1)),
		bokeh: round2(clamp((moodStyle.bokeh ?? 0) + 0.5 * request.complexity, 0, 1)),
		glow: round2(clamp((moodStyle.glow ?? 0) + 0.25 * request.complexity, 0, 1)),
		spectrum: Boolean(moodStyle.spectrum) || request.complexity > 0.6,
		fontSize: round1(9 + (5.5 - 9) * request.typography),
		maxWidth: round2(0.7 + (0.9 - 0.7) * request.typography),
		bgMotion: hasBackground ? (moodStyle.bgMotion ?? 'zoom-in') : 'none'
	};
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
