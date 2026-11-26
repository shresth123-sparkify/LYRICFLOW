// Basic computer vision on one downsampled frame of the background. This is pixel statistics
// (brightness, edge detail, colour histogram), not semantic understanding: "busy" areas are where
// neighbouring pixels differ a lot, which usually, but not always, is where the subject is.

export type Band = 'top' | 'middle' | 'bottom';

export interface FrameAnalysis {
	/** Mean luminance, 0..1. */
	brightness: number;
	/** Edge detail per horizontal third, 0..1 (higher = busier). */
	detail: Record<Band, number>;
	/** Luminance per horizontal third, 0..1. */
	bandBrightness: Record<Band, number>;
	/** Most common saturated colour as #rrggbb, or null for a near-greyscale frame. */
	dominant: string | null;
	/** Calmest band, where text is least likely to cover the busy part of the picture. */
	calmest: Band;
	/** True when one band is clearly calmer than the others (otherwise placement is a toss-up). */
	confident: boolean;
}

export const BAND_POS: Record<Band, number> = { top: 0.22, middle: 0.5, bottom: 0.8 };
const BANDS: Band[] = ['top', 'middle', 'bottom'];

const luma = (r: number, g: number, b: number): number => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** `data` is RGBA, row-major, `width` x `height` (a small frame: about 96 px wide is plenty). */
export function analyseFrame(data: Uint8ClampedArray | Uint8Array, width: number, height: number): FrameAnalysis {
	const lum = new Float32Array(width * height);
	const hist = new Map<number, { weight: number; r: number; g: number; b: number }>();
	let total = 0;
	for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
		const r = data[p];
		const g = data[p + 1];
		const b = data[p + 2];
		lum[i] = luma(r, g, b);
		total += lum[i];
		const max = Math.max(r, g, b);
		const min = Math.min(r, g, b);
		const saturation = max === 0 ? 0 : (max - min) / max;
		if (saturation > 0.25 && max > 50) {
			const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
			const bin = hist.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
			bin.weight += saturation;
			bin.r += r * saturation;
			bin.g += g * saturation;
			bin.b += b * saturation;
			hist.set(key, bin);
		}
	}

	const detail = { top: 0, middle: 0, bottom: 0 };
	const bandBrightness = { top: 0, middle: 0, bottom: 0 };
	const counts = { top: 0, middle: 0, bottom: 0 };
	for (let y = 0; y < height; y++) {
		const band = BANDS[Math.min(2, Math.floor((y * 3) / height))];
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			const right = x + 1 < width ? Math.abs(lum[i] - lum[i + 1]) : 0;
			const below = y + 1 < height ? Math.abs(lum[i] - lum[i + width]) : 0;
			detail[band] += right + below;
			bandBrightness[band] += lum[i];
			counts[band]++;
		}
	}
	for (const b of BANDS) {
		// a mean gradient of ~0.12 is already a very busy picture
		detail[b] = Math.min(1, detail[b] / Math.max(1, counts[b]) / 0.12);
		bandBrightness[b] = bandBrightness[b] / Math.max(1, counts[b]);
	}

	let dominant: string | null = null;
	let best = 0;
	let weightSum = 0;
	for (const bin of hist.values()) weightSum += bin.weight;
	for (const bin of hist.values()) {
		if (bin.weight > best) {
			best = bin.weight;
			dominant = toHex(bin.r / bin.weight, bin.g / bin.weight, bin.b / bin.weight);
		}
	}
	// ignore a "dominant" colour that covers almost none of the frame
	if (weightSum < lum.length * 0.02) dominant = null;

	const sorted = [...BANDS].sort((a, b) => detail[a] - detail[b]);
	const calmest = sorted[0];
	const confident = detail[sorted[1]] - detail[calmest] > 0.08 && detail[calmest] < detail[sorted[1]] * 0.75;
	return { brightness: total / Math.max(1, lum.length), detail, bandBrightness, dominant, calmest, confident };
}

const toHex = (r: number, g: number, b: number): string =>
	'#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** A light, readable tint of `hex` suitable as the highlight colour on a dimmed background. */
export function accentFrom(hex: string): string {
	const r = parseInt(hex.slice(1, 3), 16) / 255;
	const g = parseInt(hex.slice(3, 5), 16) / 255;
	const b = parseInt(hex.slice(5, 7), 16) / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	if (max !== min) {
		const d = max - min;
		if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
		else if (max === g) h = ((b - r) / d + 2) / 6;
		else h = ((r - g) / d + 4) / 6;
	}
	// fixed lightness and saturation keep the result legible whatever the source colour was
	const s = 0.85;
	const l = 0.7;
	const q = l + s - l * s;
	const p = 2 * l - q;
	const channel = (t: number): number => {
		t = (t + 1) % 1;
		if (t < 1 / 6) return p + (q - p) * 6 * t;
		if (t < 1 / 2) return q;
		if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
		return p;
	};
	return toHex(channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255);
}
