// Decoding and playback of the song through the Web Audio API.

let context: AudioContext | null = null;

export function audioContext(): AudioContext {
	context ??= new AudioContext({ latencyHint: 'interactive' });
	return context;
}

export const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.weba'];

export const isAudioFile = (file: File): boolean =>
	file.type.startsWith('audio/') || AUDIO_EXTENSIONS.some((e) => file.name.toLowerCase().endsWith(e));

export interface DecodeResult {
	buffer: AudioBuffer;
	/** 'native' = the browser's own decoder, 'ffmpeg' = decoded through FFmpeg (WebAssembly). */
	via: 'native' | 'ffmpeg';
}

/**
 * Decodes a song. Browsers differ in which formats they decode (FLAC in particular), so when the
 * native decoder rejects the file it is converted to WAV with FFmpeg and decoded again.
 */
export async function decodeAudio(blob: Blob, onFallback?: () => void): Promise<DecodeResult> {
	const ctx = audioContext();
	const bytes = await blob.arrayBuffer();
	try {
		return { buffer: await ctx.decodeAudioData(bytes.slice(0)), via: 'native' };
	} catch {
		onFallback?.();
		const { transcodeToWav } = await import('../media/ffmpeg');
		let wav: ArrayBuffer;
		try {
			wav = await transcodeToWav(blob);
		} catch (err) {
			throw new Error(`This audio file could not be decoded by the browser or by FFmpeg. ${err instanceof Error ? err.message : ''}`.trim());
		}
		return { buffer: await ctx.decodeAudioData(wav), via: 'ffmpeg' };
	}
}

/** 16 kHz mono 16-bit WAV: small enough to upload to a speech-to-text endpoint, whatever the source format. */
export async function encodeSpeechWav(buffer: AudioBuffer, sampleRate = 16000): Promise<Blob> {
	const frames = Math.ceil(buffer.duration * sampleRate);
	const offline = new OfflineAudioContext(1, frames, sampleRate);
	const source = offline.createBufferSource();
	source.buffer = buffer;
	source.connect(offline.destination);
	source.start();
	const rendered = (await offline.startRendering()).getChannelData(0);
	const view = new DataView(new ArrayBuffer(44 + rendered.length * 2));
	const ascii = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
	ascii(0, 'RIFF');
	view.setUint32(4, 36 + rendered.length * 2, true);
	ascii(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	ascii(36, 'data');
	view.setUint32(40, rendered.length * 2, true);
	for (let i = 0; i < rendered.length; i++) {
		const s = Math.max(-1, Math.min(1, rendered[i]));
		view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	}
	return new Blob([view.buffer], { type: 'audio/wav' });
}

/**
 * Sample-accurate transport built on AudioBufferSourceNode. The audio clock is the single source
 * of truth for the playhead; the preview reads `time` every frame.
 */
export class Transport {
	private buffer: AudioBuffer | null = null;
	private node: AudioBufferSourceNode | null = null;
	private gain: GainNode | null = null;
	private startedAt = 0;
	private offset = 0;
	private volumeValue = 1;
	onended: (() => void) | null = null;

	get playing(): boolean {
		return this.node !== null;
	}

	get duration(): number {
		return this.buffer?.duration ?? 0;
	}

	get time(): number {
		if (!this.node) return this.offset;
		return Math.min(this.duration, this.offset + (audioContext().currentTime - this.startedAt));
	}

	set volume(v: number) {
		this.volumeValue = v;
		if (this.gain) this.gain.gain.value = v;
	}

	load(buffer: AudioBuffer | null): void {
		this.pause();
		this.buffer = buffer;
		this.offset = 0;
	}

	async play(): Promise<void> {
		if (!this.buffer || this.node) return;
		const ctx = audioContext();
		if (ctx.state === 'suspended') await ctx.resume();
		if (this.offset >= this.duration - 0.05) this.offset = 0;
		this.gain ??= ctx.createGain();
		this.gain.gain.value = this.volumeValue;
		this.gain.connect(ctx.destination);
		const node = ctx.createBufferSource();
		node.buffer = this.buffer;
		node.connect(this.gain);
		node.onended = () => {
			if (this.node !== node) return;
			this.offset = this.duration;
			this.node = null;
			this.onended?.();
		};
		this.startedAt = ctx.currentTime;
		node.start(0, this.offset);
		this.node = node;
	}

	pause(): void {
		if (!this.node) return;
		const at = this.time;
		const node = this.node;
		this.node = null;
		node.onended = null;
		try {
			node.stop();
		} catch {
			/* already stopped */
		}
		node.disconnect();
		this.offset = at;
	}

	async seek(t: number): Promise<void> {
		const wasPlaying = this.playing;
		this.pause();
		this.offset = Math.max(0, Math.min(this.duration, t));
		if (wasPlaying) await this.play();
	}
}
