import { gsap } from 'gsap';
import type { StyleSettings, TimedLine } from '../types';
import { layoutText, type Ctx, type TextLayout } from './layout';
import type { AnimationPreset, Motion, UnitState } from './presets';

// Turns timed lyric lines into GSAP timelines over plain state objects. The timelines are paused
// and scrubbed with `.time(t)`, so a frame depends only on `t`: the live preview and the exporter
// draw identical pictures.

export interface Unit {
	text: string;
	/** Centre of the unit in frame pixels. */
	x: number;
	y: number;
	w: number;
	row: number;
	/** Index of the word this unit belongs to. */
	word: number;
	/** Horizontal distance from the row centre, used by the "spread" motion. */
	dx: number;
	/** Extra scale that fits an oversized word into the frame. */
	fit: number;
	st: UnitState;
}

export interface Scene {
	line: TimedLine;
	/** The preset this scene was built with (the line's own, or the project's). */
	preset: AnimationPreset;
	/** The scene is visible between t0 and t1 (song time). */
	t0: number;
	t1: number;
	layout: TextLayout;
	rows: { top: number; height: number }[];
	units: Unit[];
	timeline: gsap.core.Timeline;
}

const NEUTRAL = { o: 1, x: 0, y: 0, s: 1, r: 0, b: 0, sp: 0, g: 0 };
const MOTION_KEYS = ['o', 'x', 'y', 's', 'r', 'b', 'sp', 'g'] as const;

function motionValues(m: Motion): typeof NEUTRAL {
	const out = { ...NEUTRAL };
	for (const k of MOTION_KEYS) if (m[k] !== undefined) out[k] = m[k];
	return out;
}

const newTimeline = (): gsap.core.Timeline => gsap.timeline({ paused: true, defaults: { overwrite: false, lazy: false, immediateRender: false } });

export const fontPixels = (style: StyleSettings, width: number, height: number): number => (style.fontSize / 100) * Math.min(width, height);

/** Left edge of a row of the given width for the style's anchor and alignment. */
function rowLeft(style: StyleSettings, frameWidth: number, rowWidth: number): number {
	const anchor = style.posX * frameWidth;
	const left = style.align === 'left' ? anchor : style.align === 'right' ? anchor - rowWidth : anchor - rowWidth / 2;
	// keep the row inside the frame where that is possible
	const margin = frameWidth * 0.03;
	return Math.max(margin, Math.min(frameWidth - margin - rowWidth, left));
}

const displayText = (text: string, style: StyleSettings): string => (style.uppercase ? text.toUpperCase() : text);

export function buildScene(
	ctx: Ctx,
	line: TimedLine,
	next: TimedLine | undefined,
	preset: AnimationPreset,
	style: StyleSettings,
	width: number,
	height: number
): Scene {
	const speed = Math.max(0.25, style.speed);
	const single = preset.layout === 'single';
	const words = line.words.map((w) => displayText(w.text, style));
	const maxWidth = style.maxWidth * width;
	const base = {
		family: style.fontFamily,
		weight: style.fontWeight,
		fontPx: fontPixels(style, width, height),
		letterSpacing: style.letterSpacing,
		lineHeight: style.lineHeight
	};

	const units: Unit[] = [];
	const state = (): UnitState => ({ ...motionValues(preset.enter), hl: 0, sung: 0, fill: 0, gx: 0 });
	let layout: TextLayout;
	let rows: Scene['rows'];

	if (single) {
		// every word sits alone on the anchor; an unbreakable width limit lets us measure natural sizes
		layout = layoutText(ctx, words, { ...base, maxWidth: Number.MAX_SAFE_INTEGER });
		const cy = style.posY * height;
		rows = [{ top: cy - layout.rowHeight / 2, height: layout.rowHeight }];
		for (const w of layout.rows[0]?.words ?? []) {
			const fit = Math.min(1, maxWidth / w.w);
			const shown = w.w * fit;
			units.push({ text: w.text, x: rowLeft(style, width, shown) + shown / 2, y: cy, w: w.w, row: 0, word: w.index, dx: 0, fit, st: state() });
		}
	} else {
		layout = layoutText(ctx, words, { ...base, maxWidth, chars: preset.unit === 'char' });
		const top = Math.max(0, Math.min(height - layout.height, style.posY * height - layout.height / 2));
		rows = layout.rows.map((_, r) => ({ top: top + r * layout.rowHeight, height: layout.rowHeight }));
		layout.rows.forEach((row, r) => {
			const left = rowLeft(style, width, row.width);
			const centre = left + row.width / 2;
			const y = rows[r].top + layout.rowHeight / 2;
			for (const w of row.words) {
				if (preset.unit === 'char' && w.chars) {
					for (const c of w.chars) {
						const x = left + w.x + c.x;
						units.push({ text: c.text, x, y, w: c.w, row: r, word: w.index, dx: x - centre, fit: 1, st: state() });
					}
				} else {
					const x = left + w.x + w.w / 2;
					units.push({ text: w.text, x, y, w: w.w, row: r, word: w.index, dx: x - centre, fit: 1, st: state() });
				}
			}
		});
	}

	const n = units.length;
	const lineLength = line.end - line.start;
	const enterDuration = preset.enter.duration / speed;
	// when the next line follows straight on, a slow exit would sit on top of its entrance: leave quickly, just before it arrives
	const tight = !single && next !== undefined && next.start - line.end < 0.35;
	const exitDuration = tight ? Math.min(preset.exit.duration / speed, 0.22) : preset.exit.duration / speed;

	// when each unit comes in
	const enterAt = new Array<number>(n);
	if (preset.timing === 'line') {
		const lead = Math.min(0.3, enterDuration * 0.5);
		const stagger = n > 1 ? Math.min((preset.enter.stagger ?? 0) / speed, (lineLength * 0.5) / (n - 1)) : 0;
		const delay = Math.min(preset.enter.delay ?? 0, lineLength * 0.5);
		for (let i = 0; i < n; i++) enterAt[i] = line.start - lead + delay + i * stagger;
	} else {
		const perWord = new Map<number, number>();
		const seen = new Map<number, number>();
		for (const u of units) perWord.set(u.word, (perWord.get(u.word) ?? 0) + 1);
		units.forEach((u, i) => {
			const w = line.words[u.word];
			const k = seen.get(u.word) ?? 0;
			seen.set(u.word, k + 1);
			const span = Math.min(w.end - w.start, 0.6) * 0.9;
			enterAt[i] = w.start - 0.04 + (k / perWord.get(u.word)!) * span;
		});
	}

	// when each unit leaves
	// how long before its start the next line begins to appear (it normally uses the same preset)
	const nextLead = preset.timing === 'line' ? Math.min(0.3, enterDuration * 0.5) : 0.04;
	const exitStart = tight
		? Math.max(line.start + lineLength * 0.6, next.start - nextLead - exitDuration)
		: Math.max(line.start + 0.1, Math.min(line.end, (next?.start ?? Infinity) - 0.08));
	const exitStagger = n > 1 && !tight ? Math.min((preset.exit.stagger ?? 0) / speed, 0.3 / (n - 1)) : 0;
	const exitAt = units.map((u, i) => {
		// one word at a time: a word holds until the next one lands, then cuts away (see `cut` below)
		const at = single && i < n - 1 ? enterAt[i + 1] : exitStart + (single ? 0 : i * exitStagger);
		return Math.max(at, enterAt[i] + 0.06);
	});

	const t0 = Math.max(0, Math.min(...enterAt, line.start) - 0.02);
	const timeline = newTimeline();
	const enterFrom = motionValues(preset.enter);
	const exitTo = motionValues(preset.exit);

	// the main motion carries the text from rest to these values while it is on screen; the exit leaves from there
	const main = preset.main;
	const mainTo: Partial<typeof NEUTRAL> = {};
	if (main) for (const k of MOTION_KEYS) if (k !== 'o' && main[k] !== undefined) mainTo[k] = main[k];
	const hasMain = Object.keys(mainTo).length > 0;
	const mainFrom = Object.fromEntries(Object.keys(mainTo).map((k) => [k, NEUTRAL[k as keyof typeof NEUTRAL]]));
	const exitFrom = { ...NEUTRAL, ...mainTo };

	units.forEach((u, i) => {
		timeline.fromTo(u.st, { ...enterFrom }, { ...NEUTRAL, duration: enterDuration, ease: preset.enter.ease }, Math.max(0, enterAt[i] - t0));
		if (hasMain) {
			const from = enterAt[i] + enterDuration;
			const length = exitAt[i] - from;
			if (length > 0.05) timeline.fromTo(u.st, { ...mainFrom }, { ...mainTo, duration: length, ease: main!.ease || 'none' }, Math.max(0, from - t0));
		}
		// in one-word layouts a slow exit would sit on top of the incoming word
		const cut = single && i < n - 1 ? Math.min(exitDuration, 0.05) : exitDuration;
		timeline.fromTo(u.st, { ...exitFrom }, { ...exitTo, duration: cut, ease: preset.exit.ease }, exitAt[i] - t0);
		if (preset.glitch) {
			timeline.fromTo(u.st, { gx: 0.16 }, { gx: 0, duration: 0.3 / speed, ease: 'steps(4)' }, Math.max(0, enterAt[i] - t0));
		}
	});

	// per-word highlight, shared by every unit of the word
	line.words.forEach((w, index) => {
		const group = units.filter((u) => u.word === index).map((u) => u.st);
		if (!group.length) return;
		const at = Math.max(0, w.start - t0);
		const length = Math.max(0.04, w.end - w.start);
		timeline.fromTo(group, { sung: 0 }, { sung: 1, duration: 0.12, ease: 'power1.out' }, at);
		if (preset.highlight === 'fill') {
			timeline.fromTo(group, { fill: 0 }, { fill: 1, duration: length, ease: 'none' }, at);
		} else if (preset.highlight !== 'none') {
			timeline.fromTo(group, { hl: 0 }, { hl: 1, duration: Math.min(0.12, length / 2), ease: 'power2.out' }, at);
			timeline.fromTo(group, { hl: 1 }, { hl: 0, duration: 0.25, ease: 'power1.in' }, at + length);
		}
	});

	const t1 = t0 + Math.max(timeline.duration(), exitStart - t0 + exitDuration) + 0.02;
	return { line, preset, t0, t1, layout, rows, units, timeline };
}

/** Moves a scene's timeline to song time `t`. */
export function seekScene(scene: Scene, t: number): void {
	scene.timeline.time(Math.max(0, Math.min(scene.timeline.duration(), t - scene.t0)), true);
}

// ---------- scroll layout ----------

export interface ScrollScene {
	entries: { line: TimedLine; layout: TextLayout; words: string[]; centre: number }[];
	state: { pos: number };
	timeline: gsap.core.Timeline;
}

/** One timeline for the whole song: `state.pos` is the (fractional) index of the line on the anchor. */
export function buildScrollScene(ctx: Ctx, lines: TimedLine[], preset: AnimationPreset, style: StyleSettings, width: number, height: number): ScrollScene {
	const speed = Math.max(0.25, style.speed);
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
		cursor += layout.height + layout.rowHeight * 0.55;
		return { line, layout, words, centre };
	});
	lines.forEach((line, i) => {
		if (i === 0) return;
		const gap = line.start - lines[i - 1].start;
		const duration = Math.max(0.1, Math.min(preset.enter.duration / speed, gap));
		timeline.fromTo(state, { pos: i - 1 }, { pos: i, duration, ease: preset.enter.ease }, Math.max(0, line.start - duration * 0.55));
	});
	return { entries, state, timeline };
}

export function disposeScene(scene: { timeline: gsap.core.Timeline }): void {
	scene.timeline.kill();
}
