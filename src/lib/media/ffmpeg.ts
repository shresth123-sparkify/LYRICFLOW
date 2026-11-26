import type { FFmpeg } from '@ffmpeg/ffmpeg';

// FFmpeg compiled to WebAssembly (single-threaded core, ~32 MB). It is loaded on demand and used
// where the browser's native codecs fall short:
//   - decoding audio formats the browser cannot decode itself
//   - converting a rendered WebM to MP4 (H.264 + AAC) when the browser has no H.264/AAC encoder
// Frame rendering itself goes through WebCodecs (see export/exporter.ts): pushing thousands of raw
// frames through a single-threaded WASM encoder is not practical for a full song.

let loading: Promise<FFmpeg> | null = null;
let busy = false;

export function loadFFmpeg(): Promise<FFmpeg> {
	loading ??= (async () => {
		const [{ FFmpeg }, core, wasm] = await Promise.all([
			import('@ffmpeg/ffmpeg'),
			import('@ffmpeg/core?url'),
			import('@ffmpeg/core/wasm?url')
		]);
		const ffmpeg = new FFmpeg();
		await ffmpeg.load({ coreURL: core.default, wasmURL: wasm.default });
		return ffmpeg;
	})();
	loading.catch(() => (loading = null));
	return loading;
}

/** Runs one job at a time: the FFmpeg instance has a single virtual file system and command slot. */
async function withFFmpeg<T>(job: (ffmpeg: FFmpeg) => Promise<T>): Promise<T> {
	if (busy) throw new Error('FFmpeg is busy with another job.');
	busy = true;
	try {
		return await job(await loadFFmpeg());
	} finally {
		busy = false;
	}
}

async function cleanup(ffmpeg: FFmpeg, ...files: string[]): Promise<void> {
	for (const f of files) await ffmpeg.deleteFile(f).catch(() => undefined);
}

const toArrayBuffer = (data: Uint8Array | string): ArrayBuffer => {
	if (typeof data === 'string') throw new Error('FFmpeg returned text instead of a file.');
	return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
};

/** Converts any audio FFmpeg understands into 16-bit PCM WAV. */
export function transcodeToWav(input: Blob): Promise<ArrayBuffer> {
	return withFFmpeg(async (ffmpeg) => {
		await ffmpeg.writeFile('in.bin', new Uint8Array(await input.arrayBuffer()));
		try {
			const code = await ffmpeg.exec(['-i', 'in.bin', '-vn', '-acodec', 'pcm_s16le', '-f', 'wav', 'out.wav']);
			if (code !== 0) throw new Error('FFmpeg could not read this file.');
			return toArrayBuffer(await ffmpeg.readFile('out.wav'));
		} finally {
			await cleanup(ffmpeg, 'in.bin', 'out.wav');
		}
	});
}

/** Re-encodes a rendered WebM as MP4 (H.264 + AAC). Slow: the encoder runs single-threaded in WASM. */
export function webmToMp4(input: Blob, onProgress?: (fraction: number) => void): Promise<Blob> {
	return withFFmpeg(async (ffmpeg) => {
		const progress = ({ progress: p }: { progress: number }) => onProgress?.(Math.max(0, Math.min(1, p)));
		ffmpeg.on('progress', progress);
		await ffmpeg.writeFile('in.webm', new Uint8Array(await input.arrayBuffer()));
		try {
			const code = await ffmpeg.exec([
				'-i', 'in.webm',
				'-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p',
				'-c:a', 'aac', '-b:a', '192k',
				'-movflags', '+faststart',
				'out.mp4'
			]);
			if (code !== 0) throw new Error('FFmpeg could not convert the video.');
			return new Blob([toArrayBuffer(await ffmpeg.readFile('out.mp4'))], { type: 'video/mp4' });
		} finally {
			ffmpeg.off('progress', progress);
			await cleanup(ffmpeg, 'in.webm', 'out.mp4');
		}
	});
}
