// Fonts bundled with the app (loaded as @font-face by the root layout). Canvas text falls back
// silently when a font is not ready, so the compositor waits for `ensureFont` before trusting a layout.

export interface FontOption {
	family: string;
	label: string;
	weights: number[];
	kind: 'sans' | 'serif' | 'display' | 'script' | 'mono';
}

export const FONTS: FontOption[] = [
	{ family: 'Inter Variable', label: 'Inter', weights: [300, 400, 500, 600, 700, 800, 900], kind: 'sans' },
	{ family: 'Space Grotesk Variable', label: 'Space Grotesk', weights: [300, 400, 500, 600, 700], kind: 'sans' },
	{ family: 'Playfair Display Variable', label: 'Playfair Display', weights: [400, 500, 600, 700, 800, 900], kind: 'serif' },
	{ family: 'DM Serif Display', label: 'DM Serif Display', weights: [400], kind: 'serif' },
	{ family: 'Bebas Neue', label: 'Bebas Neue', weights: [400], kind: 'display' },
	{ family: 'Anton', label: 'Anton', weights: [400], kind: 'display' },
	{ family: 'Caveat Variable', label: 'Caveat', weights: [400, 500, 600, 700], kind: 'script' },
	{ family: 'JetBrains Mono Variable', label: 'JetBrains Mono', weights: [300, 400, 500, 700, 800], kind: 'mono' }
];

/** Fonts imported by the open project, registered with the document under their own family name. */
const imported = new Map<string, FontFace>();

/** A single font file is one face: the browser synthesises nothing we can rely on, so it offers one weight. */
const importedOption = (family: string): FontOption => ({ family, label: family.replace(/^LF /, ''), weights: [400], kind: 'display' });

export const findFont = (family: string): FontOption => FONTS.find((f) => f.family === family) ?? (imported.has(family) ? importedOption(family) : FONTS[0]);

export const FONT_FILE = /\.(ttf|otf|woff2?)$/i;

/** Family name for an imported file: its base name, prefixed so it cannot shadow a bundled or system font. */
export function importedFamily(filename: string, taken: string[]): string {
	const base = filename.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Font';
	let family = `LF ${base}`;
	for (let n = 2; taken.includes(family); n++) family = `LF ${base} ${n}`;
	return family;
}

/** Makes a font file usable on canvases. Rejects when the file is not a font the browser can read. */
export async function registerFont(family: string, blob: Blob): Promise<void> {
	if (typeof FontFace === 'undefined' || typeof document === 'undefined') throw new Error('This browser cannot load font files.');
	unregisterFont(family);
	const face = new FontFace(family, await blob.arrayBuffer());
	try {
		await face.load();
	} catch {
		throw new Error('This file is not a font the browser can read. Use TTF, OTF, WOFF or WOFF2.');
	}
	document.fonts.add(face);
	imported.set(family, face);
}

export function unregisterFont(family: string): void {
	const face = imported.get(family);
	if (!face) return;
	document.fonts.delete(face);
	imported.delete(family);
}

/** Nearest weight the family actually ships. */
export function nearestWeight(family: string, weight: number): number {
	return findFont(family).weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));
}

export const FALLBACK_STACK = 'system-ui, "Segoe UI", "Noto Sans", sans-serif';

export const cssFont = (family: string, weight: number, px: number): string => `${weight} ${px}px "${family}", ${FALLBACK_STACK}`;

/** Resolves once the given face is usable on a canvas (or immediately where the Font Loading API is missing). */
export async function ensureFont(family: string, weight: number): Promise<void> {
	if (typeof document === 'undefined' || !document.fonts?.load) return;
	try {
		await document.fonts.load(cssFont(family, weight, 48), 'Lyrics Żółć');
	} catch {
		/* the fallback stack is used */
	}
}
