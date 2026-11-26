import type { AudioAnalysis } from '../types';
import type { AnalysisRequest, AnalysisResponse } from './analysis.worker';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: AudioAnalysis) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = (event: MessageEvent<AnalysisResponse>) => {
		const msg = event.data;
		const entry = pending.get(msg.id);
		if (!entry) return;
		pending.delete(msg.id);
		if (msg.ok) entry.resolve(msg.result);
		else entry.reject(new Error(msg.error));
	};
	worker.onerror = (event) => {
		const err = new Error(event.message || 'The audio analysis worker crashed.');
		for (const entry of pending.values()) entry.reject(err);
		pending.clear();
		worker?.terminate();
		worker = null;
	};
	return worker;
}

/** Averages all channels into one. The result is a fresh array that can be transferred. */
export function mixToMono(buffer: AudioBuffer): Float32Array {
	const mono = new Float32Array(buffer.length);
	for (let c = 0; c < buffer.numberOfChannels; c++) {
		const data = buffer.getChannelData(c);
		for (let i = 0; i < data.length; i++) mono[i] += data[i];
	}
	if (buffer.numberOfChannels > 1) for (let i = 0; i < mono.length; i++) mono[i] /= buffer.numberOfChannels;
	return mono;
}

/** Analyses a decoded song off the main thread. */
export function analyseAudio(buffer: AudioBuffer): Promise<AudioAnalysis> {
	return new Promise((resolve, reject) => {
		const id = ++seq;
		pending.set(id, { resolve, reject });
		const mono = mixToMono(buffer);
		const msg: AnalysisRequest = { id, mono, sampleRate: buffer.sampleRate };
		getWorker().postMessage(msg, [mono.buffer]);
	});
}
