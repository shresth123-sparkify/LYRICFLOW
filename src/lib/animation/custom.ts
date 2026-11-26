import { findPreset, PRESETS, type AnimationPreset, type Motion } from '../engine/presets';

// User-made animation presets. They are the same data as the built-in ones (`AnimationPreset`),
// stored in the project, so everything that can use a preset can use a custom one. Stored data
// is cleaned on load: unknown fields are dropped and numbers are clamped.

export const CUSTOM_PREFIX = 'custom-';

export const EASE_OPTIONS: { value: string; label: string }[] = [
	{ value: 'none', label: 'Linear' },
	{ value: 'power1.out', label: 'Soft out' },
	{ value: 'power2.out', label: 'Smooth out' },
	{ value: 'power3.out', label: 'Strong out' },
	{ value: 'expo.out', label: 'Snap out' },
	{ value: 'power2.in', label: 'Smooth in' },
	{ value: 'power2.inOut', label: 'Smooth in-out' },
	{ value: 'sine.inOut', label: 'Gentle in-out' },
	{ value: 'back.out(1.7)', label: 'Overshoot' },
	{ value: 'back.out(2.2)', label: 'Big overshoot' },
	{ value: 'elastic.out(1, 0.5)', label: 'Elastic' },
	{ value: 'bounce.out', label: 'Bounce' },
	{ value: 'steps(4)', label: 'Stepped' }
];

/** Motion values a builder control can set, with their slider ranges. Offsets are in em. */
export const MOTION_FIELDS = [
	{ key: 'o', label: 'Opacity', min: 0, max: 1, step: 0.01, neutral: 1, format: (v: number) => `${Math.round(v * 100)}%` },
	{ key: 'x', label: 'Move X', min: -3, max: 3, step: 0.05, neutral: 0, format: (v: number) => `${v.toFixed(2)} em` },
	{ key: 'y', label: 'Move Y', min: -3, max: 3, step: 0.05, neutral: 0, format: (v: number) => `${v.toFixed(2)} em` },
	{ key: 's', label: 'Scale', min: 0, max: 3, step: 0.01, neutral: 1, format: (v: number) => `${Math.round(v * 100)}%` },
	{ key: 'r', label: 'Rotation', min: -180, max: 180, step: 1, neutral: 0, format: (v: number) => `${Math.round(v)}°` },
	{ key: 'b', label: 'Blur', min: 0, max: 0.6, step: 0.01, neutral: 0, format: (v: number) => `${v.toFixed(2)} em` },
	{ key: 'g', label: 'Glow', min: 0, max: 1.5, step: 0.01, neutral: 0, format: (v: number) => `${Math.round(v * 100)}%` },
	{ key: 'sp', label: 'Spread', min: 0, max: 1, step: 0.01, neutral: 0, format: (v: number) => `${Math.round(v * 100)}%` }
] as const;

export type MotionKey = (typeof MOTION_FIELDS)[number]['key'];

const clampTo = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const ease = (v: unknown, fallback: string): string => (EASE_OPTIONS.some((e) => e.value === v) ? (v as string) : fallback);

function cleanMotion(input: unknown, fallback: Motion, maxDuration: number): Motion {
	const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
	const out: Motion = { duration: clampTo(raw.duration, 0.02, maxDuration, fallback.duration), ease: ease(raw.ease, 'power2.out') };
	for (const f of MOTION_FIELDS) {
		const v = raw[f.key];
		if (typeof v === 'number' && Number.isFinite(v) && v !== f.neutral) out[f.key] = Math.min(f.max, Math.max(f.min, v));
	}
	const stagger = clampTo(raw.stagger, 0, 0.5, 0);
	if (stagger > 0) out.stagger = stagger;
	const delay = clampTo(raw.delay, 0, 2, 0);
	if (delay > 0) out.delay = delay;
	return out;
}

/** A safe copy of a stored custom preset, or null when it cannot be one. */
export function cleanPreset(input: unknown): AnimationPreset | null {
	if (typeof input !== 'object' || input === null) return null;
	const raw = input as Record<string, unknown>;
	if (typeof raw.id !== 'string' || !raw.id.startsWith(CUSTOM_PREFIX) || raw.id.length > 60) return null;
	const base = findPreset('fade');
	const preset: AnimationPreset = {
		id: raw.id,
		name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 40) : 'Custom',
		description: 'Custom animation',
		layout: pick(raw.layout, ['block', 'single'] as const, 'block'),
		unit: pick(raw.unit, ['word', 'char'] as const, 'word'),
		timing: pick(raw.timing, ['line', 'sync'] as const, 'line'),
		enter: cleanMotion(raw.enter, base.enter, 3),
		exit: cleanMotion(raw.exit, base.exit, 3),
		highlight: pick(raw.highlight, ['none', 'color', 'fill', 'pop', 'glow'] as const, 'color'),
		style: {}
	};
	if (raw.main && typeof raw.main === 'object') {
		const main = cleanMotion(raw.main, { duration: 1, ease: 'none' }, 3);
		// the main motion runs for as long as the text is on screen, so only its values matter
		const values = Object.fromEntries(MOTION_FIELDS.filter((f) => f.key !== 'o' && main[f.key] !== undefined).map((f) => [f.key, main[f.key]]));
		if (Object.keys(values).length) preset.main = { ...values, duration: 1, ease: ease((raw.main as Record<string, unknown>).ease, 'none') };
	}
	if (raw.mask === true) preset.mask = true;
	if (raw.caret === true) preset.caret = true;
	if (raw.glitch === true) preset.glitch = true;
	if (raw.outline === true) preset.outline = true;
	// one word at a time only makes sense word by word
	if (preset.layout === 'single') preset.unit = 'word';
	return preset;
}

export function cleanPresets(input: unknown): AnimationPreset[] {
	if (!Array.isArray(input)) return [];
	const out: AnimationPreset[] = [];
	for (const raw of input.slice(0, 64)) {
		const preset = cleanPreset(raw);
		if (preset && !out.some((p) => p.id === preset.id)) out.push(preset);
	}
	return out;
}

/** A new custom preset that starts as a copy of `from` (built-in or custom). Scrolling presets become block ones. */
export function customFrom(from: AnimationPreset, id: string, name: string): AnimationPreset {
	const copy = cleanPreset({ ...structuredClone(from), id: CUSTOM_PREFIX + id, name, layout: from.layout === 'scroll' ? 'block' : from.layout });
	return copy!;
}

/** Looks a preset up among the project's custom ones first, then the built-in ones. */
export function resolvePreset(id: string | null | undefined, custom: AnimationPreset[] | undefined): AnimationPreset | null {
	if (!id) return null;
	return custom?.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === id) ?? null;
}
