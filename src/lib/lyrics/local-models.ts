import type { LocalModelId } from '../types';

// Speech models that run inside the browser (ONNX builds from the Hugging Face hub).
//
// The three Whisper models are executed by transformers.js. They are multilingual and are the
// "_timestamped" exports, which carry the cross-attention outputs needed for per-word timing.
// NVIDIA Parakeet TDT 0.6B v2 is executed by parakeet.js (transformers.js has no transducer
// decoder). It is English only and gives word timing directly.
//
// Sizes are the files actually downloaded for that build (encoder + decoder), in megabytes.

export interface ModelBuild {
	/** Precision per ONNX file: transformers.js `dtype` names for Whisper, `encoder` / `decoder` quantisation for Parakeet. */
	dtype: Record<string, string>;
	megabytes: number;
}

export interface LocalModel {
	id: LocalModelId;
	label: string;
	/** Which runtime executes it (and so which worker). */
	engine: 'whisper' | 'parakeet';
	/** False = English only; the language hint is ignored. */
	multilingual: boolean;
	repo: string;
	/** One line for the model picker. */
	summary: string;
	webgpu: ModelBuild & { needsF16: boolean };
	/** null = too heavy to run on the CPU. */
	wasm: ModelBuild | null;
}

export const LOCAL_MODELS: LocalModel[] = [
	{
		id: 'turbo',
		label: 'Whisper Large v3 Turbo',
		engine: 'whisper',
		multilingual: true,
		repo: 'onnx-community/whisper-large-v3-turbo_timestamped',
		summary: 'Most accurate on singing over music. Needs WebGPU.',
		webgpu: { dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' }, megabytes: 1610, needsF16: true },
		wasm: null
	},
	{
		id: 'parakeet',
		label: 'NVIDIA Parakeet TDT 0.6B v2',
		engine: 'parakeet',
		multilingual: false,
		repo: 'ysdede/parakeet-tdt-0.6b-v2-onnx',
		summary: 'English only. A speech model with precise word timing and punctuation; not trained on singing.',
		webgpu: { dtype: { encoder: 'fp16', decoder: 'int8' }, megabytes: 1250, needsF16: true },
		wasm: { dtype: { encoder: 'int8', decoder: 'int8' }, megabytes: 665 }
	},
	{
		id: 'small',
		label: 'Whisper Small',
		engine: 'whisper',
		multilingual: true,
		repo: 'onnx-community/whisper-small_timestamped',
		summary: 'Good on clear vocals, much smaller download.',
		webgpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, megabytes: 590, needsF16: false },
		wasm: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, megabytes: 250 }
	},
	{
		id: 'base',
		label: 'Whisper Base',
		engine: 'whisper',
		multilingual: true,
		repo: 'onnx-community/whisper-base_timestamped',
		summary: 'Fast and light; expect more wrong words.',
		webgpu: { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, megabytes: 210, needsF16: false },
		wasm: { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, megabytes: 80 }
	}
];

export const DEFAULT_LOCAL_MODEL: LocalModelId = 'turbo';

export const findLocalModel = (id: string): LocalModel => LOCAL_MODELS.find((m) => m.id === id) ?? LOCAL_MODELS[0];

export interface GpuCaps {
	webgpu: boolean;
	/** The adapter supports half-float shaders (`shader-f16`). */
	f16: boolean;
}

/** Asks the browser for a WebGPU adapter. Works on the page and in a worker. */
export async function probeGpu(): Promise<GpuCaps> {
	try {
		const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
		const adapter = await gpu?.requestAdapter();
		return adapter ? { webgpu: true, f16: adapter.features.has('shader-f16') } : { webgpu: false, f16: false };
	} catch {
		return { webgpu: false, f16: false };
	}
}

export type BuildChoice = { ok: true; device: 'webgpu' | 'wasm'; build: ModelBuild } | { ok: false; reason: string };

/** Picks the build of a model this browser can run, or says why it cannot. */
export function chooseBuild(model: LocalModel, caps: GpuCaps): BuildChoice {
	if (caps.webgpu && (caps.f16 || !model.webgpu.needsF16)) return { ok: true, device: 'webgpu', build: model.webgpu };
	if (model.wasm) return { ok: true, device: 'wasm', build: model.wasm };
	const missing = caps.webgpu ? 'a graphics adapter with half-float shader support' : 'WebGPU';
	return { ok: false, reason: `${model.label} needs ${missing}, which this browser does not offer. Choose Whisper Small or Base instead.` };
}

/** Rough working memory of a model's CPU build, in gigabytes, for the warning shown before it runs. */
export const cpuMemoryGb = (model: LocalModel): number => (model.id === 'base' ? 0.6 : model.id === 'small' ? 2 : model.id === 'parakeet' ? 3 : 4);

export const sizeLabel = (megabytes: number): string => (megabytes >= 1000 ? `${(megabytes / 1000).toFixed(1)} GB` : `${megabytes} MB`);

let cachedCaps: GpuCaps | null = null;
let capsProbe: Promise<GpuCaps> | null = null;

/** The WebGPU probe, run once per page. `knownCaps()` returns its result once it has finished. */
export function probeGpuOnce(): Promise<GpuCaps> {
	capsProbe ??= probeGpu().then((caps) => (cachedCaps = caps));
	return capsProbe;
}

export const knownCaps = (): GpuCaps | null => cachedCaps;

export interface Runnable {
	model: LocalModel;
	device: 'webgpu' | 'wasm';
	build: ModelBuild;
	/** The model the user picked, when a different one has to be used instead. */
	insteadOf: LocalModel | null;
}

/**
 * The model that will really run: the preferred one when this browser can run it, otherwise the
 * lightest one (Whisper Base), which runs on any browser with WebAssembly.
 */
export function pickRunnable(preferredId: string, caps: GpuCaps): Runnable {
	const preferred = findLocalModel(preferredId);
	// On the CPU a model is held in ordinary memory: Whisper Small needs about 2 GB while it runs, which
	// can exhaust an 8 GB computer. So the automatic fallback is the lightest model, never a heavier one;
	// a bigger CPU model only runs when the user picked it themselves.
	const lightestFirst = [...LOCAL_MODELS].reverse().filter((m) => m !== preferred);
	for (const model of [preferred, ...lightestFirst]) {
		const choice = chooseBuild(model, caps);
		if (choice.ok) return { model, device: choice.device, build: choice.build, insteadOf: model === preferred ? null : preferred };
	}
	// unreachable while a model has a CPU build; keeps the type total
	const base = LOCAL_MODELS[LOCAL_MODELS.length - 1];
	return { model: base, device: 'wasm', build: base.wasm ?? base.webgpu, insteadOf: preferred };
}
