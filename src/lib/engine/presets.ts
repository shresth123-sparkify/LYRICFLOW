import type { OutputSettings, StyleSettings } from '../types';

// Animation presets are data: the scene builder (scene.ts) turns one of these plus a timed lyric
// line into a GSAP timeline. Offsets are in em (multiples of the font size) so a preset looks the
// same at every resolution; durations are seconds at speed 1.

/** Animatable state of one unit (a word or a character). */
export interface UnitState {
	/** opacity */
	o: number;
	/** offset in em */
	x: number;
	y: number;
	/** scale */
	s: number;
	/** rotation in degrees */
	r: number;
	/** blur radius in em */
	b: number;
	/** spread: 1 = pushed away from the row centre by the preset's spread factor */
	sp: number;
	/** highlight amount while the word is being sung */
	hl: number;
	/** 0 before the word is sung, 1 after */
	sung: number;
	/** karaoke fill progress */
	fill: number;
	/** glitch (RGB split) amount in em */
	gx: number;
	/** extra glow, added to the style's glow */
	g: number;
}

export type Motion = Partial<Pick<UnitState, 'o' | 'x' | 'y' | 's' | 'r' | 'b' | 'sp' | 'g'>> & {
	duration: number;
	ease: string;
	/** Delay between consecutive units, for presets that bring a whole line in at once. */
	stagger?: number;
	/** Seconds the entrance waits after the line starts (line timing only). */
	delay?: number;
};

export interface AnimationPreset {
	id: string;
	name: string;
	description: string;
	/** block = the wrapped line; single = one big word at a time; scroll = running list of lines. */
	layout: 'block' | 'single' | 'scroll';
	unit: 'word' | 'char';
	/** line = units enter together when the line starts; sync = each unit enters as it is sung. */
	timing: 'line' | 'sync';
	enter: Motion;
	exit: Motion;
	/** Values the text drifts towards while it is on screen, between entrance and exit. */
	main?: Motion;
	/** How the word being sung is marked. */
	highlight: 'none' | 'color' | 'fill' | 'pop' | 'glow';
	/** Words slide in from behind an invisible edge instead of fading. */
	mask?: boolean;
	caret?: boolean;
	glitch?: boolean;
	/** Letters are drawn as glowing outlines that trace themselves in; the sung word fills with colour. */
	outline?: boolean;
	/** Style values applied when the preset is chosen. */
	style: Partial<StyleSettings>;
}

export const DEFAULT_STYLE: StyleSettings = {
	presetId: 'fade',
	fontFamily: 'Inter Variable',
	fontWeight: 700,
	fontSize: 7,
	letterSpacing: -0.01,
	lineHeight: 1.18,
	uppercase: false,
	align: 'center',
	posX: 0.5,
	posY: 0.5,
	maxWidth: 0.8,
	color: '#ffffff',
	accent: '#7c9cff',
	dim: 0.45,
	stroke: 0,
	strokeColor: '#000000',
	shadow: 0.5,
	glow: 0,
	gradient: 0,
	gradientColor: '#7c9cff',
	speed: 1,
	textX: 0,
	textY: 0,
	textScale: 1,
	textRotation: 0,
	textOpacity: 1,
	textBlur: 0,
	bgFit: 'cover',
	bgDim: 0.45,
	bgBlur: 0,
	bgMotion: 'zoom-in',
	bgTint: '#4d7cff',
	bgTintAmount: 0,
	vignette: 0.5,
	bgX: 0,
	bgY: 0,
	bgZoom: 1,
	bgSaturation: 1,
	bgContrast: 1,
	bgBrightness: 1,
	bgHue: 0,
	bgStart: 0,
	bgSpeed: 1,
	bgEnd: 0,
	beatPulse: 0.3,
	reactSensitivity: 1,
	bassScale: 0,
	volumeGlow: 0,
	energyZoom: 0,
	highsBokeh: 0,
	grain: 0,
	bokeh: 0,
	particles: 0,
	scanlines: 0,
	chroma: 0,
	vhs: 0,
	crt: 0,
	trails: 0,
	spectrum: false,
	progressBar: false,
	titleCard: true
};

export const DEFAULT_OUTPUT: OutputSettings = { aspect: '16:9', resolution: 1080, fps: 30, format: 'mp4', quality: 'high' };

/** Typography shared by presets that do not need a specific look, so switching back resets it. */
const BASE: Partial<StyleSettings> = {
	fontFamily: 'Inter Variable',
	fontWeight: 700,
	fontSize: 7,
	letterSpacing: -0.01,
	uppercase: false,
	align: 'center',
	posX: 0.5,
	posY: 0.5,
	maxWidth: 0.8,
	glow: 0,
	shadow: 0.5,
	dim: 0.45,
	stroke: 0,
	gradient: 0,
	// looks that belong to one preset are switched off again by the others
	scanlines: 0,
	chroma: 0,
	vhs: 0,
	crt: 0,
	trails: 0,
	particles: 0
};

export const PRESETS: AnimationPreset[] = [
	{
		id: 'fade',
		name: 'Clean Fade',
		description: 'Lines rise in softly; the sung word lights up.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { o: 0, y: 0.35, duration: 0.5, ease: 'power2.out' },
		exit: { o: 0, y: -0.25, duration: 0.35, ease: 'power2.in' },
		highlight: 'color',
		style: { ...BASE }
	},
	{
		id: 'karaoke',
		name: 'Karaoke Fill',
		description: 'Colour sweeps through each word in time with the vocal.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { o: 0, duration: 0.3, ease: 'power1.out' },
		exit: { o: 0, duration: 0.25, ease: 'power1.in' },
		highlight: 'fill',
		style: { ...BASE, fontWeight: 800, dim: 0.6, posY: 0.78, fontSize: 6 }
	},
	{
		id: 'scroll',
		name: 'Scroll',
		description: 'A running list: past lines drift up, the current one stands out.',
		layout: 'scroll',
		unit: 'word',
		timing: 'line',
		enter: { duration: 0.6, ease: 'power3.inOut' },
		exit: { duration: 0.4, ease: 'power2.out' },
		highlight: 'color',
		style: { ...BASE, align: 'left', posX: 0.1, maxWidth: 0.7, fontSize: 6, dim: 0.35 }
	},
	{
		id: 'pop',
		name: 'Word Pop',
		description: 'Each word springs in exactly as it is sung.',
		layout: 'block',
		unit: 'word',
		timing: 'sync',
		enter: { o: 0, s: 0.4, duration: 0.35, ease: 'back.out(2.2)' },
		exit: { o: 0, s: 0.92, duration: 0.25, ease: 'power2.in' },
		highlight: 'color',
		style: { ...BASE, fontFamily: 'Space Grotesk Variable', fontSize: 8 }
	},
	{
		id: 'kinetic',
		name: 'Kinetic',
		description: 'One huge word at a time, slammed to the beat.',
		layout: 'single',
		unit: 'word',
		timing: 'sync',
		enter: { o: 0, s: 1.7, duration: 0.2, ease: 'expo.out' },
		exit: { o: 0, s: 0.86, duration: 0.1, ease: 'power2.in' },
		highlight: 'none',
		style: { ...BASE, fontFamily: 'Anton', fontWeight: 400, fontSize: 16, uppercase: true, letterSpacing: 0.01, maxWidth: 0.86 }
	},
	{
		id: 'rise',
		name: 'Mask Rise',
		description: 'Words slide up from behind a hidden edge, one after another.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { y: 1.15, duration: 0.65, ease: 'power4.out', stagger: 0.06 },
		exit: { y: -1.15, duration: 0.4, ease: 'power3.in', stagger: 0.025 },
		highlight: 'color',
		mask: true,
		style: { ...BASE, fontFamily: 'Space Grotesk Variable', fontWeight: 600, shadow: 0, dim: 0.5 }
	},
	{
		id: 'typewriter',
		name: 'Typewriter',
		description: 'Characters are typed in step with the words, with a blinking caret.',
		layout: 'block',
		unit: 'char',
		timing: 'sync',
		enter: { o: 0, duration: 0.02, ease: 'none' },
		exit: { o: 0, duration: 0.2, ease: 'power1.in' },
		highlight: 'none',
		caret: true,
		style: { ...BASE, fontFamily: 'JetBrains Mono Variable', fontWeight: 500, fontSize: 5.2, letterSpacing: 0 }
	},
	{
		id: 'blur',
		name: 'Dream Blur',
		description: 'Letters drift into focus; the sung word glows.',
		layout: 'block',
		unit: 'char',
		timing: 'line',
		enter: { o: 0, b: 0.45, s: 1.15, duration: 0.7, ease: 'power2.out', stagger: 0.022 },
		exit: { o: 0, b: 0.4, duration: 0.5, ease: 'power2.in', stagger: 0.008 },
		highlight: 'glow',
		style: { ...BASE, fontFamily: 'Playfair Display Variable', fontWeight: 500, glow: 0.25, dim: 0.7 }
	},
	{
		id: 'bounce',
		name: 'Bounce',
		description: 'Words drop in and bounce as they are sung.',
		layout: 'block',
		unit: 'word',
		timing: 'sync',
		enter: { o: 0, y: -1.1, duration: 0.6, ease: 'bounce.out' },
		exit: { o: 0, y: 0.5, duration: 0.3, ease: 'power2.in', stagger: 0.02 },
		highlight: 'pop',
		style: { ...BASE, fontFamily: 'Space Grotesk Variable', fontSize: 8 }
	},
	{
		id: 'glitch',
		name: 'Glitch',
		description: 'Hard cuts with an RGB split on every word.',
		layout: 'block',
		unit: 'word',
		timing: 'sync',
		enter: { o: 0, x: -0.25, duration: 0.18, ease: 'steps(4)' },
		exit: { o: 0, x: 0.2, duration: 0.12, ease: 'steps(3)' },
		highlight: 'none',
		glitch: true,
		style: { ...BASE, fontFamily: 'JetBrains Mono Variable', fontWeight: 800, uppercase: true, fontSize: 6, shadow: 0 }
	},
	{
		id: 'neon',
		name: 'Neon Pulse',
		description: 'A soft neon sign: the sung word flares.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { o: 0, s: 0.94, duration: 0.5, ease: 'sine.out', stagger: 0.03 },
		exit: { o: 0, s: 1.04, duration: 0.4, ease: 'sine.in' },
		highlight: 'glow',
		style: { ...BASE, fontFamily: 'Caveat Variable', fontWeight: 700, fontSize: 10, glow: 0.7, shadow: 0, dim: 0.55 }
	},
	{
		id: 'cinematic',
		name: 'Cinematic',
		description: 'Wide capitals track in slowly along the lower third.',
		layout: 'block',
		unit: 'char',
		timing: 'line',
		enter: { o: 0, sp: 0.35, b: 0.12, duration: 1.1, ease: 'power3.out', stagger: 0.012 },
		exit: { o: 0, sp: 0.12, duration: 0.7, ease: 'power2.in' },
		highlight: 'none',
		style: { ...BASE, fontWeight: 400, fontSize: 4.2, uppercase: true, letterSpacing: 0.28, posY: 0.8, maxWidth: 0.86 }
	},
	{
		id: 'outline',
		name: 'Neon Outline',
		description: 'Glowing outlines trace themselves in; each word fills with light as it is sung.',
		layout: 'block',
		unit: 'char',
		timing: 'line',
		enter: { o: 0, duration: 0.9, ease: 'power2.out', stagger: 0.03 },
		exit: { o: 0, duration: 0.45, ease: 'power2.in', stagger: 0.008 },
		highlight: 'glow',
		outline: true,
		style: { ...BASE, fontFamily: 'Space Grotesk Variable', fontWeight: 700, fontSize: 9, letterSpacing: 0.04, uppercase: true, shadow: 0, glow: 0.45, dim: 0.7 }
	},
	{
		id: 'editorial',
		name: 'Editorial',
		description: 'Magazine type: huge serif words rise from behind an edge, set flush left.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { y: 1.1, r: 4, duration: 0.8, ease: 'power4.out', stagger: 0.07 },
		exit: { y: -1.1, duration: 0.45, ease: 'power3.in', stagger: 0.02 },
		main: { x: 0.12, duration: 1, ease: 'none' },
		highlight: 'color',
		mask: true,
		style: { ...BASE, fontFamily: 'DM Serif Display', fontWeight: 400, fontSize: 11.5, letterSpacing: -0.025, lineHeight: 1.02, align: 'left', posX: 0.07, posY: 0.56, maxWidth: 0.86, shadow: 0.25, dim: 0.5 }
	},
	{
		id: 'vhs',
		name: 'VHS Tape',
		description: 'A worn tape: scanlines, colour fringing and tracking tears on stepped type.',
		layout: 'block',
		unit: 'word',
		timing: 'line',
		enter: { o: 0, x: -0.18, duration: 0.24, ease: 'steps(4)', stagger: 0.03 },
		exit: { o: 0, x: 0.14, duration: 0.18, ease: 'steps(3)' },
		highlight: 'color',
		glitch: true,
		style: { ...BASE, fontFamily: 'JetBrains Mono Variable', fontWeight: 700, fontSize: 5.6, letterSpacing: 0.02, uppercase: true, shadow: 0.2, glow: 0.18, dim: 0.55, scanlines: 0.55, chroma: 0.5, vhs: 0.5 }
	},
	{
		id: 'ember',
		name: 'Embers',
		description: 'Glowing gradient words that throw sparks on every beat.',
		layout: 'block',
		unit: 'word',
		timing: 'sync',
		enter: { o: 0, y: 0.3, s: 0.9, b: 0.1, g: 0.8, duration: 0.45, ease: 'power3.out' },
		exit: { o: 0, y: -0.2, b: 0.12, duration: 0.4, ease: 'power2.in', stagger: 0.015 },
		main: { y: -0.06, duration: 1, ease: 'none' },
		highlight: 'glow',
		style: { ...BASE, fontFamily: 'Bebas Neue', fontWeight: 400, fontSize: 10, letterSpacing: 0.03, uppercase: true, shadow: 0.3, glow: 0.35, dim: 0.6, gradient: 0.85, particles: 0.6 }
	}
];

/**
 * The moment of a video background shown at song time `t`: trimmed start, playback speed, looping.
 * Shared by the preview and the exporter so they pick the same frame.
 */
export function videoTime(t: number, style: VideoTrim, length: number): number {
	if (!(length > 0)) return 0;
	const { start, span } = videoSpan(style, length);
	if (span <= 0.05) return start;
	return start + ((Math.max(0, t) * Math.max(0.1, style.bgSpeed || 1)) % span);
}

export type VideoTrim = Pick<StyleSettings, 'bgStart' | 'bgSpeed'> & { bgEnd?: number };

/** The part of a video background that plays: from the start point to the end point (or the clip's end). */
export function videoSpan(style: VideoTrim, length: number): { start: number; end: number; span: number } {
	const start = Math.max(0, Math.min(length - 0.1, style.bgStart || 0));
	// an end point at or before the start point (or unset) means "play to the end"
	const end = style.bgEnd && style.bgEnd > start + 0.2 ? Math.min(length, style.bgEnd) : length;
	return { start, end, span: end - start };
}

export const findPreset = (id: string): AnimationPreset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** Frame size in pixels (both even, as video encoders require). */
export function outputSize(o: Pick<OutputSettings, 'aspect' | 'resolution' | 'customWidth' | 'customHeight'>): { width: number; height: number } {
	const even = (n: number) => Math.round(n / 2) * 2;
	const r = o.resolution;
	if (o.aspect === 'custom') {
		const side = (v: unknown, fallback: number) => Math.max(240, Math.min(2160, even(typeof v === 'number' && Number.isFinite(v) ? v : fallback)));
		return { width: side(o.customWidth, 1920), height: side(o.customHeight, 1080) };
	}
	switch (o.aspect) {
		case '9:16':
			return { width: r, height: even((r * 16) / 9) };
		case '1:1':
			return { width: r, height: r };
		case '4:5':
			return { width: r, height: even((r * 5) / 4) };
		default:
			return { width: even((r * 16) / 9), height: r };
	}
}
