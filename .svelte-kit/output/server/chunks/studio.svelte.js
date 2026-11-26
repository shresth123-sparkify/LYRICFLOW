import { f as snapshot, i as derived } from "./server.js";
import { $ as cleanPreset, C as registerFont, F as cleanMotion, G as setKey, H as neighbourKey, I as cleanTracks, K as shiftTracks, L as findTrack, M as applyKeyframes, O as EASE_CURVES, P as cleanCurve, R as isMotionProp, S as nearestWeight, U as patchKey, V as moveKey, W as removeKey, _ as FONT_FILE, a as shiftLines, at as PRESETS, c as clamp, ct as videoSpan, et as cleanPresets, f as guessSongMeta, g as FONTS, h as uid, i as resolveLines, it as DEFAULT_STYLE, j as NO_MOTION, l as downloadText, mt as toasts, n as distributeWords, nt as resolvePreset, o as snapLinesToBeats, ot as findPreset, p as slug, pt as errorMessage, q as settings, r as estimateTiming, rt as DEFAULT_OUTPUT, s as splitWords, st as outputSize, t as resolveTranscriber, tt as customFrom, ut as db, w as unregisterFont, x as importedFamily, y as ensureFont, z as keyAt } from "./transcribe.js";
// src/lib/audio/analysis.ts
var worker = null;
var seq = 0;
var pending = /* @__PURE__ */ new Map();
function getWorker() {
	if (worker) return worker;
	worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
	worker.onmessage = (event) => {
		const msg = event.data;
		const entry = pending.get(msg.id);
		if (!entry) return;
		pending.delete(msg.id);
		if (msg.ok) entry.resolve(msg.result);
		else entry.reject(new Error(msg.error));
	};
	worker.onerror = (event) => {
		const err = new Error(event.message || "The audio analysis worker crashed.");
		for (const entry of pending.values()) entry.reject(err);
		pending.clear();
		worker?.terminate();
		worker = null;
	};
	return worker;
}
/** Averages all channels into one. The result is a fresh array that can be transferred. */
function mixToMono(buffer) {
	const mono = new Float32Array(buffer.length);
	for (let c = 0; c < buffer.numberOfChannels; c++) {
		const data = buffer.getChannelData(c);
		for (let i = 0; i < data.length; i++) mono[i] += data[i];
	}
	if (buffer.numberOfChannels > 1) for (let i = 0; i < mono.length; i++) mono[i] /= buffer.numberOfChannels;
	return mono;
}
/** Analyses a decoded song off the main thread. */
function analyseAudio(buffer) {
	return new Promise((resolve, reject) => {
		const id = ++seq;
		pending.set(id, {
			resolve,
			reject
		});
		const mono = mixToMono(buffer);
		const msg = {
			id,
			mono,
			sampleRate: buffer.sampleRate
		};
		getWorker().postMessage(msg, [mono.buffer]);
	});
}
// src/lib/audio/decode.ts
var context = null;
function audioContext() {
	context ??= new AudioContext({ latencyHint: "interactive" });
	return context;
}
var AUDIO_EXTENSIONS = [
	".mp3",
	".wav",
	".flac",
	".m4a",
	".aac",
	".ogg",
	".oga",
	".opus",
	".weba"
];
var isAudioFile = (file) => file.type.startsWith("audio/") || AUDIO_EXTENSIONS.some((e) => file.name.toLowerCase().endsWith(e));
/**
* Decodes a song. Browsers differ in which formats they decode (FLAC in particular), so when the
* native decoder rejects the file it is converted to WAV with FFmpeg and decoded again.
*/
async function decodeAudio(blob, onFallback) {
	const ctx = audioContext();
	const bytes = await blob.arrayBuffer();
	try {
		return {
			buffer: await ctx.decodeAudioData(bytes.slice(0)),
			via: "native"
		};
	} catch {
		onFallback?.();
		const { transcodeToWav } = await import("./ffmpeg.js");
		let wav;
		try {
			wav = await transcodeToWav(blob);
		} catch (err) {
			throw new Error(`This audio file could not be decoded by the browser or by FFmpeg. ${err instanceof Error ? err.message : ""}`.trim());
		}
		return {
			buffer: await ctx.decodeAudioData(wav),
			via: "ffmpeg"
		};
	}
}
/** 16 kHz mono 16-bit WAV: small enough to upload to a speech-to-text endpoint, whatever the source format. */
async function encodeSpeechWav(buffer, sampleRate = 16e3) {
	const frames = Math.ceil(buffer.duration * sampleRate);
	const offline = new OfflineAudioContext(1, frames, sampleRate);
	const source = offline.createBufferSource();
	source.buffer = buffer;
	source.connect(offline.destination);
	source.start();
	const rendered = (await offline.startRendering()).getChannelData(0);
	const view = /* @__PURE__ */ new DataView(/* @__PURE__ */ new ArrayBuffer(44 + rendered.length * 2));
	const ascii = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
	ascii(0, "RIFF");
	view.setUint32(4, 36 + rendered.length * 2, true);
	ascii(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	ascii(36, "data");
	view.setUint32(40, rendered.length * 2, true);
	for (let i = 0; i < rendered.length; i++) {
		const s = Math.max(-1, Math.min(1, rendered[i]));
		view.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
	}
	return new Blob([view.buffer], { type: "audio/wav" });
}
/**
* Sample-accurate transport built on AudioBufferSourceNode. The audio clock is the single source
* of truth for the playhead; the preview reads `time` every frame.
*/
var Transport = class {
	buffer = null;
	node = null;
	gain = null;
	startedAt = 0;
	offset = 0;
	volumeValue = 1;
	onended = null;
	get playing() {
		return this.node !== null;
	}
	get duration() {
		return this.buffer?.duration ?? 0;
	}
	get time() {
		if (!this.node) return this.offset;
		return Math.min(this.duration, this.offset + (audioContext().currentTime - this.startedAt));
	}
	set volume(v) {
		this.volumeValue = v;
		if (this.gain) this.gain.gain.value = v;
	}
	load(buffer) {
		this.pause();
		this.buffer = buffer;
		this.offset = 0;
	}
	async play() {
		if (!this.buffer || this.node) return;
		const ctx = audioContext();
		if (ctx.state === "suspended") await ctx.resume();
		if (this.offset >= this.duration - .05) this.offset = 0;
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
	pause() {
		if (!this.node) return;
		const at = this.time;
		const node = this.node;
		this.node = null;
		node.onended = null;
		try {
			node.stop();
		} catch {}
		node.disconnect();
		this.offset = at;
	}
	async seek(t) {
		const wasPlaying = this.playing;
		this.pause();
		this.offset = Math.max(0, Math.min(this.duration, t));
		if (wasPlaying) await this.play();
	}
};
// src/lib/vision/frame.ts
var BAND_POS = {
	top: .22,
	middle: .5,
	bottom: .8
};
var BANDS = [
	"top",
	"middle",
	"bottom"
];
var luma = (r, g, b) => (.2126 * r + .7152 * g + .0722 * b) / 255;
/** `data` is RGBA, row-major, `width` x `height` (a small frame: about 96 px wide is plenty). */
function analyseFrame(data, width, height) {
	const lum = new Float32Array(width * height);
	const hist = /* @__PURE__ */ new Map();
	let total = 0;
	for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
		const r = data[p];
		const g = data[p + 1];
		const b = data[p + 2];
		lum[i] = luma(r, g, b);
		total += lum[i];
		const max = Math.max(r, g, b);
		const saturation = max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
		if (saturation > .25 && max > 50) {
			const key = r >> 5 << 6 | g >> 5 << 3 | b >> 5;
			const bin = hist.get(key) ?? {
				weight: 0,
				r: 0,
				g: 0,
				b: 0
			};
			bin.weight += saturation;
			bin.r += r * saturation;
			bin.g += g * saturation;
			bin.b += b * saturation;
			hist.set(key, bin);
		}
	}
	const detail = {
		top: 0,
		middle: 0,
		bottom: 0
	};
	const bandBrightness = {
		top: 0,
		middle: 0,
		bottom: 0
	};
	const counts = {
		top: 0,
		middle: 0,
		bottom: 0
	};
	for (let y = 0; y < height; y++) {
		const band = BANDS[Math.min(2, Math.floor(y * 3 / height))];
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			const right = x + 1 < width ? Math.abs(lum[i] - lum[i + 1]) : 0;
			const below = y + 1 < height ? Math.abs(lum[i] - lum[i + width]) : 0;
			detail[band] += right + below;
			bandBrightness[band] += lum[i];
			counts[band]++;
		}
	}
	for (const b of BANDS) {
		detail[b] = Math.min(1, detail[b] / Math.max(1, counts[b]) / .12);
		bandBrightness[b] = bandBrightness[b] / Math.max(1, counts[b]);
	}
	let dominant = null;
	let best = 0;
	let weightSum = 0;
	for (const bin of hist.values()) weightSum += bin.weight;
	for (const bin of hist.values()) if (bin.weight > best) {
		best = bin.weight;
		dominant = toHex(bin.r / bin.weight, bin.g / bin.weight, bin.b / bin.weight);
	}
	if (weightSum < lum.length * .02) dominant = null;
	const sorted = [...BANDS].sort((a, b) => detail[a] - detail[b]);
	const calmest = sorted[0];
	const confident = detail[sorted[1]] - detail[calmest] > .08 && detail[calmest] < detail[sorted[1]] * .75;
	return {
		brightness: total / Math.max(1, lum.length),
		detail,
		bandBrightness,
		dominant,
		calmest,
		confident
	};
}
var toHex = (r, g, b) => "#" + [
	r,
	g,
	b
].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
/** A light, readable tint of `hex` suitable as the highlight colour on a dimmed background. */
function accentFrom(hex) {
	const r = parseInt(hex.slice(1, 3), 16) / 255;
	const g = parseInt(hex.slice(3, 5), 16) / 255;
	const b = parseInt(hex.slice(5, 7), 16) / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	if (max !== min) {
		const d = max - min;
		if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
		else if (max === g) h = ((b - r) / d + 2) / 6;
		else h = ((r - g) / d + 4) / 6;
	}
	const s = .85;
	const l = .7;
	const q = 1.5499999999999998 - l * s;
	const p = 2 * l - q;
	const channel = (t) => {
		t = (t + 1) % 1;
		if (t < 1 / 6) return p + 3.0599999999999987 * t;
		if (t < 1 / 2) return q;
		if (t < 2 / 3) return p + .5099999999999998 * (2 / 3 - t) * 6;
		return p;
	};
	return toHex(channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255);
}
// src/lib/director/catalogue.ts
/**
* Creative vocabulary for the local Director. Presets are listed best-first for each mood. The
* style patch is applied on top of the chosen preset's own style.
*/
var MOODS$1 = {
	cinematic: {
		label: "Cinematic",
		presets: [
			"cinematic",
			"fade",
			"blur",
			"editorial"
		],
		style: {
			grain: .12,
			vignette: .7,
			bgMotion: "drift",
			bgDim: .5,
			shadow: .6
		}
	},
	melancholic: {
		label: "Melancholic",
		presets: [
			"fade",
			"blur",
			"cinematic"
		],
		style: {
			bgTint: "#3d5a80",
			bgTintAmount: .25,
			vignette: .6,
			bgBlur: 5,
			bgSaturation: .75,
			grain: .08
		}
	},
	dreamy: {
		label: "Dreamy",
		presets: [
			"blur",
			"fade",
			"karaoke"
		],
		style: {
			bokeh: .5,
			glow: .3,
			bgBlur: 9,
			bgMotion: "drift",
			bgTint: "#b08cff",
			bgTintAmount: .2,
			volumeGlow: .3,
			highsBokeh: .5
		}
	},
	romantic: {
		label: "Romantic",
		presets: [
			"fade",
			"rise",
			"karaoke"
		],
		style: {
			bgTint: "#ff8a6b",
			bgTintAmount: .15,
			glow: .15,
			shadow: .4
		}
	},
	dark: {
		label: "Dark",
		presets: [
			"glitch",
			"cinematic",
			"outline",
			"neon"
		],
		style: {
			vignette: .9,
			bgSaturation: .7,
			bgContrast: 1.12,
			bgDim: .6,
			bgTint: "#2a0f3d",
			bgTintAmount: .3
		}
	},
	energetic: {
		label: "Energetic",
		presets: [
			"pop",
			"ember",
			"kinetic",
			"bounce"
		],
		style: {
			spectrum: true,
			beatPulse: .7,
			bgMotion: "zoom-in",
			bassScale: .4,
			energyZoom: .3
		}
	},
	aggressive: {
		label: "Aggressive",
		presets: [
			"glitch",
			"kinetic",
			"pop"
		],
		style: {
			grain: .3,
			stroke: .03,
			strokeColor: "#000000",
			beatPulse: .8,
			bassScale: .6
		}
	},
	nostalgic: {
		label: "Nostalgic",
		presets: [
			"typewriter",
			"vhs",
			"rise",
			"fade"
		],
		style: {
			grain: .35,
			bgSaturation: .8,
			bgTint: "#d9a441",
			bgTintAmount: .2,
			vignette: .75
		}
	},
	minimal: {
		label: "Minimal",
		presets: [
			"fade",
			"editorial",
			"scroll"
		],
		style: {
			vignette: .2,
			bgDim: .3,
			shadow: .2,
			beatPulse: .05,
			bgMotion: "none"
		}
	},
	experimental: {
		label: "Experimental",
		presets: [
			"glitch",
			"vhs",
			"outline",
			"neon",
			"typewriter",
			"kinetic"
		],
		style: {
			glow: .4,
			grain: .15,
			bgTint: "#22d3ee",
			bgTintAmount: .2
		}
	}
};
var COLOURS$1 = {
	natural: {},
	warm: {
		color: "#fff7e8",
		accent: "#ffb347"
	},
	cool: {
		color: "#e8f4ff",
		accent: "#22d3ee"
	},
	mono: {
		color: "#ffffff",
		accent: "#c9ced8",
		bgTintAmount: 0,
		bgSaturation: 0
	},
	vivid: {
		accent: "#ff5c8a",
		bgTintAmount: .3
	}
};
/** Rough visual intensity of each preset, 0 = calm, 1 = most energetic. Used to match the request. */
var PRESET_INTENSITY = {
	fade: .2,
	cinematic: .3,
	blur: .3,
	typewriter: .35,
	scroll: .35,
	rise: .45,
	editorial: .45,
	outline: .5,
	vhs: .6,
	ember: .65,
	karaoke: .5,
	neon: .55,
	pop: .7,
	bounce: .7,
	kinetic: .8,
	glitch: .9
};
// src/lib/lyrics/repeats.ts
var normalise = (text) => text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
/**
* A line counts when its text occurs at least twice in the song and it sits in a run of at least
* `minRun` such lines; a single repeated line ("yeah") is not a chorus.
*/
function findRepeats(lines, minRun = 2) {
	const keys = lines.map((l) => normalise(l.text));
	const counts = /* @__PURE__ */ new Map();
	for (const k of keys) if (k.length >= 4) counts.set(k, (counts.get(k) ?? 0) + 1);
	const repeated = keys.map((k) => (counts.get(k) ?? 0) >= 2);
	const ids = /* @__PURE__ */ new Set();
	let passages = 0;
	for (let i = 0; i < lines.length;) {
		if (!repeated[i]) {
			i++;
			continue;
		}
		let j = i;
		while (j < lines.length && repeated[j]) j++;
		if (j - i >= minRun) {
			for (let k = i; k < j; k++) ids.add(lines[k].id);
			passages++;
		}
		i = j;
	}
	return {
		ids,
		passages
	};
}
// src/lib/director/schema.ts
/**
* Validates anything that is about to become a Director plan: from the local planner, or later
* from an AI provider. Only whitelisted style keys with bounded values get through. The AI never
* touches rendering code; it can only produce data that passes these checks.
*/
var MOODS = [
	"cinematic",
	"melancholic",
	"dreamy",
	"romantic",
	"dark",
	"energetic",
	"aggressive",
	"nostalgic",
	"minimal",
	"experimental"
];
var COLOURS = [
	"natural",
	"warm",
	"cool",
	"mono",
	"vivid"
];
var LABELS = [
	"intro",
	"verse",
	"pre-chorus",
	"chorus",
	"bridge",
	"instrumental",
	"outro"
];
var HEX = /^#[0-9a-f]{6}$/i;
var NUMBER_RANGES = {
	fontWeight: [100, 900],
	fontSize: [2.5, 24],
	letterSpacing: [-.06, .5],
	lineHeight: [.8, 2.5],
	posX: [0, 1],
	posY: [0, 1],
	maxWidth: [.2, 1],
	dim: [0, 1],
	stroke: [0, .2],
	shadow: [0, 1],
	glow: [0, 1],
	speed: [.5, 2],
	bgDim: [0, 1],
	bgBlur: [0, 40],
	gradient: [0, 1],
	bgX: [-1, 1],
	bgY: [-1, 1],
	bgZoom: [1, 3],
	bgSaturation: [0, 2],
	bgContrast: [.5, 1.5],
	bgBrightness: [.3, 1.7],
	bgHue: [-180, 180],
	particles: [0, 1],
	scanlines: [0, 1],
	chroma: [0, 1],
	vhs: [0, 1],
	crt: [0, 1],
	trails: [0, 1],
	bgTintAmount: [0, 1],
	vignette: [0, 1],
	beatPulse: [0, 1],
	reactSensitivity: [.2, 3],
	bassScale: [0, 1],
	volumeGlow: [0, 1],
	energyZoom: [0, 1],
	highsBokeh: [0, 1],
	grain: [0, 1],
	bokeh: [0, 1]
};
var BOOLEANS = [
	"uppercase",
	"spectrum",
	"progressBar",
	"titleCard"
];
var COLOUR_KEYS = [
	"color",
	"accent",
	"strokeColor",
	"bgTint",
	"gradientColor"
];
var ENUMS = {
	align: [
		"left",
		"center",
		"right"
	],
	bgFit: ["cover", "contain"],
	bgMotion: [
		"none",
		"zoom-in",
		"zoom-out",
		"drift"
	]
};
function fail(path, why) {
	throw new Error(`Invalid Director plan: ${path} ${why}`);
}
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function checkRequest(v) {
	if (!isObj(v)) fail("request", "must be an object");
	const r = v;
	if (!MOODS.includes(r.mood)) fail("request.mood", "is not a known mood");
	if (!COLOURS.includes(r.colour)) fail("request.colour", "is not a known colour direction");
	for (const k of [
		"animation",
		"complexity",
		"typography",
		"transition"
	]) {
		const n = r[k];
		if (typeof n !== "number" || !(n >= 0 && n <= 1)) fail(`request.${k}`, "must be a number from 0 to 1");
	}
	return r;
}
function checkStyle(v) {
	if (!isObj(v)) fail("style", "must be an object");
	const out = {};
	for (const [key, value] of Object.entries(v)) {
		const k = key;
		if (k === "presetId") {
			if (!PRESETS.some((p) => p.id === value)) fail("style.presetId", "is not a known preset");
			out[key] = value;
		} else if (k === "fontFamily") {
			if (!FONTS.some((f) => f.family === value)) fail("style.fontFamily", "is not a bundled font");
			out[key] = value;
		} else if (NUMBER_RANGES[k]) {
			const [lo, hi] = NUMBER_RANGES[k];
			if (typeof value !== "number" || !Number.isFinite(value)) fail(`style.${key}`, "must be a number");
			out[key] = Math.min(hi, Math.max(lo, value));
		} else if (BOOLEANS.includes(k)) {
			if (typeof value !== "boolean") fail(`style.${key}`, "must be true or false");
			out[key] = value;
		} else if (COLOUR_KEYS.includes(k)) {
			if (typeof value !== "string" || !HEX.test(value)) fail(`style.${key}`, "must be a #rrggbb colour");
			out[key] = value;
		} else if (ENUMS[k]) {
			if (!ENUMS[k].includes(value)) fail(`style.${key}`, "is not an allowed value");
			out[key] = value;
		} else fail(`style.${key}`, "is not a style setting");
	}
	return out;
}
function checkSections(v, duration) {
	if (!Array.isArray(v)) fail("sections", "must be a list");
	let last = 0;
	return v.map((raw, i) => {
		if (!isObj(raw)) fail(`sections[${i}]`, "must be an object");
		const { start, end, label, energy, lineCount } = raw;
		if (typeof start !== "number" || typeof end !== "number" || !(start >= 0) || !(end > start)) fail(`sections[${i}]`, "needs 0 <= start < end");
		if (start < last - 1e-6) fail(`sections[${i}]`, "overlaps the previous section");
		if (duration > 0 && end > duration + .05) fail(`sections[${i}]`, "ends after the song");
		if (!LABELS.includes(label)) fail(`sections[${i}].label`, "is not a known label");
		if (typeof energy !== "number" || energy < 0 || energy > 1) fail(`sections[${i}].energy`, "must be 0..1");
		if (typeof lineCount !== "number" || lineCount < 0 || !Number.isInteger(lineCount)) fail(`sections[${i}].lineCount`, "must be a whole number");
		last = end;
		return {
			start,
			end,
			label,
			energy,
			lineCount
		};
	});
}
function checkLinePresets(v) {
	if (v === void 0 || v === null) return {};
	if (!isObj(v)) fail("linePresets", "must be an object");
	const out = {};
	for (const [id, preset] of Object.entries(v)) {
		const found = PRESETS.find((p) => p.id === preset);
		if (!found) fail(`linePresets.${id}`, "is not a known preset");
		if (found.layout === "scroll") fail(`linePresets.${id}`, "cannot be a scrolling preset");
		out[id] = found.id;
	}
	return out;
}
function checkPlacement(v) {
	if (v === void 0 || v === null) return null;
	if (!isObj(v)) fail("placement", "must be an object");
	const { posY, reason } = v;
	if (typeof posY !== "number" || posY < 0 || posY > 1) fail("placement.posY", "must be 0..1");
	if (typeof reason !== "string") fail("placement.reason", "must be text");
	return {
		posY,
		reason: reason.slice(0, 200)
	};
}
/** Returns a checked copy of `input`, or throws with a message naming the first bad field. */
function validatePlan(input, duration) {
	if (!isObj(input)) fail("plan", "must be an object");
	const p = input;
	if (p.source !== "local-heuristic" && p.source !== "ai") fail("source", "must say who made the plan");
	if (typeof p.createdAt !== "number") fail("createdAt", "must be a timestamp");
	const style = checkStyle(p.style);
	if (!style.presetId) fail("style.presetId", "is required");
	if (!Array.isArray(p.notes) || p.notes.some((n) => typeof n !== "string")) fail("notes", "must be a list of strings");
	return {
		source: p.source,
		createdAt: p.createdAt,
		request: checkRequest(p.request),
		style,
		sections: checkSections(p.sections, duration),
		linePresets: checkLinePresets(p.linePresets),
		placement: checkPlacement(p.placement),
		notes: p.notes.slice(0, 12)
	};
}
// src/lib/director/local.ts
/** Shortest section the planner will produce, in seconds. */
var MIN_SECTION = 8;
/** Window used to compare loudness before and after a candidate boundary. */
var WINDOW = 4;
/** Minimum change in windowed loudness that counts as a boundary. */
var CUT_THRESHOLD = .12;
function planLocal(input) {
	const { analysis, request, hasBackground, lines } = input;
	const duration = Math.max(input.duration, 1);
	const energy = perSecond(analysis.energy, analysis.energyRate, duration);
	const bounds = [
		0,
		...findCuts(energy),
		duration
	];
	const spans = bounds.slice(0, -1).map((start, i) => ({
		start,
		end: bounds[i + 1]
	}));
	const means = spans.map((s) => average(energy, s.start, s.end));
	const counts = spans.map((s) => lines.filter((l) => l.start >= s.start && l.start < s.end).length);
	const labels = labelSections(means, counts, lines.length > 0);
	if (!lines.length && analysis.vocal && analysis.bandRate) {
		const voice = perSecond(analysis.vocal, analysis.bandRate, duration);
		spans.forEach((s, i) => {
			if (labels[i] !== "intro" && labels[i] !== "outro" && average(voice, s.start, s.end) < .18) labels[i] = "instrumental";
		});
	}
	const repeats = findRepeats(lines);
	const useRepeats = repeats.passages >= 2 && repeats.ids.size >= 4;
	if (useRepeats) spans.forEach((s, i) => {
		const own = lines.filter((l) => l.start >= s.start && l.start < s.end);
		if (!own.length) return;
		const share = own.filter((l) => repeats.ids.has(l.id)).length / own.length;
		if (share >= .6) labels[i] = "chorus";
		else if (labels[i] === "chorus" && share < .2) labels[i] = "verse";
	});
	const sections = spans.map((s, i) => ({
		start: round2$1(s.start),
		end: round2$1(s.end),
		label: labels[i],
		energy: round2$1(means[i]),
		lineCount: counts[i]
	}));
	const notes = ["Sections are estimated from loudness changes. Labels are approximate."];
	const mood = MOODS$1[request.mood];
	const avgEnergy = average(energy, 0, duration);
	const preset = choosePreset(mood.presets, request, avgEnergy);
	const style = buildStyle(preset.id, mood.style, request, hasBackground);
	const linePresets = {};
	const lift = chooseLift(mood.presets, preset.id);
	if (lift && request.transition >= .3) {
		if (useRepeats) {
			for (const l of lines) if (repeats.ids.has(l.id)) linePresets[l.id] = lift.id;
		} else sections.forEach((s) => {
			if (s.label !== "chorus") return;
			for (const l of lines) if (l.start >= s.start && l.start < s.end) linePresets[l.id] = lift.id;
		});
	}
	if (useRepeats) notes.push(`Chorus found from ${repeats.ids.size} repeated lyric lines in ${repeats.passages} passages.`);
	const lifted = Object.keys(linePresets).length;
	notes.push(lifted ? `Base animation "${preset.name}"; ${lifted} chorus line${lifted === 1 ? "" : "s"} use "${lift.name}".` : `Animation "${preset.name}" is used for every line.`);
	let placement = null;
	const frame = hasBackground ? input.frame : null;
	if (frame) {
		const where = frame.confident ? frame.calmest : null;
		if (where && preset.layout !== "scroll") {
			style.posY = BAND_POS[where];
			placement = {
				posY: style.posY,
				reason: `The ${where} third of the background has the least detail.`
			};
		} else placement = {
			posY: style.posY ?? .5,
			reason: "No part of the background is clearly calmer, so the preset position is kept."
		};
		style.bgDim = round2$1(clamp(.25 + .45 * frame.brightness, 0, 1));
		if (request.colour === "natural" && frame.dominant) style.accent = accentFrom(frame.dominant);
		notes.push(input.frameIsVideo ? input.videoCuts ? `The background video has ${input.videoCuts} scene change${input.videoCuts === 1 ? "" : "s"} (found by comparing frames). Text placement is based on one frame; Style → Position → Follow video scenes can move the lyrics per scene.` : "Background analysis used one video frame (brightness and edge detail only); other scenes may differ." : "Background analysis measures brightness and edge detail. It does not recognise subjects.");
	}
	if (analysis.bpm > 0 && analysis.tempo && !analysis.tempo.steady) notes.push(`The tempo changes during the song (about ${analysis.tempo.low} to ${analysis.tempo.high} BPM); beat effects follow the detected beats, not a fixed grid.`);
	else if (analysis.bpm > 0) notes.push(`Tempo about ${Math.round(analysis.bpm)} BPM; beat pulse follows the animation setting.`);
	else notes.push("No steady tempo was found, so beat-synchronised effects are weaker.");
	if (!hasBackground) notes.push("No background image or video: background motion is off.");
	if (lines.length === 0) notes.push("No timed lyrics yet: section labels come from audio only and text shows placeholder lines.");
	return validatePlan({
		source: "local-heuristic",
		createdAt: input.now ?? Date.now(),
		request,
		style,
		sections,
		linePresets,
		placement,
		notes
	}, input.duration);
}
/** Loudness per second, normalised so the 95th percentile is 1. */
function perSecond(values, rate, duration) {
	const n = Math.max(1, Math.ceil(duration));
	const sums = new Array(n).fill(0);
	const counts = new Array(n).fill(0);
	for (let i = 0; i < values.length; i++) {
		const sec = Math.floor(i / rate);
		if (sec >= n) break;
		sums[sec] += values[i];
		counts[sec]++;
	}
	const out = sums.map((s, i) => counts[i] ? s / counts[i] : 0);
	const sorted = [...out].sort((a, b) => a - b);
	const peak = sorted[Math.floor(sorted.length * .95)] || sorted[sorted.length - 1] || 1;
	return out.map((v) => clamp(v / (peak || 1), 0, 1));
}
function average(values, from, to) {
	const a = clamp(Math.floor(from), 0, values.length);
	const b = clamp(Math.ceil(to), a, values.length);
	if (b <= a) return 0;
	let sum = 0;
	for (let i = a; i < b; i++) sum += values[i];
	return sum / (b - a);
}
/** Boundaries where loudness changes sharply, strongest first, kept at least MIN_SECTION apart. */
function findCuts(energy) {
	const n = energy.length;
	if (n < 16) return [];
	const scores = [];
	for (let t = MIN_SECTION; t <= n - MIN_SECTION; t++) {
		const score = Math.abs(average(energy, t - WINDOW, t) - average(energy, t, t + WINDOW));
		if (score >= CUT_THRESHOLD && score >= Math.abs(average(energy, t - WINDOW - 1, t - 1) - average(energy, t - 1, t + WINDOW - 1)) && score >= Math.abs(average(energy, t - WINDOW + 1, t + 1) - average(energy, t + 1, t + WINDOW + 1))) scores.push({
			t,
			score
		});
	}
	scores.sort((a, b) => b.score - a.score);
	const accepted = [];
	for (const { t } of scores) if (accepted.every((c) => Math.abs(c - t) >= MIN_SECTION)) accepted.push(t);
	return accepted.sort((a, b) => a - b);
}
function median(values) {
	const s = [...values].sort((a, b) => a - b);
	return s[Math.floor(s.length / 2)] ?? 0;
}
function labelSections(means, counts, hasLines) {
	const n = means.length;
	const mid = median(means);
	const top = [...means].sort((a, b) => b - a)[Math.floor(n / 3)] ?? 0;
	const chorus = means.map((m) => n > 1 && m >= top && m > mid + .05);
	const labels = [];
	let seenChorus = false;
	for (let i = 0; i < n; i++) {
		let label;
		if (i === 0 && means[i] < mid) label = "intro";
		else if (i === n - 1 && means[i] < mid && !chorus[i]) label = "outro";
		else if (hasLines && counts[i] === 0) label = "instrumental";
		else if (chorus[i]) label = "chorus";
		else if (i + 1 < n && chorus[i + 1] && means[i] >= mid) label = "pre-chorus";
		else if (seenChorus && means[i] < mid) label = "bridge";
		else label = "verse";
		if (label === "chorus") seenChorus = true;
		labels.push(label);
	}
	return labels;
}
/** Picks the mood's preset whose intensity best matches the request; a quiet song pulls the choice down. */
function choosePreset(candidates, request, avgEnergy) {
	const wanted = clamp((.6 * request.animation + .4 * request.transition) * (.6 + .4 * avgEnergy) * 1.25, 0, 1);
	const levels = candidates.map((id) => PRESET_INTENSITY[id] ?? .5);
	const lo = Math.min(...levels);
	const target = lo + wanted * (Math.max(...levels) - lo);
	let best = candidates[0];
	let bestScore = Infinity;
	candidates.forEach((id, rank) => {
		const score = Math.abs((PRESET_INTENSITY[id] ?? .5) - target) + .01 * rank;
		if (score < bestScore) {
			best = id;
			bestScore = score;
		}
	});
	return findPreset(best);
}
/** The most energetic non-scrolling preset of the mood that differs from the base, if it is livelier. */
function chooseLift(candidates, baseId) {
	if (findPreset(baseId).layout === "scroll") return null;
	const base = PRESET_INTENSITY[baseId] ?? .5;
	const options = candidates.filter((id) => id !== baseId && findPreset(id).layout !== "scroll" && (PRESET_INTENSITY[id] ?? .5) > base).sort((a, b) => (PRESET_INTENSITY[b] ?? .5) - (PRESET_INTENSITY[a] ?? .5));
	return options.length ? findPreset(options[0]) : null;
}
function buildStyle(presetId, moodStyle, request, hasBackground) {
	const preset = findPreset(presetId);
	const colour = COLOURS$1[request.colour];
	return {
		...preset.style,
		...moodStyle,
		...colour,
		presetId: preset.id,
		speed: round2$1(.8 + .7 * request.animation),
		beatPulse: round2$1(clamp(.05 + .85 * request.animation, 0, 1)),
		grain: round2$1(clamp((moodStyle.grain ?? 0) + .2 * request.complexity, 0, 1)),
		bokeh: round2$1(clamp((moodStyle.bokeh ?? 0) + .5 * request.complexity, 0, 1)),
		glow: round2$1(clamp((moodStyle.glow ?? 0) + .25 * request.complexity, 0, 1)),
		spectrum: Boolean(moodStyle.spectrum) || request.complexity > .6,
		fontSize: round1(9 + -3.5 * request.typography),
		maxWidth: round2$1(.7 + (.9 - .7) * request.typography),
		bgMotion: hasBackground ? moodStyle.bgMotion ?? "zoom-in" : "none"
	};
}
var round1 = (v) => Math.round(v * 10) / 10;
var round2$1 = (v) => Math.round(v * 100) / 100;
// src/lib/director/providers.ts
var registry = /* @__PURE__ */ new Map();
function registerDirector(provider) {
	registry.set(provider.id, provider);
}
var listDirectors = () => [...registry.values()];
var LOCAL_DIRECTOR = "local";
registerDirector({
	id: LOCAL_DIRECTOR,
	name: "Local rule-based director",
	kind: "local-heuristic",
	description: "Reads the song's loudness, tempo and voice-range activity, repeated lyric lines and the background's brightness and detail, then picks from the built-in presets. Not AI.",
	availability: () => ({
		available: true,
		detail: "Runs in this browser."
	}),
	plan: (input) => planLocal(input)
});
/** Runs a provider and returns its plan, validated and labelled with the provider's kind. */
async function runDirector(id, input, signal) {
	const provider = registry.get(id);
	if (!provider) throw new Error("That director is not available.");
	const status = provider.availability();
	if (!status.available) throw new Error(status.detail);
	const raw = await provider.plan(input, signal);
	signal?.throwIfAborted();
	return validatePlan({
		...raw,
		source: provider.kind
	}, input.duration);
}
// src/lib/vision/scenes.ts
var GRID = 6;
/** Brightness (0..1) of each cell of a GRID x GRID grid laid over an RGBA frame. */
function frameSignature(data, width, height) {
	const sums = /* @__PURE__ */ new Float32Array(36);
	const counts = /* @__PURE__ */ new Float32Array(36);
	for (let y = 0; y < height; y++) {
		const gy = Math.min(5, Math.floor(y * GRID / height));
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4;
			const cell = gy * GRID + Math.min(5, Math.floor(x * GRID / width));
			sums[cell] += (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]) / 255;
			counts[cell]++;
		}
	}
	for (let c = 0; c < sums.length; c++) sums[c] = counts[c] ? sums[c] / counts[c] : 0;
	return sums;
}
/** Mean absolute difference between two signatures, 0..1. */
function signatureDistance(a, b) {
	let sum = 0;
	for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
	return sum / a.length;
}
/**
* Times (taken from `times`) at which a new scene starts. A change counts when it is large in
* absolute terms and stands well clear of the video's ordinary frame-to-frame change, so steady
* camera motion does not register. Cuts closer than `minGap` seconds to the previous one are dropped.
*/
function detectCuts(signatures, times, minGap = 1) {
	if (signatures.length < 3) return [];
	const diffs = [];
	for (let i = 1; i < signatures.length; i++) diffs.push(signatureDistance(signatures[i - 1], signatures[i]));
	const sorted = [...diffs].sort((a, b) => a - b);
	const typical = sorted[Math.floor(sorted.length / 2)];
	const threshold = Math.max(.07, typical * 4);
	const cuts = [];
	diffs.forEach((d, i) => {
		const t = times[i + 1];
		if (d >= threshold && (cuts.length === 0 || t - cuts[cuts.length - 1] >= minGap)) cuts.push(t);
	});
	return cuts;
}
/**
* Song times at which a scene change of the (looping, trimmed, sped-up) background is on screen.
* The inverse of `videoTime` in engine/presets.ts.
*/
function cutsOnTimeline(scan, style, duration, limit = 400) {
	const { start, end, span } = videoSpan(style, scan.length);
	const speed = Math.max(.1, style.bgSpeed || 1);
	if (!(span > .05) || !(duration > 0)) return [];
	const own = scan.cuts.filter((c) => c > start && c < end);
	const out = [];
	for (let loop = 0; out.length < limit; loop++) {
		const base = loop * span / speed;
		if (base >= duration) break;
		if (loop > 0) out.push(base);
		for (const c of own) {
			const t = base + (c - start) / speed;
			if (t < duration && out.length < limit) out.push(t);
		}
	}
	return out;
}
/**
* One entry per scene (the stretch between two cuts), with the calm third most of its sampled
* frames agree on. `bands[i]` belongs to the frame at `times[i]`; null means that frame had no
* clearly calmer third.
*/
function summariseScenes(times, cuts, bands) {
	const starts = [0, ...cuts];
	return starts.map((start, s) => {
		const end = starts[s + 1] ?? Infinity;
		const votes = {
			top: 0,
			middle: 0,
			bottom: 0
		};
		let seen = 0;
		times.forEach((t, i) => {
			if (t < start || t >= end) return;
			seen++;
			const band = bands[i];
			if (band) votes[band]++;
		});
		const best = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
		return {
			start,
			band: seen > 0 && votes[best] * 2 >= seen ? best : null
		};
	});
}
/** Song times at which each scene of the looping background comes on screen, with that scene's calm third. */
function scenesOnTimeline(scenes, length, style, duration, limit = 300) {
	const { start, end, span } = videoSpan(style, length);
	const speed = Math.max(.1, style.bgSpeed || 1);
	if (!(span > .05) || !(duration > 0) || !scenes.length) return [];
	const visible = scenes.filter((s, i) => (scenes[i + 1]?.start ?? length) > start && s.start < end);
	const out = [];
	for (let loop = 0; out.length < limit; loop++) {
		const base = loop * span / speed;
		if (base >= duration) break;
		for (const scene of visible) {
			const t = base + Math.max(0, scene.start - start) / speed;
			if (t < duration && out.length < limit) out.push({
				t,
				band: scene.band
			});
		}
	}
	return out;
}
// src/lib/lyrics/parse.ts
var line = (text, start = null, end = null, words = null) => ({
	id: uid(),
	text,
	start,
	end,
	words
});
/** "1:23.45", "01:23:45.678", "83.2" -> seconds (NaN when malformed). */
function parseTimestamp(raw) {
	const parts = raw.trim().replace(",", ".").split(":");
	if (parts.length > 3 || parts.some((p) => p === "" || Number.isNaN(Number(p)))) return NaN;
	return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}
var LRC_TIME = /\[(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)\]/g;
var LRC_META = /^\[([a-z#]+):(.*)\]$/i;
var LRC_WORD = /<(\d{1,3}:\d{1,2}(?:\.\d{1,3})?)>/g;
/** [mm:ss:xx] is a legal (if rare) LRC timestamp; normalise it to mm:ss.xx. */
var lrcTime = (raw) => {
	const m = raw.match(/^(\d+):(\d+)[.:](\d+)$/);
	return m ? Number(m[1]) * 60 + Number(m[2]) + Number(`0.${m[3]}`) : parseTimestamp(raw);
};
function parseEnhancedWords(body, lineStart) {
	if (!LRC_WORD.test(body)) return {
		text: body.trim(),
		words: null
	};
	LRC_WORD.lastIndex = 0;
	const marks = [];
	for (const m of body.matchAll(LRC_WORD)) marks.push({
		t: parseTimestamp(m[1]),
		at: m.index,
		len: m[0].length
	});
	const words = [];
	const lead = body.slice(0, marks[0].at).trim();
	if (lead) words.push({
		text: lead,
		start: lineStart,
		end: marks[0].t
	});
	marks.forEach((mark, i) => {
		const chunk = body.slice(mark.at + mark.len, marks[i + 1]?.at ?? body.length).trim();
		if (!chunk) {
			if (words.length) words[words.length - 1].end = mark.t;
			return;
		}
		words.push({
			text: chunk,
			start: mark.t,
			end: marks[i + 1]?.t ?? NaN
		});
	});
	const out = [];
	words.forEach((w, i) => {
		const end = Number.isNaN(w.end) ? words[i + 1]?.start ?? w.start + .4 : w.end;
		const parts = w.text.split(/\s+/);
		const step = (end - w.start) / parts.length;
		parts.forEach((p, k) => out.push({
			text: p,
			start: w.start + step * k,
			end: w.start + step * (k + 1)
		}));
	});
	return {
		text: out.map((w) => w.text).join(" "),
		words: out.length ? out : null
	};
}
function parseLrc(text) {
	const result = {
		lines: [],
		source: "lrc"
	};
	let offset = 0;
	const entries = [];
	for (const rawLine of text.split(/\r?\n/)) {
		const raw = rawLine.trim();
		if (!raw) continue;
		const meta = raw.match(LRC_META);
		if (meta && !/^\d/.test(meta[1])) {
			const key = meta[1].toLowerCase();
			const value = meta[2].trim();
			if (key === "ti") result.title = value;
			else if (key === "ar") result.artist = value;
			else if (key === "offset") offset = (Number(value) || 0) / 1e3;
			continue;
		}
		const stamps = [...raw.matchAll(LRC_TIME)].map((m) => lrcTime(m[1])).filter((n) => !Number.isNaN(n));
		if (!stamps.length) continue;
		const body = raw.replace(LRC_TIME, "").trim();
		for (const start of stamps) entries.push({
			start,
			body
		});
	}
	entries.sort((a, b) => a.start - b.start);
	for (const e of entries) {
		const start = Math.max(0, e.start - offset);
		if (!e.body) {
			const prev = result.lines[result.lines.length - 1];
			if (prev && prev.end === null && prev.start !== null && start > prev.start) prev.end = start;
			continue;
		}
		const { text: clean, words } = parseEnhancedWords(e.body, e.start);
		if (!clean) continue;
		const shifted = words?.map((w) => ({
			...w,
			start: Math.max(0, w.start - offset),
			end: Math.max(0, w.end - offset)
		})) ?? null;
		result.lines.push(line(clean, start, shifted ? shifted[shifted.length - 1].end : null, shifted));
	}
	return result;
}
var SRT_RANGE = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;
function parseSrt(text) {
	const lines = [];
	for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
		const rows = block.split("\n").map((r) => r.trim());
		const at = rows.findIndex((r) => SRT_RANGE.test(r));
		if (at < 0) continue;
		const m = rows[at].match(SRT_RANGE);
		const start = parseTimestamp(m[1]);
		const end = parseTimestamp(m[2]);
		const body = rows.slice(at + 1).join(" ").replace(/<[^>]+>|\{\\[^}]*\}/g, "").replace(/\s+/g, " ").trim();
		if (!body || Number.isNaN(start) || Number.isNaN(end)) continue;
		lines.push(line(body, start, end > start ? end : null));
	}
	lines.sort((a, b) => a.start - b.start);
	return {
		lines,
		source: "srt"
	};
}
/** Names of song sections, with an optional number, repeat count or colon: "Verse 2", "Chorus x2:". */
var SECTION_NAME = /^(verse|chorus|bridge|intro|outro|pre-?chorus|post-?chorus|hook|refrain|interlude|instrumental|solo)(\s*\d+)?(\s*x\s*\d+)?\s*:?$/i;
/** True for a row that only names a section, bare or in [brackets] or (parentheses). */
var isSectionHeader = (row) => {
	const bracketed = /^[[(].*[\])]$/.test(row);
	return SECTION_NAME.test(bracketed ? row.slice(1, -1).trim() : row);
};
/**
* Plain pasted lyrics: one line per row. Section headers ("[Chorus]", "Verse 2:") are dropped, but a
* sung line in brackets or parentheses ("(ooh, ooh)", "[Hey!]") is lyrics and is kept.
*/
function parsePlain(text) {
	return {
		lines: text.split(/\r?\n/).map((r) => r.trim()).filter((r) => r && !isSectionHeader(r)).map((r) => line(r)),
		source: "paste"
	};
}
function detectFormat(text, filename = "") {
	const name = filename.toLowerCase();
	if (name.endsWith(".srt") || name.endsWith(".vtt")) return "srt";
	if (name.endsWith(".lrc")) return "lrc";
	if (SRT_RANGE.test(text)) return "srt";
	LRC_TIME.lastIndex = 0;
	if (LRC_TIME.test(text)) {
		LRC_TIME.lastIndex = 0;
		return "lrc";
	}
	return "plain";
}
/** Parses any supported format, detecting it from the content (and file name when given). */
function parseLyrics(text, filename = "") {
	const format = detectFormat(text, filename);
	return format === "srt" ? parseSrt(text) : format === "lrc" ? parseLrc(text) : parsePlain(text);
}
var pad = (n, width = 2) => String(n).padStart(width, "0");
function lrcStamp(t) {
	const cs = Math.round(Math.max(0, t) * 100);
	return `${pad(Math.floor(cs / 6e3))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}
function srtStamp(t) {
	const ms = Math.round(Math.max(0, t) * 1e3);
	return `${pad(Math.floor(ms / 36e5))}:${pad(Math.floor(ms / 6e4) % 60)}:${pad(Math.floor(ms / 1e3) % 60)},${pad(ms % 1e3, 3)}`;
}
/** Serialises timed lines as LRC. Gaps longer than `gap` seconds get an empty timestamp. */
function toLrc(lines, meta = {}, gap = 1.5) {
	const out = [];
	if (meta.title) out.push(`[ti:${meta.title}]`);
	if (meta.artist) out.push(`[ar:${meta.artist}]`);
	out.push("[re:LYRICFLOW]");
	lines.forEach((l, i) => {
		out.push(`[${lrcStamp(l.start)}]${l.text}`);
		const next = lines[i + 1];
		if (!next || next.start - l.end > gap) out.push(`[${lrcStamp(l.end)}]`);
	});
	return out.join("\n") + "\n";
}
function toSrt(lines) {
	return lines.map((l, i) => `${i + 1}\n${srtStamp(l.start)} --> ${srtStamp(l.end)}\n${l.text}\n`).join("\n");
}
// src/lib/project.ts
var TRACK_IDS = [
	"V1",
	"V2",
	"T1",
	"T2",
	"T3"
];
var defaultTracks = () => Object.fromEntries(TRACK_IDS.map((id) => [id, {
	hidden: false,
	locked: false
}]));
var num = (v, fallback) => typeof v === "number" && Number.isFinite(v) ? v : fallback;
function cleanClips(input) {
	if (!Array.isArray(input)) return [];
	return input.filter((c) => c && typeof c.id === "string" && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start).map((c) => ({
		id: c.id,
		track: c.track === "T3" ? "T3" : "T2",
		text: typeof c.text === "string" ? c.text : "",
		start: c.start,
		end: c.end,
		posX: num(c.posX, .5),
		posY: num(c.posY, .2),
		fontSize: num(c.fontSize, 4),
		color: typeof c.color === "string" ? c.color : "#ffffff",
		presetId: typeof c.presetId === "string" ? c.presetId : null,
		fontFamily: typeof c.fontFamily === "string" && c.fontFamily ? c.fontFamily : null,
		motion: cleanMotion(c.motion),
		keyframes: cleanTracks(c.keyframes).filter((k) => isMotionProp(k.prop)),
		react: c.react === true
	}));
}
function cleanFonts(input) {
	if (!Array.isArray(input)) return [];
	return input.filter((f) => f && typeof f.id === "string" && typeof f.family === "string" && f.family.startsWith("LF ")).slice(0, 24).map((f) => ({
		id: f.id,
		family: f.family,
		name: typeof f.name === "string" ? f.name : f.family
	}));
}
function createProject(name = "") {
	const now = Date.now();
	return {
		id: uid(),
		name: name.trim() || "Untitled video",
		createdAt: now,
		updatedAt: now,
		title: "",
		artist: "",
		audio: null,
		background: null,
		duration: 0,
		lines: [],
		lyricsSource: null,
		style: structuredClone(DEFAULT_STYLE),
		output: structuredClone(DEFAULT_OUTPUT),
		director: null,
		keyframes: [],
		customPresets: [],
		clips: [],
		tracks: defaultTracks(),
		fonts: []
	};
}
/** A finite time in seconds, or null when the value is missing or malformed. */
var time = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
function cleanWords(input) {
	if (!Array.isArray(input)) return null;
	const words = input.filter((w) => w && typeof w.text === "string" && time(w.start) !== null && time(w.end) !== null).map((w) => ({
		text: w.text,
		start: w.start,
		end: w.end
	}));
	return words.length ? words : null;
}
/**
* Keeps a style value only when it has the type of the default it replaces, so a damaged or
* hand-edited project file falls back to the default instead of feeding NaN or a string to the renderer.
*/
function cleanStyle(input) {
	const style = structuredClone(DEFAULT_STYLE);
	if (!input || typeof input !== "object") return style;
	const src = input;
	for (const key of Object.keys(style)) {
		const value = src[key];
		const fallback = style[key];
		if (typeof value === typeof fallback && (typeof value !== "number" || Number.isFinite(value))) style[key] = value;
	}
	return style;
}
/** Fills in fields added in later app versions so old saves keep loading, and repairs malformed values. */
function normaliseProject(p) {
	const base = createProject();
	return {
		...base,
		...p,
		lines: (p.lines ?? []).map((l) => ({
			id: typeof l.id === "string" ? l.id : uid(),
			text: typeof l.text === "string" ? l.text : "",
			start: time(l.start),
			end: time(l.end),
			words: cleanWords(l.words),
			presetId: typeof l.presetId === "string" ? l.presetId : null
		})),
		style: cleanStyle(p.style),
		output: {
			...base.output,
			...p.output
		},
		director: p.director ?? null,
		keyframes: cleanTracks(p.keyframes),
		customPresets: cleanPresets(p.customPresets),
		clips: cleanClips(p.clips),
		fonts: cleanFonts(p.fonts),
		thumb: typeof p.thumb === "string" && p.thumb.startsWith("data:image/") && p.thumb.length < 2e5 ? p.thumb : void 0,
		tracks: Object.fromEntries(TRACK_IDS.map((id) => [id, {
			hidden: Boolean(p.tracks?.[id]?.hidden),
			locked: Boolean(p.tracks?.[id]?.locked)
		}]))
	};
}
var SAMPLE = [
	"Your lyrics appear here",
	"in time with every word",
	"Pick a preset",
	"and make it yours"
];
/** Placeholder lines so the Style step has something to show before any lyrics are synced. */
function sampleLines(duration) {
	const length = 3;
	const count = Math.min(240, Math.max(SAMPLE.length, Math.floor((duration || 12) / length)));
	return Array.from({ length: count }, (_, index) => {
		const text = SAMPLE[index % SAMPLE.length];
		const start = .3 + index * length;
		const words = text.split(" ");
		const step = 1.9 / words.length;
		return {
			id: `sample-${index}`,
			index,
			text,
			start,
			end: start + length - .35,
			words: words.map((w, k) => ({
				text: w,
				start: start + .15 + k * step,
				end: start + .15 + (k + 1) * step
			}))
		};
	});
}
// src/lib/stores/studio.svelte.ts
var round2 = (t) => Math.round(t * 100) / 100;
var MAX_AUDIO_BYTES = 419430400;
var MAX_BACKGROUND_BYTES = 838860800;
var Studio = class {
	project = null;
	loading = false;
	loadError = "";
	saveState = "saved";
	step = "media";
	/** Which workspace the project page shows. Both edit the same project. */
	mode = "studio";
	audioState = "none";
	/** What is happening to the song right now, e.g. "Analysing…". */
	audioNote = "";
	audioBuffer = null;
	analysis = null;
	backgroundState = "none";
	background = null;
	backgroundBlob = null;
	backgroundUrl = "";
	/** Scene changes found in a video background (null for images, and until the scan has finished). */
	videoScan = null;
	scanToken = 0;
	directorBefore = null;
	get canRevertDirector() {
		return this.directorBefore !== null;
	}
	transport = new Transport();
	time = 0;
	playing = false;
	volume = 1;
	selectedId = null;
	tapping = false;
	/** Index (in `project.lines`) of the line the next tap will stamp. */
	tapIndex = 0;
	transcribing = false;
	/** What the running transcription is doing; null when the provider reports nothing. */
	transcribeProgress = null;
	undoStack = [];
	redoStack = [];
	selectedClipId = null;
	/** Every selected line / clip (shift-click adds). `selectedId` and `selectedClipId` are the last ones picked. */
	lineSel = [];
	clipSel = [];
	selectedKey = null;
	/** Timeline drags snap to beats, the playhead and other edges. */
	snapping = true;
	/** Bumped when fonts finish loading so the preview re-measures text. */
	fontEpoch = 0;
	/** Resolution of the live preview relative to what is displayed. The export is never affected. */
	previewQuality = "high";
	/** Set by the preview: the canvas a project thumbnail is taken from. */
	thumbSource = null;
	saveTimer = null;
	raf = 0;
	openToken = 0;
	transcribeAbort = null;
	editSnapshot = null;
	burstTimer = null;
	constructor() {
		this.transport.onended = () => {
			this.playing = false;
			this.time = this.transport.time;
			if (this.tapping) this.stopTapping();
		};
	}
	get duration() {
		return this.project?.duration ?? 0;
	}
	#timed = derived(
		/** Lines with complete timing, in song order. */
		() => this.project ? resolveLines(this.project.lines, this.project.duration) : []
	);
	get timed() {
		return this.#timed();
	}
	set timed($$value) {
		return this.#timed($$value);
	}
	#previewLines = derived(() => this.timed.length ? this.timed : sampleLines(this.duration));
	get previewLines() {
		return this.#previewLines();
	}
	set previewLines($$value) {
		return this.#previewLines($$value);
	}
	get usingSampleLines() {
		return this.timed.length === 0;
	}
	get lineCount() {
		return this.project?.lines.length ?? 0;
	}
	get syncedCount() {
		return this.project?.lines.filter((l) => l.start !== null).length ?? 0;
	}
	#stepDone = derived(() => ({
		media: this.audioState === "ready",
		lyrics: this.lineCount > 0,
		sync: this.lineCount > 0 && this.syncedCount === this.lineCount,
		style: false,
		motion: false,
		export: false
	}));
	get stepDone() {
		return this.#stepDone();
	}
	set stepDone($$value) {
		return this.#stepDone($$value);
	}
	#resolvedClips = derived(() => {
		const p = this.project;
		if (!p) return [];
		const base = p.style;
		return p.clips.filter((c) => c.text.trim() !== "" && c.end > c.start).map((c, index) => ({
			id: c.id,
			track: c.track,
			line: {
				id: c.id,
				index,
				text: c.text.trim(),
				start: c.start,
				end: c.end,
				words: distributeWords(c.text, c.start, c.end),
				presetId: c.presetId
			},
			style: {
				...base,
				...c.fontFamily ? {
					fontFamily: c.fontFamily,
					fontWeight: nearestWeight(c.fontFamily, base.fontWeight)
				} : {},
				posX: c.posX,
				posY: c.posY,
				fontSize: c.fontSize,
				color: c.color,
				align: "center",
				maxWidth: .9,
				...NO_MOTION,
				...c.motion
			},
			keyframes: c.keyframes?.length ? snapshot(c.keyframes) : void 0,
			react: c.react === true
		}));
	});
	get resolvedClips() {
		return this.#resolvedClips();
	}
	set resolvedClips($$value) {
		return this.#resolvedClips($$value);
	}
	#motionStyle = derived(() => {
		const live = this.liveStyle;
		const clip = this.selectedClipId ? this.project?.clips.find((c) => c.id === this.selectedClipId) : void 0;
		if (!live || !clip) return live;
		return applyKeyframes({
			...live,
			...NO_MOTION,
			...clip.motion
		}, clip.keyframes ?? [], this.time);
	});
	get motionStyle() {
		return this.#motionStyle();
	}
	set motionStyle($$value) {
		return this.#motionStyle($$value);
	}
	#liveStyle = derived(() => this.project ? applyKeyframes(this.project.style, this.project.keyframes, this.time) : null);
	get liveStyle() {
		return this.#liveStyle();
	}
	set liveStyle($$value) {
		return this.#liveStyle($$value);
	}
	composition(lines = this.previewLines) {
		const p = this.project;
		if (!p) return null;
		return {
			lines,
			style: snapshot(p.style),
			duration: p.duration || 12,
			title: p.title,
			artist: p.artist,
			analysis: this.analysis,
			samples: this.audioBuffer ? this.audioBuffer.getChannelData(0) : null,
			sampleRate: this.audioBuffer?.sampleRate ?? 44100,
			keyframes: snapshot(p.keyframes),
			presets: snapshot(p.customPresets),
			clips: this.resolvedClips,
			hidden: Object.fromEntries(Object.entries(p.tracks).map(([id, track]) => [id, track.hidden]))
		};
	}
	async open(id) {
		await this.close();
		const token = ++this.openToken;
		this.loading = true;
		this.loadError = "";
		try {
			const found = await db.getProject(id);
			if (token !== this.openToken) return;
			if (!found) {
				this.loadError = "This project does not exist on this device. It may have been deleted.";
				return;
			}
			this.project = normaliseProject(found);
			this.saveState = "saved";
			this.step = !found.audio ? "media" : !found.lines?.length ? "lyrics" : found.lines.some((l) => l.start === null) ? "sync" : "style";
			this.restoreFonts(token).then(() => this.loadFont());
			if (found.audio) this.restoreAudio(found.audio, token);
			if (found.background) this.restoreBackground(found.background, token);
		} catch (err) {
			this.loadError = errorMessage(err);
		} finally {
			if (token === this.openToken) this.loading = false;
		}
	}
	/** Saves pending changes and releases media. */
	async close() {
		this.openToken++;
		await this.flush();
		this.pause();
		this.stopTapping();
		this.transcribeAbort?.abort();
		this.transport.load(null);
		this.releaseBackground();
		for (const f of this.project?.fonts ?? []) unregisterFont(f.family);
		this.project = null;
		this.audioBuffer = null;
		this.analysis = null;
		this.audioState = "none";
		this.audioNote = "";
		this.time = 0;
		this.select(null);
		this.undoStack = [];
		this.redoStack = [];
		this.directorBefore = null;
	}
	/** Marks the project as changed and schedules an auto-save. */
	touch() {
		if (!this.project) return;
		this.project.updatedAt = Date.now();
		this.saveState = "dirty";
		if (this.saveTimer) clearTimeout(this.saveTimer);
		if (settings.value.autosave) this.saveTimer = setTimeout(() => void this.save(), 900);
	}
	async save(manual = false) {
		if (!this.project) return;
		if (this.saveTimer) clearTimeout(this.saveTimer);
		this.saveTimer = null;
		this.saveState = "saving";
		this.captureThumb();
		try {
			await db.putProject(snapshot(this.project));
			if (this.saveState === "saving") this.saveState = "saved";
			if (manual) toasts.success("Project saved");
		} catch (err) {
			this.saveState = "error";
			toasts.error(`Could not save: ${errorMessage(err)}`);
		}
	}
	/** A small picture of the preview for the project list. Skipped silently when the canvas cannot be read. */
	captureThumb() {
		const source = this.thumbSource?.();
		if (!this.project || !source || !source.width || !source.height) return;
		try {
			const canvas = document.createElement("canvas");
			const scale = Math.min(240 / source.width, 240 / source.height);
			canvas.width = Math.max(2, Math.round(source.width * scale));
			canvas.height = Math.max(2, Math.round(source.height * scale));
			canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
			const url = canvas.toDataURL("image/jpeg", .7);
			if (url.startsWith("data:image/jpeg") && url.length < 2e5) this.project.thumb = url;
		} catch {}
	}
	async flush() {
		if (this.project && this.saveState === "dirty") await this.save();
	}
	async storeAsset(file, kind, previous) {
		const ref = {
			id: uid(),
			kind,
			name: file.name,
			type: file.type,
			size: file.size
		};
		await db.putAsset({
			...ref,
			projectId: this.project.id,
			blob: file
		});
		if (previous) await db.deleteAsset(previous.id).catch(() => void 0);
		return ref;
	}
	async importAudio(file) {
		const p = this.project;
		if (!p) return;
		if (!isAudioFile(file)) return toasts.error("That is not an audio file. Use MP3, WAV, FLAC, M4A or OGG.");
		if (file.size > MAX_AUDIO_BYTES) return toasts.error("That audio file is larger than 400 MB.");
		this.pause();
		const token = this.openToken;
		try {
			const buffer = await this.decode(file);
			if (token !== this.openToken) return;
			p.audio = await this.storeAsset(file, "audio", p.audio);
			p.duration = buffer.duration;
			const guess = guessSongMeta(file.name);
			if (!p.title) p.title = guess.title;
			if (!p.artist) p.artist = guess.artist;
			if (p.name === "Untitled video" && guess.title) p.name = guess.title;
			this.touch();
			await this.save();
		} catch (err) {
			if (token !== this.openToken) return;
			this.audioState = this.audioBuffer ? "ready" : "error";
			this.audioNote = this.audioBuffer ? "" : errorMessage(err);
			toasts.error(errorMessage(err));
		}
	}
	/** Decodes and analyses a song blob and makes it the transport's source. */
	async decode(blob) {
		this.audioState = "loading";
		this.audioNote = "Decoding audio…";
		const { buffer } = await decodeAudio(blob, () => this.audioNote = "The browser cannot decode this format. Loading FFmpeg to convert it (about 32 MB, first time only)…");
		this.audioNote = "Analysing waveform and beats…";
		const analysis = await analyseAudio(buffer);
		this.audioBuffer = buffer;
		this.analysis = analysis;
		this.transport.load(buffer);
		this.transport.volume = this.volume;
		this.time = 0;
		this.audioState = "ready";
		this.audioNote = "";
		return buffer;
	}
	async restoreAudio(ref, token) {
		try {
			this.audioState = "loading";
			this.audioNote = "Loading song…";
			const asset = await db.getAsset(ref.id);
			if (token !== this.openToken) return;
			if (!asset) throw new Error("The song file is missing from local storage. Import it again.");
			const buffer = await this.decode(asset.blob);
			if (token !== this.openToken) return;
			if (this.project && Math.abs(this.project.duration - buffer.duration) > .01) this.project.duration = buffer.duration;
		} catch (err) {
			if (token !== this.openToken) return;
			this.audioState = "error";
			this.audioNote = errorMessage(err);
		}
	}
	async importBackground(file) {
		const p = this.project;
		if (!p) return;
		const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : null;
		if (!kind) return toasts.error("Use an image (JPG, PNG, WebP…) or a video (MP4, WebM, MOV) for the background.");
		if (file.size > MAX_BACKGROUND_BYTES) return toasts.error("That background file is larger than 800 MB.");
		const token = this.openToken;
		try {
			await this.loadBackground(file, kind);
			if (token !== this.openToken) return;
			p.background = await this.storeAsset(file, kind, p.background);
			this.touch();
			await this.save();
		} catch (err) {
			if (token !== this.openToken) return;
			this.backgroundState = this.background ? "ready" : p.background ? "error" : "none";
			toasts.error(errorMessage(err));
		}
	}
	async loadBackground(blob, kind) {
		this.backgroundState = "loading";
		let next;
		let url = "";
		if (kind === "image") {
			let bitmap;
			try {
				bitmap = await createImageBitmap(blob);
			} catch {
				throw new Error("This image could not be decoded by the browser.");
			}
			next = {
				kind: "image",
				source: bitmap,
				width: bitmap.width,
				height: bitmap.height
			};
			url = URL.createObjectURL(blob);
		} else {
			url = URL.createObjectURL(blob);
			const video = document.createElement("video");
			video.muted = true;
			video.loop = true;
			video.playsInline = true;
			video.preload = "auto";
			try {
				await new Promise((resolve, reject) => {
					video.onloadeddata = () => resolve();
					video.onerror = () => reject(/* @__PURE__ */ new Error("This video could not be decoded by the browser. MP4 (H.264) and WebM work best."));
					video.src = url;
				});
			} catch (err) {
				URL.revokeObjectURL(url);
				throw err;
			}
			next = {
				kind: "video",
				source: video
			};
		}
		this.releaseBackground();
		this.background = next;
		this.backgroundBlob = blob;
		this.backgroundUrl = url;
		this.backgroundState = "ready";
		if (kind === "video") this.scanVideo(url);
	}
	/**
	* Looks for scene changes in the background video by comparing small frames taken at regular
	* intervals (at most 150 of them, on a second decoder so the preview is not disturbed).
	*/
	async scanVideo(url) {
		const token = ++this.scanToken;
		const video = document.createElement("video");
		video.muted = true;
		video.playsInline = true;
		video.preload = "auto";
		try {
			await new Promise((resolve, reject) => {
				video.onloadeddata = () => resolve();
				video.onerror = () => reject(/* @__PURE__ */ new Error("unreadable"));
				video.src = url;
			});
			const length = video.duration;
			if (!Number.isFinite(length) || length < 2) return void (this.videoScan = {
				cuts: [],
				length: Number.isFinite(length) ? length : 0,
				samples: 0,
				step: 0
			});
			const step = Math.max(.5, length / 150);
			const canvas = document.createElement("canvas");
			canvas.width = 48;
			canvas.height = 27;
			const ctx = canvas.getContext("2d", { willReadFrequently: true });
			if (!ctx) return;
			const signatures = [];
			const times = [];
			const bands = [];
			for (let t = 0; t < length - .05; t += step) {
				if (token !== this.scanToken) return;
				await new Promise((resolve) => {
					const done = () => {
						clearTimeout(timer);
						video.removeEventListener("seeked", done);
						resolve();
					};
					const timer = setTimeout(done, 1500);
					video.addEventListener("seeked", done);
					video.currentTime = t;
				});
				ctx.drawImage(video, 0, 0, 48, 27);
				const pixels = ctx.getImageData(0, 0, 48, 27).data;
				signatures.push(frameSignature(pixels, 48, 27));
				const frame = analyseFrame(pixels, 48, 27);
				bands.push(frame.confident ? frame.calmest : null);
				times.push(t);
			}
			if (token !== this.scanToken) return;
			const cuts = detectCuts(signatures, times).map(round2);
			this.videoScan = {
				cuts,
				length,
				samples: times.length,
				step: round2(step),
				scenes: summariseScenes(times, cuts, bands)
			};
		} catch {
			if (token === this.scanToken) this.videoScan = {
				cuts: [],
				length: 0,
				samples: 0,
				step: 0
			};
		} finally {
			video.removeAttribute("src");
			video.load();
		}
	}
	/**
	* Moves the lyrics to the calm third of each scene of the background video, as hold keyframes on
	* the vertical offset (so they jump with the cut). Scenes without a clearly calm third keep the
	* position of the scene before them. Replaces existing vertical-position keyframes.
	*/
	followVideoScenes() {
		const p = this.project;
		const scan = this.videoScan;
		if (!p || !scan?.scenes || !scan.cuts.length) return void toasts.push("No scene changes were found in the background video.");
		if (this.locked("T1")) return void toasts.push("Track T1 is locked.");
		const moments = scenesOnTimeline(scan.scenes, scan.length, p.style, p.duration);
		let tracks = p.keyframes.filter((k) => k.prop !== "textY");
		let last = null;
		let keys = 0;
		for (const moment of moments) {
			if (!moment.band) continue;
			const offset = round2(BAND_POS[moment.band] - p.style.posY);
			if (offset === last) continue;
			tracks = setKey(tracks, "textY", round2(moment.t), offset, uid(), "hold");
			last = offset;
			keys++;
		}
		if (keys < 2) return void toasts.push("The scenes of this video have no clearly different calm areas, so the lyrics stay where they are.");
		this.checkpoint();
		p.keyframes = tracks;
		if (this.selectedKey?.prop === "textY") this.selectedKey = null;
		this.touch();
		toasts.success(`Lyrics now move to the calm part of the picture at ${keys} scene change${keys === 1 ? "" : "s"}. The keyframes are on Position Y in Motion.`);
	}
	#sceneCuts = derived(
		/** Song times at which the background video changes scene (including each loop restart). */
		() => {
			const scan = this.videoScan;
			const p = this.project;
			return scan && p ? cutsOnTimeline(scan, p.style, p.duration) : [];
		}
	);
	get sceneCuts() {
		return this.#sceneCuts();
	}
	set sceneCuts($$value) {
		return this.#sceneCuts($$value);
	}
	async restoreBackground(ref, token) {
		try {
			this.backgroundState = "loading";
			const asset = await db.getAsset(ref.id);
			if (token !== this.openToken) return;
			if (!asset) throw new Error("missing");
			await this.loadBackground(asset.blob, ref.kind);
			if (token !== this.openToken) this.releaseBackground();
		} catch {
			if (token !== this.openToken) return;
			this.backgroundState = "error";
		}
	}
	releaseBackground() {
		const bg = this.background;
		if (bg?.kind === "image" && "close" in bg.source) bg.source.close();
		if (bg?.kind === "video") {
			bg.source.pause();
			bg.source.removeAttribute("src");
			bg.source.load();
		}
		this.scanToken++;
		this.videoScan = null;
		if (this.backgroundUrl) URL.revokeObjectURL(this.backgroundUrl);
		this.background = null;
		this.backgroundBlob = null;
		this.backgroundUrl = "";
		this.backgroundState = "none";
	}
	async removeBackground() {
		const p = this.project;
		if (!p?.background) return;
		const ref = p.background;
		p.background = null;
		this.releaseBackground();
		this.touch();
		await db.deleteAsset(ref.id).catch(() => void 0);
	}
	/** Song time at which playback pauses by itself (scene preview), or null. */
	stopAt = null;
	tick = () => {
		this.time = this.transport.time;
		if (this.stopAt !== null && this.time >= this.stopAt) return this.pause();
		if (this.transport.playing) this.raf = requestAnimationFrame(this.tick);
	};
	async play() {
		if (this.audioState !== "ready" || this.playing) return;
		await this.transport.play();
		this.playing = true;
		cancelAnimationFrame(this.raf);
		this.raf = requestAnimationFrame(this.tick);
	}
	pause() {
		this.stopAt = null;
		this.transport.pause();
		this.playing = false;
		cancelAnimationFrame(this.raf);
		this.time = this.transport.time;
	}
	toggle() {
		if (this.playing) this.pause();
		else this.play();
	}
	async seek(t) {
		await this.transport.seek(clamp(t, 0, this.duration));
		this.time = this.transport.time;
	}
	nudge(delta) {
		this.seek(this.transport.time + delta);
	}
	setVolume(v) {
		this.volume = v;
		this.transport.volume = v;
	}
	snapshot() {
		const p = this.project;
		return snapshot({
			style: p?.style ?? {},
			lines: p?.lines ?? [],
			clips: p?.clips ?? [],
			keyframes: p?.keyframes ?? [],
			customPresets: p?.customPresets ?? []
		});
	}
	restore(snap) {
		const p = this.project;
		const font = `${p.style.fontFamily} ${p.style.fontWeight}`;
		p.style = snap.style;
		if (font !== `${p.style.fontFamily} ${p.style.fontWeight}`) this.loadFont();
		p.lines = snap.lines;
		p.clips = snap.clips;
		p.keyframes = snap.keyframes;
		p.customPresets = snap.customPresets;
		this.lineSel = this.lineSel.filter((id) => p.lines.some((l) => l.id === id));
		this.clipSel = this.clipSel.filter((id) => p.clips.some((c) => c.id === id));
		this.selectedId = this.lineSel[this.lineSel.length - 1] ?? null;
		this.selectedClipId = this.clipSel[this.clipSel.length - 1] ?? null;
		const key = this.selectedKey;
		if (key && !this.track(key.prop)?.keys.some((k) => k.id === key.id)) this.selectedKey = null;
	}
	/** Records the current style, lyrics, clips and keyframes so the next change can be undone. */
	checkpoint() {
		if (!this.project) return;
		this.flushBurst();
		this.undoStack = [...this.undoStack.slice(-79), this.snapshot()];
		this.redoStack = [];
	}
	/** Brackets a continuous gesture (a drag, typing in one field) into a single undo step. */
	beginEdit() {
		this.editSnapshot ??= this.snapshot();
	}
	endEdit() {
		const before = this.editSnapshot;
		this.editSnapshot = null;
		if (!before || !this.project) return;
		if (JSON.stringify(before) === JSON.stringify(this.snapshot())) return;
		this.undoStack = [...this.undoStack.slice(-79), before];
		this.redoStack = [];
		this.touch();
	}
	/** For controls without a clear end (sliders): changes within half a second are one undo step. */
	burst() {
		this.beginEdit();
		if (this.burstTimer) clearTimeout(this.burstTimer);
		this.burstTimer = setTimeout(() => this.flushBurst(), 500);
	}
	flushBurst() {
		if (!this.burstTimer) return;
		clearTimeout(this.burstTimer);
		this.burstTimer = null;
		this.endEdit();
	}
	undo() {
		this.flushBurst();
		if (!this.project || !this.undoStack.length) return;
		this.redoStack = [...this.redoStack, this.snapshot()];
		this.restore(this.undoStack[this.undoStack.length - 1]);
		this.undoStack = this.undoStack.slice(0, -1);
		this.touch();
	}
	redo() {
		this.flushBurst();
		if (!this.project || !this.redoStack.length) return;
		this.undoStack = [...this.undoStack, this.snapshot()];
		this.restore(this.redoStack[this.redoStack.length - 1]);
		this.redoStack = this.redoStack.slice(0, -1);
		this.touch();
	}
	/** Replaces the lyrics. Plain text with an unchanged line count keeps the existing timing. */
	setLyrics(parsed) {
		const p = this.project;
		if (!p) return;
		if (!parsed.lines.length) {
			toasts.error("No lyric lines were found in that text.");
			return;
		}
		this.checkpoint();
		const keepTiming = parsed.source === "paste" && parsed.lines.length === p.lines.length && p.lines.some((l) => l.start !== null);
		p.lines = keepTiming ? parsed.lines.map((l, i) => ({
			...l,
			start: p.lines[i].start,
			end: p.lines[i].end,
			words: l.text === p.lines[i].text ? p.lines[i].words : null
		})) : parsed.lines;
		p.lyricsSource = parsed.source;
		if (parsed.title && !p.title) p.title = parsed.title;
		if (parsed.artist && !p.artist) p.artist = parsed.artist;
		this.select(null);
		this.touch();
		const timedCount = p.lines.filter((l) => l.start !== null).length;
		toasts.success(timedCount === p.lines.length ? `${p.lines.length} lines loaded with timing.` : keepTiming || timedCount ? `${p.lines.length} lines loaded, ${timedCount} with timing.` : `${p.lines.length} lines loaded. Sync them to the song next.`);
	}
	importLyricsText(text, filename = "") {
		this.setLyrics(parseLyrics(text, filename));
	}
	/** Lyrics as editable plain text, one line per row. */
	get lyricsText() {
		return this.project?.lines.map((l) => l.text).join("\n") ?? "";
	}
	async transcribe() {
		const buffer = this.audioBuffer;
		if (!buffer || this.transcribing) return;
		const provider = resolveTranscriber(snapshot(settings.value.transcription));
		const status = provider.availability();
		if (!status.available) return toasts.error(status.detail);
		this.transcribing = true;
		this.transcribeProgress = null;
		this.transcribeAbort = new AbortController();
		try {
			const wav = await encodeSpeechWav(buffer);
			const result = await provider.transcribe(wav, this.transcribeAbort.signal, (p) => this.transcribeProgress = p);
			this.setLyrics({
				lines: result.lines,
				source: "transcription"
			});
			if (result.note) toasts.push(result.note);
			if (!result.timed) toasts.push("The model returned text without timestamps, so the lines still need syncing.");
		} catch (err) {
			if (!(err instanceof DOMException && err.name === "AbortError")) toasts.error(errorMessage(err));
		} finally {
			this.transcribing = false;
			this.transcribeProgress = null;
			this.transcribeAbort = null;
		}
	}
	cancelTranscription() {
		this.transcribeAbort?.abort();
	}
	line(id) {
		return this.project?.lines.find((l) => l.id === id);
	}
	setLineText(id, text) {
		const l = this.line(id);
		if (!l || l.text === text) return;
		l.text = text;
		if (l.words && l.words.length !== text.trim().split(/\s+/).filter(Boolean).length) l.words = null;
		else if (l.words) {
			const parts = text.trim().split(/\s+/);
			l.words = l.words.map((w, i) => ({
				...w,
				text: parts[i]
			}));
		}
	}
	addLineAfter(id) {
		const p = this.project;
		this.checkpoint();
		const fresh = {
			id: uid(),
			text: "",
			start: null,
			end: null,
			words: null
		};
		const at = id ? p.lines.findIndex((l) => l.id === id) + 1 : p.lines.length;
		p.lines.splice(at, 0, fresh);
		this.touch();
		return fresh.id;
	}
	removeLine(id) {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = p.lines.filter((l) => l.id !== id);
		if (this.lineSel.includes(id)) this.select(null);
		this.touch();
	}
	/** Timeline gestures. Callers bracket them with beginEdit/endEdit. */
	moveLine(id, start, end) {
		const l = this.line(id);
		if (!l || l.start === null) return;
		const delta = start - l.start;
		l.words = l.words?.map((w) => ({
			...w,
			start: w.start + delta,
			end: w.end + delta
		})) ?? null;
		l.start = start;
		l.end = end;
	}
	setLineStart(id, start) {
		const l = this.line(id);
		if (!l) return;
		l.start = Math.max(0, Math.min(this.duration, start));
		if (l.end !== null && l.end <= l.start + .1) l.end = null;
		l.words = null;
	}
	setLineEnd(id, end) {
		const l = this.line(id);
		if (!l || l.start === null) return;
		l.end = end === null ? null : Math.max(l.start + .15, Math.min(this.duration, end));
		l.words = null;
	}
	/** Stamps the selected line with the current playhead position. */
	stampLine(id) {
		this.checkpoint();
		this.setLineStart(id, Math.round(this.transport.time * 100) / 100);
		this.touch();
	}
	clearLineTiming(id) {
		const l = this.line(id);
		if (!l) return;
		this.checkpoint();
		l.start = null;
		l.end = null;
		l.words = null;
		this.touch();
	}
	/** Spreads the lines over the song by length and loudness. A starting point, not alignment. */
	estimate() {
		const p = this.project;
		if (!p || !p.lines.length || !p.duration) return;
		this.checkpoint();
		p.lines = estimateTiming(snapshot(p.lines), p.duration, this.analysis ? this.analysis.vocal && this.analysis.bandRate ? {
			energy: this.analysis.vocal,
			rate: this.analysis.bandRate
		} : {
			energy: this.analysis.energy,
			rate: this.analysis.energyRate
		} : void 0);
		this.touch();
		toasts.push("Timing estimated from line lengths and where the voice range is active. It is a starting point: play it back and correct lines by tapping or dragging.");
	}
	/** Pulls line starts onto the nearest detected beat when one is close. Lines far from any beat stay put. */
	snapToBeats() {
		const p = this.project;
		const beats = this.analysis?.beats;
		if (!p || !beats?.length) return void toasts.push("No beats were detected in this song, so there is nothing to snap to.");
		const result = snapLinesToBeats(snapshot(p.lines), beats);
		if (!result.moved) return void toasts.push("Every timed line already sits on a beat, or no beat is close enough (180 ms).");
		this.checkpoint();
		p.lines = result.lines;
		this.touch();
		toasts.success(`${result.moved} line${result.moved === 1 ? "" : "s"} moved onto the nearest beat.`);
	}
	shiftAll(delta) {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = shiftLines(snapshot(p.lines), delta);
		this.touch();
	}
	clearAllTiming() {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = p.lines.map((l) => ({
			...l,
			start: null,
			end: null,
			words: null
		}));
		this.touch();
	}
	/** Tap-sync: the song plays and each tap stamps the start of the next line. */
	async startTapping(from) {
		const p = this.project;
		if (!p || !p.lines.length || this.audioState !== "ready") return;
		const firstUnsynced = p.lines.findIndex((l) => l.start === null);
		const index = clamp(from ?? (firstUnsynced < 0 ? 0 : firstUnsynced), 0, p.lines.length - 1);
		this.checkpoint();
		this.tapIndex = index;
		this.tapping = true;
		const previous = index > 0 ? p.lines[index - 1].start : null;
		await this.seek(index === 0 ? 0 : Math.max(0, (previous ?? this.transport.time) - 2.5));
		await this.play();
	}
	tap() {
		const p = this.project;
		if (!p || !this.tapping) return;
		const l = p.lines[this.tapIndex];
		if (!l) return this.stopTapping();
		const t = Math.round(this.transport.time * 100) / 100;
		l.start = t;
		l.end = null;
		l.words = null;
		const prev = p.lines[this.tapIndex - 1];
		if (prev && prev.end !== null && prev.end > t) prev.end = null;
		this.select({ line: l.id });
		this.tapIndex++;
		this.touch();
		if (this.tapIndex >= p.lines.length) {
			this.tapping = false;
			toasts.success("Every line is synced. Let the song play out or review it on the timeline.");
		}
	}
	/** Marks the end of the line that was tapped last (for an instrumental break). */
	tapGap() {
		const p = this.project;
		if (!p || !this.tapping) return;
		const prev = p.lines[this.tapIndex - 1];
		if (!prev || prev.start === null) return;
		const t = Math.round(this.transport.time * 100) / 100;
		if (t > prev.start + .15) prev.end = t;
		this.touch();
	}
	/** Takes back the last tap and rewinds a little. */
	untap() {
		const p = this.project;
		if (!p || !this.tapping || this.tapIndex === 0) return;
		this.tapIndex--;
		const l = p.lines[this.tapIndex];
		l.start = null;
		l.end = null;
		const prev = p.lines[this.tapIndex - 1];
		this.seek(Math.max(0, (prev?.start ?? this.transport.time) - 2));
		this.touch();
	}
	stopTapping() {
		this.tapping = false;
	}
	exportLyrics(format) {
		const p = this.project;
		if (!p || !this.timed.length) return;
		const name = slug(p.title || p.name);
		if (format === "lrc") downloadText(`${name}.lrc`, toLrc(this.timed, {
			title: p.title,
			artist: p.artist
		}));
		else downloadText(`${name}.srt`, toSrt(this.timed));
	}
	async loadFont() {
		const p = this.project;
		if (!p) return;
		const families = new Set(p.clips.map((c) => c.fontFamily).filter((f) => Boolean(f)));
		await Promise.all([ensureFont(p.style.fontFamily, p.style.fontWeight), ...[...families].map((f) => ensureFont(f, nearestWeight(f, p.style.fontWeight)))]);
		this.fontEpoch++;
	}
	/** Registers the project's imported font files again after it is opened. */
	async restoreFonts(token) {
		const p = this.project;
		if (!p?.fonts.length) return;
		const lost = [];
		for (const font of snapshot(p.fonts)) try {
			const asset = await db.getAsset(font.id);
			if (token !== this.openToken) return;
			if (!asset) throw new Error("missing");
			await registerFont(font.family, asset.blob);
		} catch {
			lost.push(font.name);
		}
		if (token === this.openToken && lost.length) toasts.error(`Imported font${lost.length === 1 ? "" : "s"} could not be loaded: ${lost.join(", ")}. A fallback font is shown; import the file again.`);
	}
	/** Adds a font file (TTF, OTF, WOFF, WOFF2) to the project and switches the lyrics to it. */
	async importFont(file) {
		const p = this.project;
		if (!p) return;
		if (!FONT_FILE.test(file.name)) return void toasts.error("Use a TTF, OTF, WOFF or WOFF2 font file.");
		if (file.size > 20971520) return void toasts.error("That font file is larger than 20 MB.");
		if (p.fonts.length >= 24) return void toasts.error("This project already has 24 imported fonts. Remove one first.");
		const token = this.openToken;
		const family = importedFamily(file.name, p.fonts.map((f) => f.family));
		try {
			await registerFont(family, file);
			if (token !== this.openToken) return unregisterFont(family);
			const ref = await this.storeAsset(file, "font", null);
			p.fonts.push({
				id: ref.id,
				family,
				name: file.name
			});
			this.setStyle({
				fontFamily: family,
				fontWeight: 400
			});
			toasts.success(`Font added: ${family.replace(/^LF /, "")}. Only use fonts you are licensed to use.`);
		} catch (err) {
			unregisterFont(family);
			toasts.error(errorMessage(err));
		}
	}
	/** Removes an imported font; anything set in it goes back to the default font. */
	async removeFont(id) {
		const p = this.project;
		const font = p?.fonts.find((f) => f.id === id);
		if (!p || !font) return;
		this.checkpoint();
		p.fonts = p.fonts.filter((f) => f.id !== id);
		for (const c of p.clips) if (c.fontFamily === font.family) c.fontFamily = null;
		if (p.style.fontFamily === font.family) this.applyStyle({
			fontFamily: "Inter Variable",
			fontWeight: 700
		});
		unregisterFont(font.family);
		this.fontEpoch++;
		this.touch();
		await db.deleteAsset(id).catch(() => void 0);
	}
	/** Applies a change to the style and schedules a save. Rapid changes (a slider drag) are one undo step. */
	setStyle(patch) {
		if (!this.project) return;
		this.burst();
		this.applyStyle(patch);
	}
	/** Style change without its own undo step, for callers that already took a checkpoint. */
	applyStyle(patch) {
		const p = this.project;
		if (!p) return;
		Object.assign(p.style, patch);
		if (patch.fontFamily !== void 0 || patch.fontWeight !== void 0) {
			p.style.fontWeight = nearestWeight(p.style.fontFamily, p.style.fontWeight);
			this.loadFont();
		}
		this.touch();
	}
	applyPreset(id) {
		const preset = this.presetById(id) ?? findPreset(id);
		this.setStyle({
			...preset.style,
			presetId: preset.id
		});
	}
	/** A built-in or custom preset by id, or null. */
	presetById(id) {
		return resolvePreset(id, this.project?.customPresets);
	}
	/** Makes a custom animation that starts as a copy of `fromId` (default: the project's preset) and switches to it. */
	createCustomPreset(fromId) {
		const p = this.project;
		if (!p) return null;
		const from = this.presetById(fromId ?? p.style.presetId) ?? findPreset("fade");
		const taken = new Set(p.customPresets.map((c) => c.name));
		let n = p.customPresets.length + 1;
		while (taken.has(`Custom ${n}`)) n++;
		const preset = customFrom(from, uid(), from.id.startsWith("custom-") ? `${from.name} copy`.slice(0, 40) : `Custom ${n}`);
		this.checkpoint();
		p.customPresets.push(preset);
		this.applyStyle({ presetId: preset.id });
		return preset.id;
	}
	/** Copies an animation from the shared library into this project (or selects it when it is already here). */
	addLibraryPreset(preset) {
		const p = this.project;
		if (!p) return null;
		if (!p.customPresets.find((c) => c.id === preset.id)) {
			if (p.customPresets.length >= 64) return toasts.error("This project already has 64 custom animations."), null;
			const copy = cleanPreset(snapshot(preset));
			if (!copy) return null;
			this.checkpoint();
			p.customPresets.push(copy);
		}
		this.setStyle({ presetId: preset.id });
		return preset.id;
	}
	/** Replaces a custom animation with an edited copy. Rapid edits are one undo step. */
	updateCustomPreset(id, edit) {
		const p = this.project;
		const index = p?.customPresets.findIndex((c) => c.id === id) ?? -1;
		if (!p || index < 0) return;
		this.burst();
		const draft = p.customPresets[index];
		edit(draft);
		if (draft.layout === "single") draft.unit = "word";
		p.customPresets[index] = draft;
		this.touch();
	}
	/** Deletes a custom animation. Anything that used it falls back to the project preset or Clean Fade. */
	deleteCustomPreset(id) {
		const p = this.project;
		if (!p || !p.customPresets.some((c) => c.id === id)) return;
		this.checkpoint();
		p.customPresets = p.customPresets.filter((c) => c.id !== id);
		for (const l of p.lines) if (l.presetId === id) l.presetId = null;
		for (const c of p.clips) if (c.presetId === id) c.presetId = null;
		if (p.style.presetId === id) this.applyStyle({ presetId: "fade" });
		this.touch();
	}
	/** Plays the selected (or first) lyric line from just before it starts, to audition an animation. */
	async auditionLine() {
		const lines = this.previewLines;
		if (!lines.length || this.audioState !== "ready") return;
		const line = lines.find((l) => l.id === this.selectedId) ?? lines.find((l) => l.end > this.time) ?? lines[0];
		await this.seek(Math.max(0, line.start - .5));
		await this.play();
	}
	/** Selects one thing; with `add`, a line or clip joins (or leaves) the selection of its own kind. */
	select(target, add = false) {
		const toggle = (list, id) => list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
		if (target && "line" in target) {
			this.lineSel = add ? toggle(this.lineSel, target.line) : [target.line];
			this.clipSel = [];
			this.selectedKey = null;
		} else if (target && "clip" in target) {
			this.clipSel = add ? toggle(this.clipSel, target.clip) : [target.clip];
			this.lineSel = [];
			this.selectedKey = null;
		} else {
			this.lineSel = [];
			this.clipSel = [];
			this.selectedKey = target ? target.key : null;
		}
		this.selectedId = this.lineSel[this.lineSel.length - 1] ?? null;
		this.selectedClipId = this.clipSel[this.clipSel.length - 1] ?? null;
	}
	get hasSelection() {
		return Boolean(this.selectedId || this.selectedClipId || this.selectedKey);
	}
	locked(track) {
		return this.project?.tracks[track].locked ?? false;
	}
	toggleTrack(track, what) {
		const p = this.project;
		if (!p) return;
		p.tracks[track][what] = !p.tracks[track][what];
		this.touch();
	}
	/** Which track a selection lives on (keyframes of the lyric transform belong to T1, the rest to V2). */
	selectionTrack() {
		if (this.selectedId) return "T1";
		if (this.selectedClipId) return this.clip(this.selectedClipId)?.track ?? null;
		if (this.selectedKey) return this.selectedKey.prop.startsWith("text") ? "T1" : "V2";
		return null;
	}
	selectionLocked() {
		const track = this.selectionTrack();
		if (!track || !this.locked(track)) return false;
		toasts.push(`Track ${track} is locked.`);
		return true;
	}
	deleteSelection() {
		if (this.selectionLocked()) return;
		const p = this.project;
		if (!p) return;
		if (this.selectedKey && this.selectedClipId) return this.removeKeyframe(this.selectedKey.prop, this.selectedKey.id);
		if (this.lineSel.length || this.clipSel.length) {
			this.checkpoint();
			const gone = /* @__PURE__ */ new Set([...this.lineSel, ...this.clipSel]);
			p.lines = p.lines.filter((l) => !gone.has(l.id));
			p.clips = p.clips.filter((c) => !gone.has(c.id));
			this.select(null);
			this.touch();
		} else if (this.selectedKey) this.removeKeyframe(this.selectedKey.prop, this.selectedKey.id);
	}
	duplicateSelection() {
		if (this.selectionLocked()) return;
		if (this.selectedClipId) this.duplicateClip(this.selectedClipId);
		else if (this.selectedId) this.duplicateLine(this.selectedId);
	}
	/** Splits the selected line or clip at the playhead. */
	splitSelection() {
		if (this.selectionLocked()) return;
		if (this.selectedId) this.splitLine(this.selectedId, this.time);
		else if (this.selectedClipId) this.splitClip(this.selectedClipId, this.time);
	}
	/** Cuts a timed line in two at `t`: words sung before `t` stay, the rest become a new line. */
	splitLine(id, t) {
		const p = this.project;
		const timed = this.timed.find((l) => l.id === id);
		const stored = this.line(id);
		if (!p || !timed || !stored) return;
		if (t <= timed.start + .1 || t >= timed.end - .1) return void toasts.push("Move the playhead inside the line to split it.");
		let cut = timed.words.findIndex((w) => (w.start + w.end) / 2 >= t);
		if (cut < 0) cut = timed.words.length - 1;
		cut = Math.max(1, Math.min(timed.words.length - 1, cut));
		if (timed.words.length < 2) return void toasts.push("A one-word line cannot be split.");
		this.checkpoint();
		const at = round2(t);
		const words = splitWords(stored.text);
		const keep = stored.words && stored.words.length === words.length ? stored.words : null;
		const second = {
			id: uid(),
			text: words.slice(cut).join(" "),
			start: at,
			end: stored.end,
			words: keep ? keep.slice(cut) : null,
			presetId: stored.presetId ?? null
		};
		stored.text = words.slice(0, cut).join(" ");
		stored.words = keep ? keep.slice(0, cut) : null;
		stored.end = at;
		p.lines.splice(p.lines.indexOf(stored) + 1, 0, second);
		this.touch();
	}
	/** Joins a timed line with the one sung after it. */
	mergeLineWithNext(id) {
		const p = this.project;
		const timed = this.timed;
		const index = timed.findIndex((l) => l.id === id);
		if (!p || index < 0) return;
		const nextTimed = timed[index + 1];
		if (!nextTimed) return void toasts.push("There is no later line to merge with.");
		const a = this.line(id);
		const b = this.line(nextTimed.id);
		this.checkpoint();
		a.words = a.words && b.words && a.words.length === splitWords(a.text).length && b.words.length === splitWords(b.text).length ? [...a.words, ...b.words] : null;
		a.text = `${a.text.trim()} ${b.text.trim()}`.trim();
		a.end = b.end ?? round2(nextTimed.end);
		p.lines = p.lines.filter((l) => l.id !== b.id);
		this.touch();
	}
	/** Repeats a timed line right after itself, when there is room before the next line. */
	duplicateLine(id) {
		const p = this.project;
		const timed = this.timed;
		const index = timed.findIndex((l) => l.id === id);
		const stored = this.line(id);
		if (!p || index < 0 || !stored) return;
		const src = timed[index];
		const room = (timed[index + 1]?.start ?? p.duration) - src.end;
		if (room < .4) return void toasts.push("No room after this line for a copy. Move the next line first.");
		this.checkpoint();
		const length = Math.min(src.end - src.start, room);
		const copy = {
			id: uid(),
			text: stored.text,
			start: round2(src.end),
			end: round2(src.end + length),
			words: null,
			presetId: stored.presetId ?? null
		};
		stored.end = round2(src.end);
		p.lines.splice(p.lines.indexOf(stored) + 1, 0, copy);
		this.select({ line: copy.id });
		this.touch();
	}
	clip(id) {
		return this.project?.clips.find((c) => c.id === id);
	}
	/** Adds a clip at `start` (default: the playhead) and selects it. */
	addClip(track, start = this.time) {
		const p = this.project;
		if (!p) return null;
		if (this.locked(track)) return toasts.push(`Track ${track} is locked.`), null;
		const length = Math.min(4, Math.max(.5, (p.duration || 12) - start));
		const from = round2(Math.max(0, Math.min(start, (p.duration || 12) - length)));
		this.checkpoint();
		const clip = {
			id: uid(),
			track,
			text: track === "T2" ? "Secondary text" : "Decorative text",
			start: from,
			end: round2(from + length),
			posX: .5,
			posY: track === "T2" ? .18 : .9,
			fontSize: track === "T2" ? 3.6 : 2.6,
			color: p.style.color,
			presetId: "fade"
		};
		p.clips.push(clip);
		this.select({ clip: clip.id });
		this.touch();
		return clip.id;
	}
	/** Changes clip fields from a panel control; rapid changes collapse into one undo step. */
	updateClip(id, patch) {
		const c = this.clip(id);
		if (!c) return;
		this.burst();
		Object.assign(c, patch);
		if (patch.fontFamily) this.loadFont();
		if (c.end < c.start + .2) c.end = c.start + .2;
		this.touch();
	}
	/** Timeline gesture. Callers bracket it with beginEdit/endEdit. */
	moveClip(id, start, end) {
		const c = this.clip(id);
		if (!c) return;
		const max = this.duration || 12;
		const before = c.start;
		const moved = Math.abs(end - start - (c.end - c.start)) < .005;
		c.start = Math.max(0, Math.min(start, max - .2));
		c.end = Math.max(c.start + .2, Math.min(end, max));
		if (moved && c.keyframes?.length && c.start !== before) c.keyframes = shiftTracks(c.keyframes, c.start - before);
	}
	removeClip(id) {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.clips = p.clips.filter((c) => c.id !== id);
		if (this.clipSel.includes(id)) this.select(null);
		this.touch();
	}
	duplicateClip(id) {
		const p = this.project;
		const c = this.clip(id);
		if (!p || !c) return;
		this.checkpoint();
		const length = c.end - c.start;
		const max = p.duration || 12;
		const start = c.end + length <= max ? c.end : Math.max(0, max - length);
		const copy = {
			...snapshot(c),
			id: uid(),
			start: round2(start),
			end: round2(start + length)
		};
		copy.keyframes = shiftTracks(copy.keyframes ?? [], copy.start - c.start, uid);
		p.clips.push(copy);
		this.select({ clip: copy.id });
		this.touch();
	}
	splitClip(id, t) {
		const p = this.project;
		const c = this.clip(id);
		if (!p || !c) return;
		if (t <= c.start + .1 || t >= c.end - .1) return void toasts.push("Move the playhead inside the clip to split it.");
		this.checkpoint();
		const at = round2(t);
		const second = {
			...snapshot(c),
			id: uid(),
			start: at
		};
		second.keyframes = shiftTracks(second.keyframes ?? [], 0, uid);
		p.clips.push(second);
		c.end = at;
		this.touch();
	}
	/**
	* The clip a transform property belongs to right now: the selected text clip. Null means the
	* property is the project's (the primary lyrics, colours and effects).
	*/
	keyOwner(prop) {
		if (!isMotionProp(prop) || !this.selectedClipId) return null;
		return this.clip(this.selectedClipId) ?? null;
	}
	keyTracks(prop) {
		const owner = this.keyOwner(prop);
		return owner ? owner.keyframes ?? [] : this.project?.keyframes ?? [];
	}
	setKeyTracks(prop, tracks) {
		const owner = this.keyOwner(prop);
		if (owner) owner.keyframes = tracks;
		else if (this.project) this.project.keyframes = tracks;
	}
	/** The timeline track a property's keyframes live on. */
	keyTrackId(prop) {
		return this.keyOwner(prop)?.track ?? (isMotionProp(prop) ? "T1" : "V2");
	}
	/** Selects a keyframe without dropping the clip it belongs to. */
	pickKey(prop, id) {
		if (this.keyOwner(prop)) this.selectedKey = {
			prop,
			id
		};
		else this.select({ key: {
			prop,
			id
		} });
	}
	track(prop) {
		return findTrack(this.keyTracks(prop), prop);
	}
	/**
	* Sets a keyframable value from a panel control. A property that already has keyframes gets a
	* key at the playhead (or its key there is updated); otherwise the plain value changes.
	*/
	setProp(prop, value) {
		if (!this.project) return;
		const owner = this.keyOwner(prop);
		if (!this.track(prop)) {
			if (!owner) return this.setStyle({ [prop]: value });
			if (this.locked(owner.track) || typeof value !== "number" || !isMotionProp(prop)) return;
			this.burst();
			owner.motion = {
				...NO_MOTION,
				...owner.motion,
				[prop]: value
			};
			return this.touch();
		}
		if (this.locked(this.keyTrackId(prop))) return;
		this.burst();
		this.setKeyTracks(prop, setKey(this.keyTracks(prop), prop, round2(this.time), value, uid()));
		this.touch();
	}
	/** Adds a keyframe at the playhead holding the current value, or removes the one that is there. */
	toggleKeyframe(prop) {
		const p = this.project;
		if (!p) return;
		const track = this.keyTrackId(prop);
		if (this.locked(track)) return void toasts.push(`Track ${track} is locked.`);
		const t = round2(this.time);
		const existing = keyAt(this.track(prop), t);
		if (existing) return this.removeKeyframe(prop, existing.id);
		this.checkpoint();
		const id = uid();
		const value = (this.motionStyle ?? p.style)[prop];
		this.setKeyTracks(prop, setKey(this.keyTracks(prop), prop, t, value, id));
		this.pickKey(prop, id);
		this.touch();
	}
	removeKeyframe(prop, id) {
		if (!this.project) return;
		this.checkpoint();
		this.setKeyTracks(prop, removeKey(this.keyTracks(prop), prop, id));
		if (this.selectedKey?.id === id) this.selectedKey = null;
		this.touch();
	}
	/** Removes every keyframe of a property; the value at the playhead becomes the fixed value. */
	clearKeyframes(prop) {
		const p = this.project;
		if (!p || !this.track(prop)) return;
		this.checkpoint();
		const value = (this.motionStyle ?? p.style)[prop];
		const owner = this.keyOwner(prop);
		this.setKeyTracks(prop, this.keyTracks(prop).filter((k) => k.prop !== prop));
		if (this.selectedKey?.prop === prop) this.selectedKey = null;
		if (!owner) return this.applyStyle({ [prop]: value });
		if (typeof value === "number" && isMotionProp(prop)) owner.motion = {
			...NO_MOTION,
			...owner.motion,
			[prop]: value
		};
		this.touch();
	}
	/** Timeline gesture. Callers bracket it with beginEdit/endEdit. */
	moveKeyframe(prop, id, t) {
		if (!this.project) return;
		this.setKeyTracks(prop, moveKey(this.keyTracks(prop), prop, id, Math.max(0, Math.min(this.duration || 12, t))));
	}
	setKeyframeEase(prop, id, ease) {
		if (!this.project) return;
		this.checkpoint();
		const key = this.track(prop)?.keys.find((k) => k.id === id);
		this.setKeyTracks(prop, patchKey(this.keyTracks(prop), prop, id, ease === "custom" ? {
			ease,
			curve: key?.curve ?? EASE_CURVES[key?.ease ?? "ease-in-out"]
		} : { ease }));
		this.touch();
	}
	/** Sets the bezier of a custom ease. `live` is a drag in progress: callers bracket it with beginEdit/endEdit. */
	setKeyframeCurve(prop, id, curve, live = false) {
		const clean = cleanCurve(curve);
		if (!this.project || !clean) return;
		if (!live) this.checkpoint();
		this.setKeyTracks(prop, patchKey(this.keyTracks(prop), prop, id, {
			ease: "custom",
			curve: clean
		}));
		if (!live) this.touch();
	}
	/** Moves the playhead to the previous (-1) or next (+1) keyframe of a property and selects it. */
	jumpToKeyframe(prop, dir) {
		const t = neighbourKey(this.track(prop), this.time, dir);
		if (t === null) return;
		const key = keyAt(this.track(prop), t);
		if (key) this.pickKey(prop, key.id);
		this.seek(t);
	}
	hasKeyAtPlayhead(prop) {
		return keyAt(this.track(prop), this.time) !== void 0;
	}
	/** Sets (or with null, clears) the animation preset of one line. */
	setLinePreset(id, presetId) {
		const line = this.line(id);
		if (!line || (line.presetId ?? null) === presetId) return;
		this.checkpoint();
		line.presetId = presetId;
		this.touch();
	}
	/** Removes every per-line animation so all lines follow the project preset again. */
	clearLinePresets() {
		const p = this.project;
		if (!p || !p.lines.some((l) => l.presetId)) return;
		this.checkpoint();
		for (const l of p.lines) l.presetId = null;
		this.touch();
	}
	/** The background as the video frames it, downsampled for analysis. Null without a background. */
	sampleBackground() {
		const bg = this.background;
		const p = this.project;
		if (!bg || !p) return null;
		const sw = bg.kind === "image" ? bg.width : bg.source.videoWidth;
		const sh = bg.kind === "image" ? bg.height : bg.source.videoHeight;
		if (!sw || !sh) return null;
		const out = outputSize(p.output);
		const w = 96;
		const h = Math.max(8, Math.round(w * out.height / out.width));
		const canvas = document.createElement("canvas");
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) return null;
		const scale = p.style.bgFit === "cover" ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh);
		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, w, h);
		try {
			ctx.drawImage(bg.source, (w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale);
			return analyseFrame(ctx.getImageData(0, 0, w, h).data, w, h);
		} catch {
			return null;
		}
	}
	/**
	* Director Mode (local planner): analyses the song, the timed lyrics and the background, then
	* writes the proposal into the project (style and per-line presets). The result is stored as
	* `project.director`; every value it sets stays editable, and lyric changes can be undone.
	*/
	async direct(request, providerId = LOCAL_DIRECTOR) {
		const p = this.project;
		if (!p) throw new Error("Open a project first.");
		if (!this.analysis) throw new Error("Import a song first. Director Mode needs the audio analysis.");
		const token = this.openToken;
		const plan = await runDirector(providerId, {
			analysis: this.analysis,
			duration: p.duration,
			lines: this.timed,
			hasBackground: Boolean(this.background),
			frame: this.sampleBackground(),
			frameIsVideo: this.background?.kind === "video",
			videoCuts: this.videoScan?.samples ? this.videoScan.cuts.length : void 0,
			request: snapshot(request)
		});
		if (token !== this.openToken || this.project !== p) throw new Error("The project was closed before the Director finished.");
		this.directorBefore ??= {
			style: snapshot(p.style),
			presets: Object.fromEntries(p.lines.map((l) => [l.id, l.presetId ?? null]))
		};
		this.checkpoint();
		for (const l of p.lines) l.presetId = plan.linePresets[l.id] ?? null;
		this.applyStyle(plan.style);
		p.director = plan;
		this.touch();
		return plan;
	}
	/** Lines whose start falls inside scene `index` of the storyboard. */
	sectionLines(index) {
		const section = this.project?.director?.sections[index];
		if (!section || !this.project) return [];
		return this.project.lines.filter((l) => l.start !== null && l.start >= section.start && l.start < section.end);
	}
	/** The animation every line of a scene shares: a preset id, '' for the project preset, or null when they differ. */
	sectionPreset(index) {
		const lines = this.sectionLines(index);
		if (!lines.length) return "";
		const first = lines[0].presetId ?? "";
		return lines.every((l) => (l.presetId ?? "") === first) ? first : null;
	}
	/** Gives every line of a scene one animation (null = follow the project preset). */
	setSectionPreset(index, presetId) {
		const p = this.project;
		const lines = this.sectionLines(index);
		if (!p?.director || !lines.length) return;
		if (this.locked("T1")) return void toasts.push("Track T1 is locked.");
		this.checkpoint();
		for (const l of lines) {
			l.presetId = presetId;
			if (presetId) p.director.linePresets[l.id] = presetId;
			else delete p.director.linePresets[l.id];
		}
		this.touch();
	}
	setSectionLabel(index, label) {
		const section = this.project?.director?.sections[index];
		if (!section || section.label === label) return;
		section.label = label;
		this.touch();
	}
	/** Joins scene `index` with the one after it. */
	mergeSection(index) {
		const sections = this.project?.director?.sections;
		if (!sections?.[index + 1]) return;
		const a = sections[index];
		const b = sections[index + 1];
		const la = a.end - a.start;
		const lb = b.end - b.start;
		a.energy = round2((a.energy * la + b.energy * lb) / (la + lb));
		a.end = b.end;
		a.lineCount += b.lineCount;
		sections.splice(index + 1, 1);
		this.touch();
	}
	/** Cuts the scene under the playhead in two at the playhead. */
	splitSectionAtPlayhead() {
		const sections = this.project?.director?.sections;
		if (!sections) return;
		const t = round2(this.time);
		const index = sections.findIndex((s) => t > s.start + 2 && t < s.end - 2);
		if (index < 0) return void toasts.push("Move the playhead at least two seconds inside a scene to split it.");
		const s = sections[index];
		sections.splice(index + 1, 0, {
			...snapshot(s),
			start: t
		});
		s.end = t;
		s.lineCount = this.sectionLines(index).length;
		sections[index + 1].lineCount = this.sectionLines(index + 1).length;
		this.touch();
	}
	/** Plays one scene from its start and stops at its end. */
	async previewSection(index) {
		const section = this.project?.director?.sections[index];
		if (!section || this.audioState !== "ready") return;
		this.pause();
		await this.seek(section.start);
		await this.play();
		this.stopAt = section.end;
	}
	/** Restores the look from before the first Director run of this session. */
	revertDirector() {
		const p = this.project;
		const before = this.directorBefore;
		if (!p || !before) return;
		this.checkpoint();
		for (const l of p.lines) l.presetId = before.presets[l.id] ?? null;
		this.applyStyle(before.style);
		this.directorBefore = null;
		p.director = null;
		this.touch();
	}
};
var studio = new Studio();
export { isAudioFile as a, MOODS$1 as i, createProject as n, listDirectors as r, studio as t };

//# sourceMappingURL=studio.svelte.js.map