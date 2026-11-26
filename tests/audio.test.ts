import { expect, test } from 'bun:test';
import { analyse, computeEnergy, computePeaks, spectrum } from '../src/lib/audio/analysis-core';
import { outputSize } from '../src/lib/engine/presets';

const SR = 22050;

/** A click track: short decaying 80 Hz thumps at the given tempo over a quiet pad. */
function clickTrack(bpm: number, seconds: number): Float32Array {
	const out = new Float32Array(SR * seconds);
	const period = (60 / bpm) * SR;
	for (let i = 0; i < out.length; i++) {
		const sinceBeat = (i % period) / SR;
		out[i] = Math.sin((2 * Math.PI * 80 * i) / SR) * Math.exp(-sinceBeat * 18) * 0.9 + Math.sin((2 * Math.PI * 440 * i) / SR) * 0.03;
	}
	return out;
}

test('peaks and energy follow the signal', () => {
	const signal = new Float32Array(SR * 2);
	for (let i = SR; i < signal.length; i++) signal[i] = Math.sin((2 * Math.PI * 220 * i) / SR) * 0.5;
	const peaks = computePeaks(signal, SR);
	expect(peaks.length).toBe(200);
	expect(Math.max(...peaks.slice(0, 95))).toBe(0);
	expect(peaks[150]).toBeGreaterThan(0.45);
	const energy = computeEnergy(signal, SR);
	expect(energy[10]).toBe(0);
	expect(energy[80]).toBeGreaterThan(0.9);
	expect(Math.max(...energy)).toBeLessThanOrEqual(1);
});

test('silence produces no beats and no NaN', () => {
	const a = analyse(new Float32Array(SR * 3), SR);
	expect(a.beats.length).toBe(0);
	expect(a.bpm).toBe(0);
	expect(a.energy.every((v) => v === 0)).toBe(true);
});

test('beat detection finds a 120 BPM click track', () => {
	const a = analyse(clickTrack(120, 20), SR);
	expect(a.duration).toBeCloseTo(20);
	expect(a.bpm).toBeGreaterThanOrEqual(118);
	expect(a.bpm).toBeLessThanOrEqual(122);
	// 40 beats in 20 s; allow a few misses at the edges
	expect(a.beats.length).toBeGreaterThanOrEqual(36);
	expect(a.beats.length).toBeLessThanOrEqual(42);
	for (const beat of a.beats) expect(Math.abs(beat - Math.round(beat * 2) / 2)).toBeLessThan(0.04);
});

test('spectrum peaks at the tone frequency', () => {
	const size = 2048;
	const tone = new Float32Array(size).map((_, i) => Math.sin((2 * Math.PI * 1000 * i) / SR));
	const out = spectrum(tone, 0, size, new Float32Array(size), new Float32Array(size), new Float32Array(size / 2));
	let best = 0;
	for (let i = 1; i < out.length; i++) if (out[i] > out[best]) best = i;
	expect(Math.abs((best * SR) / size - 1000)).toBeLessThan(SR / size);
	expect(out[best]).toBeGreaterThan(0.8);
	expect(out[best]).toBeLessThan(1.2);
});

test('output sizes are even and match the aspect ratio', () => {
	expect(outputSize({ aspect: '16:9', resolution: 1080 })).toEqual({ width: 1920, height: 1080 });
	expect(outputSize({ aspect: '9:16', resolution: 1080 })).toEqual({ width: 1080, height: 1920 });
	expect(outputSize({ aspect: '4:5', resolution: 720 })).toEqual({ width: 720, height: 900 });
	expect(outputSize({ aspect: '16:9', resolution: 480 })).toEqual({ width: 854, height: 480 });
	for (const aspect of ['16:9', '9:16', '1:1', '4:5'] as const) {
		for (const resolution of [480, 720, 1080] as const) {
			const s = outputSize({ aspect, resolution });
			expect(s.width % 2).toBe(0);
			expect(s.height % 2).toBe(0);
		}
	}
});

test('computeBands separates bass from highs and scores the voice range', async () => {
	const { computeBands, tempoRange } = await import('../src/lib/audio/analysis-core');
	const sr = 22050;
	const mono = new Float32Array(sr * 3);
	// second 0: 80 Hz, second 1: 1 kHz (voice range), second 2: 8 kHz
	[80, 1000, 8000].forEach((hz, part) => {
		for (let i = 0; i < sr; i++) mono[part * sr + i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / sr);
	});
	const { bass, mid, high, vocal } = computeBands(mono, sr, 50);
	const mean = (a: Float32Array, second: number) => a.slice(second * 50 + 10, second * 50 + 40).reduce((s, v) => s + v, 0) / 30;
	expect(mean(bass, 0)).toBeGreaterThan(0.8);
	expect(mean(bass, 2)).toBeLessThan(0.1);
	expect(mean(mid, 1)).toBeGreaterThan(0.8);
	expect(mean(high, 2)).toBeGreaterThan(0.8);
	expect(mean(vocal, 1)).toBeGreaterThan(0.7);
	expect(mean(vocal, 0)).toBeLessThan(0.1);
	expect(mean(vocal, 2)).toBeLessThan(0.1);

	// 40 beats at 120 BPM then 40 at 150 BPM
	const beats: number[] = [];
	let t = 0;
	for (let i = 0; i < 80; i++) beats.push((t += i < 40 ? 0.5 : 0.4));
	expect(tempoRange(beats)).toEqual({ steady: false, low: 120, high: 150 });
	expect(tempoRange(beats.slice(0, 40))).toEqual({ steady: true, low: 120, high: 120 });
	expect(tempoRange(beats.slice(0, 10))).toBeUndefined();
});
