import { h as escape_html, p as attr } from "./server.js";
import { B as mixHex, M as applyKeyframes, nt as resolvePreset, ot as findPreset, v as cssFont } from "./transcribe.js";
import { gsap } from "gsap";
import { canEncodeAudio, canEncodeVideo } from "mediabunny";
// src/lib/audio/analysis-core.ts
/**
* In-place radix-2 FFT magnitude spectrum of `size` samples starting at `offset` (Hann window).
* Returns `size / 2` magnitudes. Used by the spectrum visualiser so preview and export match.
*/
function spectrum(samples, offset, size, re, im, out) {
	for (let i = 0; i < size; i++) {
		const s = samples[offset + i] ?? 0;
		re[i] = s * (.5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
		im[i] = 0;
	}
	for (let i = 1, j = 0; i < size; i++) {
		let bit = size >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			const t = re[i];
			re[i] = re[j];
			re[j] = t;
		}
	}
	for (let len = 2; len <= size; len <<= 1) {
		const angle = -2 * Math.PI / len;
		const wr = Math.cos(angle);
		const wi = Math.sin(angle);
		for (let i = 0; i < size; i += len) {
			let cr = 1;
			let ci = 0;
			for (let k = 0; k < len / 2; k++) {
				const a = i + k;
				const b = a + len / 2;
				const xr = re[b] * cr - im[b] * ci;
				const xi = re[b] * ci + im[b] * cr;
				re[b] = re[a] - xr;
				im[b] = im[a] - xi;
				re[a] += xr;
				im[a] += xi;
				const ncr = cr * wr - ci * wi;
				ci = cr * wi + ci * wr;
				cr = ncr;
			}
		}
	}
	for (let i = 0; i < size / 2; i++) out[i] = Math.hypot(re[i], im[i]) / (size / 4);
	return out;
}
// src/lib/engine/layout.ts
function setFont(ctx, font, spacing) {
	ctx.font = font;
	if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
}
/** Scripts whose letters can be animated one by one without breaking shaping (Latin, Greek, Cyrillic). */
var isSplittable = (text) => /^[\u0000-ɏͰ-ϿЀ-ԯ -⁯₠-₿]*$/.test(text);
function layoutText(ctx, words, o) {
	let fontPx = o.fontPx;
	let measured = measure(ctx, words, o, fontPx);
	const widest = Math.max(0, ...measured.words.map((w) => w.w));
	if (widest > o.maxWidth && widest > 0) {
		fontPx = Math.max(8, fontPx * (o.maxWidth / widest) * .995);
		measured = measure(ctx, words, o, fontPx);
	}
	const rows = [];
	let row = [];
	let cursor = 0;
	for (const w of measured.words) {
		if (row.length && cursor + w.w > o.maxWidth) {
			rows.push({
				width: cursor - measured.gap,
				words: row
			});
			row = [];
			cursor = 0;
		}
		row.push({
			...w,
			x: cursor
		});
		cursor += w.w + measured.gap;
	}
	if (row.length) rows.push({
		width: cursor - measured.gap,
		words: row
	});
	const rowHeight = fontPx * o.lineHeight;
	return {
		fontPx,
		font: measured.font,
		spacing: measured.spacing,
		rowHeight,
		rows,
		width: Math.max(0, ...rows.map((r) => r.width)),
		height: rows.length * rowHeight
	};
}
function measure(ctx, words, o, fontPx) {
	const font = cssFont(o.family, o.weight, fontPx);
	const spacing = o.letterSpacing * fontPx;
	setFont(ctx, font, spacing);
	const applied = "letterSpacing" in ctx ? spacing : 0;
	const width = (s) => ctx.measureText(s).width;
	const gap = width(" ") + applied;
	return {
		words: words.map((text, index) => {
			const w = Math.max(1, width(text) - applied);
			let chars = null;
			if (o.chars && isSplittable(text)) {
				const glyphs = Array.from(text);
				chars = [];
				let prefix = "";
				let left = 0;
				for (const g of glyphs) {
					prefix += g;
					const right = width(prefix) - applied;
					chars.push({
						text: g,
						x: (left + right) / 2,
						w: right - left
					});
					left = right + applied;
				}
			}
			return {
				text,
				index,
				x: 0,
				w,
				chars
			};
		}),
		gap,
		font,
		spacing: applied
	};
}
// src/lib/engine/scene.ts
var NEUTRAL = {
	o: 1,
	x: 0,
	y: 0,
	s: 1,
	r: 0,
	b: 0,
	sp: 0,
	g: 0
};
var MOTION_KEYS = [
	"o",
	"x",
	"y",
	"s",
	"r",
	"b",
	"sp",
	"g"
];
function motionValues(m) {
	const out = { ...NEUTRAL };
	for (const k of MOTION_KEYS) if (m[k] !== void 0) out[k] = m[k];
	return out;
}
var newTimeline = () => gsap.timeline({
	paused: true,
	defaults: {
		overwrite: false,
		lazy: false,
		immediateRender: false
	}
});
var fontPixels = (style, width, height) => style.fontSize / 100 * Math.min(width, height);
/** Left edge of a row of the given width for the style's anchor and alignment. */
function rowLeft(style, frameWidth, rowWidth) {
	const anchor = style.posX * frameWidth;
	const left = style.align === "left" ? anchor : style.align === "right" ? anchor - rowWidth : anchor - rowWidth / 2;
	const margin = frameWidth * .03;
	return Math.max(margin, Math.min(frameWidth - margin - rowWidth, left));
}
var displayText = (text, style) => style.uppercase ? text.toUpperCase() : text;
function buildScene(ctx, line, next, preset, style, width, height) {
	const speed = Math.max(.25, style.speed);
	const single = preset.layout === "single";
	const words = line.words.map((w) => displayText(w.text, style));
	const maxWidth = style.maxWidth * width;
	const base = {
		family: style.fontFamily,
		weight: style.fontWeight,
		fontPx: fontPixels(style, width, height),
		letterSpacing: style.letterSpacing,
		lineHeight: style.lineHeight
	};
	const units = [];
	const state = () => ({
		...motionValues(preset.enter),
		hl: 0,
		sung: 0,
		fill: 0,
		gx: 0
	});
	let layout;
	let rows;
	if (single) {
		layout = layoutText(ctx, words, {
			...base,
			maxWidth: Number.MAX_SAFE_INTEGER
		});
		const cy = style.posY * height;
		rows = [{
			top: cy - layout.rowHeight / 2,
			height: layout.rowHeight
		}];
		for (const w of layout.rows[0]?.words ?? []) {
			const fit = Math.min(1, maxWidth / w.w);
			const shown = w.w * fit;
			units.push({
				text: w.text,
				x: rowLeft(style, width, shown) + shown / 2,
				y: cy,
				w: w.w,
				row: 0,
				word: w.index,
				dx: 0,
				fit,
				st: state()
			});
		}
	} else {
		layout = layoutText(ctx, words, {
			...base,
			maxWidth,
			chars: preset.unit === "char"
		});
		const top = Math.max(0, Math.min(height - layout.height, style.posY * height - layout.height / 2));
		rows = layout.rows.map((_, r) => ({
			top: top + r * layout.rowHeight,
			height: layout.rowHeight
		}));
		layout.rows.forEach((row, r) => {
			const left = rowLeft(style, width, row.width);
			const centre = left + row.width / 2;
			const y = rows[r].top + layout.rowHeight / 2;
			for (const w of row.words) if (preset.unit === "char" && w.chars) for (const c of w.chars) {
				const x = left + w.x + c.x;
				units.push({
					text: c.text,
					x,
					y,
					w: c.w,
					row: r,
					word: w.index,
					dx: x - centre,
					fit: 1,
					st: state()
				});
			}
			else {
				const x = left + w.x + w.w / 2;
				units.push({
					text: w.text,
					x,
					y,
					w: w.w,
					row: r,
					word: w.index,
					dx: x - centre,
					fit: 1,
					st: state()
				});
			}
		});
	}
	const n = units.length;
	const lineLength = line.end - line.start;
	const enterDuration = preset.enter.duration / speed;
	const tight = !single && next !== void 0 && next.start - line.end < .35;
	const exitDuration = tight ? Math.min(preset.exit.duration / speed, .22) : preset.exit.duration / speed;
	const enterAt = new Array(n);
	if (preset.timing === "line") {
		const lead = Math.min(.3, enterDuration * .5);
		const stagger = n > 1 ? Math.min((preset.enter.stagger ?? 0) / speed, lineLength * .5 / (n - 1)) : 0;
		const delay = Math.min(preset.enter.delay ?? 0, lineLength * .5);
		for (let i = 0; i < n; i++) enterAt[i] = line.start - lead + delay + i * stagger;
	} else {
		const perWord = /* @__PURE__ */ new Map();
		const seen = /* @__PURE__ */ new Map();
		for (const u of units) perWord.set(u.word, (perWord.get(u.word) ?? 0) + 1);
		units.forEach((u, i) => {
			const w = line.words[u.word];
			const k = seen.get(u.word) ?? 0;
			seen.set(u.word, k + 1);
			const span = Math.min(w.end - w.start, .6) * .9;
			enterAt[i] = w.start - .04 + k / perWord.get(u.word) * span;
		});
	}
	const nextLead = preset.timing === "line" ? Math.min(.3, enterDuration * .5) : .04;
	const exitStart = tight ? Math.max(line.start + lineLength * .6, next.start - nextLead - exitDuration) : Math.max(line.start + .1, Math.min(line.end, (next?.start ?? Infinity) - .08));
	const exitStagger = n > 1 && !tight ? Math.min((preset.exit.stagger ?? 0) / speed, .3 / (n - 1)) : 0;
	const exitAt = units.map((u, i) => {
		const at = single && i < n - 1 ? enterAt[i + 1] : exitStart + (single ? 0 : i * exitStagger);
		return Math.max(at, enterAt[i] + .06);
	});
	const t0 = Math.max(0, Math.min(...enterAt, line.start) - .02);
	const timeline = newTimeline();
	const enterFrom = motionValues(preset.enter);
	const exitTo = motionValues(preset.exit);
	const main = preset.main;
	const mainTo = {};
	if (main) {
		for (const k of MOTION_KEYS) if (k !== "o" && main[k] !== void 0) mainTo[k] = main[k];
	}
	const hasMain = Object.keys(mainTo).length > 0;
	const mainFrom = Object.fromEntries(Object.keys(mainTo).map((k) => [k, NEUTRAL[k]]));
	const exitFrom = {
		...NEUTRAL,
		...mainTo
	};
	units.forEach((u, i) => {
		timeline.fromTo(u.st, { ...enterFrom }, {
			...NEUTRAL,
			duration: enterDuration,
			ease: preset.enter.ease
		}, Math.max(0, enterAt[i] - t0));
		if (hasMain) {
			const from = enterAt[i] + enterDuration;
			const length = exitAt[i] - from;
			if (length > .05) timeline.fromTo(u.st, { ...mainFrom }, {
				...mainTo,
				duration: length,
				ease: main.ease || "none"
			}, Math.max(0, from - t0));
		}
		const cut = single && i < n - 1 ? Math.min(exitDuration, .05) : exitDuration;
		timeline.fromTo(u.st, { ...exitFrom }, {
			...exitTo,
			duration: cut,
			ease: preset.exit.ease
		}, exitAt[i] - t0);
		if (preset.glitch) timeline.fromTo(u.st, { gx: .16 }, {
			gx: 0,
			duration: .3 / speed,
			ease: "steps(4)"
		}, Math.max(0, enterAt[i] - t0));
	});
	line.words.forEach((w, index) => {
		const group = units.filter((u) => u.word === index).map((u) => u.st);
		if (!group.length) return;
		const at = Math.max(0, w.start - t0);
		const length = Math.max(.04, w.end - w.start);
		timeline.fromTo(group, { sung: 0 }, {
			sung: 1,
			duration: .12,
			ease: "power1.out"
		}, at);
		if (preset.highlight === "fill") timeline.fromTo(group, { fill: 0 }, {
			fill: 1,
			duration: length,
			ease: "none"
		}, at);
		else if (preset.highlight !== "none") {
			timeline.fromTo(group, { hl: 0 }, {
				hl: 1,
				duration: Math.min(.12, length / 2),
				ease: "power2.out"
			}, at);
			timeline.fromTo(group, { hl: 1 }, {
				hl: 0,
				duration: .25,
				ease: "power1.in"
			}, at + length);
		}
	});
	return {
		line,
		preset,
		t0,
		t1: t0 + Math.max(timeline.duration(), exitStart - t0 + exitDuration) + .02,
		layout,
		rows,
		units,
		timeline
	};
}
/** Moves a scene's timeline to song time `t`. */
function seekScene(scene, t) {
	scene.timeline.time(Math.max(0, Math.min(scene.timeline.duration(), t - scene.t0)), true);
}
/** One timeline for the whole song: `state.pos` is the (fractional) index of the line on the anchor. */
function buildScrollScene(ctx, lines, preset, style, width, height) {
	const speed = Math.max(.25, style.speed);
	const state = { pos: 0 };
	const timeline = newTimeline();
	let cursor = 0;
	const entries = lines.map((line) => {
		const words = line.words.map((w) => displayText(w.text, style));
		const layout = layoutText(ctx, words, {
			family: style.fontFamily,
			weight: style.fontWeight,
			fontPx: fontPixels(style, width, height),
			letterSpacing: style.letterSpacing,
			lineHeight: style.lineHeight,
			maxWidth: style.maxWidth * width
		});
		const centre = cursor + layout.height / 2;
		cursor += layout.height + layout.rowHeight * .55;
		return {
			line,
			layout,
			words,
			centre
		};
	});
	lines.forEach((line, i) => {
		if (i === 0) return;
		const gap = line.start - lines[i - 1].start;
		const duration = Math.max(.1, Math.min(preset.enter.duration / speed, gap));
		timeline.fromTo(state, { pos: i - 1 }, {
			pos: i,
			duration,
			ease: preset.enter.ease
		}, Math.max(0, line.start - duration * .55));
	});
	return {
		entries,
		state,
		timeline
	};
}
function disposeScene(scene) {
	scene.timeline.kill();
}
// src/lib/engine/compositor.ts
var FFT_SIZE = 2048;
var BARS = 56;
/** Small deterministic PRNG (mulberry32) so grain and bokeh are identical on every render. */
function rng(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 1831565813 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
var easeOut = gsap.parseEase("power2.out");
var easeInOut = gsap.parseEase("sine.inOut");
var ramp = (t, from, length) => Math.max(0, Math.min(1, (t - from) / length));
var Compositor = class {
	canvas;
	ctx;
	comp = null;
	preset = findPreset("fade");
	background = null;
	scenes = /* @__PURE__ */ new Map();
	scroll = null;
	clipScenes = /* @__PURE__ */ new Map();
	/** The style for the frame being drawn: `comp.style` with keyframes applied. */
	live;
	/** Opacity and blur (px) of the text group being drawn. */
	groupAlpha = 1;
	groupBlur = 0;
	/** Extra size of the lyrics this frame from the beat pulse and the bass (0 = none). */
	push = 0;
	/** False while track V2 (effects) is hidden. */
	fx = true;
	/** How much the bokeh lights brighten this frame (high frequencies x amount). */
	sparkle = 0;
	grainTile = null;
	bokeh = [];
	fftRe = new Float32Array(FFT_SIZE);
	fftIm = new Float32Array(FFT_SIZE);
	fftOut = new Float32Array(FFT_SIZE / 2);
	bars = new Float32Array(BARS);
	/** Full-frame work surfaces for the retro effects, made on first use. */
	scratch = [];
	scanPattern = null;
	constructor(canvas) {
		this.canvas = canvas;
		const ctx = canvas.getContext("2d", { alpha: false });
		if (!ctx) throw new Error("This browser cannot create a 2D canvas.");
		this.ctx = ctx;
		const random = rng(7);
		this.bokeh = Array.from({ length: 26 }, () => ({
			x: random(),
			y: random(),
			r: .02 + random() * .07,
			phase: random() * Math.PI * 2,
			speed: .3 + random() * .7
		}));
	}
	get width() {
		return this.canvas.width;
	}
	get height() {
		return this.canvas.height;
	}
	setSize(width, height) {
		if (this.canvas.width === width && this.canvas.height === height) return;
		this.canvas.width = width;
		this.canvas.height = height;
		this.invalidate();
	}
	setComposition(comp) {
		this.comp = comp;
		this.preset = this.find(comp.style.presetId) ?? findPreset("fade");
		this.live = comp.style;
		this.invalidate();
	}
	find(id) {
		return resolvePreset(id, this.comp?.presets);
	}
	setBackground(background) {
		this.background = background;
	}
	/** Drops cached layouts and timelines (after a style, lyric, size or font change). */
	invalidate() {
		for (const scene of this.scenes.values()) disposeScene(scene);
		this.scenes.clear();
		if (this.scroll) disposeScene(this.scroll);
		this.scroll = null;
		for (const scene of this.clipScenes.values()) disposeScene(scene);
		this.clipScenes.clear();
	}
	dispose() {
		this.invalidate();
		for (const canvas of this.scratch) canvas.width = canvas.height = 0;
		this.scratch = [];
		this.scanPattern = null;
		this.comp = null;
		this.background = null;
	}
	render(t) {
		const { ctx, width: W, height: H } = this;
		const comp = this.comp;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = "source-over";
		ctx.filter = "none";
		ctx.shadowColor = "transparent";
		if (!comp) {
			ctx.fillStyle = "#08090c";
			ctx.fillRect(0, 0, W, H);
			return;
		}
		let style = this.live = comp.keyframes?.length ? applyKeyframes(comp.style, comp.keyframes, t) : comp.style;
		const hidden = comp.hidden ?? {};
		const effects = this.fx = !hidden.V2;
		const pulse = effects && style.beatPulse > 0 ? this.pulse(t) * style.beatPulse : 0;
		let bassPush = 0;
		let zoomPush = 0;
		this.sparkle = 0;
		if (effects && comp.samples && (style.bassScale > 0 || style.volumeGlow > 0 || style.energyZoom > 0 || style.highsBokeh > 0)) {
			const level = this.levels(t, style.reactSensitivity);
			bassPush = level.bass * style.bassScale * .16;
			zoomPush = level.volume * style.energyZoom * .06;
			this.sparkle = level.highs * style.highsBokeh;
			if (style.volumeGlow > 0) style = this.live = {
				...style,
				glow: style.glow + level.volume * style.volumeGlow * .9
			};
		}
		this.drawBackground(t, pulse + zoomPush / .018, !hidden.V1);
		if (effects && style.bokeh > 0) this.drawBokeh(t);
		if (effects && style.vignette > 0) this.drawVignette();
		if (effects && style.spectrum && comp.samples) this.drawSpectrum(t);
		this.groupAlpha = 1;
		this.groupBlur = 0;
		this.push = pulse * .045 + bassPush;
		if (comp.clips?.length) {
			if (!hidden.T3) this.drawClips(t, "T3");
			if (!hidden.T2) this.drawClips(t, "T2");
		}
		if (effects && style.particles > .01 && !hidden.T1) this.drawParticles(t);
		if (!hidden.T1) {
			if (this.beginGroup(style, this.push)) {
				if (style.titleCard) this.drawTitleCard(t);
				if (this.preset.layout === "scroll") this.drawScroll(t);
				else this.drawScenes(t);
			}
			ctx.restore();
			this.groupAlpha = 1;
			this.groupBlur = 0;
		}
		if (effects && style.progressBar && comp.duration > 0) {
			const h = Math.max(2, Math.round(H * .005));
			ctx.fillStyle = "rgba(255,255,255,0.14)";
			ctx.fillRect(0, H - h, W, h);
			ctx.fillStyle = style.accent;
			ctx.fillRect(0, H - h, W * Math.min(1, t / comp.duration), h);
		}
		if (effects && style.chroma > .01) this.drawChroma();
		if (effects && style.vhs > .01) this.drawVhs(t);
		if (effects && style.scanlines > .01) this.drawScanlines();
		if (effects && style.crt > .01) this.drawCrt();
		if (effects && style.grain > 0) this.drawGrain(t);
	}
	/**
	* Starts drawing a text group that moves as one around its anchor: saves the context, applies the
	* group's transform and sets its opacity and blur. Returns false when the group is invisible.
	* The caller restores the context and resets `groupAlpha` / `groupBlur` afterwards.
	*/
	beginGroup(style, push) {
		const { ctx, width: W, height: H } = this;
		ctx.save();
		const ax = style.posX * W;
		const ay = style.posY * H;
		if (style.textX || style.textY) ctx.translate(style.textX * W, style.textY * H);
		const k = (1 + push) * style.textScale;
		if (k !== 1 || style.textRotation) {
			ctx.translate(ax, ay);
			if (style.textRotation) ctx.rotate(style.textRotation * Math.PI / 180);
			ctx.scale(k, k);
			ctx.translate(-ax, -ay);
		}
		this.groupAlpha = Math.max(0, Math.min(1, style.textOpacity));
		this.groupBlur = Math.max(0, style.textBlur) * H / 1080;
		return this.groupAlpha > .004;
	}
	/** Fill for text whose vertical centre is at `y`: the flat colour, or the gradient fill when it is on. */
	paint(colour, em, y = 0) {
		const style = this.live;
		if (!(style.gradient > .01)) return colour;
		const g = this.ctx.createLinearGradient(0, y - em * .42, 0, y + em * .46);
		g.addColorStop(0, colour);
		g.addColorStop(1, mixHex(colour, style.gradientColor, Math.min(1, style.gradient)));
		return g;
	}
	/**
	* CRT tube: the frame is squeezed towards the top and bottom edges, then towards the left and
	* right ones, in thin strips, which bows all four edges like curved glass. The corners go dark.
	*/
	drawCrt() {
		const { ctx, width: W, height: H } = this;
		const k = this.live.crt * .075;
		const copy = this.surface(0);
		copy.ctx.globalCompositeOperation = "copy";
		ctx.save();
		ctx.globalCompositeOperation = "source-over";
		ctx.globalAlpha = 1;
		ctx.filter = "none";
		ctx.imageSmoothingEnabled = true;
		ctx.fillStyle = "#000";
		const rowH = Math.max(1, Math.round(H / 216));
		copy.ctx.drawImage(this.canvas, 0, 0);
		ctx.fillRect(0, 0, W, H);
		for (let y = 0; y < H; y += rowH) {
			const n = (y + rowH / 2) / H * 2 - 1;
			const w = W * (1 - k * n * n);
			ctx.drawImage(copy.canvas, 0, y, W, Math.min(rowH, H - y), (W - w) / 2, y, w, Math.min(rowH, H - y));
		}
		const colW = Math.max(1, Math.round(W / 384));
		copy.ctx.drawImage(this.canvas, 0, 0);
		ctx.fillRect(0, 0, W, H);
		for (let x = 0; x < W; x += colW) {
			const n = (x + colW / 2) / W * 2 - 1;
			const h = H * (1 - k * n * n);
			ctx.drawImage(copy.canvas, x, 0, Math.min(colW, W - x), H, x, (H - h) / 2, Math.min(colW, W - x), h);
		}
		const shade = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .45, W / 2, H / 2, Math.hypot(W, H) * .56);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, `rgba(0,0,0,${(.25 + this.live.crt * .5).toFixed(3)})`);
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
	}
	/** A frame-sized canvas for effects that need a copy of the picture. */
	surface(index) {
		let canvas = this.scratch[index];
		if (!canvas) {
			canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(this.width, this.height) : document.createElement("canvas");
			this.scratch[index] = canvas;
		}
		if (canvas.width !== this.width || canvas.height !== this.height) {
			canvas.width = this.width;
			canvas.height = this.height;
		}
		return {
			canvas,
			ctx: canvas.getContext("2d", { alpha: false })
		};
	}
	/** Chromatic aberration: the red and green channels are magnified slightly, so colours fringe towards the edges. */
	drawChroma() {
		const { ctx, width: W, height: H } = this;
		const copy = this.surface(0);
		const channel = this.surface(1);
		copy.ctx.globalCompositeOperation = "copy";
		copy.ctx.drawImage(this.canvas, 0, 0);
		const k = this.live.chroma * .006;
		ctx.save();
		ctx.globalCompositeOperation = "source-over";
		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, W, H);
		ctx.globalCompositeOperation = "lighter";
		const channels = [
			["#ff0000", 1 + 2 * k],
			["#00ff00", 1 + k],
			["#0000ff", 1]
		];
		for (const [colour, scale] of channels) {
			channel.ctx.globalCompositeOperation = "copy";
			channel.ctx.drawImage(copy.canvas, 0, 0);
			channel.ctx.globalCompositeOperation = "multiply";
			channel.ctx.fillStyle = colour;
			channel.ctx.fillRect(0, 0, W, H);
			const w = W * scale;
			const h = H * scale;
			ctx.drawImage(channel.canvas, (W - w) / 2, (H - h) / 2, w, h);
		}
		ctx.restore();
	}
	/** Tape wear: a tracking band that wanders up the picture, jittering lines and a noisy bottom edge. */
	drawVhs(t) {
		const { ctx, width: W, height: H } = this;
		const amount = this.live.vhs;
		const copy = this.surface(0);
		copy.ctx.globalCompositeOperation = "copy";
		copy.ctx.drawImage(this.canvas, 0, 0);
		const random = rng(Math.floor(t * 30) * 7919 + 13);
		const slice = (y, h, dx) => {
			const top = Math.max(0, Math.round(y));
			const height = Math.min(H - top, Math.max(1, Math.round(h)));
			if (height <= 0) return;
			ctx.drawImage(copy.canvas, 0, top, W, height, Math.round(dx), top, W, height);
			ctx.fillStyle = "#000";
			if (dx > 0) ctx.fillRect(0, top, Math.round(dx), height);
			else if (dx < 0) ctx.fillRect(W + Math.round(dx), top, -Math.round(dx), height);
		};
		ctx.save();
		ctx.globalCompositeOperation = "source-over";
		ctx.globalAlpha = 1;
		const bandH = H * .07;
		const bandY = H * (1.1 - t * .09 % 1.3);
		const rows = 10;
		for (let r = 0; r < rows; r++) {
			const centre = (r + .5) / rows - .5;
			const shear = Math.sin(t * 9 + r * 1.7) * (1 - Math.abs(centre) * 2) * amount * W * .035;
			slice(bandY + r * bandH / rows, bandH / rows + 1, shear);
		}
		const jumps = Math.round(amount * 5);
		for (let i = 0; i < jumps; i++) {
			if (random() > .55) continue;
			slice(random() * H, H * (.004 + random() * .012), (random() - .5) * amount * W * .03);
		}
		const edge = H * .018;
		slice(H - edge, edge, (random() - .3) * amount * W * .08);
		ctx.fillStyle = "#fff";
		const streaks = Math.round(amount * 14);
		for (let i = 0; i < streaks; i++) {
			const y = random() < .6 ? bandY + random() * bandH : H - random() * edge;
			if (y < 0 || y >= H) continue;
			ctx.globalAlpha = .12 + random() * .4 * amount;
			ctx.fillRect(random() * W, y, W * (.02 + random() * .12), Math.max(1, H / 540));
		}
		ctx.restore();
	}
	drawScanlines() {
		const { ctx, width: W, height: H } = this;
		const period = Math.max(2, Math.round(H / 270));
		if (!this.scanPattern || this.scanPattern.period !== period) {
			const tile = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, period) : Object.assign(document.createElement("canvas"), {
				width: 1,
				height: period
			});
			const tctx = tile.getContext("2d");
			tctx.clearRect(0, 0, 1, period);
			tctx.fillStyle = "#000";
			tctx.fillRect(0, 0, 1, Math.max(1, Math.floor(period / 2)));
			const pattern = ctx.createPattern(tile, "repeat");
			if (!pattern) return;
			this.scanPattern = {
				period,
				pattern
			};
		}
		ctx.save();
		ctx.globalCompositeOperation = "source-over";
		ctx.globalAlpha = this.live.scanlines * .55;
		ctx.fillStyle = this.scanPattern.pattern;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
	}
	/** Sparks thrown from around the lyrics on each beat. Every spark is derived from its beat's index, so a frame depends only on `t`. */
	drawParticles(t) {
		const beats = this.comp?.analysis?.beats;
		if (!beats || !beats.length) return;
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const life = 1.3;
		let lo = 0;
		let hi = beats.length - 1;
		let at = -1;
		while (lo <= hi) {
			const mid = lo + hi >> 1;
			if (beats[mid] <= t) {
				at = mid;
				lo = mid + 1;
			} else hi = mid - 1;
		}
		if (at < 0) return;
		const unit = Math.min(W, H);
		const count = Math.round(5 + 16 * style.particles);
		const cx = (style.posX + style.textX) * W;
		const cy = (style.posY + style.textY) * H;
		const spanX = style.maxWidth * W * .45;
		const spanY = fontPixels(style, W, H) * 1.1;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (let b = at; b >= 0 && t - beats[b] < life; b--) {
			const age = (t - beats[b]) / life;
			const travel = easeOut(age);
			const random = rng(b * 2654435761 + 97);
			for (let i = 0; i < count; i++) {
				const angle = random() * Math.PI * 2;
				const reach = (.05 + random() * .22) * unit;
				const x = cx + (random() * 2 - 1) * spanX + Math.cos(angle) * reach * travel;
				const y = cy + (random() * 2 - 1) * spanY + Math.sin(angle) * reach * travel * .7 - age * age * unit * .06;
				const size = (.0018 + random() * .004) * unit * (1 - age * .5);
				const warm = random() < .35;
				ctx.globalAlpha = Math.min(1, (1 - age) ** 2 * (.35 + .65 * style.particles));
				ctx.fillStyle = warm ? "#ffffff" : style.accent;
				ctx.beginPath();
				ctx.arc(x, y, size, 0, Math.PI * 2);
				ctx.fill();
				ctx.globalAlpha *= .25;
				ctx.beginPath();
				ctx.arc(x, y, size * 3, 0, Math.PI * 2);
				ctx.fill();
			}
		}
		ctx.restore();
	}
	/**
	* Bass, high-frequency and overall levels (0..1) around time `t`. Averaged over three overlapping
	* windows so the values are steady but still depend only on `t` (preview and export agree).
	*/
	levels(t, sensitivity) {
		const comp = this.comp;
		const samples = comp.samples;
		const binHz = comp.sampleRate / FFT_SIZE;
		const band = (out, fromHz, toHz) => {
			let peak = 0;
			const to = Math.min(out.length, Math.ceil(toHz / binHz));
			for (let i = Math.max(1, Math.floor(fromHz / binHz)); i < to; i++) if (out[i] > peak) peak = out[i];
			return Math.max(0, Math.min(1, (20 * Math.log10(peak + 1e-6) + 62) / 60));
		};
		let bass = 0;
		let highs = 0;
		let volume = 0;
		for (let k = 0; k < 3; k++) {
			const centre = Math.floor((t - k * .03) * comp.sampleRate);
			const out = spectrum(samples, Math.max(0, centre - FFT_SIZE / 2), FFT_SIZE, this.fftRe, this.fftIm, this.fftOut);
			bass += band(out, 40, 160);
			highs += band(out, 4e3, 12e3);
			volume += band(out, 40, 12e3);
		}
		const shape = (v) => Math.max(0, Math.min(1, (v / 3 - .4) / .6 * Math.max(.1, sensitivity)));
		return {
			bass: shape(bass),
			highs: shape(highs + .45),
			volume: shape(volume)
		};
	}
	/** 1 on a beat, decaying to 0 within a fraction of a second. */
	pulse(t) {
		const beats = this.comp?.analysis?.beats;
		if (!beats || !beats.length) return 0;
		let lo = 0;
		let hi = beats.length - 1;
		let at = -1;
		while (lo <= hi) {
			const mid = lo + hi >> 1;
			if (beats[mid] <= t) {
				at = mid;
				lo = mid + 1;
			} else hi = mid - 1;
		}
		if (at < 0) return 0;
		const dt = t - beats[at];
		return dt < .9 ? Math.exp(-dt / .14) : 0;
	}
	drawBackground(t, pulse, visible) {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const bg = visible ? this.background : null;
		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, W, H);
		let sw = 0;
		let sh = 0;
		if (bg?.kind === "image") {
			sw = bg.width;
			sh = bg.height;
		} else if (bg?.kind === "video" && bg.source.readyState >= 2) {
			sw = bg.source.videoWidth;
			sh = bg.source.videoHeight;
		}
		const hasMedia = !!bg && sw > 0 && sh > 0;
		if (bg && hasMedia) {
			const progress = this.comp.duration > 0 ? Math.min(1, t / this.comp.duration) : 0;
			let zoom = 1;
			let dx = 0;
			let dy = 0;
			if (style.bgMotion === "zoom-in") zoom = 1 + .14 * progress;
			else if (style.bgMotion === "zoom-out") zoom = 1.14 - .14 * progress;
			else if (style.bgMotion === "drift") {
				zoom = 1.1;
				dx = Math.sin(t * .11) * .035 * W;
				dy = Math.cos(t * .083) * .03 * H;
			}
			zoom *= (1 + pulse * .018) * Math.max(.5, style.bgZoom);
			const blur = style.bgBlur * H / 1080;
			if (blur > .2) zoom *= 1 + blur * 4 / Math.min(W, H);
			const fit = style.bgFit === "contain" ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
			const dw = sw * fit * zoom;
			const dh = sh * fit * zoom;
			dx -= style.bgX * Math.max(0, dw - W) / 2;
			dy -= style.bgY * Math.max(0, dh - H) / 2;
			const filters = [];
			if (blur > .2) filters.push(`blur(${blur.toFixed(1)}px)`);
			if (Math.abs(style.bgSaturation - 1) > .005) filters.push(`saturate(${style.bgSaturation.toFixed(3)})`);
			if (Math.abs(style.bgContrast - 1) > .005) filters.push(`contrast(${style.bgContrast.toFixed(3)})`);
			if (Math.abs(style.bgBrightness - 1) > .005) filters.push(`brightness(${style.bgBrightness.toFixed(3)})`);
			if (Math.abs(style.bgHue) > .5) filters.push(`hue-rotate(${style.bgHue.toFixed(1)}deg)`);
			ctx.save();
			if (filters.length) ctx.filter = filters.join(" ");
			try {
				ctx.drawImage(bg.source, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh);
			} catch {}
			ctx.restore();
		} else if (visible) this.drawDefaultBackdrop(t);
		if (style.bgTintAmount > 0) {
			ctx.save();
			ctx.globalCompositeOperation = "soft-light";
			ctx.globalAlpha = style.bgTintAmount;
			ctx.fillStyle = style.bgTint;
			ctx.fillRect(0, 0, W, H);
			ctx.globalCompositeOperation = "source-over";
			ctx.globalAlpha = style.bgTintAmount * .35;
			ctx.fillRect(0, 0, W, H);
			ctx.restore();
		}
		if (style.bgDim > 0) {
			ctx.fillStyle = `rgba(0,0,0,${(style.bgDim * (hasMedia ? 1 : .5)).toFixed(3)})`;
			ctx.fillRect(0, 0, W, H);
		}
	}
	/** Shown when no image or video has been imported: slow-moving colour fields on near-black. */
	drawDefaultBackdrop(t) {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		ctx.fillStyle = "#07080d";
		ctx.fillRect(0, 0, W, H);
		const blobs = [[
			.28 + Math.sin(t * .07) * .12,
			.3 + Math.cos(t * .05) * .1,
			.75,
			style.accent
		], [
			.76 + Math.cos(t * .06) * .1,
			.72 + Math.sin(t * .045) * .12,
			.7,
			style.bgTint
		]];
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (const [x, y, r, colour] of blobs) {
			const radius = r * Math.max(W, H);
			const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, radius);
			g.addColorStop(0, colour);
			g.addColorStop(1, "rgba(0,0,0,0)");
			ctx.globalAlpha = .5;
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, W, H);
		}
		ctx.restore();
	}
	drawVignette() {
		const { ctx, width: W, height: H } = this;
		const amount = this.live.vignette;
		const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.hypot(W, H) / 2);
		g.addColorStop(0, "rgba(0,0,0,0)");
		g.addColorStop(1, `rgba(0,0,0,${(amount * .85).toFixed(3)})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, W, H);
	}
	drawBokeh(t) {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (const p of this.bokeh) {
			const x = (p.x + Math.sin(t * .05 * p.speed + p.phase) * .06) * W;
			const y = ((p.y - t * .008 * p.speed) % 1.2 + 1.2) % 1.2 * H - .1 * H;
			const r = p.r * Math.min(W, H);
			const twinkle = .5 + .5 * Math.sin(t * .6 * p.speed + p.phase * 3);
			const g = ctx.createRadialGradient(x, y, 0, x, y, r);
			g.addColorStop(0, "rgba(255,255,255,0.9)");
			g.addColorStop(.5, style.accent);
			g.addColorStop(1, "rgba(0,0,0,0)");
			ctx.globalAlpha = Math.min(1, style.bokeh * .22 * (.35 + .65 * twinkle) * (1 + this.sparkle * 2.5));
			ctx.fillStyle = g;
			ctx.fillRect(x - r, y - r, r * 2, r * 2);
		}
		ctx.restore();
	}
	drawSpectrum(t) {
		const { ctx, width: W, height: H } = this;
		const comp = this.comp;
		const samples = comp.samples;
		const centre = Math.floor(t * comp.sampleRate);
		const out = spectrum(samples, Math.max(0, centre - FFT_SIZE / 2), FFT_SIZE, this.fftRe, this.fftIm, this.fftOut);
		const binHz = comp.sampleRate / FFT_SIZE;
		const lo = Math.log(40);
		const hi = Math.log(12e3);
		for (let b = 0; b < BARS; b++) {
			const from = Math.max(1, Math.floor(Math.exp(lo + (hi - lo) * b / BARS) / binHz));
			const to = Math.max(from + 1, Math.floor(Math.exp(lo + (hi - lo) * (b + 1) / BARS) / binHz));
			let peak = 0;
			for (let i = from; i < to && i < out.length; i++) if (out[i] > peak) peak = out[i];
			const dbValue = 20 * Math.log10(peak + 1e-6) + b * .25;
			this.bars[b] = Math.max(0, Math.min(1, (dbValue + 62) / 60));
		}
		const total = W * .6;
		const step = total / BARS;
		const bar = Math.max(1, step * .55);
		const base = H * .955;
		const maxH = H * .09;
		ctx.save();
		ctx.fillStyle = this.live.accent;
		for (let b = 0; b < BARS; b++) {
			const h = Math.max(bar * .5, this.bars[b] ** 1.6 * maxH);
			ctx.globalAlpha = .35 + .55 * this.bars[b];
			ctx.fillRect((W - total) / 2 + b * step + (step - bar) / 2, base - h, bar, h);
		}
		ctx.restore();
	}
	drawGrain(t) {
		const { ctx, width: W, height: H } = this;
		const size = 256;
		if (!this.grainTile) {
			const tile = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(size, size) : Object.assign(document.createElement("canvas"), {
				width: size,
				height: size
			});
			const tctx = tile.getContext("2d");
			const image = tctx.createImageData(size, size);
			const random = rng(1234);
			for (let i = 0; i < image.data.length; i += 4) {
				const v = Math.floor(random() * 255);
				image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
				image.data[i + 3] = 255;
			}
			tctx.putImageData(image, 0, 0);
			this.grainTile = tile;
		}
		const random = rng(Math.floor(t * 24) + 1);
		const scale = Math.max(1, Math.round(H / 720));
		const ox = Math.floor(random() * size);
		const oy = Math.floor(random() * size);
		ctx.save();
		ctx.globalCompositeOperation = "overlay";
		ctx.globalAlpha = this.live.grain * .35;
		ctx.imageSmoothingEnabled = false;
		for (let y = -oy * scale; y < H; y += size * scale) for (let x = -ox * scale; x < W; x += size * scale) ctx.drawImage(this.grainTile, x, y, size * scale, size * scale);
		ctx.restore();
	}
	drawTitleCard(t) {
		const comp = this.comp;
		if (!comp.title.trim()) return;
		const first = comp.lines[0]?.start ?? comp.duration;
		const until = Math.min(first - .6, 7);
		if (until < 1.2 || t > until) return;
		const alpha = easeOut(ramp(t, .3, .9)) * (1 - easeOut(ramp(t, until - .7, .7))) * this.groupAlpha;
		if (alpha <= .003) return;
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const px = Math.min(fontPixels(style, W, H) * 1.15, W * .8 / Math.max(4, comp.title.length * .5));
		const lift = (1 - easeOut(ramp(t, .3, 1.2))) * px * .3;
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.shadowColor = "rgba(0,0,0,0.55)";
		ctx.shadowBlur = px * .3;
		const titleY = H / 2 + lift - (comp.artist ? px * .3 : 0);
		ctx.fillStyle = this.paint(style.color, px, titleY);
		setFont(ctx, cssFont(style.fontFamily, style.fontWeight, px), 0);
		const title = style.uppercase ? comp.title.toUpperCase() : comp.title;
		ctx.fillText(title, W / 2, titleY, W * .9);
		if (comp.artist.trim()) {
			setFont(ctx, cssFont(style.fontFamily, Math.min(style.fontWeight, 500), px * .42), px * .42 * .12);
			ctx.fillStyle = style.accent;
			ctx.fillText(comp.artist.toUpperCase(), W / 2, H / 2 + lift + px * .62, W * .9);
		}
		ctx.restore();
	}
	scene(index) {
		let scene = this.scenes.get(index);
		if (!scene) {
			const comp = this.comp;
			const line = comp.lines[index];
			const own = this.find(line.presetId);
			const preset = own && own.layout !== "scroll" ? own : this.preset;
			scene = buildScene(this.ctx, line, comp.lines[index + 1], preset, comp.style, this.width, this.height);
			this.scenes.set(index, scene);
		}
		return scene;
	}
	drawScenes(t) {
		const lines = this.comp.lines;
		if (!lines.length) return;
		let lo = 0;
		let hi = lines.length;
		while (lo < hi) {
			const mid = lo + hi >> 1;
			if (lines[mid].end + 4 < t) lo = mid + 1;
			else hi = mid;
		}
		for (let i = lo; i < lines.length && lines[i].start - 2 <= t; i++) {
			const scene = this.scene(i);
			if (t < scene.t0 || t > scene.t1) continue;
			this.drawTrails(scene, t);
			seekScene(scene, t);
			this.drawScene(scene, t, this.live);
		}
	}
	/**
	* Light trails: the scene as it was a few instants ago, drawn additively and fainter the older
	* it is. Moving text leaves a streak; text that stands still only gets a little brighter.
	*/
	drawTrails(scene, t) {
		const amount = this.fx ? this.live.trails : 0;
		if (!(amount > .01)) return;
		const { ctx } = this;
		const keep = this.groupAlpha;
		const gap = .03 + amount * .04;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (let i = 5; i >= 1; i--) {
			const past = t - i * gap;
			if (past < scene.t0) continue;
			seekScene(scene, past);
			this.groupAlpha = keep * amount * .55 * (1 - i / 6);
			this.drawScene(scene, past, this.live);
		}
		ctx.restore();
		this.groupAlpha = keep;
	}
	/** Text clips of one track. Each has its own style, so its layout is cached per clip. */
	drawClips(t, track) {
		for (const clip of this.comp.clips) {
			if (clip.track !== track || t < clip.line.start - 2 || t > clip.line.end + 4) continue;
			let scene = this.clipScenes.get(clip.id);
			if (!scene) {
				const own = this.find(clip.line.presetId) ?? this.preset;
				scene = buildScene(this.ctx, clip.line, void 0, own.layout === "scroll" ? findPreset("fade") : own, clip.style, this.width, this.height);
				this.clipScenes.set(clip.id, scene);
			}
			if (t < scene.t0 || t > scene.t1) continue;
			const style = clip.keyframes?.length ? applyKeyframes(clip.style, clip.keyframes, t) : clip.style;
			if (this.beginGroup(style, clip.react ? this.push : 0)) {
				seekScene(scene, t);
				this.drawScene(scene, t, style);
			}
			this.ctx.restore();
			this.groupAlpha = 1;
			this.groupBlur = 0;
		}
	}
	drawScene(scene, t, style) {
		const { ctx } = this;
		const preset = scene.preset;
		const em = scene.layout.fontPx;
		const usesDim = preset.timing === "line" && preset.highlight !== "none";
		const charUnits = preset.unit === "char" && preset.layout === "block";
		setFont(ctx, scene.layout.font, charUnits ? 0 : scene.layout.spacing);
		ctx.textBaseline = "middle";
		ctx.textAlign = "left";
		ctx.lineJoin = "round";
		for (const u of scene.units) this.drawUnit(u, scene, em, style, preset, usesDim);
		if (preset.caret && t >= scene.line.start - .1 && t <= scene.line.end) {
			let last = null;
			for (const u of scene.units) if (u.st.o > .5) last = u;
			if (Math.floor(t * 4) % 2 === 0 || last && last !== scene.units[scene.units.length - 1]) {
				const x = last ? last.x + last.w / 2 + em * .08 : scene.units[0].x - scene.units[0].w / 2;
				const y = (last ?? scene.units[0]).y;
				ctx.fillStyle = style.accent;
				ctx.globalAlpha = this.groupAlpha;
				ctx.fillRect(x, y - em * .48, Math.max(2, em * .07), em * .96);
			}
		}
	}
	drawUnit(u, scene, em, style, preset, usesDim) {
		const { ctx } = this;
		const st = u.st;
		const alpha = (preset.outline ? Math.min(1, st.o * 3) : st.o) * (usesDim ? style.dim + (1 - style.dim) * st.sung : 1) * this.groupAlpha;
		if (alpha <= .004) return;
		const spacing = "letterSpacing" in ctx && ctx.letterSpacing !== "0px" ? scene.layout.spacing : 0;
		ctx.save();
		if (preset.mask) {
			const row = scene.rows[u.row];
			ctx.beginPath();
			ctx.rect(u.x - u.w / 2 - em * .2, row.top, u.w + em * .4, row.height);
			ctx.clip();
		}
		ctx.translate(u.x + st.x * em + u.dx * st.sp, u.y + st.y * em);
		if (st.r) ctx.rotate(st.r * Math.PI / 180);
		const scale = st.s * u.fit * (preset.highlight === "pop" ? 1 + st.hl * .14 : 1);
		if (scale !== 1) ctx.scale(scale, scale);
		ctx.globalAlpha = Math.min(1, alpha);
		const blur = st.b * em + this.groupBlur;
		if (blur > .2) ctx.filter = `blur(${blur.toFixed(1)}px)`;
		const x = -u.w / 2;
		const colour = preset.highlight === "fill" || preset.highlight === "none" ? style.color : mixHex(style.color, style.accent, st.hl);
		if (preset.outline) {
			const progress = Math.max(0, Math.min(1, st.o));
			const contour = em * 4.5;
			ctx.lineWidth = Math.max(1, em * (.028 + style.stroke * .1));
			ctx.strokeStyle = colour;
			ctx.shadowColor = style.accent;
			ctx.shadowBlur = (.2 + style.glow + st.g) * em * .5;
			if (progress < .999) ctx.setLineDash([contour * progress, contour]);
			ctx.strokeText(u.text, x, 0);
			ctx.setLineDash([]);
			const body = .1 + .9 * st.hl;
			ctx.globalAlpha = Math.min(1, alpha) * body * progress;
			ctx.fillStyle = mixHex(style.color, style.accent, st.hl);
			ctx.fillText(u.text, x, 0);
			ctx.restore();
			return;
		}
		if (st.gx > .001) {
			ctx.globalCompositeOperation = "lighter";
			ctx.fillStyle = "#ff2a6d";
			ctx.fillText(u.text, x - st.gx * em, 0);
			ctx.fillStyle = "#05d9e8";
			ctx.fillText(u.text, x + st.gx * em, st.gx * em * .25);
			ctx.globalCompositeOperation = "source-over";
		}
		const drop = style.shadow > 0;
		const setDrop = () => {
			ctx.shadowColor = `rgba(0,0,0,${(.35 + style.shadow * .5).toFixed(2)})`;
			ctx.shadowBlur = style.shadow * em * .28;
			ctx.shadowOffsetY = style.shadow * em * .05;
		};
		const clearShadow = () => {
			ctx.shadowColor = "transparent";
			ctx.shadowBlur = 0;
			ctx.shadowOffsetY = 0;
		};
		if (style.stroke > 0) {
			if (drop) setDrop();
			ctx.strokeStyle = style.strokeColor;
			ctx.lineWidth = style.stroke * em * .16;
			ctx.strokeText(u.text, x, 0);
			clearShadow();
		} else if (drop) setDrop();
		if (style.gradient > .01) {
			const g = ctx.createLinearGradient(0, -em * .42, 0, em * .46);
			g.addColorStop(0, colour);
			g.addColorStop(1, mixHex(colour, style.gradientColor, Math.min(1, style.gradient)));
			ctx.fillStyle = g;
		} else ctx.fillStyle = colour;
		ctx.fillText(u.text, x, 0);
		clearShadow();
		const glow = style.glow + st.g + (preset.highlight === "glow" ? st.hl * .9 : 0);
		if (glow > .01) {
			ctx.shadowColor = preset.highlight === "glow" && st.hl > .05 ? style.accent : colour;
			ctx.shadowBlur = glow * em * .55;
			ctx.fillText(u.text, x, 0);
			clearShadow();
		}
		if (preset.highlight === "fill" && st.fill > .001) {
			ctx.beginPath();
			ctx.rect(x - em * .05, -em, (u.w + spacing + em * .1) * st.fill, em * 2);
			ctx.clip();
			ctx.globalAlpha = Math.min(1, st.o) * this.groupAlpha;
			ctx.fillStyle = style.accent;
			ctx.fillText(u.text, x, 0);
		}
		ctx.restore();
	}
	drawScroll(t) {
		const comp = this.comp;
		if (!comp.lines.length) return;
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		this.scroll ??= buildScrollScene(ctx, comp.lines, this.preset, comp.style, W, H);
		const scroll = this.scroll;
		scroll.timeline.time(Math.max(0, Math.min(scroll.timeline.duration(), t)), true);
		const entries = scroll.entries;
		const pos = Math.max(0, Math.min(entries.length - 1, scroll.state.pos));
		const a = entries[Math.floor(pos)];
		const b = entries[Math.ceil(pos)];
		const origin = a.centre + (b.centre - a.centre) * (pos - Math.floor(pos));
		const anchorY = style.posY * H;
		const reach = H * .55;
		ctx.textBaseline = "middle";
		ctx.textAlign = "left";
		ctx.lineJoin = "round";
		ctx.filter = this.groupBlur > .2 ? `blur(${this.groupBlur.toFixed(1)}px)` : "none";
		for (const entry of entries) {
			const y = anchorY + (entry.centre - origin);
			const half = entry.layout.height / 2;
			if (y + half < -H * .1 || y - half > H * 1.1) continue;
			const line = entry.line;
			const active = easeInOut(ramp(t, line.start - .2, .35)) * (1 - easeInOut(ramp(t, line.end, .45)));
			const lineAlpha = Math.max(0, 1 - (Math.abs(y - anchorY) / reach) ** 1.4) * (style.dim + (1 - style.dim) * active);
			if (lineAlpha <= .004) continue;
			const em = entry.layout.fontPx;
			setFont(ctx, entry.layout.font, entry.layout.spacing);
			const scale = 1 + active * .05;
			entry.layout.rows.forEach((row, r) => {
				const anchor = style.posX * W;
				const left = style.align === "left" ? anchor : style.align === "right" ? anchor - row.width : anchor - row.width / 2;
				const rowY = y - half + (r + .5) * entry.layout.rowHeight;
				ctx.save();
				ctx.translate(anchor, y);
				ctx.scale(scale, scale);
				ctx.translate(-anchor, -y);
				for (const w of row.words) {
					const word = line.words[w.index];
					const sung = t >= word.start ? 1 : .62;
					const singing = active > 0 && t >= word.start && t < word.end;
					ctx.globalAlpha = Math.min(1, lineAlpha * (active > .02 ? sung + (1 - sung) * (1 - active) : 1)) * this.groupAlpha;
					if (style.shadow > 0) {
						ctx.shadowColor = `rgba(0,0,0,${(.3 + style.shadow * .5).toFixed(2)})`;
						ctx.shadowBlur = style.shadow * em * .25;
					}
					if (style.stroke > 0) {
						ctx.strokeStyle = style.strokeColor;
						ctx.lineWidth = style.stroke * em * .16;
						ctx.strokeText(w.text, left + w.x, rowY);
					}
					ctx.fillStyle = singing ? style.accent : this.paint(style.color, em, rowY);
					ctx.fillText(w.text, left + w.x, rowY);
					if (style.glow > .01 && active > .02) {
						ctx.shadowColor = singing ? style.accent : style.color;
						ctx.shadowBlur = style.glow * em * .55 * active;
						ctx.fillText(w.text, left + w.x, rowY);
					}
					ctx.shadowColor = "transparent";
					ctx.shadowBlur = 0;
				}
				ctx.restore();
			});
		}
	}
};
// src/lib/export/exporter.ts
var CANDIDATES = {
	mp4: {
		video: ["avc"],
		audio: ["aac"]
	},
	webm: {
		video: [
			"vp9",
			"vp8",
			"av1"
		],
		audio: ["opus", "vorbis"]
	}
};
async function firstSupported(codecs, check) {
	for (const codec of codecs) try {
		if (await check(codec)) return codec;
	} catch {}
	return null;
}
/** Asks the browser which encoders it really has for this frame size. */
async function detectSupport(width, height) {
	const webcodecs = typeof VideoEncoder !== "undefined" && typeof AudioEncoder !== "undefined";
	const plan = async (format) => ({
		format,
		video: webcodecs ? await firstSupported(CANDIDATES[format].video, (c) => canEncodeVideo(c, {
			width,
			height
		})) : null,
		audio: webcodecs ? await firstSupported(CANDIDATES[format].audio, (c) => canEncodeAudio(c)) : null
	});
	return {
		webcodecs,
		mp4: await plan("mp4"),
		webm: await plan("webm")
	};
}
var planUsable = (plan) => plan.video !== null && plan.audio !== null;
// src/lib/components/Toggle.svelte
function Toggle($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { label, checked, hint = "", onchange } = $$props;
		$$renderer.push(`<label class="flex cursor-pointer items-center justify-between gap-3 py-1"><span class="min-w-0"><span class="block text-[0.92rem]">${escape_html(label)}</span> `);
		if (hint) $$renderer.push(`<!--[0--><span class="block text-[0.8rem] text-faint">${escape_html(hint)}</span>`);
		else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--></span> <input type="checkbox" class="peer sr-only"${attr("checked", checked, true)}/> <span class="relative h-[1.15rem] w-[2.1rem] shrink-0 rounded-full border border-line-strong bg-bg transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-accent after:absolute after:top-[2px] after:left-[2px] after:h-[0.8rem] after:w-[0.8rem] after:rounded-full after:bg-dim after:transition-transform peer-checked:after:translate-x-[0.95rem] peer-checked:after:bg-white"></span></label>`);
	});
}
export { Compositor as i, detectSupport as n, planUsable as r, Toggle as t };

//# sourceMappingURL=Toggle.js.map