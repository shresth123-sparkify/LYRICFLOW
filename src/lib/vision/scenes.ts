// Scene-change detection for video backgrounds. Frames are sampled a few times per second at a
// tiny size and reduced to a grid of brightness values; a cut is a moment where that grid changes
// far more than it does between ordinary neighbouring frames. This is pixel statistics: it finds
// hard cuts and sudden lighting changes, not what a scene shows.

import { videoSpan, type VideoTrim } from '../engine/presets';

const GRID = 6;

/** Brightness (0..1) of each cell of a GRID x GRID grid laid over an RGBA frame. */
export function frameSignature(data: Uint8ClampedArray | Uint8Array, width: number, height: number): Float32Array {
	const sums = new Float32Array(GRID * GRID);
	const counts = new Float32Array(GRID * GRID);
	for (let y = 0; y < height; y++) {
		const gy = Math.min(GRID - 1, Math.floor((y * GRID) / height));
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4;
			const cell = gy * GRID + Math.min(GRID - 1, Math.floor((x * GRID) / width));
			sums[cell] += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
			counts[cell]++;
		}
	}
	for (let c = 0; c < sums.length; c++) sums[c] = counts[c] ? sums[c] / counts[c] : 0;
	return sums;
}

/** Mean absolute difference between two signatures, 0..1. */
export function signatureDistance(a: Float32Array, b: Float32Array): number {
	let sum = 0;
	for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
	return sum / a.length;
}

/**
 * Times (taken from `times`) at which a new scene starts. A change counts when it is large in
 * absolute terms and stands well clear of the video's ordinary frame-to-frame change, so steady
 * camera motion does not register. Cuts closer than `minGap` seconds to the previous one are dropped.
 */
export function detectCuts(signatures: Float32Array[], times: number[], minGap = 1): number[] {
	if (signatures.length < 3) return [];
	const diffs: number[] = [];
	for (let i = 1; i < signatures.length; i++) diffs.push(signatureDistance(signatures[i - 1], signatures[i]));
	const sorted = [...diffs].sort((a, b) => a - b);
	const typical = sorted[Math.floor(sorted.length / 2)];
	const threshold = Math.max(0.07, typical * 4);
	const cuts: number[] = [];
	diffs.forEach((d, i) => {
		const t = times[i + 1];
		if (d >= threshold && (cuts.length === 0 || t - cuts[cuts.length - 1] >= minGap)) cuts.push(t);
	});
	return cuts;
}

export interface VideoScan {
	/** Video time (seconds) of each detected scene change. */
	cuts: number[];
	/** Length of the scanned video in seconds. */
	length: number;
	/** How many frames were compared, and how far apart in seconds. */
	samples: number;
	step: number;
	/** One entry per scene, in order; absent on scans without frame analysis. */
	scenes?: VideoScene[];
}

/**
 * Song times at which a scene change of the (looping, trimmed, sped-up) background is on screen.
 * The inverse of `videoTime` in engine/presets.ts.
 */
export function cutsOnTimeline(scan: VideoScan, style: VideoTrim, duration: number, limit = 400): number[] {
	const { start, end, span } = videoSpan(style, scan.length);
	const speed = Math.max(0.1, style.bgSpeed || 1);
	if (!(span > 0.05) || !(duration > 0)) return [];
	const own = scan.cuts.filter((c) => c > start && c < end);
	const out: number[] = [];
	for (let loop = 0; out.length < limit; loop++) {
		const base = (loop * span) / speed;
		if (base >= duration) break;
		// every pass after the first starts with a jump back to the start point, which is a cut too
		if (loop > 0) out.push(base);
		for (const c of own) {
			const t = base + (c - start) / speed;
			if (t < duration && out.length < limit) out.push(t);
		}
	}
	return out;
}

export type SceneBand = 'top' | 'middle' | 'bottom';

export interface VideoScene {
	/** Video time at which the scene starts. */
	start: number;
	/** The horizontal third with the least detail, or null when no third is clearly calmer. */
	band: SceneBand | null;
}

/**
 * One entry per scene (the stretch between two cuts), with the calm third most of its sampled
 * frames agree on. `bands[i]` belongs to the frame at `times[i]`; null means that frame had no
 * clearly calmer third.
 */
export function summariseScenes(times: number[], cuts: number[], bands: (SceneBand | null)[]): VideoScene[] {
	const starts = [0, ...cuts];
	return starts.map((start, s) => {
		const end = starts[s + 1] ?? Infinity;
		const votes: Record<SceneBand, number> = { top: 0, middle: 0, bottom: 0 };
		let seen = 0;
		times.forEach((t, i) => {
			if (t < start || t >= end) return;
			seen++;
			const band = bands[i];
			if (band) votes[band]++;
		});
		const best = (Object.keys(votes) as SceneBand[]).sort((a, b) => votes[b] - votes[a])[0];
		// at least half of the scene's frames have to agree
		return { start, band: seen > 0 && votes[best] * 2 >= seen ? best : null };
	});
}

/** Song times at which each scene of the looping background comes on screen, with that scene's calm third. */
export function scenesOnTimeline(scenes: VideoScene[], length: number, style: VideoTrim, duration: number, limit = 300): { t: number; band: SceneBand | null }[] {
	const { start, end, span } = videoSpan(style, length);
	const speed = Math.max(0.1, style.bgSpeed || 1);
	if (!(span > 0.05) || !(duration > 0) || !scenes.length) return [];
	// the scene the start point falls in opens every pass
	const visible = scenes.filter((s, i) => (scenes[i + 1]?.start ?? length) > start && s.start < end);
	const out: { t: number; band: SceneBand | null }[] = [];
	for (let loop = 0; out.length < limit; loop++) {
		const base = (loop * span) / speed;
		if (base >= duration) break;
		for (const scene of visible) {
			const t = base + Math.max(0, scene.start - start) / speed;
			if (t < duration && out.length < limit) out.push({ t, band: scene.band });
		}
	}
	return out;
}
