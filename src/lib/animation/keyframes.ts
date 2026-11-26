import type { ClipMotion, Ease, EaseCurve, Keyframe, KeyframeTrack, KeyProp, MotionProp, StyleSettings } from '../types';

// Keyframes animate draw-time style values over song time. Evaluation is a pure function of `t`,
// so the preview and the exporter agree. Only values the compositor reads while drawing can be
// keyframed; anything that changes text layout (font, size, anchor) cannot, which is why position
// and scale are separate offsets applied to the laid-out lyrics as a group.

export interface KeyPropInfo {
	label: string;
	group: 'transform' | 'colour' | 'effects';
	kind: 'number' | 'colour';
	min: number;
	max: number;
	step: number;
	format: (v: number) => string;
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const num = (min: number, max: number, step: number, format: (v: number) => string) => ({ kind: 'number' as const, min, max, step, format });
const colour = { kind: 'colour' as const, min: 0, max: 0, step: 0, format: String };

export const KEY_PROPS: Record<KeyProp, KeyPropInfo> = {
	textX: { label: 'Position X', group: 'transform', ...num(-0.5, 0.5, 0.005, (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`) },
	textY: { label: 'Position Y', group: 'transform', ...num(-0.5, 0.5, 0.005, (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`) },
	textScale: { label: 'Scale', group: 'transform', ...num(0.2, 3, 0.01, pct) },
	textRotation: { label: 'Rotation', group: 'transform', ...num(-180, 180, 0.5, (v) => `${v.toFixed(1)}°`) },
	textOpacity: { label: 'Opacity', group: 'transform', ...num(0, 1, 0.01, pct) },
	textBlur: { label: 'Blur', group: 'transform', ...num(0, 30, 0.1, (v) => `${v.toFixed(1)} px`) },
	color: { label: 'Text colour', group: 'colour', ...colour },
	accent: { label: 'Highlight colour', group: 'colour', ...colour },
	bgTint: { label: 'Background tint', group: 'colour', ...colour },
	glow: { label: 'Glow', group: 'effects', ...num(0, 1, 0.01, pct) },
	bgDim: { label: 'Background dim', group: 'effects', ...num(0, 1, 0.01, pct) },
	bgBlur: { label: 'Background blur', group: 'effects', ...num(0, 40, 0.5, (v) => `${v.toFixed(1)} px`) },
	bgTintAmount: { label: 'Tint amount', group: 'effects', ...num(0, 1, 0.01, pct) },
	vignette: { label: 'Vignette', group: 'effects', ...num(0, 1, 0.01, pct) },
	grain: { label: 'Grain', group: 'effects', ...num(0, 1, 0.01, pct) },
	bokeh: { label: 'Bokeh', group: 'effects', ...num(0, 1, 0.01, pct) },
	beatPulse: { label: 'Beat pulse', group: 'effects', ...num(0, 1, 0.01, pct) },
	bgX: { label: 'Background pan X', group: 'effects', ...num(-1, 1, 0.01, pct) },
	bgY: { label: 'Background pan Y', group: 'effects', ...num(-1, 1, 0.01, pct) },
	bgZoom: { label: 'Background zoom', group: 'effects', ...num(1, 3, 0.01, pct) },
	bgSaturation: { label: 'Background saturation', group: 'effects', ...num(0, 2, 0.01, pct) },
	bgBrightness: { label: 'Background brightness', group: 'effects', ...num(0.3, 1.7, 0.01, pct) },
	particles: { label: 'Beat sparks', group: 'effects', ...num(0, 1, 0.01, pct) },
	scanlines: { label: 'Scanlines', group: 'effects', ...num(0, 1, 0.01, pct) },
	chroma: { label: 'Colour fringing', group: 'effects', ...num(0, 1, 0.01, pct) },
	vhs: { label: 'Tape wear', group: 'effects', ...num(0, 1, 0.01, pct) },
	crt: { label: 'CRT curve', group: 'effects', ...num(0, 1, 0.01, pct) },
	trails: { label: 'Light trails', group: 'effects', ...num(0, 1, 0.01, pct) }
};

/** The transform properties: they exist for the primary lyrics and for every text clip. */
export const MOTION_PROPS: MotionProp[] = ['textX', 'textY', 'textScale', 'textRotation', 'textOpacity', 'textBlur'];
export const isMotionProp = (prop: string): prop is MotionProp => (MOTION_PROPS as string[]).includes(prop);
export const NO_MOTION: ClipMotion = { textX: 0, textY: 0, textScale: 1, textRotation: 0, textOpacity: 1, textBlur: 0 };

/** A stored clip transform made safe: every value a finite number inside its property's range. */
export function cleanMotion(input: unknown): ClipMotion {
	const out = { ...NO_MOTION };
	if (typeof input !== 'object' || input === null) return out;
	for (const prop of MOTION_PROPS) {
		const v = (input as Record<string, unknown>)[prop];
		if (typeof v === 'number' && Number.isFinite(v)) out[prop] = Math.min(KEY_PROPS[prop].max, Math.max(KEY_PROPS[prop].min, v));
	}
	return out;
}

export const KEY_PROP_IDS = Object.keys(KEY_PROPS) as KeyProp[];
export const EASES: { value: Ease; label: string }[] = [
	{ value: 'linear', label: 'Linear' },
	{ value: 'ease-in', label: 'Ease in' },
	{ value: 'ease-out', label: 'Ease out' },
	{ value: 'ease-in-out', label: 'Ease in-out' },
	{ value: 'hold', label: 'Hold' },
	{ value: 'custom', label: 'Custom curve' }
];

/** The bezier closest to each built-in ease: where the curve editor starts from. */
export const EASE_CURVES: Record<Ease, EaseCurve> = {
	linear: [0.25, 0.25, 0.75, 0.75],
	'ease-in': [0.42, 0, 1, 1],
	'ease-out': [0, 0, 0.58, 1],
	'ease-in-out': [0.42, 0, 0.58, 1],
	hold: [0.25, 0.25, 0.75, 0.75],
	custom: [0.42, 0, 0.58, 1]
};

/** Named starting points for the curve editor. The last two leave the 0..1 range on purpose. */
export const CURVE_PRESETS: { label: string; curve: EaseCurve }[] = [
	{ label: 'Smooth', curve: [0.42, 0, 0.58, 1] },
	{ label: 'Snap', curve: [0.1, 0.9, 0.2, 1] },
	{ label: 'Slow start', curve: [0.7, 0, 0.84, 0] },
	{ label: 'Overshoot', curve: [0.34, 1.56, 0.64, 1] },
	{ label: 'Wind-up', curve: [0.36, -0.5, 0.66, 1] }
];

/** Vertical range a control point may reach: outside 0..1 the value overshoots or pulls back first. */
export const CURVE_Y: [number, number] = [-1, 2];

/** A stored curve made safe: four finite numbers, x within 0..1, y within `CURVE_Y`; otherwise null. */
export function cleanCurve(input: unknown): EaseCurve | null {
	if (!Array.isArray(input) || input.length !== 4 || input.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null;
	const [x1, y1, x2, y2] = input as number[];
	const x = (n: number) => Math.min(1, Math.max(0, n));
	const y = (n: number) => Math.min(CURVE_Y[1], Math.max(CURVE_Y[0], n));
	return [x(x1), y(y1), x(x2), y(y2)];
}

/** y of the cubic bezier (0,0) (x1,y1) (x2,y2) (1,1) at horizontal position `p` (0..1). */
export function bezierValue([x1, y1, x2, y2]: EaseCurve, p: number): number {
	if (p <= 0) return 0;
	if (p >= 1) return 1;
	const at = (a: number, b: number, s: number) => ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
	// x(s) never decreases while x1 and x2 are within 0..1, so bisection always finds the one answer
	let lo = 0;
	let hi = 1;
	let s = p;
	for (let i = 0; i < 24; i++) {
		const x = at(x1, x2, s);
		if (Math.abs(x - p) < 1e-6) break;
		if (x < p) lo = s;
		else hi = s;
		s = (lo + hi) / 2;
	}
	return at(y1, y2, s);
}

/** Two keys closer than this are the same key (about one frame at 60 fps). */
export const KEY_EPSILON = 0.017;

export function easeValue(ease: Ease, p: number, curve?: EaseCurve): number {
	switch (ease) {
		case 'custom':
			return curve ? bezierValue(curve, p) : p;
		case 'hold':
			return 0;
		case 'ease-in':
			return p * p;
		case 'ease-out':
			return 1 - (1 - p) * (1 - p);
		case 'ease-in-out':
			return p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
		default:
			return p;
	}
}

const parsed = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
	let c = parsed.get(hex);
	if (!c) {
		const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
		c = m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
		if (parsed.size > 512) parsed.clear();
		parsed.set(hex, c);
	}
	return c;
}

/** Blend of two #rrggbb colours as #rrggbb; `p` = 0 gives `a`, 1 gives `b`. */
export function mixHex(a: string, b: string, p: number): string {
	if (p <= 0) return a;
	if (p >= 1) return b;
	const x = rgb(a);
	const y = rgb(b);
	let out = '#';
	for (let i = 0; i < 3; i++) out += Math.round(x[i] + (y[i] - x[i]) * p).toString(16).padStart(2, '0');
	return out;
}

/** Value of a track at time `t`. Before the first key and after the last, the nearest key holds. */
export function valueAt(track: KeyframeTrack, t: number): number | string {
	const keys = track.keys;
	if (t <= keys[0].t) return keys[0].value;
	const last = keys[keys.length - 1];
	if (t >= last.t) return last.value;
	let lo = 0;
	let hi = keys.length - 1;
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1;
		if (keys[mid].t <= t) lo = mid;
		else hi = mid;
	}
	const a = keys[lo];
	const b = keys[hi];
	const p = easeValue(a.ease, (t - a.t) / (b.t - a.t), a.curve);
	if (typeof a.value === 'number' && typeof b.value === 'number') {
		const v = a.value + (b.value - a.value) * p;
		// an overshooting curve may leave the span between the two keys, but never the property's own range
		const info = KEY_PROPS[track.prop];
		return p < 0 || p > 1 ? Math.min(info.max, Math.max(info.min, v)) : v;
	}
	// a colour cannot overshoot: an overshooting curve stops at either end
	return mixHex(String(a.value), String(b.value), p);
}

/** The style at time `t`. Returns `style` itself when nothing is keyframed. */
export function applyKeyframes(style: StyleSettings, tracks: KeyframeTrack[], t: number): StyleSettings {
	if (!tracks.length) return style;
	const out = { ...style } as Record<string, unknown>;
	for (const track of tracks) if (track.keys.length) out[track.prop] = valueAt(track, t);
	return out as unknown as StyleSettings;
}

export const findTrack = (tracks: KeyframeTrack[], prop: KeyProp): KeyframeTrack | undefined => tracks.find((k) => k.prop === prop);

export const keyAt = (track: KeyframeTrack | undefined, t: number): Keyframe | undefined => track?.keys.find((k) => Math.abs(k.t - t) <= KEY_EPSILON);

const sorted = (keys: Keyframe[]): Keyframe[] => [...keys].sort((a, b) => a.t - b.t);

/** Sets the value at `t`, replacing a key that is already there. Returns new tracks. */
export function setKey(tracks: KeyframeTrack[], prop: KeyProp, t: number, value: number | string, id: string, ease: Ease = 'ease-in-out'): KeyframeTrack[] {
	const track = findTrack(tracks, prop);
	if (!track) return [...tracks, { prop, keys: [{ id, t, value, ease }] }];
	const existing = keyAt(track, t);
	const keys = existing ? track.keys.map((k) => (k === existing ? { ...k, value } : k)) : sorted([...track.keys, { id, t, value, ease }]);
	return tracks.map((k) => (k === track ? { prop, keys } : k));
}

/** Removes one key; a track with no keys left is dropped. */
export function removeKey(tracks: KeyframeTrack[], prop: KeyProp, id: string): KeyframeTrack[] {
	return tracks.map((k) => (k.prop === prop ? { prop, keys: k.keys.filter((key) => key.id !== id) } : k)).filter((k) => k.keys.length > 0);
}

/** Moves a key in time. It cannot land on another key of the same track. */
export function moveKey(tracks: KeyframeTrack[], prop: KeyProp, id: string, t: number): KeyframeTrack[] {
	return tracks.map((k) => {
		if (k.prop !== prop) return k;
		if (k.keys.some((key) => key.id !== id && Math.abs(key.t - t) <= KEY_EPSILON)) return k;
		return { prop, keys: sorted(k.keys.map((key) => (key.id === id ? { ...key, t } : key))) };
	});
}

export function patchKey(tracks: KeyframeTrack[], prop: KeyProp, id: string, patch: Partial<Pick<Keyframe, 'ease' | 'value' | 'curve'>>): KeyframeTrack[] {
	return tracks.map((k) => (k.prop === prop ? { prop, keys: k.keys.map((key) => (key.id === id ? { ...key, ...patch } : key)) } : k));
}

/** Time of the nearest key strictly before (`dir` -1) or after (+1) `t`, or null. */
export function neighbourKey(track: KeyframeTrack | undefined, t: number, dir: -1 | 1): number | null {
	if (!track) return null;
	const times = track.keys.map((k) => k.t);
	const found = dir < 0 ? times.filter((x) => x < t - KEY_EPSILON).pop() : times.find((x) => x > t + KEY_EPSILON);
	return found ?? null;
}

/** Every key moved by `dt` seconds (never before 0); with `newId`, the keys get new ids (a copy). */
export function shiftTracks(tracks: KeyframeTrack[], dt: number, newId?: () => string): KeyframeTrack[] {
	return tracks.map((k) => ({ prop: k.prop, keys: k.keys.map((key) => ({ ...key, id: newId ? newId() : key.id, t: Math.max(0, Math.round((key.t + dt) * 100) / 100) })) }));
}

/** Drops malformed keys and tracks from stored data. */
export function cleanTracks(input: unknown): KeyframeTrack[] {
	if (!Array.isArray(input)) return [];
	const out: KeyframeTrack[] = [];
	for (const raw of input as Partial<KeyframeTrack>[]) {
		const info = raw && KEY_PROPS[raw.prop as KeyProp];
		if (!info || !Array.isArray(raw.keys) || out.some((k) => k.prop === raw.prop)) continue;
		const keys = raw.keys.filter(
			(k) => k && typeof k.id === 'string' && Number.isFinite(k.t) && (info.kind === 'number' ? typeof k.value === 'number' && Number.isFinite(k.value) : typeof k.value === 'string' && /^#[0-9a-f]{6}$/i.test(k.value))
		);
		if (!keys.length) continue;
		out.push({
			prop: raw.prop as KeyProp,
			keys: sorted(
				keys.map((k) => {
					const curve = k.ease === 'custom' ? cleanCurve(k.curve) : null;
					const ease: Ease = k.ease === 'custom' ? (curve ? 'custom' : 'linear') : EASES.some((e) => e.value === k.ease) ? k.ease : 'linear';
					const key: Keyframe = { id: k.id, t: k.t, value: k.value, ease };
					if (curve) key.curve = curve;
					return key;
				})
			)
		});
	}
	return out;
}
