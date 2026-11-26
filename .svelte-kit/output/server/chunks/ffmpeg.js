// src/lib/media/ffmpeg.ts
var loading = null;
var busy = false;
function loadFFmpeg() {
	loading ??= (async () => {
		const [{ FFmpeg }, core, wasm] = await Promise.all([
			import("@ffmpeg/ffmpeg"),
			import("./ffmpeg-core.js"),
			import("./ffmpeg-core2.js")
		]);
		const ffmpeg = new FFmpeg();
		await ffmpeg.load({
			coreURL: core.default,
			wasmURL: wasm.default
		});
		return ffmpeg;
	})();
	loading.catch(() => loading = null);
	return loading;
}
/** Runs one job at a time: the FFmpeg instance has a single virtual file system and command slot. */
async function withFFmpeg(job) {
	if (busy) throw new Error("FFmpeg is busy with another job.");
	busy = true;
	try {
		return await job(await loadFFmpeg());
	} finally {
		busy = false;
	}
}
async function cleanup(ffmpeg, ...files) {
	for (const f of files) await ffmpeg.deleteFile(f).catch(() => void 0);
}
var toArrayBuffer = (data) => {
	if (typeof data === "string") throw new Error("FFmpeg returned text instead of a file.");
	return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
};
/** Converts any audio FFmpeg understands into 16-bit PCM WAV. */
function transcodeToWav(input) {
	return withFFmpeg(async (ffmpeg) => {
		await ffmpeg.writeFile("in.bin", new Uint8Array(await input.arrayBuffer()));
		try {
			if (await ffmpeg.exec([
				"-i",
				"in.bin",
				"-vn",
				"-acodec",
				"pcm_s16le",
				"-f",
				"wav",
				"out.wav"
			]) !== 0) throw new Error("FFmpeg could not read this file.");
			return toArrayBuffer(await ffmpeg.readFile("out.wav"));
		} finally {
			await cleanup(ffmpeg, "in.bin", "out.wav");
		}
	});
}
export { transcodeToWav };

//# sourceMappingURL=ffmpeg.js.map