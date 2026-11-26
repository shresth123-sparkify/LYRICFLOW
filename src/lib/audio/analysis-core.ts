import type { AudioAnalysis } from '../types';

// Pure signal-processing routines. They run inside the analysis worker, and directly in tests.

export const PEAK_RATE = 100;
export const ENERGY_RATE = 50;

/** Peak absolute amplitude per bucket. */
export function computePeaks(mono: Float32Array, sampleRate: number, rate = PEAK_RATE): Float32Array {
	const size = sampleRate / rate;
	const n = Math.max(1, Math.ceil(mono.length / size));
	const peaks = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const from = Math.floor(i * size);
		const to = Math.min(mono.length, Math.floor((i + 1) * size));
		let max = 0;
		for (let j = from; j < to; j++) {
			const v = mono[j] < 0 ? -mono[j] : mono[j];
			if (v > max) max = v;
		}
		peaks[i] = max;
	}
	return peaks;
}

/** RMS per bucket (not normalised). */
function rms(signal: Float32Array, sampleRate: number, rate: number): Float32Array {
	const size = sampleRate / rate;
	const n = Math.max(1, Math.ceil(signal.length / size));
	const out = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const from = Math.floor(i * size);
		const to = Math.min(signal.length, Math.floor((i + 1) * size));
		let sum = 0;
		for (let j = from; j < to; j++) sum += signal[j] * signal[j];
		out[i] = Math.sqrt(sum / Math.max(1, to - from));
	}
	return out;
}

/** Scales an envelope so the given percentile sits at 1, then clips. */
function normalise(values: Float32Array, percentile = 0.98): Float32Array {
	const sorted = Float32Array.from(values).sort();
	const ref = sorted[Math.floor(sorted.length * percentile)] || sorted[sorted.length - 1] || 1;
	const out = new Float32Array(values.length);
	if (ref <= 1e-6) return out;
	for (let i = 0; i < values.length; i++) out[i] = Math.min(1, values[i] / ref);
	return out;
}

export const computeEnergy = (mono: Float32Array, sampleRate: number, rate = ENERGY_RATE): Float32Array =>
	normalise(rms(mono, sampleRate, rate));

/** One-pole low-pass, used to isolate kick/bass energy for beat detection. */
function lowPass(signal: Float32Array, sampleRate: number, cutoff: number): Float32Array {
	const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
	const out = new Float32Array(signal.length);
	let y = 0;
	for (let i = 0; i < signal.length; i++) {
		y += a * (signal[i] - y);
		out[i] = y;
	}
	return out;
}

const FLUX_RATE = 100;

/** Onset strength: positive change in low-band energy. */
function onsetCurve(mono: Float32Array, sampleRate: number): Float32Array {
	const env = rms(lowPass(mono, sampleRate, 180), sampleRate, FLUX_RATE);
	const flux = new Float32Array(env.length);
	for (let i = 1; i < env.length; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);
	// onsets are sparse (a few frames per second), so the reference has to sit near the very top
	return normalise(flux, 0.995);
}

/** Picks beats as local maxima of the onset curve that clear an adaptive threshold. */
export function detectBeats(mono: Float32Array, sampleRate: number): { beats: Float32Array; bpm: number } {
	const flux = onsetCurve(mono, sampleRate);
	const window = Math.round(FLUX_RATE * 0.5);
	const minGap = Math.round(FLUX_RATE * 0.22);
	const beats: number[] = [];
	let sum = 0;
	for (let i = 0; i < Math.min(flux.length, window); i++) sum += flux[i];
	let last = -minGap;
	for (let i = 0; i < flux.length; i++) {
		// rolling mean over [i - window, i + window)
		if (i + window < flux.length) sum += flux[i + window];
		if (i - window - 1 >= 0) sum -= flux[i - window - 1];
		const count = Math.min(flux.length, i + window + 1) - Math.max(0, i - window);
		const threshold = (sum / count) * 1.6 + 0.08;
		const v = flux[i];
		if (v > threshold && v >= (flux[i - 1] ?? 0) && v > (flux[i + 1] ?? 0) && i - last >= minGap) {
			beats.push(i / FLUX_RATE);
			last = i;
		}
	}
	return { beats: Float32Array.from(beats), bpm: estimateBpm(flux) };
}

/** Tempo from the autocorrelation of the onset curve, searched between 70 and 180 BPM. */
function estimateBpm(flux: Float32Array): number {
	if (flux.length < FLUX_RATE * 8) return 0;
	const n = Math.min(flux.length, FLUX_RATE * 90);
	let best = 0;
	let bestLag = 0;
	let total = 0;
	let lags = 0;
	for (let lag = Math.round((60 / 180) * FLUX_RATE); lag <= Math.round((60 / 70) * FLUX_RATE); lag++) {
		let acc = 0;
		for (let i = lag; i < n; i++) acc += flux[i] * flux[i - lag];
		acc /= n - lag;
		total += acc;
		lags++;
		if (acc > best) {
			best = acc;
			bestLag = lag;
		}
	}
	// require the peak to stand clear of the average, otherwise there is no steady pulse
	if (!bestLag || best < (total / lags) * 1.25) return 0;
	return Math.round((60 * FLUX_RATE) / bestLag);
}

const BAND_FFT = 1024;

/** Scales values so their 95th percentile is 1, clamps to 0..1. Keeps one loud hit from flattening the rest. */
function scaleToTop(values: Float32Array): Float32Array {
	const sorted = Float32Array.from(values).sort();
	const top = sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1] || 1;
	for (let i = 0; i < values.length; i++) values[i] = Math.min(1, values[i] / (top || 1));
	return values;
}

/**
 * Level of the bass (40-250 Hz), mid (250-4000 Hz) and high (4-12 kHz) bands over time, plus an
 * estimate of vocal activity: how loud the voice range (300-3400 Hz) is and how much of the whole
 * sound it makes up. It cannot tell a voice from another instrument in that range.
 */
export function computeBands(mono: Float32Array, sampleRate: number, rate = ENERGY_RATE): { bass: Float32Array; mid: Float32Array; high: Float32Array; vocal: Float32Array } {
	const hop = sampleRate / rate;
	const frames = Math.max(1, Math.floor(mono.length / hop));
	const bass = new Float32Array(frames);
	const mid = new Float32Array(frames);
	const high = new Float32Array(frames);
	const voice = new Float32Array(frames);
	const share = new Float32Array(frames);
	const re = new Float32Array(BAND_FFT);
	const im = new Float32Array(BAND_FFT);
	const out = new Float32Array(BAND_FFT / 2);
	const binHz = sampleRate / BAND_FFT;
	const bin = (hz: number) => Math.min(out.length, Math.max(1, Math.round(hz / binHz)));
	const edges = { b0: bin(40), b1: bin(250), m1: bin(4000), h1: bin(12000), v0: bin(300), v1: bin(3400) };
	for (let f = 0; f < frames; f++) {
		spectrum(mono, Math.max(0, Math.floor(f * hop - BAND_FFT / 2)), BAND_FFT, re, im, out);
		let b = 0;
		let m = 0;
		let h = 0;
		let v = 0;
		for (let i = edges.b0; i < edges.h1; i++) {
			const power = out[i] * out[i];
			if (i < edges.b1) b += power;
			else if (i < edges.m1) m += power;
			else h += power;
			if (i >= edges.v0 && i < edges.v1) v += power;
		}
		bass[f] = Math.sqrt(b);
		mid[f] = Math.sqrt(m);
		high[f] = Math.sqrt(h);
		voice[f] = Math.sqrt(v);
		share[f] = v / (b + m + h + 1e-12);
	}
	scaleToTop(bass);
	scaleToTop(mid);
	scaleToTop(high);
	scaleToTop(voice);
	// loud in the voice range AND most of the sound is there; then smoothed over about a third of a second
	const raw = new Float32Array(frames);
	for (let f = 0; f < frames; f++) raw[f] = voice[f] * Math.max(0, Math.min(1, (share[f] - 0.2) / 0.4));
	const vocal = new Float32Array(frames);
	const reach = Math.max(1, Math.round(rate * 0.16));
	let sum = 0;
	for (let f = 0; f < Math.min(frames, reach); f++) sum += raw[f];
	for (let f = 0; f < frames; f++) {
		const lo = Math.max(0, f - reach);
		const hi = Math.min(frames - 1, f + reach);
		if (f + reach < frames && f > 0) sum += raw[f + reach];
		if (f - reach - 1 >= 0) sum -= raw[f - reach - 1];
		vocal[f] = sum / (hi - lo + 1);
	}
	return { bass, mid, high, vocal: scaleToTop(vocal) };
}

/** Tempo over consecutive stretches of 16 beats. `steady` when the slowest and fastest are within 6% of each other. */
export function tempoRange(beats: ArrayLike<number>): { steady: boolean; low: number; high: number } | undefined {
	const span = 16;
	if (beats.length < span * 2 + 1) return undefined;
	const tempos: number[] = [];
	for (let i = 0; i + span < beats.length; i += span) {
		const gaps: number[] = [];
		for (let k = i; k < i + span; k++) gaps.push(beats[k + 1] - beats[k]);
		gaps.sort((a, b) => a - b);
		const median = gaps[span >> 1];
		if (median > 0.2 && median < 2) tempos.push(60 / median);
	}
	if (tempos.length < 2) return undefined;
	const low = Math.round(Math.min(...tempos));
	const high = Math.round(Math.max(...tempos));
	return { steady: high <= low * 1.06, low, high };
}

export function analyse(mono: Float32Array, sampleRate: number): AudioAnalysis {
	const { beats, bpm } = detectBeats(mono, sampleRate);
	const { bass, mid, high, vocal } = computeBands(mono, sampleRate);
	return {
		bands: { bass, mid, high },
		vocal,
		bandRate: ENERGY_RATE,
		tempo: tempoRange(beats),
		duration: mono.length / sampleRate,
		sampleRate,
		peaks: computePeaks(mono, sampleRate),
		peakRate: PEAK_RATE,
		energy: computeEnergy(mono, sampleRate),
		energyRate: ENERGY_RATE,
		beats,
		bpm
	};
}

/**
 * In-place radix-2 FFT magnitude spectrum of `size` samples starting at `offset` (Hann window).
 * Returns `size / 2` magnitudes. Used by the spectrum visualiser so preview and export match.
 */
export function spectrum(samples: Float32Array, offset: number, size: number, re: Float32Array, im: Float32Array, out: Float32Array): Float32Array {
	for (let i = 0; i < size; i++) {
		const s = samples[offset + i] ?? 0;
		re[i] = s * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
		im[i] = 0;
	}
	// bit reversal
	for (let i = 1, j = 0; i < size; i++) {
		let bit = size >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			const t = re[i];
			re[i] = re[j];
			re[j] = t;
		}
	}
	for (let len = 2; len <= size; len <<= 1) {
		const angle = (-2 * Math.PI) / len;
		const wr = Math.cos(angle);
		const wi = Math.sin(angle);
		for (let i = 0; i < size; i += len) {
			let cr = 1;
			let ci = 0;
			for (let k = 0; k < len / 2; k++) {
				const a = i + k;
				const b = a + len / 2;
				const xr = re[b] * cr - im[b] * ci;
				const xi = re[b] * ci + im[b] * cr;
				re[b] = re[a] - xr;
				im[b] = im[a] - xi;
				re[a] += xr;
				im[a] += xi;
				const ncr = cr * wr - ci * wi;
				ci = cr * wi + ci * wr;
				cr = ncr;
			}
		}
	}
	for (let i = 0; i < size / 2; i++) out[i] = Math.hypot(re[i], im[i]) / (size / 4);
	return out;
}
