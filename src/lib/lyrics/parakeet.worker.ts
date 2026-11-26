/// <reference lib="webworker" />
import { fromHub } from 'parakeet.js';
// parakeet.js starts its own copy of the ONNX runtime (1.24.1) and would fetch the runtime's
// WebAssembly file from a CDN. `initOrt` is the function it calls for that: calling it first
// returns the same runtime object, so the file can be pointed at the copy served by this app.
// @ts-expect-error the package ships no types for this internal module
import { initOrt } from '../../../node_modules/parakeet.js/src/backend.js';
import ortWasm from '../../../node_modules/parakeet.js/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import { chooseBuild, findLocalModel, probeGpu } from './local-models';
import type { WhisperMessage, WhisperRequest, WhisperWord } from './whisper.worker';

// Runs one NVIDIA Parakeet TDT transcription (English only) and is then thrown away by its owner
// (see local.ts), which also frees the model's memory. The weights are downloaded from the Hugging
// Face hub once and kept by parakeet.js in IndexedDB. The message protocol is the Whisper worker's.

const RATE = 16000;
/** Seconds per pass: bounds the memory one encoder run needs, whatever the song's length. */
const WINDOW_S = 60;

const post = (msg: WhisperMessage) => (self as DedicatedWorkerGlobalScope).postMessage(msg);

interface OrtEnv {
	env: { wasm: { wasmPaths?: unknown; numThreads?: number } };
}

/** Half the cores, four at most; one without cross-origin isolation (no SharedArrayBuffer). */
const threads = (): number => (self.crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1);

/** Starts the runtime parakeet.js will use, with its WebAssembly file served by this app. */
async function prepareRuntime(backend: 'webgpu' | 'wasm'): Promise<OrtEnv> {
	const ort = (await (initOrt as (o: { backend: string; numThreads: number }) => Promise<OrtEnv>)({ backend, numThreads: threads() })) as OrtEnv;
	ort.env.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.href).href };
	return ort;
}

export interface ParakeetProbe {
	probe: true;
}

export type ParakeetProbeResult = { type: 'probe'; sameRuntime: boolean; wasmFrom: string; threads: number } | { type: 'error'; message: string };

/**
 * Checks the wiring without downloading the model: the runtime prepared here must be the one
 * parakeet.js uses, and its WebAssembly file must come from this app, not a CDN.
 */
async function probe(): Promise<ParakeetProbeResult> {
	const ort = await prepareRuntime('wasm');
	const paths = ort.env.wasm.wasmPaths as { wasm: string };
	// parakeet.js publishes the runtime it initialised as `globalThis.ort`
	return { type: 'probe', sameRuntime: (globalThis as { ort?: unknown }).ort === ort, wasmFrom: new URL(paths.wasm).origin, threads: ort.env.wasm.numThreads ?? 1 };
}

async function run(req: WhisperRequest): Promise<void> {
	const model = findLocalModel(req.model);
	const choice = chooseBuild(model, await probeGpu());
	if (!choice.ok) throw new Error(choice.reason);
	const { device, build } = choice;

	await prepareRuntime(device);
	post({ type: 'status', phase: 'download', fraction: 0, device });
	const files = new Map<string, number>();
	const asr = await fromHub(model.repo, {
		backend: device === 'webgpu' ? 'webgpu-hybrid' : 'wasm',
		encoderQuant: build.dtype.encoder as 'int8' | 'fp16' | 'fp32',
		decoderQuant: build.dtype.decoder as 'int8' | 'fp16' | 'fp32',
		preprocessorBackend: 'js',
		cpuThreads: threads(),
		progress: ({ loaded, file }: { loaded: number; file: string }) => {
			files.set(file, loaded);
			let sum = 0;
			for (const n of files.values()) sum += n;
			post({ type: 'status', phase: 'download', fraction: Math.min(1, sum / (build.megabytes * 1e6)), device });
		}
	} as Parameters<typeof fromHub>[1]);
	post({ type: 'status', phase: 'transcribe', fraction: 0, device });

	// the long-audio helper transcribes window after window through `transcribe`; counting how far
	// each window reaches gives real progress
	const seconds = req.samples.length / RATE;
	const inner = asr.transcribe.bind(asr);
	asr.transcribe = async (audio, sampleRate, opts) => {
		const out = await inner(audio, sampleRate, opts);
		const reached = (opts?.timeOffset ?? 0) + (audio ? audio.length / (sampleRate || RATE) : 0);
		post({ type: 'status', phase: 'transcribe', fraction: Math.min(0.99, reached / Math.max(1, seconds)), device });
		return out;
	};
	const out = await asr.transcribeLongAudio(req.samples, RATE, { returnTimestamps: 'word', chunkLengthS: WINDOW_S, enableProfiling: false });

	const words: WhisperWord[] = [];
	for (const w of out.words ?? []) {
		const text = (w.text ?? '').trim();
		if (!text || !Number.isFinite(w.start_time)) continue;
		words.push({ text, start: w.start_time, end: w.end_time > w.start_time ? w.end_time : w.start_time + 0.3 });
	}
	post({ type: 'done', words, text: out.text ?? '', language: 'en', detected: false, device });
}

self.onmessage = (event: MessageEvent<WhisperRequest | ParakeetProbe>) => {
	const fail = (err: unknown) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
	if ('probe' in event.data) return void probe().then((result) => (self as DedicatedWorkerGlobalScope).postMessage(result), fail);
	run(event.data).catch(fail);
};
