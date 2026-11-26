import { cssFont } from './fonts';

// Text measurement and line breaking on a 2D canvas.

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface LaidChar {
	text: string;
	/** Centre, relative to the row's left edge. */
	x: number;
	w: number;
}

export interface LaidWord {
	text: string;
	/** Index of the word within the line. */
	index: number;
	/** Left edge, relative to the row's left edge. */
	x: number;
	w: number;
	chars: LaidChar[] | null;
}

export interface TextLayout {
	fontPx: number;
	font: string;
	/** Letter spacing in px. */
	spacing: number;
	rowHeight: number;
	rows: { width: number; words: LaidWord[] }[];
	width: number;
	height: number;
}

export interface LayoutOptions {
	family: string;
	weight: number;
	fontPx: number;
	/** em */
	letterSpacing: number;
	lineHeight: number;
	/** px */
	maxWidth: number;
	/** Also measure every character (for per-character animation). */
	chars?: boolean;
}

export function setFont(ctx: Ctx, font: string, spacing: number): void {
	ctx.font = font;
	if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
}

/** Scripts whose letters can be animated one by one without breaking shaping (Latin, Greek, Cyrillic). */
export const isSplittable = (text: string): boolean => /^[\u0000-ɏͰ-ϿЀ-ԯ -⁯₠-₿]*$/.test(text);

export function layoutText(ctx: Ctx, words: string[], o: LayoutOptions): TextLayout {
	let fontPx = o.fontPx;
	let measured = measure(ctx, words, o, fontPx);
	// a single word wider than the frame shrinks the whole line rather than overflowing
	const widest = Math.max(0, ...measured.words.map((w) => w.w));
	if (widest > o.maxWidth && widest > 0) {
		fontPx = Math.max(8, fontPx * (o.maxWidth / widest) * 0.995);
		measured = measure(ctx, words, o, fontPx);
	}
	const rows: TextLayout['rows'] = [];
	let row: LaidWord[] = [];
	let cursor = 0;
	for (const w of measured.words) {
		if (row.length && cursor + w.w > o.maxWidth) {
			rows.push({ width: cursor - measured.gap, words: row });
			row = [];
			cursor = 0;
		}
		row.push({ ...w, x: cursor });
		cursor += w.w + measured.gap;
	}
	if (row.length) rows.push({ width: cursor - measured.gap, words: row });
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

function measure(ctx: Ctx, words: string[], o: LayoutOptions, fontPx: number) {
	const font = cssFont(o.family, o.weight, fontPx);
	const spacing = o.letterSpacing * fontPx;
	setFont(ctx, font, spacing);
	// with canvas letter-spacing every glyph, including the last, is followed by `spacing`
	const applied = 'letterSpacing' in ctx ? spacing : 0;
	const width = (s: string) => ctx.measureText(s).width;
	const gap = width(' ') + applied;
	const out: LaidWord[] = words.map((text, index) => {
		const w = Math.max(1, width(text) - applied);
		let chars: LaidChar[] | null = null;
		if (o.chars && isSplittable(text)) {
			const glyphs = Array.from(text);
			chars = [];
			let prefix = '';
			let left = 0;
			for (const g of glyphs) {
				prefix += g;
				const right = width(prefix) - applied;
				chars.push({ text: g, x: (left + right) / 2, w: right - left });
				left = right + applied;
			}
		}
		return { text, index, x: 0, w, chars };
	});
	return { words: out, gap, font, spacing: applied };
}
