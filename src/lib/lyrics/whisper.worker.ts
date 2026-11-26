/// <reference lib="webworker" />
import { BaseStreamer, Tensor, env, pipeline } from '@huggingface/transformers';
// The ONNX runtime is served from this app instead of a CDN; only the model weights come from the hub.
import ortMjs from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasm from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import { chooseBuild, findLocalModel, probeGpu } from './local-models';

// Runs one Whisper transcription and is then thrown away by its owner (see local.ts), which also
// frees the model's memory. Downloaded weights stay in the browser's Cache Storage.

export interface WhisperRequest {
	/** 16 kHz mono samples. */
	samples: Float32Array;
	model: string;
	/** ISO-639-1 code, empty = detect. */
	language: string;
}

export interface WhisperWord {
	text: string;
	start: number;
	end: number;
}

export type WhisperMessage =
	| { type: 'status'; phase: 'download' | 'load' | 'detect' | 'transcribe'; fraction: number | null; device?: 'webgpu' | 'wasm' }
	| { type: 'done'; words: WhisperWord[]; text: string; language: string; detected: boolean; device: 'webgpu' | 'wasm' }
	| { type: 'error'; message: string };

const RATE = 16000;
const CHUNK_S = 30;
const STRIDE_S = 5;

const post = (msg: WhisperMessage) => (self as DedicatedWorkerGlobalScope).postMessage(msg);


// The slice of the transformers.js pipeline object this file uses.
interface Asr {
	(audio: Float32Array, options: Record<string, unknown>): Promise<{ text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }>;
	processor: (audio: Float32Array) => Promise<{ input_features: Tensor }>;
	model: {
		(inputs: Record<string, Tensor>): Promise<{ logits: Tensor }>;
		generation_config: { lang_to_id?: Record<string, number>; decoder_start_token_id?: number };
	};
}

/**
 * Whisper's own language identification: one decoder step after <|startoftranscript|>, read at
 * three places in the song (an intro is often instrumental) and summed.
 */
async function detectLanguage(asr: Asr, samples: Float32Array): Promise<string | null> {
	const config = asr.model.generation_config;
	const langs = Object.entries(config.lang_to_id ?? {});
	const sot = config.decoder_start_token_id;
	if (!langs.length || sot == null) return null;
	const window = CHUNK_S * RATE;
	const score = new Map<string, number>();
	const spots = samples.length <= window ? [0] : [0.2, 0.5, 0.8].map((f) => Math.floor(Math.min(samples.length - window, samples.length * f)));
	for (const at of spots) {
		const { input_features } = await asr.processor(samples.subarray(at, at + window));
		const { logits } = await asr.model({ input_features, decoder_input_ids: new Tensor('int64', BigInt64Array.from([BigInt(sot)]), [1, 1]) });
		const data = logits.data as ArrayLike<number>;
		const vocab = logits.dims[logits.dims.length - 1];
		const base = data.length - vocab;
		let max = -Infinity;
		for (const [, id] of langs) max = Math.max(max, Number(data[base + id]));
		let sum = 0;
		for (const [, id] of langs) sum += Math.exp(Number(data[base + id]) - max);
		for (const [token, id] of langs) score.set(token, (score.get(token) ?? 0) + Math.exp(Number(data[base + id]) - max) / sum);
	}
	const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
	return best ? best[0].replace(/[<|>]/g, '') : null;
}

/** Counts finished chunks; generation calls `end()` once per decoded window. */
class ChunkCounter extends BaseStreamer {
	done = 0;
	constructor(private total: number) {
		super();
	}
	put(): void {}
	end(): void {
		this.done++;
		post({ type: 'status', phase: 'transcribe', fraction: Math.min(0.99, this.done / this.total) });
	}
}

async function run(req: WhisperRequest): Promise<void> {
	const model = findLocalModel(req.model);
	const choice = chooseBuild(model, await probeGpu());
	if (!choice.ok) throw new Error(choice.reason);
	const { device, build } = choice;

	env.allowLocalModels = false;
	const wasm = env.backends.onnx.wasm;
	if (wasm) {
		wasm.wasmPaths = { mjs: new URL(ortMjs, self.location.href).href, wasm: new URL(ortWasm, self.location.href).href };
		// threads need a cross-origin isolated page (SharedArrayBuffer). Half the cores, four at most: every
		// thread adds memory, and the computer has to stay usable while a song is transcribed
		wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1;
	}

	post({ type: 'status', phase: 'download', fraction: 0, device });
	const files = new Map<string, { loaded: number; total: number }>();
	const asr = (await (pipeline as unknown as (task: string, repo: string, options: Record<string, unknown>) => Promise<unknown>)('automatic-speech-recognition', model.repo, {
		device,
		dtype: build.dtype,
		progress_callback: (info: { status: string; file?: string; loaded?: number; total?: number }) => {
			if (info.status !== 'progress' || !info.file || !info.total) return;
			files.set(info.file, { loaded: info.loaded ?? 0, total: info.total });
			let loaded = 0;
			for (const f of files.values()) loaded += f.loaded;
			// the catalogue size is the denominator: file totals only become known one file at a time
			post({ type: 'status', phase: 'download', fraction: Math.min(1, loaded / (build.megabytes * 1e6)), device });
		}
	})) as Asr;
	post({ type: 'status', phase: 'load', fraction: null, device });

	let language = req.language.trim().toLowerCase();
	let detected = false;
	if (!language) {
		post({ type: 'status', phase: 'detect', fraction: null, device });
		language = (await detectLanguage(asr, req.samples).catch(() => null)) ?? 'en';
		detected = true;
	}

	const jump = CHUNK_S - 2 * STRIDE_S;
	const chunks = Math.max(1, Math.ceil((req.samples.length / RATE - 2 * STRIDE_S) / jump));
	post({ type: 'status', phase: 'transcribe', fraction: 0, device });
	const out = await asr(req.samples, {
		language,
		task: 'transcribe',
		return_timestamps: 'word',
		chunk_length_s: CHUNK_S,
		stride_length_s: STRIDE_S,
		streamer: new ChunkCounter(chunks)
	});

	const words: WhisperWord[] = [];
	for (const chunk of out.chunks ?? []) {
		const text = chunk.text.trim();
		const start = chunk.timestamp?.[0];
		if (!text || typeof start !== 'number' || !Number.isFinite(start)) continue;
		const end = chunk.timestamp[1];
		words.push({ text, start, end: typeof end === 'number' && end > start ? end : start + 0.3 });
	}
	post({ type: 'done', words, text: out.text ?? '', language, detected, device });
}

self.onmessage = (event: MessageEvent<WhisperRequest>) => {
	run(event.data).catch((err: unknown) => {
		const message = err instanceof Error ? err.message : String(err);
		post({ type: 'error', message });
	});
};
