import type { LyricLine, TranscriptionSettings, WordTiming } from '../types';
import { uid } from '../utils/format';
import { LocalWhisperTranscriber } from './local';
import { splitLongLine } from './sync';

// Speech recognition is not something a browser can do on a music file by itself: it needs a
// speech-to-text model. LYRICFLOW talks to a model through this interface and is honest about
// whether one is usable. The one implementation is Whisper running inside the browser (local.ts):
// nothing is sent to a server.

export interface TranscriptResult {
	lines: LyricLine[];
	language: string;
	/** True when the model returned per-word timestamps. */
	wordLevel: boolean;
	/** True when the model returned any timestamps at all. */
	timed: boolean;
	/** Something the user should know about this run, e.g. the detected language. */
	note?: string;
}

export interface TranscribeProgress {
	text: string;
	/** 0..1, or null when the step has no measurable progress. */
	fraction: number | null;
}

export interface Availability {
	available: boolean;
	/** One sentence the UI shows next to the status. */
	detail: string;
}

export interface TranscriptionProvider {
	readonly name: string;
	availability(): Availability;
	/** Checks what this browser can run. Resolves with a human-readable result. */
	test(signal?: AbortSignal): Promise<string>;
	/** `audio` is the 16 kHz mono WAV from `encodeSpeechWav`. */
	transcribe(audio: Blob, signal?: AbortSignal, onProgress?: (p: TranscribeProgress) => void): Promise<TranscriptResult>;
}

interface VerboseSegment {
	start: number;
	end: number;
	text: string;
}
interface VerboseWord {
	word: string;
	start: number;
	end: number;
}
interface VerboseResponse {
	text?: string;
	language?: string;
	segments?: VerboseSegment[];
	words?: VerboseWord[];
}

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Converts a Whisper-style `verbose_json` response into lyric lines. Exported for tests. */
export function linesFromResponse(data: VerboseResponse): TranscriptResult {
	const language = data.language ?? '';
	const words: WordTiming[] = (data.words ?? [])
		.map((w) => ({ text: clean(w.word), start: w.start, end: w.end }))
		.filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end));
	const segments = (data.segments ?? []).filter((s) => clean(s.text));

	let lines: LyricLine[] = [];
	if (segments.length) {
		let cursor = 0;
		lines = segments.map((seg) => {
			const own: WordTiming[] = [];
			while (cursor < words.length && (words[cursor].start + words[cursor].end) / 2 < seg.end + 0.02) own.push(words[cursor++]);
			const text = clean(seg.text);
			// only trust the word list when it matches the segment text word for word
			const matches = own.length > 0 && own.length === text.split(' ').length;
			return { id: uid(), text: matches ? own.map((w) => w.text).join(' ') : text, start: seg.start, end: seg.end, words: matches ? own : null };
		});
	} else if (words.length) {
		// no segments: break on pauses, and where the model's own punctuation ends a phrase
		let current: WordTiming[] = [];
		const flush = () => {
			if (!current.length) return;
			lines.push({ id: uid(), text: current.map((w) => w.text).join(' '), start: current[0].start, end: current[current.length - 1].end, words: current });
			current = [];
		};
		for (const w of words) {
			const prev = current[current.length - 1];
			const phraseEnd = prev && (/[.!?…]$/.test(prev.text) || (current.length >= 4 && /[,;:]$/.test(prev.text)));
			if (prev && (w.start - prev.end > 0.7 || current.length >= 9 || phraseEnd)) flush();
			current.push(w);
		}
		flush();
	} else if (data.text) {
		lines = data.text
			.split(/\n+|(?<=[.!?])\s+/)
			.map(clean)
			.filter(Boolean)
			.map((text) => ({ id: uid(), text, start: null, end: null, words: null }));
	}

	lines = lines.flatMap((l) => splitLongLine(l)).map((l) => ({ ...l, id: uid() }));
	return { lines, language, wordLevel: lines.some((l) => l.words !== null), timed: lines.some((l) => l.start !== null) };
}

/**
 * Transcription is local only: Whisper runs inside this browser and the song is never uploaded.
 * Another on-device backend can be plugged in by returning a different `TranscriptionProvider` here.
 */
export const resolveTranscriber = (settings: TranscriptionSettings): TranscriptionProvider => new LocalWhisperTranscriber(settings);
