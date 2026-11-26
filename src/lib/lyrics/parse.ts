import type { LyricLine, LyricsSource, TimedLine, WordTiming } from '../types';
import { uid } from '../utils/format';

// Parsers and serialisers for the lyric formats LYRICFLOW reads: plain text, LRC (including the
// "enhanced" word-timed variant) and SRT subtitles.

export interface ParsedLyrics {
	lines: LyricLine[];
	source: LyricsSource;
	title?: string;
	artist?: string;
}

const line = (text: string, start: number | null = null, end: number | null = null, words: WordTiming[] | null = null): LyricLine => ({
	id: uid(),
	text,
	start,
	end,
	words
});

/** "1:23.45", "01:23:45.678", "83.2" -> seconds (NaN when malformed). */
export function parseTimestamp(raw: string): number {
	const parts = raw.trim().replace(',', '.').split(':');
	if (parts.length > 3 || parts.some((p) => p === '' || Number.isNaN(Number(p)))) return NaN;
	return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

const LRC_TIME = /\[(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)\]/g;
const LRC_META = /^\[([a-z#]+):(.*)\]$/i;
const LRC_WORD = /<(\d{1,3}:\d{1,2}(?:\.\d{1,3})?)>/g;

/** [mm:ss:xx] is a legal (if rare) LRC timestamp; normalise it to mm:ss.xx. */
const lrcTime = (raw: string): number => {
	const m = raw.match(/^(\d+):(\d+)[.:](\d+)$/);
	return m ? Number(m[1]) * 60 + Number(m[2]) + Number(`0.${m[3]}`) : parseTimestamp(raw);
};

function parseEnhancedWords(body: string, lineStart: number): { text: string; words: WordTiming[] | null } {
	if (!LRC_WORD.test(body)) return { text: body.trim(), words: null };
	LRC_WORD.lastIndex = 0;
	const marks: { t: number; at: number; len: number }[] = [];
	for (const m of body.matchAll(LRC_WORD)) marks.push({ t: parseTimestamp(m[1]), at: m.index, len: m[0].length });
	const words: WordTiming[] = [];
	// text before the first tag starts with the line
	const lead = body.slice(0, marks[0].at).trim();
	if (lead) words.push({ text: lead, start: lineStart, end: marks[0].t });
	marks.forEach((mark, i) => {
		const chunk = body.slice(mark.at + mark.len, marks[i + 1]?.at ?? body.length).trim();
		if (!chunk) {
			// a trailing tag marks the end of the previous word
			if (words.length) words[words.length - 1].end = mark.t;
			return;
		}
		words.push({ text: chunk, start: mark.t, end: marks[i + 1]?.t ?? NaN });
	});
	// split multi-word chunks evenly and close open ends
	const out: WordTiming[] = [];
	words.forEach((w, i) => {
		const end = Number.isNaN(w.end) ? (words[i + 1]?.start ?? w.start + 0.4) : w.end;
		const parts = w.text.split(/\s+/);
		const step = (end - w.start) / parts.length;
		parts.forEach((p, k) => out.push({ text: p, start: w.start + step * k, end: w.start + step * (k + 1) }));
	});
	return { text: out.map((w) => w.text).join(' '), words: out.length ? out : null };
}

export function parseLrc(text: string): ParsedLyrics {
	const result: ParsedLyrics = { lines: [], source: 'lrc' };
	let offset = 0;
	const entries: { start: number; body: string }[] = [];
	for (const rawLine of text.split(/\r?\n/)) {
		const raw = rawLine.trim();
		if (!raw) continue;
		const meta = raw.match(LRC_META);
		if (meta && !/^\d/.test(meta[1])) {
			const key = meta[1].toLowerCase();
			const value = meta[2].trim();
			if (key === 'ti') result.title = value;
			else if (key === 'ar') result.artist = value;
			else if (key === 'offset') offset = (Number(value) || 0) / 1000;
			continue;
		}
		const stamps = [...raw.matchAll(LRC_TIME)].map((m) => lrcTime(m[1])).filter((n) => !Number.isNaN(n));
		if (!stamps.length) continue;
		const body = raw.replace(LRC_TIME, '').trim();
		for (const start of stamps) entries.push({ start, body });
	}
	entries.sort((a, b) => a.start - b.start);
	for (const e of entries) {
		// LRC offset: positive values make lyrics appear sooner
		const start = Math.max(0, e.start - offset);
		if (!e.body) {
			// an empty timestamp closes the previous line (instrumental gap)
			const prev = result.lines[result.lines.length - 1];
			if (prev && prev.end === null && prev.start !== null && start > prev.start) prev.end = start;
			continue;
		}
		const { text: clean, words } = parseEnhancedWords(e.body, e.start);
		if (!clean) continue;
		const shifted = words?.map((w) => ({ ...w, start: Math.max(0, w.start - offset), end: Math.max(0, w.end - offset) })) ?? null;
		result.lines.push(line(clean, start, shifted ? shifted[shifted.length - 1].end : null, shifted));
	}
	return result;
}

const SRT_RANGE = /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/;

export function parseSrt(text: string): ParsedLyrics {
	const lines: LyricLine[] = [];
	for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
		const rows = block.split('\n').map((r) => r.trim());
		const at = rows.findIndex((r) => SRT_RANGE.test(r));
		if (at < 0) continue;
		const m = rows[at].match(SRT_RANGE)!;
		const start = parseTimestamp(m[1]);
		const end = parseTimestamp(m[2]);
		const body = rows
			.slice(at + 1)
			.join(' ')
			.replace(/<[^>]+>|\{\\[^}]*\}/g, '')
			.replace(/\s+/g, ' ')
			.trim();
		if (!body || Number.isNaN(start) || Number.isNaN(end)) continue;
		lines.push(line(body, start, end > start ? end : null));
	}
	lines.sort((a, b) => a.start! - b.start!);
	return { lines, source: 'srt' };
}

/** Names of song sections, with an optional number, repeat count or colon: "Verse 2", "Chorus x2:". */
const SECTION_NAME = /^(verse|chorus|bridge|intro|outro|pre-?chorus|post-?chorus|hook|refrain|interlude|instrumental|solo)(\s*\d+)?(\s*x\s*\d+)?\s*:?$/i;

/** True for a row that only names a section, bare or in [brackets] or (parentheses). */
const isSectionHeader = (row: string): boolean => {
	const bracketed = /^[[(].*[\])]$/.test(row);
	return SECTION_NAME.test(bracketed ? row.slice(1, -1).trim() : row);
};

/**
 * Plain pasted lyrics: one line per row. Section headers ("[Chorus]", "Verse 2:") are dropped, but a
 * sung line in brackets or parentheses ("(ooh, ooh)", "[Hey!]") is lyrics and is kept.
 */
export function parsePlain(text: string): ParsedLyrics {
	const lines = text
		.split(/\r?\n/)
		.map((r) => r.trim())
		.filter((r) => r && !isSectionHeader(r))
		.map((r) => line(r));
	return { lines, source: 'paste' };
}

export function detectFormat(text: string, filename = ''): 'lrc' | 'srt' | 'plain' {
	const name = filename.toLowerCase();
	if (name.endsWith('.srt') || name.endsWith('.vtt')) return 'srt';
	if (name.endsWith('.lrc')) return 'lrc';
	if (SRT_RANGE.test(text)) return 'srt';
	LRC_TIME.lastIndex = 0;
	if (LRC_TIME.test(text)) {
		LRC_TIME.lastIndex = 0;
		return 'lrc';
	}
	return 'plain';
}

/** Parses any supported format, detecting it from the content (and file name when given). */
export function parseLyrics(text: string, filename = ''): ParsedLyrics {
	const format = detectFormat(text, filename);
	return format === 'srt' ? parseSrt(text) : format === 'lrc' ? parseLrc(text) : parsePlain(text);
}

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

function lrcStamp(t: number): string {
	const cs = Math.round(Math.max(0, t) * 100);
	return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

function srtStamp(t: number): string {
	const ms = Math.round(Math.max(0, t) * 1000);
	return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

/** Serialises timed lines as LRC. Gaps longer than `gap` seconds get an empty timestamp. */
export function toLrc(lines: TimedLine[], meta: { title?: string; artist?: string } = {}, gap = 1.5): string {
	const out: string[] = [];
	if (meta.title) out.push(`[ti:${meta.title}]`);
	if (meta.artist) out.push(`[ar:${meta.artist}]`);
	out.push('[re:LYRICFLOW]');
	lines.forEach((l, i) => {
		out.push(`[${lrcStamp(l.start)}]${l.text}`);
		const next = lines[i + 1];
		if (!next || next.start - l.end > gap) out.push(`[${lrcStamp(l.end)}]`);
	});
	return out.join('\n') + '\n';
}

export function toSrt(lines: TimedLine[]): string {
	return lines.map((l, i) => `${i + 1}\n${srtStamp(l.start)} --> ${srtStamp(l.end)}\n${l.text}\n`).join('\n');
}
