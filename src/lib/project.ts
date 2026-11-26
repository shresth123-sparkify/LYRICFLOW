import { DEFAULT_OUTPUT, DEFAULT_STYLE } from './engine/presets';
import { cleanPresets } from './animation/custom';
import { cleanMotion, cleanTracks, isMotionProp } from './animation/keyframes';
import type { FontAsset, Project, StyleSettings, TextClip, TimedLine, TrackId, TrackState, WordTiming } from './types';
import { uid } from './utils/format';

const TRACK_IDS: TrackId[] = ['V1', 'V2', 'T1', 'T2', 'T3'];

export const defaultTracks = (): Record<TrackId, TrackState> =>
	Object.fromEntries(TRACK_IDS.map((id) => [id, { hidden: false, locked: false }])) as Record<TrackId, TrackState>;

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function cleanClips(input: unknown): TextClip[] {
	if (!Array.isArray(input)) return [];
	return (input as Partial<TextClip>[])
		.filter((c) => c && typeof c.id === 'string' && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end! > c.start!)
		.map((c) => ({
			id: c.id!,
			track: c.track === 'T3' ? 'T3' : 'T2',
			text: typeof c.text === 'string' ? c.text : '',
			start: c.start!,
			end: c.end!,
			posX: num(c.posX, 0.5),
			posY: num(c.posY, 0.2),
			fontSize: num(c.fontSize, 4),
			color: typeof c.color === 'string' ? c.color : '#ffffff',
			presetId: typeof c.presetId === 'string' ? c.presetId : null,
			fontFamily: typeof c.fontFamily === 'string' && c.fontFamily ? c.fontFamily : null,
			motion: cleanMotion(c.motion),
			keyframes: cleanTracks(c.keyframes).filter((k) => isMotionProp(k.prop)),
			react: c.react === true
		}));
}

function cleanFonts(input: unknown): FontAsset[] {
	if (!Array.isArray(input)) return [];
	return (input as Partial<FontAsset>[])
		.filter((f) => f && typeof f.id === 'string' && typeof f.family === 'string' && f.family.startsWith('LF '))
		.slice(0, 24)
		.map((f) => ({ id: f.id!, family: f.family!, name: typeof f.name === 'string' ? f.name : f.family! }));
}

/** File format of an exported project: the editable data without any media. */
export const PROJECT_FILE = { app: 'lyricflow', version: 1 } as const;

/** Project data for a `.lyricflow.json` file. Media is not included; it is imported again after loading. */
export function serialiseProject(p: Project): string {
	const { thumb: _thumb, ...data } = p;
	return JSON.stringify({ ...PROJECT_FILE, project: data }, null, '\t');
}

/**
 * Reads a `.lyricflow.json` file into a new project (fresh id, no media attached). Throws with a
 * readable message when the file is something else. Values pass through `normaliseProject`.
 */
export function parseProjectFile(text: string): Project {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		throw new Error('This file is not valid JSON.');
	}
	const file = raw as { app?: unknown; version?: unknown; project?: Partial<Project> };
	if (!file || file.app !== PROJECT_FILE.app || typeof file.project !== 'object' || file.project === null) throw new Error('This is not a LYRICFLOW project file.');
	if (typeof file.version !== 'number' || file.version > PROJECT_FILE.version) throw new Error('This project file was made by a newer version of LYRICFLOW.');
	const src = file.project;
	const now = Date.now();
	const lines = Array.isArray(src.lines) ? src.lines.filter((l) => l && typeof l.text === 'string').slice(0, 5000) : [];
	const fontLost = typeof src.style?.fontFamily === 'string' && src.style.fontFamily.startsWith('LF ');
	const project = normaliseProject({
		...(src as Project),
		id: uid(),
		name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 120) : 'Imported project',
		title: typeof src.title === 'string' ? src.title : '',
		artist: typeof src.artist === 'string' ? src.artist : '',
		createdAt: now,
		updatedAt: now,
		// media does not travel with the file
		audio: null,
		background: null,
		fonts: [],
		duration: typeof src.duration === 'number' && Number.isFinite(src.duration) && src.duration > 0 ? src.duration : 0,
		lines,
		director: null
	});
	if (fontLost) project.style.fontFamily = DEFAULT_STYLE.fontFamily;
	for (const clip of project.clips) if (clip.fontFamily?.startsWith('LF ')) clip.fontFamily = null;
	return project;
}

export function createProject(name = ''): Project {
	const now = Date.now();
	return {
		id: uid(),
		name: name.trim() || 'Untitled video',
		createdAt: now,
		updatedAt: now,
		title: '',
		artist: '',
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
const time = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function cleanWords(input: unknown): WordTiming[] | null {
	if (!Array.isArray(input)) return null;
	const words = (input as Partial<WordTiming>[])
		.filter((w) => w && typeof w.text === 'string' && time(w.start) !== null && time(w.end) !== null)
		.map((w) => ({ text: w.text!, start: w.start!, end: w.end! }));
	return words.length ? words : null;
}

/**
 * Keeps a style value only when it has the type of the default it replaces, so a damaged or
 * hand-edited project file falls back to the default instead of feeding NaN or a string to the renderer.
 */
export function cleanStyle(input: unknown): StyleSettings {
	const style = structuredClone(DEFAULT_STYLE) as unknown as Record<string, unknown>;
	if (!input || typeof input !== 'object') return style as unknown as StyleSettings;
	const src = input as Record<string, unknown>;
	for (const key of Object.keys(style)) {
		const value = src[key];
		const fallback = style[key];
		if (typeof value === typeof fallback && (typeof value !== 'number' || Number.isFinite(value))) style[key] = value;
	}
	return style as unknown as StyleSettings;
}

/** Fills in fields added in later app versions so old saves keep loading, and repairs malformed values. */
export function normaliseProject(p: Project): Project {
	const base = createProject();
	return {
		...base,
		...p,
		lines: (p.lines ?? []).map((l) => ({
			id: typeof l.id === 'string' ? l.id : uid(),
			text: typeof l.text === 'string' ? l.text : '',
			start: time(l.start),
			end: time(l.end),
			words: cleanWords(l.words),
			presetId: typeof l.presetId === 'string' ? l.presetId : null
		})),
		style: cleanStyle(p.style),
		output: { ...base.output, ...p.output },
		director: p.director ?? null,
		keyframes: cleanTracks(p.keyframes),
		customPresets: cleanPresets(p.customPresets),
		clips: cleanClips(p.clips),
		fonts: cleanFonts(p.fonts),
		thumb: typeof p.thumb === 'string' && p.thumb.startsWith('data:image/') && p.thumb.length < 200_000 ? p.thumb : undefined,
		tracks: Object.fromEntries(TRACK_IDS.map((id) => [id, { hidden: Boolean(p.tracks?.[id]?.hidden), locked: Boolean(p.tracks?.[id]?.locked) }])) as Record<TrackId, TrackState>
	};
}

const SAMPLE = ['Your lyrics appear here', 'in time with every word', 'Pick a preset', 'and make it yours'];

/** Placeholder lines so the Style step has something to show before any lyrics are synced. */
export function sampleLines(duration: number): TimedLine[] {
	const length = 3;
	const count = Math.min(240, Math.max(SAMPLE.length, Math.floor((duration || 12) / length)));
	return Array.from({ length: count }, (_, index) => {
		const text = SAMPLE[index % SAMPLE.length];
		const start = 0.3 + index * length;
		const words = text.split(' ');
		const step = 1.9 / words.length;
		return {
			id: `sample-${index}`,
			index,
			text,
			start,
			end: start + length - 0.35,
			words: words.map((w, k) => ({ text: w, start: start + 0.15 + k * step, end: start + 0.15 + (k + 1) * step }))
		};
	});
}
