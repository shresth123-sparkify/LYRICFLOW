import { PRESETS } from '../engine/presets';
import { FONTS } from '../engine/fonts';
import type { DirectorPlan, DirectorRequest, DirectorSection, SectionLabel, StyleSettings } from '../types';

/**
 * Validates anything that is about to become a Director plan: from the local planner, or later
 * from an AI provider. Only whitelisted style keys with bounded values get through. The AI never
 * touches rendering code; it can only produce data that passes these checks.
 */

const MOODS = ['cinematic', 'melancholic', 'dreamy', 'romantic', 'dark', 'energetic', 'aggressive', 'nostalgic', 'minimal', 'experimental'];
const COLOURS = ['natural', 'warm', 'cool', 'mono', 'vivid'];
const LABELS: SectionLabel[] = ['intro', 'verse', 'pre-chorus', 'chorus', 'bridge', 'instrumental', 'outro'];
const HEX = /^#[0-9a-f]{6}$/i;

const NUMBER_RANGES: Partial<Record<keyof StyleSettings, [number, number]>> = {
	fontWeight: [100, 900],
	fontSize: [2.5, 24],
	letterSpacing: [-0.06, 0.5],
	lineHeight: [0.8, 2.5],
	posX: [0, 1],
	posY: [0, 1],
	maxWidth: [0.2, 1],
	dim: [0, 1],
	stroke: [0, 0.2],
	shadow: [0, 1],
	glow: [0, 1],
	speed: [0.5, 2],
	bgDim: [0, 1],
	bgBlur: [0, 40],
	gradient: [0, 1],
	bgX: [-1, 1],
	bgY: [-1, 1],
	bgZoom: [1, 3],
	bgSaturation: [0, 2],
	bgContrast: [0.5, 1.5],
	bgBrightness: [0.3, 1.7],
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
	reactSensitivity: [0.2, 3],
	bassScale: [0, 1],
	volumeGlow: [0, 1],
	energyZoom: [0, 1],
	highsBokeh: [0, 1],
	grain: [0, 1],
	bokeh: [0, 1]
};
const BOOLEANS: (keyof StyleSettings)[] = ['uppercase', 'spectrum', 'progressBar', 'titleCard'];
const COLOUR_KEYS: (keyof StyleSettings)[] = ['color', 'accent', 'strokeColor', 'bgTint', 'gradientColor'];
const ENUMS: Partial<Record<keyof StyleSettings, string[]>> = {
	align: ['left', 'center', 'right'],
	bgFit: ['cover', 'contain'],
	bgMotion: ['none', 'zoom-in', 'zoom-out', 'drift']
};

function fail(path: string, why: string): never {
	throw new Error(`Invalid Director plan: ${path} ${why}`);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function checkRequest(v: unknown): DirectorRequest {
	if (!isObj(v)) fail('request', 'must be an object');
	const r = v as Record<string, unknown>;
	if (!MOODS.includes(r.mood as string)) fail('request.mood', 'is not a known mood');
	if (!COLOURS.includes(r.colour as string)) fail('request.colour', 'is not a known colour direction');
	for (const k of ['animation', 'complexity', 'typography', 'transition'] as const) {
		const n = r[k];
		if (typeof n !== 'number' || !(n >= 0 && n <= 1)) fail(`request.${k}`, 'must be a number from 0 to 1');
	}
	return r as unknown as DirectorRequest;
}

function checkStyle(v: unknown): Partial<StyleSettings> {
	if (!isObj(v)) fail('style', 'must be an object');
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(v)) {
		const k = key as keyof StyleSettings;
		if (k === 'presetId') {
			if (!PRESETS.some((p) => p.id === value)) fail('style.presetId', 'is not a known preset');
			out[key] = value;
		} else if (k === 'fontFamily') {
			if (!FONTS.some((f) => f.family === value)) fail('style.fontFamily', 'is not a bundled font');
			out[key] = value;
		} else if (NUMBER_RANGES[k]) {
			const [lo, hi] = NUMBER_RANGES[k]!;
			if (typeof value !== 'number' || !Number.isFinite(value)) fail(`style.${key}`, 'must be a number');
			out[key] = Math.min(hi, Math.max(lo, value));
		} else if (BOOLEANS.includes(k)) {
			if (typeof value !== 'boolean') fail(`style.${key}`, 'must be true or false');
			out[key] = value;
		} else if (COLOUR_KEYS.includes(k)) {
			if (typeof value !== 'string' || !HEX.test(value)) fail(`style.${key}`, 'must be a #rrggbb colour');
			out[key] = value;
		} else if (ENUMS[k]) {
			if (!ENUMS[k]!.includes(value as string)) fail(`style.${key}`, 'is not an allowed value');
			out[key] = value;
		} else {
			fail(`style.${key}`, 'is not a style setting');
		}
	}
	return out as Partial<StyleSettings>;
}

function checkSections(v: unknown, duration: number): DirectorSection[] {
	if (!Array.isArray(v)) fail('sections', 'must be a list');
	let last = 0;
	return v.map((raw, i) => {
		if (!isObj(raw)) fail(`sections[${i}]`, 'must be an object');
		const s = raw as Record<string, unknown>;
		const { start, end, label, energy, lineCount } = s;
		if (typeof start !== 'number' || typeof end !== 'number' || !(start >= 0) || !(end > start)) fail(`sections[${i}]`, 'needs 0 <= start < end');
		if (start < last - 1e-6) fail(`sections[${i}]`, 'overlaps the previous section');
		if (duration > 0 && end > duration + 0.05) fail(`sections[${i}]`, 'ends after the song');
		if (!LABELS.includes(label as SectionLabel)) fail(`sections[${i}].label`, 'is not a known label');
		if (typeof energy !== 'number' || energy < 0 || energy > 1) fail(`sections[${i}].energy`, 'must be 0..1');
		if (typeof lineCount !== 'number' || lineCount < 0 || !Number.isInteger(lineCount)) fail(`sections[${i}].lineCount`, 'must be a whole number');
		last = end;
		return { start, end, label: label as SectionLabel, energy, lineCount } as DirectorSection;
	});
}

function checkLinePresets(v: unknown): Record<string, string> {
	if (v === undefined || v === null) return {};
	if (!isObj(v)) fail('linePresets', 'must be an object');
	const out: Record<string, string> = {};
	for (const [id, preset] of Object.entries(v as Record<string, unknown>)) {
		const found = PRESETS.find((p) => p.id === preset);
		if (!found) fail(`linePresets.${id}`, 'is not a known preset');
		if (found!.layout === 'scroll') fail(`linePresets.${id}`, 'cannot be a scrolling preset');
		out[id] = found!.id;
	}
	return out;
}

function checkPlacement(v: unknown): DirectorPlan['placement'] {
	if (v === undefined || v === null) return null;
	if (!isObj(v)) fail('placement', 'must be an object');
	const { posY, reason } = v as Record<string, unknown>;
	if (typeof posY !== 'number' || posY < 0 || posY > 1) fail('placement.posY', 'must be 0..1');
	if (typeof reason !== 'string') fail('placement.reason', 'must be text');
	return { posY: posY as number, reason: (reason as string).slice(0, 200) };
}

/** Returns a checked copy of `input`, or throws with a message naming the first bad field. */
export function validatePlan(input: unknown, duration: number): DirectorPlan {
	if (!isObj(input)) fail('plan', 'must be an object');
	const p = input as Record<string, unknown>;
	if (p.source !== 'local-heuristic' && p.source !== 'ai') fail('source', 'must say who made the plan');
	if (typeof p.createdAt !== 'number') fail('createdAt', 'must be a timestamp');
	const style = checkStyle(p.style);
	if (!style.presetId) fail('style.presetId', 'is required');
	if (!Array.isArray(p.notes) || p.notes.some((n) => typeof n !== 'string')) fail('notes', 'must be a list of strings');
	return {
		source: p.source,
		createdAt: p.createdAt,
		request: checkRequest(p.request),
		style,
		sections: checkSections(p.sections, duration),
		linePresets: checkLinePresets(p.linePresets),
		placement: checkPlacement(p.placement),
		notes: (p.notes as string[]).slice(0, 12)
	};
}
