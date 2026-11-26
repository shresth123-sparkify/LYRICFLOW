/// <reference lib="webworker" />
// Audio analysis worker: waveform peaks, loudness envelope and beat detection run here so that
// importing a long song never freezes the editor.
import { analyse } from './analysis-core';
import type { AudioAnalysis } from '../types';

export interface AnalysisRequest {
	id: number;
	mono: Float32Array;
	sampleRate: number;
}

export type AnalysisResponse = { id: number; ok: true; result: AudioAnalysis } | { id: number; ok: false; error: string };

self.onmessage = (event: MessageEvent<AnalysisRequest>) => {
	const { id, mono, sampleRate } = event.data;
	let response: AnalysisResponse;
	const transfer: Transferable[] = [];
	try {
		const result = analyse(mono, sampleRate);
		transfer.push(result.peaks.buffer, result.energy.buffer, result.beats.buffer);
		if (result.bands) transfer.push(result.bands.bass.buffer, result.bands.mid.buffer, result.bands.high.buffer);
		if (result.vocal) transfer.push(result.vocal.buffer);
		response = { id, ok: true, result };
	} catch (err) {
		response = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
	}
	self.postMessage(response, transfer);
};
