import {
	AudioBufferSource,
	BufferTarget,
	CanvasSource,
	canEncodeAudio,
	canEncodeVideo,
	Mp4OutputFormat,
	Output,
	QUALITY_HIGH,
	QUALITY_MEDIUM,
	QUALITY_VERY_HIGH,
	WebMOutputFormat,
	type AudioCodec,
	type Quality,
	type VideoCodec
} from 'mediabunny';
import { Compositor, type Composition } from '../engine/compositor';
import { ensureFont } from '../engine/fonts';
import { videoTime } from '../engine/presets';
import type { ContainerFormat, QualityLevel } from '../types';

// Rendering/export. Frames are drawn by the same Compositor as the preview, one per output frame
// (not in real time), encoded with the browser's WebCodecs encoders and muxed by mediabunny.

export interface CodecPlan {
	format: ContainerFormat;
	video: VideoCodec | null;
	audio: AudioCodec | null;
}

export interface ExportSupport {
	/** False when the browser has no WebCodecs encoders at all. */
	webcodecs: boolean;
	mp4: CodecPlan;
	webm: CodecPlan;
}

const CANDIDATES: Record<ContainerFormat, { video: VideoCodec[]; audio: AudioCodec[] }> = {
	// MP4 is only worth producing with the codecs every player understands
	mp4: { video: ['avc'], audio: ['aac'] },
	webm: { video: ['vp9', 'vp8', 'av1'], audio: ['opus', 'vorbis'] }
};

const QUALITY: Record<QualityLevel, Quality> = { medium: QUALITY_MEDIUM, high: QUALITY_HIGH, 'very-high': QUALITY_VERY_HIGH };

async function firstSupported<T>(codecs: T[], check: (codec: T) => Promise<boolean>): Promise<T | null> {
	for (const codec of codecs) {
		try {
			if (await check(codec)) return codec;
		} catch {
			/* treat as unsupported */
		}
	}
	return null;
}

/** Asks the browser which encoders it really has for this frame size. */
export async function detectSupport(width: number, height: number): Promise<ExportSupport> {
	const webcodecs = typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';
	const plan = async (format: ContainerFormat): Promise<CodecPlan> => ({
		format,
		video: webcodecs ? await firstSupported(CANDIDATES[format].video, (c) => canEncodeVideo(c, { width, height })) : null,
		audio: webcodecs ? await firstSupported(CANDIDATES[format].audio, (c) => canEncodeAudio(c)) : null
	});
	return { webcodecs, mp4: await plan('mp4'), webm: await plan('webm') };
}

export const planUsable = (plan: CodecPlan): boolean => plan.video !== null && plan.audio !== null;

export interface ExportProgress {
	stage: 'preparing' | 'rendering' | 'finalizing';
	frame: number;
	totalFrames: number;
	/** Frames rendered per second of wall-clock time. */
	speed: number;
}

export interface ExportJob {
	composition: Composition;
	audio: AudioBuffer;
	/** Blob of the background, or null for the built-in backdrop. */
	background: { kind: 'image' | 'video'; blob: Blob } | null;
	width: number;
	height: number;
	fps: number;
	plan: CodecPlan;
	quality: QualityLevel;
	onProgress: (p: ExportProgress) => void;
	signal: AbortSignal;
}

export interface ExportResult {
	blob: Blob;
	mimeType: string;
	extension: string;
	seconds: number;
}

export class ExportCancelled extends Error {
	constructor() {
		super('Export cancelled.');
	}
}

/** Yields to the event loop without the 4 ms+ clamp (and background-tab throttling) of setTimeout. */
const breathe = (): Promise<void> =>
	new Promise((resolve) => {
		const channel = new MessageChannel();
		channel.port1.onmessage = () => resolve();
		channel.port2.postMessage(0);
	});

function loadVideo(url: string): Promise<HTMLVideoElement> {
	return new Promise((resolve, reject) => {
		const video = document.createElement('video');
		video.muted = true;
		video.playsInline = true;
		video.preload = 'auto';
		video.onloadeddata = () => resolve(video);
		video.onerror = () => reject(new Error('The background video could not be decoded for export.'));
		video.src = url;
	});
}

/** Seeks a video and waits until the new frame is ready to draw. */
function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
	if (Math.abs(video.currentTime - time) < 1e-4 && video.readyState >= 2) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			video.removeEventListener('seeked', done);
			resolve();
		};
		// never hang the export on a frame the decoder refuses to produce
		const timer = setTimeout(done, 3000);
		video.addEventListener('seeked', done);
		video.currentTime = time;
	});
}

export async function exportVideo(job: ExportJob): Promise<ExportResult> {
	const { composition, plan, width, height, fps, signal } = job;
	if (!plan.video || !plan.audio) throw new Error(`This browser cannot encode ${plan.format.toUpperCase()} video.`);
	const started = performance.now();
	const totalFrames = Math.max(1, Math.ceil(composition.duration * fps));
	const report = (stage: ExportProgress['stage'], frame: number) =>
		job.onProgress({ stage, frame, totalFrames, speed: frame / Math.max(0.001, (performance.now() - started) / 1000) });
	const checkCancelled = () => {
		if (signal.aborted) throw new ExportCancelled();
	};

	report('preparing', 0);
	await ensureFont(composition.style.fontFamily, composition.style.fontWeight);
	for (const clip of composition.clips ?? []) await ensureFont(clip.style.fontFamily, clip.style.fontWeight);

	const canvas = document.createElement('canvas');
	const compositor = new Compositor(canvas);
	compositor.setSize(width, height);
	compositor.setComposition(composition);

	let url: string | null = null;
	let video: HTMLVideoElement | null = null;
	let bitmap: ImageBitmap | null = null;
	const output = new Output({
		format: plan.format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
		target: new BufferTarget()
	});

	try {
		if (job.background?.kind === 'image') {
			bitmap = await createImageBitmap(job.background.blob);
			compositor.setBackground({ kind: 'image', source: bitmap, width: bitmap.width, height: bitmap.height });
		} else if (job.background?.kind === 'video') {
			url = URL.createObjectURL(job.background.blob);
			video = await loadVideo(url);
			compositor.setBackground({ kind: 'video', source: video });
		}
		checkCancelled();

		const quality = QUALITY[job.quality];
		const videoSource = new CanvasSource(canvas, { codec: plan.video, quality, keyFrameInterval: 2 });
		const audioSource = new AudioBufferSource({ codec: plan.audio, quality });
		output.addVideoTrack(videoSource, { frameRate: fps });
		output.addAudioTrack(audioSource);
		output.setMetadataTags({ title: composition.title || undefined, artist: composition.artist || undefined });
		await output.start();

		// the muxer interleaves; handing the whole song over first keeps the frame loop simple
		await audioSource.add(job.audio);

		const loop = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
		for (let frame = 0; frame < totalFrames; frame++) {
			checkCancelled();
			const t = frame / fps;
			if (video && loop) await seekVideo(video, Math.min(loop - 0.05, videoTime(t, composition.style, loop)));
			compositor.render(t);
			await videoSource.add(t, 1 / fps);
			if (frame % 6 === 0) {
				report('rendering', frame);
				await breathe();
			}
		}

		report('finalizing', totalFrames);
		await output.finalize();
		const buffer = output.target.buffer;
		if (!buffer) throw new Error('The encoder produced no data.');
		const mimeType = plan.format === 'mp4' ? 'video/mp4' : 'video/webm';
		return { blob: new Blob([buffer], { type: mimeType }), mimeType, extension: plan.format, seconds: (performance.now() - started) / 1000 };
	} catch (err) {
		if (output.state === 'started' || output.state === 'pending') await output.cancel().catch(() => undefined);
		throw err;
	} finally {
		compositor.dispose();
		bitmap?.close();
		if (video) {
			video.removeAttribute('src');
			video.load();
		}
		if (url) URL.revokeObjectURL(url);
	}
}
