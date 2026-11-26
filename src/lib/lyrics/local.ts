import type { TranscriptionSettings } from '../types';
import { cpuMemoryGb, knownCaps, pickRunnable, probeGpuOnce, sizeLabel, type Runnable } from './local-models';
import { linesFromResponse, type Availability, type TranscribeProgress, type TranscriptionProvider, type TranscriptResult } from './transcribe';
import type { ParakeetProbe, ParakeetProbeResult } from './parakeet.worker';
import type { WhisperMessage, WhisperRequest } from './whisper.worker';

// A speech model running inside the browser (Whisper, or NVIDIA Parakeet for English): nothing is
// uploaded. The weights are downloaded from the Hugging Face hub the first time a model is used and
// kept by the browser.

/** Reads the 16-bit mono PCM WAV written by `encodeSpeechWav` back into samples. */
export function decodeSpeechWav(data: ArrayBuffer): { samples: Float32Array; sampleRate: number } {
	const view = new DataView(data);
	const tag = (at: number) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
	if (data.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('The audio is not a WAV file.');
	let at = 12;
	let sampleRate = 0;
	while (at + 8 <= data.byteLength) {
		const id = tag(at);
		const size = view.getUint32(at + 4, true);
		if (id === 'fmt ') {
			if (view.getUint16(at + 8, true) !== 1 || view.getUint16(at + 10, true) !== 1 || view.getUint16(at + 22, true) !== 16) throw new Error('Expected 16-bit mono PCM audio.');
			sampleRate = view.getUint32(at + 12, true);
		} else if (id === 'data') {
			const count = Math.floor(Math.min(size, data.byteLength - at - 8) / 2);
			const samples = new Float32Array(count);
			for (let i = 0; i < count; i++) samples[i] = view.getInt16(at + 8 + i * 2, true) / 0x8000;
			return { samples, sampleRate };
		}
		at += 8 + size + (size % 2);
	}
	throw new Error('The WAV file has no audio data.');
}


/** Starts the Parakeet runtime in a worker, without downloading the model, and reports how it is set up. */
export function probeParakeetRuntime(): Promise<Extract<ParakeetProbeResult, { type: 'probe' }>> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./parakeet.worker.ts', import.meta.url), { type: 'module' });
		const finish = (settle: () => void) => {
			clearTimeout(timer);
			worker.terminate();
			settle();
		};
		const timer = setTimeout(() => finish(() => reject(new Error('The Parakeet runtime did not start in time.'))), 30000);
		worker.onerror = (event) => finish(() => reject(new Error(event.message || 'The Parakeet runtime could not be loaded.')));
		worker.onmessage = (event: MessageEvent<ParakeetProbeResult>) => {
			const msg = event.data;
			finish(() => (msg.type === 'probe' ? resolve(msg) : reject(new Error(msg.message))));
		};
		worker.postMessage({ probe: true } satisfies ParakeetProbe);
	});
}

/** True when the page is cross-origin isolated, which lets the CPU build use every core. */
const threaded = (): boolean => typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;

export class LocalWhisperTranscriber implements TranscriptionProvider {
	readonly name = 'Speech model in this browser';

	constructor(private settings: TranscriptionSettings) {
		// the answer arrives a moment later; availability() is exact from then on
		if (typeof navigator !== 'undefined') void probeGpuOnce();
	}

	availability(): Availability {
		if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return { available: false, detail: 'This browser cannot run a speech model (no Web Workers or WebAssembly).' };
		const caps = knownCaps();
		if (!caps) return { available: true, detail: 'Checking what this browser can run…' };
		return { available: true, detail: describe(pickRunnable(this.settings.localModel, caps)) };
	}

	async test(): Promise<string> {
		const caps = await probeGpuOnce();
		const run = pickRunnable(this.settings.localModel, caps);
		const base = `${caps.webgpu ? 'WebGPU is available.' : 'No usable WebGPU adapter.'} ${describe(run)}`;
		if (run.model.engine !== 'parakeet') return base;
		// Parakeet has its own runtime: start it (without the model) to see that it loads from this app
		const runtime = await probeParakeetRuntime();
		if (!runtime.sameRuntime || runtime.wasmFrom !== location.origin) throw new Error('The Parakeet runtime did not start from this app. Choose a Whisper model instead.');
		return `${base} Its runtime starts (${runtime.threads} thread${runtime.threads === 1 ? '' : 's'}).`;
	}

	async transcribe(audio: Blob, signal?: AbortSignal, onProgress?: (p: TranscribeProgress) => void): Promise<TranscriptResult> {
		const status = this.availability();
		if (!status.available) throw new Error(status.detail);
		const { samples, sampleRate } = decodeSpeechWav(await audio.arrayBuffer());
		if (sampleRate !== 16000) throw new Error('The speech model needs 16 kHz audio.');
		signal?.throwIfAborted();
		const chosen = pickRunnable(this.settings.localModel, await probeGpuOnce());
		signal?.throwIfAborted();

		const label = chosen.model.label;
		const done = await new Promise<Extract<WhisperMessage, { type: 'done' }>>((resolve, reject) => {
			// each engine has its own worker, so only the runtime that is needed gets loaded
			const worker =
				chosen.model.engine === 'parakeet'
					? new Worker(new URL('./parakeet.worker.ts', import.meta.url), { type: 'module' })
					: new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
			const finish = (settle: () => void) => {
				// terminating also releases the model's memory
				worker.terminate();
				signal?.removeEventListener('abort', onAbort);
				settle();
			};
			const onAbort = () => finish(() => reject(new DOMException('Transcription cancelled.', 'AbortError')));
			signal?.addEventListener('abort', onAbort);
			worker.onerror = (event) => finish(() => reject(new Error(event.message || 'The speech model crashed, most likely out of memory. Try a smaller model.')));
			worker.onmessage = (event: MessageEvent<WhisperMessage>) => {
				const msg = event.data;
				if (msg.type === 'done') return finish(() => resolve(msg));
				if (msg.type === 'error') return finish(() => reject(new Error(msg.message)));
				const text = {
					download: `Getting ${label} (downloaded once, then kept by the browser)…`,
					load: `Starting ${label}${msg.device === 'wasm' ? ' on the CPU' : ''}…`,
					detect: 'Detecting the language…',
					transcribe: msg.device === 'wasm' ? `Transcribing with ${label} on the CPU… this takes a few minutes.` : `Transcribing with ${label}…`
				}[msg.phase];
				onProgress?.({ text, fraction: msg.fraction });
			};
			const request: WhisperRequest = { samples, model: chosen.model.id, language: this.settings.language };
			worker.postMessage(request, [samples.buffer]);
		});

		const result = linesFromResponse({ language: done.language, text: done.text, words: done.words.map((w) => ({ word: w.text, start: w.start, end: w.end })) });
		if (!result.lines.length) throw new Error('The model heard no words. Is there singing in this file?');
		const notes: string[] = [];
		if (chosen.insteadOf) notes.push(`${chosen.insteadOf.label} cannot run in this browser, so ${label} was used.`);
		const hint = this.settings.language.trim().toLowerCase();
		if (!chosen.model.multilingual && hint && hint !== 'en') notes.push(`${label} transcribes English only, so the language hint “${hint}” was ignored.`);
		if (done.detected) notes.push(`Detected language: ${done.language}. If that is wrong, set a language hint in Settings.`);
		if (notes.length) result.note = notes.join(' ');
		return result;
	}
}

/** One sentence saying which model will run, where, and why it is not the chosen one when it is not. */
function describe(run: Runnable): string {
	const where = run.device === 'webgpu' ? 'on the GPU' : threaded() ? 'on the CPU (a few minutes per song)' : 'on the CPU, single-threaded (slow: expect several minutes per song)';
	const swap = run.insteadOf ? `${run.insteadOf.label} needs ${run.insteadOf.webgpu.needsF16 ? 'WebGPU with half-float shaders' : 'WebGPU'}, which this browser does not offer, so ` : '';
	const memory = run.device === 'wasm' ? ` It needs about ${cpuMemoryGb(run.model)} GB of free memory while it runs${cpuMemoryGb(run.model) >= 2 ? '; close other apps first, or choose Whisper Base' : ''}.` : '';
	const text = `${swap}${run.model.label} runs in this browser ${where}. First use downloads about ${sizeLabel(run.build.megabytes)}.${memory}`;
	return text.charAt(0).toUpperCase() + text.slice(1);
}
