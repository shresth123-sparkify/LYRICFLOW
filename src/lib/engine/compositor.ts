import { gsap } from 'gsap';
import { spectrum } from '../audio/analysis-core';
import { resolvePreset } from '../animation/custom';
import { applyKeyframes, mixHex } from '../animation/keyframes';
import type { AudioAnalysis, KeyframeTrack, StyleSettings, TimedLine, TrackId } from '../types';
import { cssFont } from './fonts';
import { setFont, type Ctx } from './layout';
import { findPreset, type AnimationPreset } from './presets';
import { buildScene, buildScrollScene, disposeScene, fontPixels, seekScene, type Scene, type ScrollScene, type Unit } from './scene';

// Video composition: draws one frame of the lyric video for a given song time. The same class
// drives the live preview and the exporter, at whatever resolution its canvas has.

export interface Composition {
	lines: TimedLine[];
	style: StyleSettings;
	duration: number;
	title: string;
	artist: string;
	analysis: AudioAnalysis | null;
	/** Mono samples for the spectrum visualiser (null hides it). */
	samples: Float32Array | null;
	sampleRate: number;
	/** Style values that change over time. Evaluated every frame on top of `style`. */
	keyframes?: KeyframeTrack[];
	/** Text on tracks T2 and T3, each with its complete style. */
	clips?: CompClip[];
	/** The project's custom animation presets, looked up before the built-in ones. */
	presets?: AnimationPreset[];
	/** Tracks that are switched off in the timeline. */
	hidden?: Partial<Record<TrackId, boolean>>;
}

export interface CompClip {
	id: string;
	track: 'T2' | 'T3';
	line: TimedLine;
	style: StyleSettings;
	/** Keyframes of the clip's own transform (song time). */
	keyframes?: KeyframeTrack[];
	/** Follows the beat pulse and bass size of the primary lyrics. */
	react?: boolean;
}

export type Background =
	| { kind: 'image'; source: CanvasImageSource; width: number; height: number }
	| { kind: 'video'; source: HTMLVideoElement }
	| null;

const FFT_SIZE = 2048;
const BARS = 56;

/** Small deterministic PRNG (mulberry32) so grain and bokeh are identical on every render. */
function rng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const easeOut = gsap.parseEase('power2.out');
const easeInOut = gsap.parseEase('sine.inOut');
const ramp = (t: number, from: number, length: number): number => Math.max(0, Math.min(1, (t - from) / length));

export class Compositor {
	readonly canvas: HTMLCanvasElement | OffscreenCanvas;
	private ctx: Ctx;
	private comp: Composition | null = null;
	private preset: AnimationPreset = findPreset('fade');
	private background: Background = null;
	private scenes = new Map<number, Scene>();
	private scroll: ScrollScene | null = null;
	private clipScenes = new Map<string, Scene>();
	/** The style for the frame being drawn: `comp.style` with keyframes applied. */
	private live!: StyleSettings;
	/** Opacity and blur (px) of the text group being drawn. */
	private groupAlpha = 1;
	private groupBlur = 0;
	/** Extra size of the lyrics this frame from the beat pulse and the bass (0 = none). */
	private push = 0;
	/** False while track V2 (effects) is hidden. */
	private fx = true;
	/** How much the bokeh lights brighten this frame (high frequencies x amount). */
	private sparkle = 0;
	private grainTile: HTMLCanvasElement | OffscreenCanvas | null = null;
	private bokeh: { x: number; y: number; r: number; phase: number; speed: number }[] = [];
	private fftRe = new Float32Array(FFT_SIZE);
	private fftIm = new Float32Array(FFT_SIZE);
	private fftOut = new Float32Array(FFT_SIZE / 2);
	private bars = new Float32Array(BARS);
	/** Full-frame work surfaces for the retro effects, made on first use. */
	private scratch: (HTMLCanvasElement | OffscreenCanvas)[] = [];
	private scanPattern: { period: number; pattern: CanvasPattern } | null = null;

	constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
		this.canvas = canvas;
		const ctx = canvas.getContext('2d', { alpha: false }) as Ctx | null;
		if (!ctx) throw new Error('This browser cannot create a 2D canvas.');
		this.ctx = ctx;
		const random = rng(7);
		this.bokeh = Array.from({ length: 26 }, () => ({ x: random(), y: random(), r: 0.02 + random() * 0.07, phase: random() * Math.PI * 2, speed: 0.3 + random() * 0.7 }));
	}

	get width(): number {
		return this.canvas.width;
	}

	get height(): number {
		return this.canvas.height;
	}

	setSize(width: number, height: number): void {
		if (this.canvas.width === width && this.canvas.height === height) return;
		this.canvas.width = width;
		this.canvas.height = height;
		this.invalidate();
	}

	setComposition(comp: Composition): void {
		this.comp = comp;
		this.preset = this.find(comp.style.presetId) ?? findPreset('fade');
		this.live = comp.style;
		this.invalidate();
	}

	private find(id: string | null | undefined): AnimationPreset | null {
		return resolvePreset(id, this.comp?.presets);
	}

	setBackground(background: Background): void {
		this.background = background;
	}

	/** Drops cached layouts and timelines (after a style, lyric, size or font change). */
	invalidate(): void {
		for (const scene of this.scenes.values()) disposeScene(scene);
		this.scenes.clear();
		if (this.scroll) disposeScene(this.scroll);
		this.scroll = null;
		for (const scene of this.clipScenes.values()) disposeScene(scene);
		this.clipScenes.clear();
	}

	dispose(): void {
		this.invalidate();
		// zero-sized canvases release their backing store straight away
		for (const canvas of this.scratch) canvas.width = canvas.height = 0;
		this.scratch = [];
		this.scanPattern = null;
		this.comp = null;
		this.background = null;
	}

	// ---------- frame ----------

	render(t: number): void {
		const { ctx, width: W, height: H } = this;
		const comp = this.comp;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		ctx.filter = 'none';
		ctx.shadowColor = 'transparent';
		if (!comp) {
			ctx.fillStyle = '#08090c';
			ctx.fillRect(0, 0, W, H);
			return;
		}
		let style = (this.live = comp.keyframes?.length ? applyKeyframes(comp.style, comp.keyframes, t) : comp.style);
		const hidden = comp.hidden ?? {};
		const effects = (this.fx = !hidden.V2);
		const pulse = effects && style.beatPulse > 0 ? this.pulse(t) * style.beatPulse : 0;

		// audio-reactive routing: each amount links one measured level to one visual value
		let bassPush = 0;
		let zoomPush = 0;
		this.sparkle = 0;
		if (effects && comp.samples && (style.bassScale > 0 || style.volumeGlow > 0 || style.energyZoom > 0 || style.highsBokeh > 0)) {
			const level = this.levels(t, style.reactSensitivity);
			bassPush = level.bass * style.bassScale * 0.16;
			zoomPush = level.volume * style.energyZoom * 0.06;
			this.sparkle = level.highs * style.highsBokeh;
			if (style.volumeGlow > 0) style = this.live = { ...style, glow: style.glow + level.volume * style.volumeGlow * 0.9 };
		}

		this.drawBackground(t, pulse + zoomPush / 0.018, !hidden.V1);
		if (effects && style.bokeh > 0) this.drawBokeh(t);
		if (effects && style.vignette > 0) this.drawVignette();
		if (effects && style.spectrum && comp.samples) this.drawSpectrum(t);

		// decorative and secondary text sit behind the lyrics; each clip has its own transform
		this.groupAlpha = 1;
		this.groupBlur = 0;
		this.push = pulse * 0.045 + bassPush;
		if (comp.clips?.length) {
			if (!hidden.T3) this.drawClips(t, 'T3');
			if (!hidden.T2) this.drawClips(t, 'T2');
		}
		if (effects && style.particles > 0.01 && !hidden.T1) this.drawParticles(t);

		if (!hidden.T1) {
			// the lyrics move as one group around their anchor: keyframed transform, plus a breath on the beat
			if (this.beginGroup(style, this.push)) {
				if (style.titleCard) this.drawTitleCard(t);
				if (this.preset.layout === 'scroll') this.drawScroll(t);
				else this.drawScenes(t);
			}
			ctx.restore();
			this.groupAlpha = 1;
			this.groupBlur = 0;
		}

		if (effects && style.progressBar && comp.duration > 0) {
			const h = Math.max(2, Math.round(H * 0.005));
			ctx.fillStyle = 'rgba(255,255,255,0.14)';
			ctx.fillRect(0, H - h, W, h);
			ctx.fillStyle = style.accent;
			ctx.fillRect(0, H - h, W * Math.min(1, t / comp.duration), h);
		}
		// retro treatment of the finished frame
		if (effects && style.chroma > 0.01) this.drawChroma();
		if (effects && style.vhs > 0.01) this.drawVhs(t);
		if (effects && style.scanlines > 0.01) this.drawScanlines();
		if (effects && style.crt > 0.01) this.drawCrt();
		if (effects && style.grain > 0) this.drawGrain(t);
	}

	/**
	 * Starts drawing a text group that moves as one around its anchor: saves the context, applies the
	 * group's transform and sets its opacity and blur. Returns false when the group is invisible.
	 * The caller restores the context and resets `groupAlpha` / `groupBlur` afterwards.
	 */
	private beginGroup(style: StyleSettings, push: number): boolean {
		const { ctx, width: W, height: H } = this;
		ctx.save();
		const ax = style.posX * W;
		const ay = style.posY * H;
		if (style.textX || style.textY) ctx.translate(style.textX * W, style.textY * H);
		const k = (1 + push) * style.textScale;
		if (k !== 1 || style.textRotation) {
			ctx.translate(ax, ay);
			if (style.textRotation) ctx.rotate((style.textRotation * Math.PI) / 180);
			ctx.scale(k, k);
			ctx.translate(-ax, -ay);
		}
		this.groupAlpha = Math.max(0, Math.min(1, style.textOpacity));
		this.groupBlur = (Math.max(0, style.textBlur) * H) / 1080;
		return this.groupAlpha > 0.004;
	}

	/** Fill for text whose vertical centre is at `y`: the flat colour, or the gradient fill when it is on. */
	private paint(colour: string, em: number, y = 0): string | CanvasGradient {
		const style = this.live;
		if (!(style.gradient > 0.01)) return colour;
		// top of the letters keeps the text colour, the bottom takes the second one
		const g = this.ctx.createLinearGradient(0, y - em * 0.42, 0, y + em * 0.46);
		g.addColorStop(0, colour);
		g.addColorStop(1, mixHex(colour, style.gradientColor, Math.min(1, style.gradient)));
		return g;
	}

	/**
	 * CRT tube: the frame is squeezed towards the top and bottom edges, then towards the left and
	 * right ones, in thin strips, which bows all four edges like curved glass. The corners go dark.
	 */
	private drawCrt(): void {
		const { ctx, width: W, height: H } = this;
		const k = this.live.crt * 0.075;
		const copy = this.surface(0);
		copy.ctx.globalCompositeOperation = 'copy';
		ctx.save();
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		ctx.filter = 'none';
		ctx.imageSmoothingEnabled = true;
		ctx.fillStyle = '#000';
		const rowH = Math.max(1, Math.round(H / 216));
		copy.ctx.drawImage(this.canvas, 0, 0);
		ctx.fillRect(0, 0, W, H);
		for (let y = 0; y < H; y += rowH) {
			const n = ((y + rowH / 2) / H) * 2 - 1;
			const w = W * (1 - k * n * n);
			ctx.drawImage(copy.canvas, 0, y, W, Math.min(rowH, H - y), (W - w) / 2, y, w, Math.min(rowH, H - y));
		}
		const colW = Math.max(1, Math.round(W / 384));
		copy.ctx.drawImage(this.canvas, 0, 0);
		ctx.fillRect(0, 0, W, H);
		for (let x = 0; x < W; x += colW) {
			const n = ((x + colW / 2) / W) * 2 - 1;
			const h = H * (1 - k * n * n);
			ctx.drawImage(copy.canvas, x, 0, Math.min(colW, W - x), H, x, (H - h) / 2, Math.min(colW, W - x), h);
		}
		// the glass is darker towards the corners
		const shade = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.56);
		shade.addColorStop(0, 'rgba(0,0,0,0)');
		shade.addColorStop(1, `rgba(0,0,0,${(0.25 + this.live.crt * 0.5).toFixed(3)})`);
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
	}

	/** A frame-sized canvas for effects that need a copy of the picture. */
	private surface(index: number): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx } {
		let canvas = this.scratch[index];
		if (!canvas) {
			canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(this.width, this.height) : document.createElement('canvas');
			this.scratch[index] = canvas;
		}
		if (canvas.width !== this.width || canvas.height !== this.height) {
			canvas.width = this.width;
			canvas.height = this.height;
		}
		return { canvas, ctx: canvas.getContext('2d', { alpha: false }) as Ctx };
	}

	/** Chromatic aberration: the red and green channels are magnified slightly, so colours fringe towards the edges. */
	private drawChroma(): void {
		const { ctx, width: W, height: H } = this;
		const copy = this.surface(0);
		const channel = this.surface(1);
		copy.ctx.globalCompositeOperation = 'copy';
		copy.ctx.drawImage(this.canvas, 0, 0);
		const k = this.live.chroma * 0.006;
		ctx.save();
		ctx.globalCompositeOperation = 'source-over';
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, W, H);
		ctx.globalCompositeOperation = 'lighter';
		const channels: [string, number][] = [
			['#ff0000', 1 + 2 * k],
			['#00ff00', 1 + k],
			['#0000ff', 1]
		];
		for (const [colour, scale] of channels) {
			channel.ctx.globalCompositeOperation = 'copy';
			channel.ctx.drawImage(copy.canvas, 0, 0);
			channel.ctx.globalCompositeOperation = 'multiply';
			channel.ctx.fillStyle = colour;
			channel.ctx.fillRect(0, 0, W, H);
			const w = W * scale;
			const h = H * scale;
			ctx.drawImage(channel.canvas, (W - w) / 2, (H - h) / 2, w, h);
		}
		ctx.restore();
	}

	/** Tape wear: a tracking band that wanders up the picture, jittering lines and a noisy bottom edge. */
	private drawVhs(t: number): void {
		const { ctx, width: W, height: H } = this;
		const amount = this.live.vhs;
		const copy = this.surface(0);
		copy.ctx.globalCompositeOperation = 'copy';
		copy.ctx.drawImage(this.canvas, 0, 0);
		// the tape state changes 30 times a second and depends only on the time
		const tick = Math.floor(t * 30);
		const random = rng(tick * 7919 + 13);
		const slice = (y: number, h: number, dx: number) => {
			const top = Math.max(0, Math.round(y));
			const height = Math.min(H - top, Math.max(1, Math.round(h)));
			if (height <= 0) return;
			ctx.drawImage(copy.canvas, 0, top, W, height, Math.round(dx), top, W, height);
			// the gap the shifted line leaves is the tape's black
			ctx.fillStyle = '#000';
			if (dx > 0) ctx.fillRect(0, top, Math.round(dx), height);
			else if (dx < 0) ctx.fillRect(W + Math.round(dx), top, -Math.round(dx), height);
		};
		ctx.save();
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		// tracking band: rows inside it are sheared sideways
		const bandH = H * 0.07;
		const bandY = H * (1.1 - ((t * 0.09) % 1.3));
		const rows = 10;
		for (let r = 0; r < rows; r++) {
			const centre = (r + 0.5) / rows - 0.5;
			const shear = Math.sin(t * 9 + r * 1.7) * (1 - Math.abs(centre) * 2) * amount * W * 0.035;
			slice(bandY + (r * bandH) / rows, bandH / rows + 1, shear);
		}
		// a few single lines jump
		const jumps = Math.round(amount * 5);
		for (let i = 0; i < jumps; i++) {
			if (random() > 0.55) continue;
			slice(random() * H, H * (0.004 + random() * 0.012), (random() - 0.5) * amount * W * 0.03);
		}
		// head-switching noise along the bottom edge
		const edge = H * 0.018;
		slice(H - edge, edge, (random() - 0.3) * amount * W * 0.08);
		// white dropouts in the band and at the bottom
		ctx.fillStyle = '#fff';
		const streaks = Math.round(amount * 14);
		for (let i = 0; i < streaks; i++) {
			const inBand = random() < 0.6;
			const y = inBand ? bandY + random() * bandH : H - random() * edge;
			if (y < 0 || y >= H) continue;
			ctx.globalAlpha = 0.12 + random() * 0.4 * amount;
			ctx.fillRect(random() * W, y, W * (0.02 + random() * 0.12), Math.max(1, H / 540));
		}
		ctx.restore();
	}

	private drawScanlines(): void {
		const { ctx, width: W, height: H } = this;
		const period = Math.max(2, Math.round(H / 270));
		if (!this.scanPattern || this.scanPattern.period !== period) {
			const tile = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, period) : Object.assign(document.createElement('canvas'), { width: 1, height: period });
			const tctx = tile.getContext('2d') as Ctx;
			tctx.clearRect(0, 0, 1, period);
			tctx.fillStyle = '#000';
			tctx.fillRect(0, 0, 1, Math.max(1, Math.floor(period / 2)));
			const pattern = ctx.createPattern(tile, 'repeat');
			if (!pattern) return;
			this.scanPattern = { period, pattern };
		}
		ctx.save();
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = this.live.scanlines * 0.55;
		ctx.fillStyle = this.scanPattern.pattern;
		ctx.fillRect(0, 0, W, H);
		ctx.restore();
	}

	/** Sparks thrown from around the lyrics on each beat. Every spark is derived from its beat's index, so a frame depends only on `t`. */
	private drawParticles(t: number): void {
		const beats = this.comp?.analysis?.beats;
		if (!beats || !beats.length) return;
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const life = 1.3;
		let lo = 0;
		let hi = beats.length - 1;
		let at = -1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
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
		const spanX = style.maxWidth * W * 0.45;
		const spanY = fontPixels(style, W, H) * 1.1;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (let b = at; b >= 0 && t - beats[b] < life; b--) {
			const age = (t - beats[b]) / life;
			const travel = easeOut(age);
			const random = rng(b * 2654435761 + 97);
			for (let i = 0; i < count; i++) {
				const angle = random() * Math.PI * 2;
				const reach = (0.05 + random() * 0.22) * unit;
				const x = cx + (random() * 2 - 1) * spanX + Math.cos(angle) * reach * travel;
				// sparks drift upwards as they fade
				const y = cy + (random() * 2 - 1) * spanY + Math.sin(angle) * reach * travel * 0.7 - age * age * unit * 0.06;
				const size = (0.0018 + random() * 0.004) * unit * (1 - age * 0.5);
				const warm = random() < 0.35;
				ctx.globalAlpha = Math.min(1, (1 - age) ** 2 * (0.35 + 0.65 * style.particles));
				ctx.fillStyle = warm ? '#ffffff' : style.accent;
				ctx.beginPath();
				ctx.arc(x, y, size, 0, Math.PI * 2);
				ctx.fill();
				// soft halo
				ctx.globalAlpha *= 0.25;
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
	private levels(t: number, sensitivity: number): { bass: number; highs: number; volume: number } {
		const comp = this.comp!;
		const samples = comp.samples!;
		const binHz = comp.sampleRate / FFT_SIZE;
		const band = (out: Float32Array, fromHz: number, toHz: number): number => {
			let peak = 0;
			const to = Math.min(out.length, Math.ceil(toHz / binHz));
			for (let i = Math.max(1, Math.floor(fromHz / binHz)); i < to; i++) if (out[i] > peak) peak = out[i];
			return Math.max(0, Math.min(1, (20 * Math.log10(peak + 1e-6) + 62) / 60));
		};
		let bass = 0;
		let highs = 0;
		let volume = 0;
		for (let k = 0; k < 3; k++) {
			const centre = Math.floor((t - k * 0.03) * comp.sampleRate);
			const out = spectrum(samples, Math.max(0, centre - FFT_SIZE / 2), FFT_SIZE, this.fftRe, this.fftIm, this.fftOut);
			bass += band(out, 40, 160);
			highs += band(out, 4000, 12000);
			volume += band(out, 40, 12000);
		}
		// drop the quiet floor, then apply the user's sensitivity
		const shape = (v: number): number => Math.max(0, Math.min(1, ((v / 3 - 0.4) / 0.6) * Math.max(0.1, sensitivity)));
		return { bass: shape(bass), highs: shape(highs + 0.45), volume: shape(volume) };
	}

	/** 1 on a beat, decaying to 0 within a fraction of a second. */
	private pulse(t: number): number {
		const beats = this.comp?.analysis?.beats;
		if (!beats || !beats.length) return 0;
		let lo = 0;
		let hi = beats.length - 1;
		let at = -1;
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			if (beats[mid] <= t) {
				at = mid;
				lo = mid + 1;
			} else hi = mid - 1;
		}
		if (at < 0) return 0;
		const dt = t - beats[at];
		return dt < 0.9 ? Math.exp(-dt / 0.14) : 0;
	}

	// ---------- background ----------

	private drawBackground(t: number, pulse: number, visible: boolean): void {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const bg = visible ? this.background : null;
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, W, H);

		let sw = 0;
		let sh = 0;
		if (bg?.kind === 'image') {
			sw = bg.width;
			sh = bg.height;
		} else if (bg?.kind === 'video' && bg.source.readyState >= 2) {
			sw = bg.source.videoWidth;
			sh = bg.source.videoHeight;
		}

		const hasMedia = !!bg && sw > 0 && sh > 0;
		if (bg && hasMedia) {
			const progress = this.comp!.duration > 0 ? Math.min(1, t / this.comp!.duration) : 0;
			let zoom = 1;
			let dx = 0;
			let dy = 0;
			if (style.bgMotion === 'zoom-in') zoom = 1 + 0.14 * progress;
			else if (style.bgMotion === 'zoom-out') zoom = 1.14 - 0.14 * progress;
			else if (style.bgMotion === 'drift') {
				zoom = 1.1;
				dx = Math.sin(t * 0.11) * 0.035 * W;
				dy = Math.cos(t * 0.083) * 0.03 * H;
			}
			zoom *= (1 + pulse * 0.018) * Math.max(0.5, style.bgZoom);
			const blur = (style.bgBlur * H) / 1080;
			// blurring pulls the dark edge inwards; overscan to keep it out of frame
			if (blur > 0.2) zoom *= 1 + (blur * 4) / Math.min(W, H);
			const fit = style.bgFit === 'contain' ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
			const dw = sw * fit * zoom;
			const dh = sh * fit * zoom;
			// pan across whatever part of the picture lies outside the frame
			dx -= (style.bgX * Math.max(0, dw - W)) / 2;
			dy -= (style.bgY * Math.max(0, dh - H)) / 2;
			const filters: string[] = [];
			if (blur > 0.2) filters.push(`blur(${blur.toFixed(1)}px)`);
			if (Math.abs(style.bgSaturation - 1) > 0.005) filters.push(`saturate(${style.bgSaturation.toFixed(3)})`);
			if (Math.abs(style.bgContrast - 1) > 0.005) filters.push(`contrast(${style.bgContrast.toFixed(3)})`);
			if (Math.abs(style.bgBrightness - 1) > 0.005) filters.push(`brightness(${style.bgBrightness.toFixed(3)})`);
			if (Math.abs(style.bgHue) > 0.5) filters.push(`hue-rotate(${style.bgHue.toFixed(1)}deg)`);
			ctx.save();
			if (filters.length) ctx.filter = filters.join(' ');
			try {
				ctx.drawImage(bg.source, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh);
			} catch {
				/* a video frame that is not decodable yet: keep the black fill */
			}
			ctx.restore();
		} else if (visible) {
			this.drawDefaultBackdrop(t);
		}

		if (style.bgTintAmount > 0) {
			ctx.save();
			ctx.globalCompositeOperation = 'soft-light';
			ctx.globalAlpha = style.bgTintAmount;
			ctx.fillStyle = style.bgTint;
			ctx.fillRect(0, 0, W, H);
			ctx.globalCompositeOperation = 'source-over';
			ctx.globalAlpha = style.bgTintAmount * 0.35;
			ctx.fillRect(0, 0, W, H);
			ctx.restore();
		}
		if (style.bgDim > 0) {
			// the built-in backdrop is already dark; darken it only half as much as a photo
			ctx.fillStyle = `rgba(0,0,0,${(style.bgDim * (hasMedia ? 1 : 0.5)).toFixed(3)})`;
			ctx.fillRect(0, 0, W, H);
		}
	}

	/** Shown when no image or video has been imported: slow-moving colour fields on near-black. */
	private drawDefaultBackdrop(t: number): void {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		ctx.fillStyle = '#07080d';
		ctx.fillRect(0, 0, W, H);
		const blobs: [number, number, number, string][] = [
			[0.28 + Math.sin(t * 0.07) * 0.12, 0.3 + Math.cos(t * 0.05) * 0.1, 0.75, style.accent],
			[0.76 + Math.cos(t * 0.06) * 0.1, 0.72 + Math.sin(t * 0.045) * 0.12, 0.7, style.bgTint]
		];
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (const [x, y, r, colour] of blobs) {
			const radius = r * Math.max(W, H);
			const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, radius);
			g.addColorStop(0, colour);
			g.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.globalAlpha = 0.5;
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, W, H);
		}
		ctx.restore();
	}

	private drawVignette(): void {
		const { ctx, width: W, height: H } = this;
		const amount = this.live.vignette;
		const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
		g.addColorStop(0, 'rgba(0,0,0,0)');
		g.addColorStop(1, `rgba(0,0,0,${(amount * 0.85).toFixed(3)})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, W, H);
	}

	private drawBokeh(t: number): void {
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (const p of this.bokeh) {
			const x = (p.x + Math.sin(t * 0.05 * p.speed + p.phase) * 0.06) * W;
			// drift upwards and wrap
			const y = ((((p.y - t * 0.008 * p.speed) % 1.2) + 1.2) % 1.2) * H - 0.1 * H;
			const r = p.r * Math.min(W, H);
			const twinkle = 0.5 + 0.5 * Math.sin(t * 0.6 * p.speed + p.phase * 3);
			const g = ctx.createRadialGradient(x, y, 0, x, y, r);
			g.addColorStop(0, 'rgba(255,255,255,0.9)');
			g.addColorStop(0.5, style.accent);
			g.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.globalAlpha = Math.min(1, style.bokeh * 0.22 * (0.35 + 0.65 * twinkle) * (1 + this.sparkle * 2.5));
			ctx.fillStyle = g;
			ctx.fillRect(x - r, y - r, r * 2, r * 2);
		}
		ctx.restore();
	}

	private drawSpectrum(t: number): void {
		const { ctx, width: W, height: H } = this;
		const comp = this.comp!;
		const samples = comp.samples!;
		const centre = Math.floor(t * comp.sampleRate);
		const out = spectrum(samples, Math.max(0, centre - FFT_SIZE / 2), FFT_SIZE, this.fftRe, this.fftIm, this.fftOut);
		// log-spaced bands from 40 Hz to 12 kHz
		const binHz = comp.sampleRate / FFT_SIZE;
		const lo = Math.log(40);
		const hi = Math.log(12000);
		for (let b = 0; b < BARS; b++) {
			const from = Math.max(1, Math.floor(Math.exp(lo + ((hi - lo) * b) / BARS) / binHz));
			const to = Math.max(from + 1, Math.floor(Math.exp(lo + ((hi - lo) * (b + 1)) / BARS) / binHz));
			let peak = 0;
			for (let i = from; i < to && i < out.length; i++) if (out[i] > peak) peak = out[i];
			// compress to decibels over a 60 dB range, tilting up the highs a little
			const dbValue = 20 * Math.log10(peak + 1e-6) + b * 0.25;
			this.bars[b] = Math.max(0, Math.min(1, (dbValue + 62) / 60));
		}
		const total = W * 0.6;
		const step = total / BARS;
		const bar = Math.max(1, step * 0.55);
		const base = H * 0.955;
		const maxH = H * 0.09;
		ctx.save();
		ctx.fillStyle = this.live.accent;
		for (let b = 0; b < BARS; b++) {
			const h = Math.max(bar * 0.5, this.bars[b] ** 1.6 * maxH);
			ctx.globalAlpha = 0.35 + 0.55 * this.bars[b];
			ctx.fillRect((W - total) / 2 + b * step + (step - bar) / 2, base - h, bar, h);
		}
		ctx.restore();
	}

	private drawGrain(t: number): void {
		const { ctx, width: W, height: H } = this;
		const size = 256;
		if (!this.grainTile) {
			const tile = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
			const tctx = tile.getContext('2d') as Ctx;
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
		// a new offset 24 times a second, derived from the time so exports are repeatable
		const random = rng(Math.floor(t * 24) + 1);
		const scale = Math.max(1, Math.round(H / 720));
		const ox = Math.floor(random() * size);
		const oy = Math.floor(random() * size);
		ctx.save();
		ctx.globalCompositeOperation = 'overlay';
		ctx.globalAlpha = this.live.grain * 0.35;
		ctx.imageSmoothingEnabled = false;
		for (let y = -oy * scale; y < H; y += size * scale) {
			for (let x = -ox * scale; x < W; x += size * scale) ctx.drawImage(this.grainTile, x, y, size * scale, size * scale);
		}
		ctx.restore();
	}

	// ---------- text ----------

	private drawTitleCard(t: number): void {
		const comp = this.comp!;
		if (!comp.title.trim()) return;
		const first = comp.lines[0]?.start ?? comp.duration;
		const until = Math.min(first - 0.6, 7);
		if (until < 1.2 || t > until) return;
		const alpha = easeOut(ramp(t, 0.3, 0.9)) * (1 - easeOut(ramp(t, until - 0.7, 0.7))) * this.groupAlpha;
		if (alpha <= 0.003) return;
		const { ctx, width: W, height: H } = this;
		const style = this.live;
		const px = Math.min(fontPixels(style, W, H) * 1.15, (W * 0.8) / Math.max(4, comp.title.length * 0.5));
		const lift = (1 - easeOut(ramp(t, 0.3, 1.2))) * px * 0.3;
		ctx.save();
		ctx.globalAlpha = alpha;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.shadowColor = 'rgba(0,0,0,0.55)';
		ctx.shadowBlur = px * 0.3;
		const titleY = H / 2 + lift - (comp.artist ? px * 0.3 : 0);
		ctx.fillStyle = this.paint(style.color, px, titleY);
		setFont(ctx, cssFont(style.fontFamily, style.fontWeight, px), 0);
		const title = style.uppercase ? comp.title.toUpperCase() : comp.title;
		ctx.fillText(title, W / 2, titleY, W * 0.9);
		if (comp.artist.trim()) {
			setFont(ctx, cssFont(style.fontFamily, Math.min(style.fontWeight, 500), px * 0.42), px * 0.42 * 0.12);
			ctx.fillStyle = style.accent;
			ctx.fillText(comp.artist.toUpperCase(), W / 2, H / 2 + lift + px * 0.62, W * 0.9);
		}
		ctx.restore();
	}

	private scene(index: number): Scene {
		let scene = this.scenes.get(index);
		if (!scene) {
			const comp = this.comp!;
			const line = comp.lines[index];
			// a line may carry its own preset; scrolling presets need the whole song, so they cannot be per-line
			const own = this.find(line.presetId);
			const preset = own && own.layout !== 'scroll' ? own : this.preset;
			scene = buildScene(this.ctx, line, comp.lines[index + 1], preset, comp.style, this.width, this.height);
			this.scenes.set(index, scene);
		}
		return scene;
	}

	private drawScenes(t: number): void {
		const lines = this.comp!.lines;
		if (!lines.length) return;
		// first line that could still be on screen; scenes rarely outlive their line by more than a few seconds
		let lo = 0;
		let hi = lines.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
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
	private drawTrails(scene: Scene, t: number): void {
		const amount = this.fx ? this.live.trails : 0;
		if (!(amount > 0.01)) return;
		const { ctx } = this;
		const keep = this.groupAlpha;
		const gap = 0.03 + amount * 0.04;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (let i = 5; i >= 1; i--) {
			const past = t - i * gap;
			if (past < scene.t0) continue;
			seekScene(scene, past);
			this.groupAlpha = keep * amount * 0.55 * (1 - i / 6);
			this.drawScene(scene, past, this.live);
		}
		ctx.restore();
		this.groupAlpha = keep;
	}

	/** Text clips of one track. Each has its own style, so its layout is cached per clip. */
	private drawClips(t: number, track: 'T2' | 'T3'): void {
		for (const clip of this.comp!.clips!) {
			if (clip.track !== track || t < clip.line.start - 2 || t > clip.line.end + 4) continue;
			let scene = this.clipScenes.get(clip.id);
			if (!scene) {
				const own = this.find(clip.line.presetId) ?? this.preset;
				scene = buildScene(this.ctx, clip.line, undefined, own.layout === 'scroll' ? findPreset('fade') : own, clip.style, this.width, this.height);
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

	private drawScene(scene: Scene, t: number, style: StyleSettings): void {
		const { ctx } = this;
		const preset = scene.preset;
		const em = scene.layout.fontPx;
		const usesDim = preset.timing === 'line' && preset.highlight !== 'none';
		const charUnits = preset.unit === 'char' && preset.layout === 'block';
		setFont(ctx, scene.layout.font, charUnits ? 0 : scene.layout.spacing);
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'left';
		ctx.lineJoin = 'round';
		for (const u of scene.units) this.drawUnit(u, scene, em, style, preset, usesDim);

		if (preset.caret && t >= scene.line.start - 0.1 && t <= scene.line.end) {
			// the caret follows the last typed character and blinks twice a second
			let last: Unit | null = null;
			for (const u of scene.units) if (u.st.o > 0.5) last = u;
			if (Math.floor(t * 4) % 2 === 0 || (last && last !== scene.units[scene.units.length - 1])) {
				const x = last ? last.x + last.w / 2 + em * 0.08 : scene.units[0].x - scene.units[0].w / 2;
				const y = (last ?? scene.units[0]).y;
				ctx.fillStyle = style.accent;
				ctx.globalAlpha = this.groupAlpha;
				ctx.fillRect(x, y - em * 0.48, Math.max(2, em * 0.07), em * 0.96);
			}
		}
	}

	private drawUnit(u: Unit, scene: Scene, em: number, style: StyleSettings, preset: AnimationPreset, usesDim: boolean): void {
		const { ctx } = this;
		const st = u.st;
		// an outline traces itself in, so it has to be visible long before its opacity value reaches 1
		const shown = preset.outline ? Math.min(1, st.o * 3) : st.o;
		const alpha = shown * (usesDim ? style.dim + (1 - style.dim) * st.sung : 1) * this.groupAlpha;
		if (alpha <= 0.004) return;
		const spacing = 'letterSpacing' in ctx && ctx.letterSpacing !== '0px' ? scene.layout.spacing : 0;

		ctx.save();
		if (preset.mask) {
			const row = scene.rows[u.row];
			ctx.beginPath();
			ctx.rect(u.x - u.w / 2 - em * 0.2, row.top, u.w + em * 0.4, row.height);
			ctx.clip();
		}
		ctx.translate(u.x + st.x * em + u.dx * st.sp, u.y + st.y * em);
		if (st.r) ctx.rotate((st.r * Math.PI) / 180);
		const scale = st.s * u.fit * (preset.highlight === 'pop' ? 1 + st.hl * 0.14 : 1);
		if (scale !== 1) ctx.scale(scale, scale);
		ctx.globalAlpha = Math.min(1, alpha);
		const blur = st.b * em + this.groupBlur;
		if (blur > 0.2) ctx.filter = `blur(${blur.toFixed(1)}px)`;

		// canvas letter-spacing trails each glyph, so the visual box starts at -w/2
		const x = -u.w / 2;
		const colour = preset.highlight === 'fill' || preset.highlight === 'none' ? style.color : mixHex(style.color, style.accent, st.hl);

		if (preset.outline) {
			// each contour is dashed with one growing dash, which draws the letter on; the same value undraws it on the way out
			const progress = Math.max(0, Math.min(1, st.o));
			const contour = em * 4.5;
			ctx.lineWidth = Math.max(1, em * (0.028 + style.stroke * 0.1));
			ctx.strokeStyle = colour;
			ctx.shadowColor = style.accent;
			ctx.shadowBlur = (0.2 + style.glow + st.g) * em * 0.5;
			if (progress < 0.999) ctx.setLineDash([contour * progress, contour]);
			ctx.strokeText(u.text, x, 0);
			ctx.setLineDash([]);
			// a faint body keeps the words readable; the word being sung fills in
			const body = 0.1 + 0.9 * st.hl;
			ctx.globalAlpha = Math.min(1, alpha) * body * progress;
			ctx.fillStyle = mixHex(style.color, style.accent, st.hl);
			ctx.fillText(u.text, x, 0);
			ctx.restore();
			return;
		}

		if (st.gx > 0.001) {
			ctx.globalCompositeOperation = 'lighter';
			ctx.fillStyle = '#ff2a6d';
			ctx.fillText(u.text, x - st.gx * em, 0);
			ctx.fillStyle = '#05d9e8';
			ctx.fillText(u.text, x + st.gx * em, st.gx * em * 0.25);
			ctx.globalCompositeOperation = 'source-over';
		}

		const drop = style.shadow > 0;
		const setDrop = () => {
			ctx.shadowColor = `rgba(0,0,0,${(0.35 + style.shadow * 0.5).toFixed(2)})`;
			ctx.shadowBlur = style.shadow * em * 0.28;
			ctx.shadowOffsetY = style.shadow * em * 0.05;
		};
		const clearShadow = () => {
			ctx.shadowColor = 'transparent';
			ctx.shadowBlur = 0;
			ctx.shadowOffsetY = 0;
		};

		if (style.stroke > 0) {
			if (drop) setDrop();
			ctx.strokeStyle = style.strokeColor;
			ctx.lineWidth = style.stroke * em * 0.16;
			ctx.strokeText(u.text, x, 0);
			clearShadow();
		} else if (drop) setDrop();
		if (style.gradient > 0.01) {
			// top of the letters keeps the text colour, the bottom takes the second one
			const g = ctx.createLinearGradient(0, -em * 0.42, 0, em * 0.46);
			g.addColorStop(0, colour);
			g.addColorStop(1, mixHex(colour, style.gradientColor, Math.min(1, style.gradient)));
			ctx.fillStyle = g;
		} else ctx.fillStyle = colour;
		ctx.fillText(u.text, x, 0);
		clearShadow();

		const glow = style.glow + st.g + (preset.highlight === 'glow' ? st.hl * 0.9 : 0);
		if (glow > 0.01) {
			ctx.shadowColor = preset.highlight === 'glow' && st.hl > 0.05 ? style.accent : colour;
			ctx.shadowBlur = glow * em * 0.55;
			ctx.fillText(u.text, x, 0);
			clearShadow();
		}

		if (preset.highlight === 'fill' && st.fill > 0.001) {
			ctx.beginPath();
			ctx.rect(x - em * 0.05, -em, (u.w + spacing + em * 0.1) * st.fill, em * 2);
			ctx.clip();
			ctx.globalAlpha = Math.min(1, st.o) * this.groupAlpha;
			ctx.fillStyle = style.accent;
			ctx.fillText(u.text, x, 0);
		}
		ctx.restore();
	}

	private drawScroll(t: number): void {
		const comp = this.comp!;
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
		const reach = H * 0.55;

		ctx.textBaseline = 'middle';
		ctx.textAlign = 'left';
		ctx.lineJoin = 'round';
		ctx.filter = this.groupBlur > 0.2 ? `blur(${this.groupBlur.toFixed(1)}px)` : 'none';
		for (const entry of entries) {
			const y = anchorY + (entry.centre - origin);
			const half = entry.layout.height / 2;
			if (y + half < -H * 0.1 || y - half > H * 1.1) continue;
			const line = entry.line;
			// 1 while the line is being sung
			const active = easeInOut(ramp(t, line.start - 0.2, 0.35)) * (1 - easeInOut(ramp(t, line.end, 0.45)));
			const distance = Math.max(0, 1 - (Math.abs(y - anchorY) / reach) ** 1.4);
			const lineAlpha = distance * (style.dim + (1 - style.dim) * active);
			if (lineAlpha <= 0.004) continue;
			const em = entry.layout.fontPx;
			setFont(ctx, entry.layout.font, entry.layout.spacing);
			const scale = 1 + active * 0.05;
			entry.layout.rows.forEach((row, r) => {
				const anchor = style.posX * W;
				const left = style.align === 'left' ? anchor : style.align === 'right' ? anchor - row.width : anchor - row.width / 2;
				const rowY = y - half + (r + 0.5) * entry.layout.rowHeight;
				ctx.save();
				// scale around the anchor so left-aligned lists stay flush
				ctx.translate(anchor, y);
				ctx.scale(scale, scale);
				ctx.translate(-anchor, -y);
				for (const w of row.words) {
					const word = line.words[w.index];
					const sung = t >= word.start ? 1 : 0.62;
					const singing = active > 0 && t >= word.start && t < word.end;
					ctx.globalAlpha = Math.min(1, lineAlpha * (active > 0.02 ? sung + (1 - sung) * (1 - active) : 1)) * this.groupAlpha;
					if (style.shadow > 0) {
						ctx.shadowColor = `rgba(0,0,0,${(0.3 + style.shadow * 0.5).toFixed(2)})`;
						ctx.shadowBlur = style.shadow * em * 0.25;
					}
					if (style.stroke > 0) {
						ctx.strokeStyle = style.strokeColor;
						ctx.lineWidth = style.stroke * em * 0.16;
						ctx.strokeText(w.text, left + w.x, rowY);
					}
					ctx.fillStyle = singing ? style.accent : this.paint(style.color, em, rowY);
					ctx.fillText(w.text, left + w.x, rowY);
					if (style.glow > 0.01 && active > 0.02) {
						ctx.shadowColor = singing ? style.accent : style.color;
						ctx.shadowBlur = style.glow * em * 0.55 * active;
						ctx.fillText(w.text, left + w.x, rowY);
					}
					ctx.shadowColor = 'transparent';
					ctx.shadowBlur = 0;
				}
				ctx.restore();
			});
		}
	}
}
