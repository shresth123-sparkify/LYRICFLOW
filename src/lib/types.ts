// Core domain types for LYRICFLOW.

// ---------- media ----------

export type AssetKind = 'audio' | 'image' | 'video' | 'font';

/** Lightweight pointer to a blob kept in the `assets` IndexedDB store. */
export interface AssetRef {
	id: string;
	kind: AssetKind;
	name: string;
	type: string;
	size: number;
}

export interface AssetRecord extends AssetRef {
	projectId: string;
	blob: Blob;
}

/** Result of the audio analysis worker. All arrays are plain data so they can be transferred. */
export interface AudioAnalysis {
	duration: number;
	sampleRate: number;
	/** Peak amplitude (0..1) per bucket, `peakRate` buckets per second. */
	peaks: Float32Array;
	peakRate: number;
	/** Loudness envelope (0..1), `energyRate` values per second. */
	energy: Float32Array;
	energyRate: number;
	/** Detected beat/onset times in seconds, ascending. */
	beats: Float32Array;
	/** Estimated tempo, or 0 when no steady pulse was found. */
	bpm: number;
	/** Level (0..1, relative to the song) of three frequency bands, `bandRate` values per second. */
	bands?: { bass: Float32Array; mid: Float32Array; high: Float32Array };
	/**
	 * How much of the sound sits in the range of a singing voice (0..1). An estimate from the
	 * spectrum: a guitar solo in that range scores high too.
	 */
	vocal?: Float32Array;
	bandRate?: number;
	/** Tempo measured over stretches of 16 beats: the slowest and fastest, and whether they agree. */
	tempo?: { steady: boolean; low: number; high: number };
}

// ---------- lyrics ----------

export interface WordTiming {
	text: string;
	start: number;
	end: number;
}

export interface LyricLine {
	id: string;
	text: string;
	/** Seconds from the start of the song; null = not synchronised yet. */
	start: number | null;
	/** null = derived from the next line. */
	end: number | null;
	/** Word timings from a source that provides them (transcription, enhanced LRC). null = interpolated. */
	words: WordTiming[] | null;
	/** Animation preset for this line only; null/absent = the project's preset. */
	presetId?: string | null;
}

/** A line with every timing resolved, ready for the animation engine. */
export interface TimedLine {
	id: string;
	index: number;
	text: string;
	start: number;
	end: number;
	words: WordTiming[];
	presetId?: string | null;
}

export type LyricsSource = 'paste' | 'lrc' | 'srt' | 'transcription';

// ---------- style ----------

export type Align = 'left' | 'center' | 'right';
export type BgFit = 'cover' | 'contain';
export type BgMotion = 'none' | 'zoom-in' | 'zoom-out' | 'drift';

export interface StyleSettings {
	presetId: string;

	fontFamily: string;
	fontWeight: number;
	/** Percent of the frame's short side. */
	fontSize: number;
	/** In em. */
	letterSpacing: number;
	lineHeight: number;
	uppercase: boolean;

	align: Align;
	/** Anchor of the text block, 0..1 of the frame. */
	posX: number;
	posY: number;
	/** Maximum text width, 0..1 of the frame width. */
	maxWidth: number;

	color: string;
	/** Colour of the word being sung. */
	accent: string;
	/** Opacity of words that have not been sung yet. */
	dim: number;
	stroke: number;
	strokeColor: string;
	shadow: number;
	glow: number;
	/** Vertical gradient fill: 0 = flat colour, 1 = fades fully into `gradientColor` at the bottom of the letters. */
	gradient: number;
	gradientColor: string;
	/** Animation tempo multiplier (1 = preset default). */
	speed: number;

	// Group transform of the primary lyrics, applied after layout (so it can be keyframed).
	/** Offset as a fraction of the frame width / height. */
	textX: number;
	textY: number;
	textScale: number;
	/** Degrees, around the text anchor. */
	textRotation: number;
	textOpacity: number;
	/** Pixels at 1080p. */
	textBlur: number;

	bgFit: BgFit;
	bgDim: number;
	bgBlur: number;
	bgMotion: BgMotion;
	bgTint: string;
	bgTintAmount: number;
	vignette: number;
	/** Framing of the background: pan as a fraction of the spare picture (-1..1) and extra zoom (1 = fitted). */
	bgX: number;
	bgY: number;
	bgZoom: number;
	// Colour grade of the background picture (1 = unchanged; hue in degrees).
	bgSaturation: number;
	bgContrast: number;
	bgBrightness: number;
	bgHue: number;
	/** Video backgrounds: where playback starts (seconds into the clip) and how fast it runs. */
	bgStart: number;
	bgSpeed: number;
	/** Video backgrounds: where the clip loops back to the start point (seconds into the clip); 0 = its end. */
	bgEnd: number;

	beatPulse: number;
	// Audio-reactive routing: each amount (0 = off) links one measure of the sound to one visual value.
	/** Gain applied to the measured levels before they drive anything. */
	reactSensitivity: number;
	/** Bass level -> size of the lyrics. */
	bassScale: number;
	/** Overall loudness -> glow of the lyrics. */
	volumeGlow: number;
	/** Overall loudness -> background zoom. */
	energyZoom: number;
	/** High frequencies -> brightness of the bokeh lights. */
	highsBokeh: number;
	grain: number;
	bokeh: number;
	/** Sparks thrown from the lyrics on every beat. */
	particles: number;
	// Retro look, applied to the finished frame.
	/** CRT scanlines. */
	scanlines: number;
	/** Chromatic aberration: red and blue pulled apart towards the edges. */
	chroma: number;
	/** VHS tape wear: tracking tear, line jitter and a noise bar. */
	vhs: number;
	/** CRT tube: the finished frame bulges like curved glass, with dark corners. */
	crt: number;
	/** Light trails: moving lyrics leave fading echoes of where they just were. */
	trails: number;
	spectrum: boolean;
	progressBar: boolean;
	titleCard: boolean;
}

// ---------- keyframes ----------

/** Style values that can change over time. All are read at draw time, none affect text layout. */
export type KeyProp =
	| 'textX'
	| 'textY'
	| 'textScale'
	| 'textRotation'
	| 'textOpacity'
	| 'textBlur'
	| 'color'
	| 'accent'
	| 'bgTint'
	| 'glow'
	| 'bgDim'
	| 'bgBlur'
	| 'bgTintAmount'
	| 'vignette'
	| 'grain'
	| 'bokeh'
	| 'beatPulse'
	| 'bgX'
	| 'bgY'
	| 'bgZoom'
	| 'bgSaturation'
	| 'bgBrightness'
	| 'particles'
	| 'scanlines'
	| 'chroma'
	| 'vhs'
	| 'crt'
	| 'trails';

/** The transform of a text group: the primary lyrics, or one text clip. */
export type MotionProp = 'textX' | 'textY' | 'textScale' | 'textRotation' | 'textOpacity' | 'textBlur';
export type ClipMotion = Record<MotionProp, number>;

/** How the value travels from a key to the next one. */
export type Ease = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'hold' | 'custom';

/** Control points of a cubic bezier from (0,0) to (1,1): x1, y1, x2, y2. The x values stay within 0..1. */
export type EaseCurve = [number, number, number, number];

export interface Keyframe {
	id: string;
	/** Song time in seconds. */
	t: number;
	/** A number, or #rrggbb for colour properties. */
	value: number | string;
	ease: Ease;
	/** The curve towards the next keyframe when `ease` is 'custom'. */
	curve?: EaseCurve;
}

export interface KeyframeTrack {
	prop: KeyProp;
	/** Sorted by time, never empty. */
	keys: Keyframe[];
}

// ---------- timeline tracks ----------

/** V1 background, V2 effects, T1 primary lyrics, T2 secondary text, T3 decorative text. */
export type TrackId = 'V1' | 'V2' | 'T1' | 'T2' | 'T3';

export interface TrackState {
	hidden: boolean;
	locked: boolean;
}

/** A free-standing piece of text on track T2 or T3, with its own place, size and animation. */
export interface TextClip {
	id: string;
	track: 'T2' | 'T3';
	text: string;
	start: number;
	end: number;
	/** Anchor, 0..1 of the frame. */
	posX: number;
	posY: number;
	/** Percent of the frame's short side. */
	fontSize: number;
	color: string;
	/** null = the project's preset (scrolling presets fall back to Clean Fade). */
	presetId: string | null;
	/** null/absent = the project's font. */
	fontFamily?: string | null;
	/** The clip's own transform around its anchor (absent = none). */
	motion?: ClipMotion;
	/** Keyframes of that transform, in song time. They travel with the clip when it is moved. */
	keyframes?: KeyframeTrack[];
	/** Follows the beat pulse and bass size of the primary lyrics. */
	react?: boolean;
}

/** A font file the user imported. The blob is an asset; `family` is the name it is registered under. */
export interface FontAsset {
	/** Asset id of the font file. */
	id: string;
	family: string;
	name: string;
}

// ---------- output ----------

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | 'custom';
export type ContainerFormat = 'mp4' | 'webm';
export type QualityLevel = 'medium' | 'high' | 'very-high';

export interface OutputSettings {
	aspect: AspectRatio;
	/** Length of the short side in pixels. */
	resolution: 480 | 720 | 1080;
	fps: 24 | 30 | 60;
	format: ContainerFormat;
	quality: QualityLevel;
	/** Frame size in pixels when `aspect` is 'custom' (even numbers, 240..2160). */
	customWidth?: number;
	customHeight?: number;
}

// ---------- project ----------

export interface Project {
	id: string;
	name: string;
	createdAt: number;
	updatedAt: number;
	title: string;
	artist: string;
	audio: AssetRef | null;
	background: AssetRef | null;
	/** Song length in seconds (0 until a song is imported). */
	duration: number;
	lines: LyricLine[];
	lyricsSource: LyricsSource | null;
	style: StyleSettings;
	output: OutputSettings;
	/** Last Director Mode result, or null when none has been run. */
	director: DirectorPlan | null;
	keyframes: KeyframeTrack[];
	/** Animations made in the motion builder (`AnimationPreset` data with a `custom-` id). */
	customPresets: import('./engine/presets').AnimationPreset[];
	clips: TextClip[];
	tracks: Record<TrackId, TrackState>;
	/** Fonts imported into this project. */
	fonts: FontAsset[];
	/** Small JPEG data URL of the preview, for the project list. */
	thumb?: string;
}

export type LocalModelId = 'turbo' | 'parakeet' | 'small' | 'base';

/** Transcription always runs inside the browser; the song is never uploaded. */
export interface TranscriptionSettings {
	/** Entry of `LOCAL_MODELS` in lyrics/local-models.ts. */
	localModel: LocalModelId;
	/** ISO-639-1 hint, empty = auto-detect. */
	language: string;
}

export interface AppSettings {
	transcription: TranscriptionSettings;
	autosave: boolean;
	/** Ids of built-in presets the user starred; they are listed first. */
	favourites: string[];
	/** Custom animations saved for use in any project (`AnimationPreset` data with a `custom-` id). */
	library: import('./engine/presets').AnimationPreset[];
}

export type Step = 'media' | 'lyrics' | 'sync' | 'style' | 'motion' | 'export';

// ---------- director ----------

export type DirectorMood =
	| 'cinematic'
	| 'melancholic'
	| 'dreamy'
	| 'romantic'
	| 'dark'
	| 'energetic'
	| 'aggressive'
	| 'nostalgic'
	| 'minimal'
	| 'experimental';

export type ColourDirection = 'natural' | 'warm' | 'cool' | 'mono' | 'vivid';

/** User choices for Director Mode. Intensities are 0..1. */
export interface DirectorRequest {
	mood: DirectorMood;
	/** How much the text moves and pulses. */
	animation: number;
	/** How many atmospheric layers (grain, bokeh, glow, spectrum) are added. */
	complexity: number;
	/** 0 = few large lines, 1 = dense small type. */
	typography: number;
	colour: ColourDirection;
	/** How energetic the chosen presets are. */
	transition: number;
}

export type SectionLabel = 'intro' | 'verse' | 'pre-chorus' | 'chorus' | 'bridge' | 'instrumental' | 'outro';

export interface DirectorSection {
	/** Seconds from the start of the song. */
	start: number;
	end: number;
	/** Approximate, estimated from loudness and lyric placement. */
	label: SectionLabel;
	/** Mean loudness of the section, 0..1 relative to the song. */
	energy: number;
	lineCount: number;
}

/**
 * A Director Mode result. `source` says who made it: the local rule-based planner is heuristic and
 * is never labelled as AI.
 */
export interface DirectorPlan {
	source: 'local-heuristic' | 'ai';
	createdAt: number;
	request: DirectorRequest;
	/** Full style that was applied to the project; includes `presetId`. */
	style: Partial<StyleSettings>;
	sections: DirectorSection[];
	/** Line id -> preset id for lines that differ from the project preset (for example choruses). */
	linePresets: Record<string, string>;
	/** Where the lyrics were placed and why, when the background was analysed. */
	placement: { posY: number; reason: string } | null;
	notes: string[];
}
