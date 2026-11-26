import { analyseAudio } from '../audio/analysis';
import { decodeAudio, encodeSpeechWav, isAudioFile, Transport } from '../audio/decode';
import { cleanPreset, customFrom, resolvePreset } from '../animation/custom';
import { applyKeyframes, cleanCurve, EASE_CURVES, findTrack, isMotionProp, keyAt, moveKey, neighbourKey, NO_MOTION, patchKey, removeKey, setKey, shiftTracks } from '../animation/keyframes';
import { db } from '../db';
import type { Background, CompClip, Composition } from '../engine/compositor';
import { ensureFont, FONT_FILE, importedFamily, nearestWeight, registerFont, unregisterFont } from '../engine/fonts';
import { findPreset, outputSize, type AnimationPreset } from '../engine/presets';
import { LOCAL_DIRECTOR, runDirector } from '../director/providers';
import { analyseFrame, BAND_POS, type FrameAnalysis } from '../vision/frame';
import { cutsOnTimeline, detectCuts, frameSignature, scenesOnTimeline, summariseScenes, type SceneBand, type VideoScan } from '../vision/scenes';
import { parseLyrics, toLrc, toSrt, type ParsedLyrics } from '../lyrics/parse';
import { distributeWords, estimateTiming, resolveLines, shiftLines, snapLinesToBeats, splitWords } from '../lyrics/sync';
import { resolveTranscriber, type TranscribeProgress } from '../lyrics/transcribe';
import { normaliseProject, sampleLines } from '../project';
import type { AssetKind, AssetRef, AudioAnalysis, DirectorPlan, DirectorRequest, Ease, EaseCurve, KeyframeTrack, KeyProp, LyricLine, Project, SectionLabel, Step, StyleSettings, TextClip, TimedLine, TrackId } from '../types';
import { clamp, downloadText, guessSongMeta, slug, uid } from '../utils/format';
import { settings } from './settings.svelte';
import { errorMessage, toasts } from './toasts.svelte';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
type MediaState = 'none' | 'loading' | 'ready' | 'error';

const MAX_UNDO = 80;

/** Everything undo/redo restores: lyrics, text clips, keyframes and the style. */
interface Snapshot {
	style: StyleSettings;
	lines: LyricLine[];
	clips: TextClip[];
	keyframes: KeyframeTrack[];
	customPresets: AnimationPreset[];
}

const round2 = (t: number): number => Math.round(t * 100) / 100;
const MAX_AUDIO_BYTES = 400 * 1024 * 1024;
const MAX_BACKGROUND_BYTES = 800 * 1024 * 1024;

/**
 * The open project and everything attached to it at runtime: decoded audio, the background, the
 * transport, lyric editing with undo, and persistence. Components go through this store instead
 * of touching the project or the database directly.
 */
class Studio {
	project = $state<Project | null>(null);
	loading = $state(false);
	loadError = $state('');
	saveState = $state<SaveState>('saved');
	step = $state<Step>('media');
	/** Which workspace the project page shows. Both edit the same project. */
	mode = $state<'director' | 'studio'>('studio');

	// ----- media (not persisted in the project record; rebuilt from asset blobs) -----
	audioState = $state<MediaState>('none');
	/** What is happening to the song right now, e.g. "Analysing…". */
	audioNote = $state('');
	audioBuffer = $state.raw<AudioBuffer | null>(null);
	analysis = $state.raw<AudioAnalysis | null>(null);
	backgroundState = $state<MediaState>('none');
	background = $state.raw<Background>(null);
	backgroundBlob = $state.raw<Blob | null>(null);
	backgroundUrl = $state('');
	/** Scene changes found in a video background (null for images, and until the scan has finished). */
	videoScan = $state.raw<VideoScan | null>(null);
	private scanToken = 0;

	// ----- director (runtime only: the style before the last Director run, for Revert) -----
	private directorBefore = $state.raw<{ style: StyleSettings; presets: Record<string, string | null> } | null>(null);
	get canRevertDirector(): boolean {
		return this.directorBefore !== null;
	}

	// ----- transport -----
	readonly transport = new Transport();
	time = $state(0);
	playing = $state(false);
	volume = $state(1);

	// ----- lyrics -----
	selectedId = $state<string | null>(null);
	tapping = $state(false);
	/** Index (in `project.lines`) of the line the next tap will stamp. */
	tapIndex = $state(0);
	transcribing = $state(false);
	/** What the running transcription is doing; null when the provider reports nothing. */
	transcribeProgress = $state<TranscribeProgress | null>(null);
	undoStack = $state.raw<Snapshot[]>([]);
	redoStack = $state.raw<Snapshot[]>([]);

	// ----- timeline selection (at most one of line / clip / keyframe) -----
	selectedClipId = $state<string | null>(null);
	/** Every selected line / clip (shift-click adds). `selectedId` and `selectedClipId` are the last ones picked. */
	lineSel = $state<string[]>([]);
	clipSel = $state<string[]>([]);
	selectedKey = $state<{ prop: KeyProp; id: string } | null>(null);
	/** Timeline drags snap to beats, the playhead and other edges. */
	snapping = $state(true);
	/** Bumped when fonts finish loading so the preview re-measures text. */
	fontEpoch = $state(0);
	/** Resolution of the live preview relative to what is displayed. The export is never affected. */
	previewQuality = $state<'draft' | 'medium' | 'high'>('high');
	/** Set by the preview: the canvas a project thumbnail is taken from. */
	thumbSource: (() => HTMLCanvasElement | null) | null = null;

	private saveTimer: ReturnType<typeof setTimeout> | null = null;
	private raf = 0;
	private openToken = 0;
	private transcribeAbort: AbortController | null = null;
	private editSnapshot: Snapshot | null = null;
	private burstTimer: ReturnType<typeof setTimeout> | null = null;

	constructor() {
		this.transport.onended = () => {
			this.playing = false;
			this.time = this.transport.time;
			if (this.tapping) this.stopTapping();
		};
	}

	// ---------- derived ----------

	get duration(): number {
		return this.project?.duration ?? 0;
	}

	/** Lines with complete timing, in song order. */
	timed = $derived.by<TimedLine[]>(() => (this.project ? resolveLines(this.project.lines, this.project.duration) : []));

	/** What the preview shows: real lines when any are synced, placeholder text otherwise. */
	previewLines = $derived.by<TimedLine[]>(() => (this.timed.length ? this.timed : sampleLines(this.duration)));

	get usingSampleLines(): boolean {
		return this.timed.length === 0;
	}

	get lineCount(): number {
		return this.project?.lines.length ?? 0;
	}

	get syncedCount(): number {
		return this.project?.lines.filter((l) => l.start !== null).length ?? 0;
	}

	stepDone = $derived.by<Record<Step, boolean>>(() => ({
		media: this.audioState === 'ready',
		lyrics: this.lineCount > 0,
		sync: this.lineCount > 0 && this.syncedCount === this.lineCount,
		style: false,
		motion: false,
		export: false
	}));

	/** Text clips as the compositor draws them: a timed line plus the clip's complete style. */
	resolvedClips = $derived.by<CompClip[]>(() => {
		const p = this.project;
		if (!p) return [];
		const base = $state.snapshot(p.style) as StyleSettings;
		return p.clips
			.filter((c) => c.text.trim() !== '' && c.end > c.start)
			.map((c, index) => ({
				id: c.id,
				track: c.track,
				line: { id: c.id, index, text: c.text.trim(), start: c.start, end: c.end, words: distributeWords(c.text, c.start, c.end), presetId: c.presetId },
				style: { ...base, ...(c.fontFamily ? { fontFamily: c.fontFamily, fontWeight: nearestWeight(c.fontFamily, base.fontWeight) } : {}), posX: c.posX, posY: c.posY, fontSize: c.fontSize, color: c.color, align: 'center' as const, maxWidth: 0.9, ...NO_MOTION, ...c.motion },
				keyframes: c.keyframes?.length ? ($state.snapshot(c.keyframes) as KeyframeTrack[]) : undefined,
				react: c.react === true
			}));
	});

	/**
	 * What the Motion panel shows and edits. While a text clip is selected, the transform properties
	 * are that clip's own (its base transform plus its keyframes); everything else is the project's.
	 */
	motionStyle = $derived.by<StyleSettings | null>(() => {
		const live = this.liveStyle;
		const clip = this.selectedClipId ? this.project?.clips.find((c) => c.id === this.selectedClipId) : undefined;
		if (!live || !clip) return live;
		return applyKeyframes({ ...live, ...NO_MOTION, ...clip.motion }, clip.keyframes ?? [], this.time);
	});

	/** The style at the playhead, with keyframes applied (what the Motion panel shows). */
	liveStyle = $derived.by<StyleSettings | null>(() => (this.project ? applyKeyframes(this.project.style, this.project.keyframes, this.time) : null));

	/** Everything the compositor needs to draw the video. */
	composition(lines: TimedLine[] = this.previewLines): Composition | null {
		const p = this.project;
		if (!p) return null;
		return {
			lines,
			style: $state.snapshot(p.style),
			duration: p.duration || 12,
			title: p.title,
			artist: p.artist,
			analysis: this.analysis,
			samples: this.audioBuffer ? this.audioBuffer.getChannelData(0) : null,
			sampleRate: this.audioBuffer?.sampleRate ?? 44100,
			keyframes: $state.snapshot(p.keyframes) as KeyframeTrack[],
			presets: $state.snapshot(p.customPresets) as AnimationPreset[],
			clips: this.resolvedClips,
			hidden: Object.fromEntries(Object.entries(p.tracks).map(([id, track]) => [id, track.hidden]))
		};
	}

	// ---------- lifecycle ----------

	async open(id: string): Promise<void> {
		await this.close();
		const token = ++this.openToken;
		this.loading = true;
		this.loadError = '';
		try {
			const found = await db.getProject(id);
			if (token !== this.openToken) return;
			if (!found) {
				this.loadError = 'This project does not exist on this device. It may have been deleted.';
				return;
			}
			this.project = normaliseProject(found);
			this.saveState = 'saved';
			this.step = !found.audio ? 'media' : !found.lines?.length ? 'lyrics' : found.lines.some((l) => l.start === null) ? 'sync' : 'style';
			void this.restoreFonts(token).then(() => this.loadFont());
			// media loads in the background; the editor is usable straight away
			if (found.audio) void this.restoreAudio(found.audio, token);
			if (found.background) void this.restoreBackground(found.background, token);
		} catch (err) {
			this.loadError = errorMessage(err);
		} finally {
			if (token === this.openToken) this.loading = false;
		}
	}

	/** Saves pending changes and releases media. */
	async close(): Promise<void> {
		this.openToken++;
		await this.flush();
		this.pause();
		this.stopTapping();
		this.transcribeAbort?.abort();
		this.transport.load(null);
		this.releaseBackground();
		for (const f of this.project?.fonts ?? []) unregisterFont(f.family);
		this.project = null;
		this.audioBuffer = null;
		this.analysis = null;
		this.audioState = 'none';
		this.audioNote = '';
		this.time = 0;
		this.select(null);
		this.undoStack = [];
		this.redoStack = [];
		this.directorBefore = null;
	}

	/** Marks the project as changed and schedules an auto-save. */
	touch(): void {
		if (!this.project) return;
		this.project.updatedAt = Date.now();
		this.saveState = 'dirty';
		if (this.saveTimer) clearTimeout(this.saveTimer);
		if (settings.value.autosave) this.saveTimer = setTimeout(() => void this.save(), 900);
	}

	async save(manual = false): Promise<void> {
		if (!this.project) return;
		if (this.saveTimer) clearTimeout(this.saveTimer);
		this.saveTimer = null;
		this.saveState = 'saving';
		this.captureThumb();
		try {
			await db.putProject($state.snapshot(this.project) as Project);
			if (this.saveState === 'saving') this.saveState = 'saved';
			if (manual) toasts.success('Project saved');
		} catch (err) {
			this.saveState = 'error';
			toasts.error(`Could not save: ${errorMessage(err)}`);
		}
	}

	/** A small picture of the preview for the project list. Skipped silently when the canvas cannot be read. */
	private captureThumb(): void {
		const source = this.thumbSource?.();
		if (!this.project || !source || !source.width || !source.height) return;
		try {
			const canvas = document.createElement('canvas');
			const scale = Math.min(240 / source.width, 240 / source.height);
			canvas.width = Math.max(2, Math.round(source.width * scale));
			canvas.height = Math.max(2, Math.round(source.height * scale));
			canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
			const url = canvas.toDataURL('image/jpeg', 0.7);
			if (url.startsWith('data:image/jpeg') && url.length < 200_000) this.project.thumb = url;
		} catch {
			/* keep the previous thumbnail */
		}
	}

	async flush(): Promise<void> {
		if (this.project && this.saveState === 'dirty') await this.save();
	}

	// ---------- media ----------

	private async storeAsset(file: File, kind: AssetKind, previous: AssetRef | null): Promise<AssetRef> {
		const ref: AssetRef = { id: uid(), kind, name: file.name, type: file.type, size: file.size };
		await db.putAsset({ ...ref, projectId: this.project!.id, blob: file });
		if (previous) await db.deleteAsset(previous.id).catch(() => undefined);
		return ref;
	}

	async importAudio(file: File): Promise<void> {
		const p = this.project;
		if (!p) return;
		if (!isAudioFile(file)) return toasts.error('That is not an audio file. Use MP3, WAV, FLAC, M4A or OGG.');
		if (file.size > MAX_AUDIO_BYTES) return toasts.error('That audio file is larger than 400 MB.');
		this.pause();
		const token = this.openToken;
		try {
			const buffer = await this.decode(file);
			if (token !== this.openToken) return;
			// only keep the file once we know it is playable
			p.audio = await this.storeAsset(file, 'audio', p.audio);
			p.duration = buffer.duration;
			const guess = guessSongMeta(file.name);
			if (!p.title) p.title = guess.title;
			if (!p.artist) p.artist = guess.artist;
			if (p.name === 'Untitled video' && guess.title) p.name = guess.title;
			this.touch();
			await this.save();
		} catch (err) {
			if (token !== this.openToken) return;
			this.audioState = this.audioBuffer ? 'ready' : 'error';
			this.audioNote = this.audioBuffer ? '' : errorMessage(err);
			toasts.error(errorMessage(err));
		}
	}

	/** Decodes and analyses a song blob and makes it the transport's source. */
	private async decode(blob: Blob): Promise<AudioBuffer> {
		this.audioState = 'loading';
		this.audioNote = 'Decoding audio…';
		const { buffer } = await decodeAudio(blob, () => (this.audioNote = 'The browser cannot decode this format. Loading FFmpeg to convert it (about 32 MB, first time only)…'));
		this.audioNote = 'Analysing waveform and beats…';
		const analysis = await analyseAudio(buffer);
		this.audioBuffer = buffer;
		this.analysis = analysis;
		this.transport.load(buffer);
		this.transport.volume = this.volume;
		this.time = 0;
		this.audioState = 'ready';
		this.audioNote = '';
		return buffer;
	}

	private async restoreAudio(ref: AssetRef, token: number): Promise<void> {
		try {
			this.audioState = 'loading';
			this.audioNote = 'Loading song…';
			const asset = await db.getAsset(ref.id);
			if (token !== this.openToken) return;
			if (!asset) throw new Error('The song file is missing from local storage. Import it again.');
			const buffer = await this.decode(asset.blob);
			if (token !== this.openToken) return;
			if (this.project && Math.abs(this.project.duration - buffer.duration) > 0.01) this.project.duration = buffer.duration;
		} catch (err) {
			if (token !== this.openToken) return;
			this.audioState = 'error';
			this.audioNote = errorMessage(err);
		}
	}

	async importBackground(file: File): Promise<void> {
		const p = this.project;
		if (!p) return;
		const kind: AssetKind | null = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : null;
		if (!kind) return toasts.error('Use an image (JPG, PNG, WebP…) or a video (MP4, WebM, MOV) for the background.');
		if (file.size > MAX_BACKGROUND_BYTES) return toasts.error('That background file is larger than 800 MB.');
		const token = this.openToken;
		try {
			await this.loadBackground(file, kind);
			if (token !== this.openToken) return;
			p.background = await this.storeAsset(file, kind, p.background);
			this.touch();
			await this.save();
		} catch (err) {
			if (token !== this.openToken) return;
			this.backgroundState = this.background ? 'ready' : p.background ? 'error' : 'none';
			toasts.error(errorMessage(err));
		}
	}

	private async loadBackground(blob: Blob, kind: AssetKind): Promise<void> {
		this.backgroundState = 'loading';
		let next: Background;
		let url = '';
		if (kind === 'image') {
			let bitmap: ImageBitmap;
			try {
				bitmap = await createImageBitmap(blob);
			} catch {
				throw new Error('This image could not be decoded by the browser.');
			}
			next = { kind: 'image', source: bitmap, width: bitmap.width, height: bitmap.height };
			url = URL.createObjectURL(blob);
		} else {
			url = URL.createObjectURL(blob);
			const video = document.createElement('video');
			video.muted = true;
			video.loop = true;
			video.playsInline = true;
			video.preload = 'auto';
			try {
				await new Promise<void>((resolve, reject) => {
					video.onloadeddata = () => resolve();
					video.onerror = () => reject(new Error('This video could not be decoded by the browser. MP4 (H.264) and WebM work best.'));
					video.src = url;
				});
			} catch (err) {
				URL.revokeObjectURL(url);
				throw err;
			}
			next = { kind: 'video', source: video };
		}
		this.releaseBackground();
		this.background = next;
		this.backgroundBlob = blob;
		this.backgroundUrl = url;
		this.backgroundState = 'ready';
		if (kind === 'video') void this.scanVideo(url);
	}

	/**
	 * Looks for scene changes in the background video by comparing small frames taken at regular
	 * intervals (at most 150 of them, on a second decoder so the preview is not disturbed).
	 */
	private async scanVideo(url: string): Promise<void> {
		const token = ++this.scanToken;
		const video = document.createElement('video');
		video.muted = true;
		video.playsInline = true;
		video.preload = 'auto';
		try {
			await new Promise<void>((resolve, reject) => {
				video.onloadeddata = () => resolve();
				video.onerror = () => reject(new Error('unreadable'));
				video.src = url;
			});
			const length = video.duration;
			// too short to hold more than one scene: record that it was looked at, with nothing compared
			if (!Number.isFinite(length) || length < 2) return void (this.videoScan = { cuts: [], length: Number.isFinite(length) ? length : 0, samples: 0, step: 0 });
			const step = Math.max(0.5, length / 150);
			const canvas = document.createElement('canvas');
			canvas.width = 48;
			canvas.height = 27;
			const ctx = canvas.getContext('2d', { willReadFrequently: true });
			if (!ctx) return;
			const signatures: Float32Array[] = [];
			const times: number[] = [];
			const bands: (SceneBand | null)[] = [];
			for (let t = 0; t < length - 0.05; t += step) {
				if (token !== this.scanToken) return;
				await new Promise<void>((resolve) => {
					const done = () => {
						clearTimeout(timer);
						video.removeEventListener('seeked', done);
						resolve();
					};
					// a frame the decoder will not give is skipped, not waited for
					const timer = setTimeout(done, 1500);
					video.addEventListener('seeked', done);
					video.currentTime = t;
				});
				ctx.drawImage(video, 0, 0, 48, 27);
				const pixels = ctx.getImageData(0, 0, 48, 27).data;
				signatures.push(frameSignature(pixels, 48, 27));
				const frame = analyseFrame(pixels, 48, 27);
				bands.push(frame.confident ? frame.calmest : null);
				times.push(t);
			}
			if (token !== this.scanToken) return;
			const cuts = detectCuts(signatures, times).map(round2);
			this.videoScan = { cuts, length, samples: times.length, step: round2(step), scenes: summariseScenes(times, cuts, bands) };
		} catch {
			// the scan is optional: without it there are simply no scene markers
			if (token === this.scanToken) this.videoScan = { cuts: [], length: 0, samples: 0, step: 0 };
		} finally {
			video.removeAttribute('src');
			video.load();
		}
	}

	/**
	 * Moves the lyrics to the calm third of each scene of the background video, as hold keyframes on
	 * the vertical offset (so they jump with the cut). Scenes without a clearly calm third keep the
	 * position of the scene before them. Replaces existing vertical-position keyframes.
	 */
	followVideoScenes(): void {
		const p = this.project;
		const scan = this.videoScan;
		if (!p || !scan?.scenes || !scan.cuts.length) return void toasts.push('No scene changes were found in the background video.');
		if (this.locked('T1')) return void toasts.push('Track T1 is locked.');
		const moments = scenesOnTimeline(scan.scenes, scan.length, p.style, p.duration);
		let tracks = p.keyframes.filter((k) => k.prop !== 'textY');
		let last: number | null = null;
		let keys = 0;
		for (const moment of moments) {
			if (!moment.band) continue;
			const offset = round2(BAND_POS[moment.band] - p.style.posY);
			if (offset === last) continue;
			tracks = setKey(tracks, 'textY', round2(moment.t), offset, uid(), 'hold');
			last = offset;
			keys++;
		}
		if (keys < 2) return void toasts.push('The scenes of this video have no clearly different calm areas, so the lyrics stay where they are.');
		this.checkpoint();
		p.keyframes = tracks;
		if (this.selectedKey?.prop === 'textY') this.selectedKey = null;
		this.touch();
		toasts.success(`Lyrics now move to the calm part of the picture at ${keys} scene change${keys === 1 ? '' : 's'}. The keyframes are on Position Y in Motion.`);
	}

	/** Song times at which the background video changes scene (including each loop restart). */
	sceneCuts = $derived.by<number[]>(() => {
		const scan = this.videoScan;
		const p = this.project;
		return scan && p ? cutsOnTimeline(scan, p.style, p.duration) : [];
	});

	private async restoreBackground(ref: AssetRef, token: number): Promise<void> {
		try {
			this.backgroundState = 'loading';
			const asset = await db.getAsset(ref.id);
			if (token !== this.openToken) return;
			if (!asset) throw new Error('missing');
			await this.loadBackground(asset.blob, ref.kind);
			if (token !== this.openToken) this.releaseBackground();
		} catch {
			if (token !== this.openToken) return;
			this.backgroundState = 'error';
		}
	}

	private releaseBackground(): void {
		const bg = this.background;
		if (bg?.kind === 'image' && 'close' in bg.source) (bg.source as ImageBitmap).close();
		if (bg?.kind === 'video') {
			bg.source.pause();
			bg.source.removeAttribute('src');
			bg.source.load();
		}
		this.scanToken++;
		this.videoScan = null;
		if (this.backgroundUrl) URL.revokeObjectURL(this.backgroundUrl);
		this.background = null;
		this.backgroundBlob = null;
		this.backgroundUrl = '';
		this.backgroundState = 'none';
	}

	async removeBackground(): Promise<void> {
		const p = this.project;
		if (!p?.background) return;
		const ref = p.background;
		p.background = null;
		this.releaseBackground();
		this.touch();
		await db.deleteAsset(ref.id).catch(() => undefined);
	}

	// ---------- transport ----------

	/** Song time at which playback pauses by itself (scene preview), or null. */
	private stopAt: number | null = null;

	private tick = (): void => {
		this.time = this.transport.time;
		if (this.stopAt !== null && this.time >= this.stopAt) return this.pause();
		if (this.transport.playing) this.raf = requestAnimationFrame(this.tick);
	};

	async play(): Promise<void> {
		if (this.audioState !== 'ready' || this.playing) return;
		await this.transport.play();
		this.playing = true;
		cancelAnimationFrame(this.raf);
		this.raf = requestAnimationFrame(this.tick);
	}

	pause(): void {
		this.stopAt = null;
		this.transport.pause();
		this.playing = false;
		cancelAnimationFrame(this.raf);
		this.time = this.transport.time;
	}

	toggle(): void {
		if (this.playing) this.pause();
		else void this.play();
	}

	async seek(t: number): Promise<void> {
		await this.transport.seek(clamp(t, 0, this.duration));
		this.time = this.transport.time;
	}

	nudge(delta: number): void {
		void this.seek(this.transport.time + delta);
	}

	setVolume(v: number): void {
		this.volume = v;
		this.transport.volume = v;
	}

	// ---------- undo / redo (lyrics and timing) ----------

	private snapshot(): Snapshot {
		const p = this.project;
		return $state.snapshot({ style: p?.style ?? {}, lines: p?.lines ?? [], clips: p?.clips ?? [], keyframes: p?.keyframes ?? [], customPresets: p?.customPresets ?? [] }) as Snapshot;
	}

	private restore(snap: Snapshot): void {
		const p = this.project!;
		const font = `${p.style.fontFamily} ${p.style.fontWeight}`;
		p.style = snap.style;
		if (font !== `${p.style.fontFamily} ${p.style.fontWeight}`) void this.loadFont();
		p.lines = snap.lines;
		p.clips = snap.clips;
		p.keyframes = snap.keyframes;
		p.customPresets = snap.customPresets;
		this.lineSel = this.lineSel.filter((id) => p.lines.some((l) => l.id === id));
		this.clipSel = this.clipSel.filter((id) => p.clips.some((c) => c.id === id));
		this.selectedId = this.lineSel[this.lineSel.length - 1] ?? null;
		this.selectedClipId = this.clipSel[this.clipSel.length - 1] ?? null;
		const key = this.selectedKey;
		if (key && !this.track(key.prop)?.keys.some((k) => k.id === key.id)) this.selectedKey = null;
	}

	/** Records the current style, lyrics, clips and keyframes so the next change can be undone. */
	checkpoint(): void {
		if (!this.project) return;
		this.flushBurst();
		this.undoStack = [...this.undoStack.slice(-(MAX_UNDO - 1)), this.snapshot()];
		this.redoStack = [];
	}

	/** Brackets a continuous gesture (a drag, typing in one field) into a single undo step. */
	beginEdit(): void {
		this.editSnapshot ??= this.snapshot();
	}

	endEdit(): void {
		const before = this.editSnapshot;
		this.editSnapshot = null;
		if (!before || !this.project) return;
		if (JSON.stringify(before) === JSON.stringify(this.snapshot())) return;
		this.undoStack = [...this.undoStack.slice(-(MAX_UNDO - 1)), before];
		this.redoStack = [];
		this.touch();
	}

	/** For controls without a clear end (sliders): changes within half a second are one undo step. */
	private burst(): void {
		this.beginEdit();
		if (this.burstTimer) clearTimeout(this.burstTimer);
		this.burstTimer = setTimeout(() => this.flushBurst(), 500);
	}

	private flushBurst(): void {
		if (!this.burstTimer) return;
		clearTimeout(this.burstTimer);
		this.burstTimer = null;
		this.endEdit();
	}

	undo(): void {
		this.flushBurst();
		if (!this.project || !this.undoStack.length) return;
		this.redoStack = [...this.redoStack, this.snapshot()];
		this.restore(this.undoStack[this.undoStack.length - 1]);
		this.undoStack = this.undoStack.slice(0, -1);
		this.touch();
	}

	redo(): void {
		this.flushBurst();
		if (!this.project || !this.redoStack.length) return;
		this.undoStack = [...this.undoStack, this.snapshot()];
		this.restore(this.redoStack[this.redoStack.length - 1]);
		this.redoStack = this.redoStack.slice(0, -1);
		this.touch();
	}

	// ---------- lyrics ----------

	/** Replaces the lyrics. Plain text with an unchanged line count keeps the existing timing. */
	setLyrics(parsed: ParsedLyrics): void {
		const p = this.project;
		if (!p) return;
		if (!parsed.lines.length) {
			toasts.error('No lyric lines were found in that text.');
			return;
		}
		this.checkpoint();
		const keepTiming = parsed.source === 'paste' && parsed.lines.length === p.lines.length && p.lines.some((l) => l.start !== null);
		p.lines = keepTiming
			? parsed.lines.map((l, i) => ({ ...l, start: p.lines[i].start, end: p.lines[i].end, words: l.text === p.lines[i].text ? p.lines[i].words : null }))
			: parsed.lines;
		p.lyricsSource = parsed.source;
		if (parsed.title && !p.title) p.title = parsed.title;
		if (parsed.artist && !p.artist) p.artist = parsed.artist;
		this.select(null);
		this.touch();
		const timedCount = p.lines.filter((l) => l.start !== null).length;
		toasts.success(
			timedCount === p.lines.length
				? `${p.lines.length} lines loaded with timing.`
				: keepTiming || timedCount
					? `${p.lines.length} lines loaded, ${timedCount} with timing.`
					: `${p.lines.length} lines loaded. Sync them to the song next.`
		);
	}

	importLyricsText(text: string, filename = ''): void {
		this.setLyrics(parseLyrics(text, filename));
	}

	/** Lyrics as editable plain text, one line per row. */
	get lyricsText(): string {
		return this.project?.lines.map((l) => l.text).join('\n') ?? '';
	}

	async transcribe(): Promise<void> {
		const buffer = this.audioBuffer;
		if (!buffer || this.transcribing) return;
		const provider = resolveTranscriber($state.snapshot(settings.value.transcription));
		const status = provider.availability();
		if (!status.available) return toasts.error(status.detail);
		this.transcribing = true;
		this.transcribeProgress = null;
		this.transcribeAbort = new AbortController();
		try {
			const wav = await encodeSpeechWav(buffer);
			const result = await provider.transcribe(wav, this.transcribeAbort.signal, (p) => (this.transcribeProgress = p));
			this.setLyrics({ lines: result.lines, source: 'transcription' });
			if (result.note) toasts.push(result.note);
			if (!result.timed) toasts.push('The model returned text without timestamps, so the lines still need syncing.');
		} catch (err) {
			if (!(err instanceof DOMException && err.name === 'AbortError')) toasts.error(errorMessage(err));
		} finally {
			this.transcribing = false;
			this.transcribeProgress = null;
			this.transcribeAbort = null;
		}
	}

	cancelTranscription(): void {
		this.transcribeAbort?.abort();
	}

	private line(id: string): LyricLine | undefined {
		return this.project?.lines.find((l) => l.id === id);
	}

	setLineText(id: string, text: string): void {
		const l = this.line(id);
		if (!l || l.text === text) return;
		l.text = text;
		// word timings only survive when the words still line up
		if (l.words && l.words.length !== text.trim().split(/\s+/).filter(Boolean).length) l.words = null;
		else if (l.words) {
			const parts = text.trim().split(/\s+/);
			l.words = l.words.map((w, i) => ({ ...w, text: parts[i] }));
		}
	}

	addLineAfter(id: string | null): string {
		const p = this.project!;
		this.checkpoint();
		const fresh: LyricLine = { id: uid(), text: '', start: null, end: null, words: null };
		const at = id ? p.lines.findIndex((l) => l.id === id) + 1 : p.lines.length;
		p.lines.splice(at, 0, fresh);
		this.touch();
		return fresh.id;
	}

	removeLine(id: string): void {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = p.lines.filter((l) => l.id !== id);
		if (this.lineSel.includes(id)) this.select(null);
		this.touch();
	}

	/** Timeline gestures. Callers bracket them with beginEdit/endEdit. */
	moveLine(id: string, start: number, end: number | null): void {
		const l = this.line(id);
		if (!l || l.start === null) return;
		const delta = start - l.start;
		l.words = l.words?.map((w) => ({ ...w, start: w.start + delta, end: w.end + delta })) ?? null;
		l.start = start;
		l.end = end;
	}

	setLineStart(id: string, start: number): void {
		const l = this.line(id);
		if (!l) return;
		l.start = Math.max(0, Math.min(this.duration, start));
		if (l.end !== null && l.end <= l.start + 0.1) l.end = null;
		l.words = null;
	}

	setLineEnd(id: string, end: number | null): void {
		const l = this.line(id);
		if (!l || l.start === null) return;
		l.end = end === null ? null : Math.max(l.start + 0.15, Math.min(this.duration, end));
		l.words = null;
	}

	/** Stamps the selected line with the current playhead position. */
	stampLine(id: string): void {
		this.checkpoint();
		this.setLineStart(id, Math.round(this.transport.time * 100) / 100);
		this.touch();
	}

	clearLineTiming(id: string): void {
		const l = this.line(id);
		if (!l) return;
		this.checkpoint();
		l.start = null;
		l.end = null;
		l.words = null;
		this.touch();
	}

	// ---------- synchronisation ----------

	/** Spreads the lines over the song by length and loudness. A starting point, not alignment. */
	estimate(): void {
		const p = this.project;
		if (!p || !p.lines.length || !p.duration) return;
		this.checkpoint();
		p.lines = estimateTiming($state.snapshot(p.lines) as LyricLine[], p.duration, this.analysis ? (this.analysis.vocal && this.analysis.bandRate ? { energy: this.analysis.vocal, rate: this.analysis.bandRate } : { energy: this.analysis.energy, rate: this.analysis.energyRate }) : undefined);
		this.touch();
		toasts.push('Timing estimated from line lengths and where the voice range is active. It is a starting point: play it back and correct lines by tapping or dragging.');
	}

	/** Pulls line starts onto the nearest detected beat when one is close. Lines far from any beat stay put. */
	snapToBeats(): void {
		const p = this.project;
		const beats = this.analysis?.beats;
		if (!p || !beats?.length) return void toasts.push('No beats were detected in this song, so there is nothing to snap to.');
		const result = snapLinesToBeats($state.snapshot(p.lines) as LyricLine[], beats);
		if (!result.moved) return void toasts.push('Every timed line already sits on a beat, or no beat is close enough (180 ms).');
		this.checkpoint();
		p.lines = result.lines;
		this.touch();
		toasts.success(`${result.moved} line${result.moved === 1 ? '' : 's'} moved onto the nearest beat.`);
	}

	shiftAll(delta: number): void {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = shiftLines($state.snapshot(p.lines) as LyricLine[], delta);
		this.touch();
	}

	clearAllTiming(): void {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.lines = p.lines.map((l) => ({ ...l, start: null, end: null, words: null }));
		this.touch();
	}

	/** Tap-sync: the song plays and each tap stamps the start of the next line. */
	async startTapping(from?: number): Promise<void> {
		const p = this.project;
		if (!p || !p.lines.length || this.audioState !== 'ready') return;
		const firstUnsynced = p.lines.findIndex((l) => l.start === null);
		const index = clamp(from ?? (firstUnsynced < 0 ? 0 : firstUnsynced), 0, p.lines.length - 1);
		this.checkpoint();
		this.tapIndex = index;
		this.tapping = true;
		// start a little before the previous line so there is time to get into the rhythm
		const previous = index > 0 ? p.lines[index - 1].start : null;
		await this.seek(index === 0 ? 0 : Math.max(0, (previous ?? this.transport.time) - 2.5));
		await this.play();
	}

	tap(): void {
		const p = this.project;
		if (!p || !this.tapping) return;
		const l = p.lines[this.tapIndex];
		if (!l) return this.stopTapping();
		const t = Math.round(this.transport.time * 100) / 100;
		l.start = t;
		l.end = null;
		l.words = null;
		// a previous line must not run past this one
		const prev = p.lines[this.tapIndex - 1];
		if (prev && prev.end !== null && prev.end > t) prev.end = null;
		this.select({ line: l.id });
		this.tapIndex++;
		this.touch();
		if (this.tapIndex >= p.lines.length) {
			this.tapping = false;
			toasts.success('Every line is synced. Let the song play out or review it on the timeline.');
		}
	}

	/** Marks the end of the line that was tapped last (for an instrumental break). */
	tapGap(): void {
		const p = this.project;
		if (!p || !this.tapping) return;
		const prev = p.lines[this.tapIndex - 1];
		if (!prev || prev.start === null) return;
		const t = Math.round(this.transport.time * 100) / 100;
		if (t > prev.start + 0.15) prev.end = t;
		this.touch();
	}

	/** Takes back the last tap and rewinds a little. */
	untap(): void {
		const p = this.project;
		if (!p || !this.tapping || this.tapIndex === 0) return;
		this.tapIndex--;
		const l = p.lines[this.tapIndex];
		l.start = null;
		l.end = null;
		const prev = p.lines[this.tapIndex - 1];
		void this.seek(Math.max(0, (prev?.start ?? this.transport.time) - 2));
		this.touch();
	}

	stopTapping(): void {
		this.tapping = false;
	}

	exportLyrics(format: 'lrc' | 'srt'): void {
		const p = this.project;
		if (!p || !this.timed.length) return;
		const name = slug(p.title || p.name);
		if (format === 'lrc') downloadText(`${name}.lrc`, toLrc(this.timed, { title: p.title, artist: p.artist }));
		else downloadText(`${name}.srt`, toSrt(this.timed));
	}

	// ---------- style ----------

	private async loadFont(): Promise<void> {
		const p = this.project;
		if (!p) return;
		const families = new Set(p.clips.map((c) => c.fontFamily).filter((f): f is string => Boolean(f)));
		await Promise.all([ensureFont(p.style.fontFamily, p.style.fontWeight), ...[...families].map((f) => ensureFont(f, nearestWeight(f, p.style.fontWeight)))]);
		this.fontEpoch++;
	}

	// ---------- imported fonts ----------

	/** Registers the project's imported font files again after it is opened. */
	private async restoreFonts(token: number): Promise<void> {
		const p = this.project;
		if (!p?.fonts.length) return;
		const lost: string[] = [];
		for (const font of $state.snapshot(p.fonts)) {
			try {
				const asset = await db.getAsset(font.id);
				if (token !== this.openToken) return;
				if (!asset) throw new Error('missing');
				await registerFont(font.family, asset.blob);
			} catch {
				lost.push(font.name);
			}
		}
		if (token === this.openToken && lost.length) toasts.error(`Imported font${lost.length === 1 ? '' : 's'} could not be loaded: ${lost.join(', ')}. A fallback font is shown; import the file again.`);
	}

	/** Adds a font file (TTF, OTF, WOFF, WOFF2) to the project and switches the lyrics to it. */
	async importFont(file: File): Promise<void> {
		const p = this.project;
		if (!p) return;
		if (!FONT_FILE.test(file.name)) return void toasts.error('Use a TTF, OTF, WOFF or WOFF2 font file.');
		if (file.size > 20 * 1024 * 1024) return void toasts.error('That font file is larger than 20 MB.');
		if (p.fonts.length >= 24) return void toasts.error('This project already has 24 imported fonts. Remove one first.');
		const token = this.openToken;
		const family = importedFamily(file.name, p.fonts.map((f) => f.family));
		try {
			await registerFont(family, file);
			if (token !== this.openToken) return unregisterFont(family);
			const ref = await this.storeAsset(file, 'font', null);
			p.fonts.push({ id: ref.id, family, name: file.name });
			this.setStyle({ fontFamily: family, fontWeight: 400 });
			toasts.success(`Font added: ${family.replace(/^LF /, '')}. Only use fonts you are licensed to use.`);
		} catch (err) {
			unregisterFont(family);
			toasts.error(errorMessage(err));
		}
	}

	/** Removes an imported font; anything set in it goes back to the default font. */
	async removeFont(id: string): Promise<void> {
		const p = this.project;
		const font = p?.fonts.find((f) => f.id === id);
		if (!p || !font) return;
		this.checkpoint();
		p.fonts = p.fonts.filter((f) => f.id !== id);
		for (const c of p.clips) if (c.fontFamily === font.family) c.fontFamily = null;
		if (p.style.fontFamily === font.family) this.applyStyle({ fontFamily: 'Inter Variable', fontWeight: 700 });
		unregisterFont(font.family);
		this.fontEpoch++;
		this.touch();
		await db.deleteAsset(id).catch(() => undefined);
	}

	/** Applies a change to the style and schedules a save. Rapid changes (a slider drag) are one undo step. */
	setStyle(patch: Partial<StyleSettings>): void {
		if (!this.project) return;
		this.burst();
		this.applyStyle(patch);
	}

	/** Style change without its own undo step, for callers that already took a checkpoint. */
	private applyStyle(patch: Partial<StyleSettings>): void {
		const p = this.project;
		if (!p) return;
		Object.assign(p.style, patch);
		if (patch.fontFamily !== undefined || patch.fontWeight !== undefined) {
			p.style.fontWeight = nearestWeight(p.style.fontFamily, p.style.fontWeight);
			void this.loadFont();
		}
		this.touch();
	}

	applyPreset(id: string): void {
		const preset = this.presetById(id) ?? findPreset(id);
		this.setStyle({ ...preset.style, presetId: preset.id });
	}

	// ---------- custom animations (motion builder) ----------

	/** A built-in or custom preset by id, or null. */
	presetById(id: string | null | undefined): AnimationPreset | null {
		return resolvePreset(id, this.project?.customPresets);
	}

	/** Makes a custom animation that starts as a copy of `fromId` (default: the project's preset) and switches to it. */
	createCustomPreset(fromId?: string): string | null {
		const p = this.project;
		if (!p) return null;
		const from = this.presetById(fromId ?? p.style.presetId) ?? findPreset('fade');
		const taken = new Set(p.customPresets.map((c) => c.name));
		let n = p.customPresets.length + 1;
		while (taken.has(`Custom ${n}`)) n++;
		const preset = customFrom(from, uid(), from.id.startsWith('custom-') ? `${from.name} copy`.slice(0, 40) : `Custom ${n}`);
		this.checkpoint();
		p.customPresets.push(preset);
		// keep the current typography: a custom preset carries no style of its own
		this.applyStyle({ presetId: preset.id });
		return preset.id;
	}

	/** Copies an animation from the shared library into this project (or selects it when it is already here). */
	addLibraryPreset(preset: AnimationPreset): string | null {
		const p = this.project;
		if (!p) return null;
		const existing = p.customPresets.find((c) => c.id === preset.id);
		if (!existing) {
			if (p.customPresets.length >= 64) return (toasts.error('This project already has 64 custom animations.'), null);
			const copy = cleanPreset($state.snapshot(preset));
			if (!copy) return null;
			this.checkpoint();
			p.customPresets.push(copy);
		}
		this.setStyle({ presetId: preset.id });
		return preset.id;
	}

	/** Replaces a custom animation with an edited copy. Rapid edits are one undo step. */
	updateCustomPreset(id: string, edit: (draft: AnimationPreset) => void): void {
		const p = this.project;
		const index = p?.customPresets.findIndex((c) => c.id === id) ?? -1;
		if (!p || index < 0) return;
		this.burst();
		const draft = $state.snapshot(p.customPresets[index]) as AnimationPreset;
		edit(draft);
		if (draft.layout === 'single') draft.unit = 'word';
		p.customPresets[index] = draft;
		this.touch();
	}

	/** Deletes a custom animation. Anything that used it falls back to the project preset or Clean Fade. */
	deleteCustomPreset(id: string): void {
		const p = this.project;
		if (!p || !p.customPresets.some((c) => c.id === id)) return;
		this.checkpoint();
		p.customPresets = p.customPresets.filter((c) => c.id !== id);
		for (const l of p.lines) if (l.presetId === id) l.presetId = null;
		for (const c of p.clips) if (c.presetId === id) c.presetId = null;
		if (p.style.presetId === id) this.applyStyle({ presetId: 'fade' });
		this.touch();
	}

	/** Plays the selected (or first) lyric line from just before it starts, to audition an animation. */
	async auditionLine(): Promise<void> {
		const lines = this.previewLines;
		if (!lines.length || this.audioState !== 'ready') return;
		const line = lines.find((l) => l.id === this.selectedId) ?? lines.find((l) => l.end > this.time) ?? lines[0];
		await this.seek(Math.max(0, line.start - 0.5));
		await this.play();
	}

	// ---------- timeline: selection, tracks ----------

	/** Selects one thing; with `add`, a line or clip joins (or leaves) the selection of its own kind. */
	select(target: { line: string } | { clip: string } | { key: { prop: KeyProp; id: string } } | null, add = false): void {
		const toggle = (list: string[], id: string): string[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
		if (target && 'line' in target) {
			this.lineSel = add ? toggle(this.lineSel, target.line) : [target.line];
			this.clipSel = [];
			this.selectedKey = null;
		} else if (target && 'clip' in target) {
			this.clipSel = add ? toggle(this.clipSel, target.clip) : [target.clip];
			this.lineSel = [];
			this.selectedKey = null;
		} else {
			this.lineSel = [];
			this.clipSel = [];
			this.selectedKey = target ? target.key : null;
		}
		this.selectedId = this.lineSel[this.lineSel.length - 1] ?? null;
		this.selectedClipId = this.clipSel[this.clipSel.length - 1] ?? null;
	}

	get hasSelection(): boolean {
		return Boolean(this.selectedId || this.selectedClipId || this.selectedKey);
	}

	locked(track: TrackId): boolean {
		return this.project?.tracks[track].locked ?? false;
	}

	toggleTrack(track: TrackId, what: 'hidden' | 'locked'): void {
		const p = this.project;
		if (!p) return;
		p.tracks[track][what] = !p.tracks[track][what];
		this.touch();
	}

	/** Which track a selection lives on (keyframes of the lyric transform belong to T1, the rest to V2). */
	private selectionTrack(): TrackId | null {
		if (this.selectedId) return 'T1';
		if (this.selectedClipId) return this.clip(this.selectedClipId)?.track ?? null;
		if (this.selectedKey) return this.selectedKey.prop.startsWith('text') ? 'T1' : 'V2';
		return null;
	}

	private selectionLocked(): boolean {
		const track = this.selectionTrack();
		if (!track || !this.locked(track)) return false;
		toasts.push(`Track ${track} is locked.`);
		return true;
	}

	deleteSelection(): void {
		if (this.selectionLocked()) return;
		const p = this.project;
		if (!p) return;
		// a keyframe picked on a selected clip goes first; the clip itself needs a second press
		if (this.selectedKey && this.selectedClipId) return this.removeKeyframe(this.selectedKey.prop, this.selectedKey.id);
		if (this.lineSel.length || this.clipSel.length) {
			this.checkpoint();
			const gone = new Set([...this.lineSel, ...this.clipSel]);
			p.lines = p.lines.filter((l) => !gone.has(l.id));
			p.clips = p.clips.filter((c) => !gone.has(c.id));
			this.select(null);
			this.touch();
		} else if (this.selectedKey) this.removeKeyframe(this.selectedKey.prop, this.selectedKey.id);
	}

	duplicateSelection(): void {
		if (this.selectionLocked()) return;
		if (this.selectedClipId) this.duplicateClip(this.selectedClipId);
		else if (this.selectedId) this.duplicateLine(this.selectedId);
	}

	/** Splits the selected line or clip at the playhead. */
	splitSelection(): void {
		if (this.selectionLocked()) return;
		if (this.selectedId) this.splitLine(this.selectedId, this.time);
		else if (this.selectedClipId) this.splitClip(this.selectedClipId, this.time);
	}

	// ---------- timeline: lyric line operations ----------

	/** Cuts a timed line in two at `t`: words sung before `t` stay, the rest become a new line. */
	splitLine(id: string, t: number): void {
		const p = this.project;
		const timed = this.timed.find((l) => l.id === id);
		const stored = this.line(id);
		if (!p || !timed || !stored) return;
		if (t <= timed.start + 0.1 || t >= timed.end - 0.1) return void toasts.push('Move the playhead inside the line to split it.');
		let cut = timed.words.findIndex((w) => (w.start + w.end) / 2 >= t);
		if (cut < 0) cut = timed.words.length - 1;
		cut = Math.max(1, Math.min(timed.words.length - 1, cut));
		if (timed.words.length < 2) return void toasts.push('A one-word line cannot be split.');
		this.checkpoint();
		const at = round2(t);
		const words = splitWords(stored.text);
		const keep = stored.words && stored.words.length === words.length ? stored.words : null;
		const second: LyricLine = { id: uid(), text: words.slice(cut).join(' '), start: at, end: stored.end, words: keep ? keep.slice(cut) : null, presetId: stored.presetId ?? null };
		stored.text = words.slice(0, cut).join(' ');
		stored.words = keep ? keep.slice(0, cut) : null;
		stored.end = at;
		p.lines.splice(p.lines.indexOf(stored) + 1, 0, second);
		this.touch();
	}

	/** Joins a timed line with the one sung after it. */
	mergeLineWithNext(id: string): void {
		const p = this.project;
		const timed = this.timed;
		const index = timed.findIndex((l) => l.id === id);
		if (!p || index < 0) return;
		const nextTimed = timed[index + 1];
		if (!nextTimed) return void toasts.push('There is no later line to merge with.');
		const a = this.line(id)!;
		const b = this.line(nextTimed.id)!;
		this.checkpoint();
		const both = a.words && b.words && a.words.length === splitWords(a.text).length && b.words.length === splitWords(b.text).length;
		a.words = both ? [...a.words!, ...b.words!] : null;
		a.text = `${a.text.trim()} ${b.text.trim()}`.trim();
		a.end = b.end ?? round2(nextTimed.end);
		p.lines = p.lines.filter((l) => l.id !== b.id);
		this.touch();
	}

	/** Repeats a timed line right after itself, when there is room before the next line. */
	duplicateLine(id: string): void {
		const p = this.project;
		const timed = this.timed;
		const index = timed.findIndex((l) => l.id === id);
		const stored = this.line(id);
		if (!p || index < 0 || !stored) return;
		const src = timed[index];
		const limit = timed[index + 1]?.start ?? p.duration;
		const room = limit - src.end;
		if (room < 0.4) return void toasts.push('No room after this line for a copy. Move the next line first.');
		this.checkpoint();
		const length = Math.min(src.end - src.start, room);
		const copy: LyricLine = { id: uid(), text: stored.text, start: round2(src.end), end: round2(src.end + length), words: null, presetId: stored.presetId ?? null };
		stored.end = round2(src.end);
		p.lines.splice(p.lines.indexOf(stored) + 1, 0, copy);
		this.select({ line: copy.id });
		this.touch();
	}

	// ---------- timeline: text clips (T2, T3) ----------

	private clip(id: string): TextClip | undefined {
		return this.project?.clips.find((c) => c.id === id);
	}

	/** Adds a clip at `start` (default: the playhead) and selects it. */
	addClip(track: 'T2' | 'T3', start = this.time): string | null {
		const p = this.project;
		if (!p) return null;
		if (this.locked(track)) return (toasts.push(`Track ${track} is locked.`), null);
		const length = Math.min(4, Math.max(0.5, (p.duration || 12) - start));
		const from = round2(Math.max(0, Math.min(start, (p.duration || 12) - length)));
		this.checkpoint();
		const clip: TextClip = {
			id: uid(),
			track,
			text: track === 'T2' ? 'Secondary text' : 'Decorative text',
			start: from,
			end: round2(from + length),
			posX: 0.5,
			posY: track === 'T2' ? 0.18 : 0.9,
			fontSize: track === 'T2' ? 3.6 : 2.6,
			color: p.style.color,
			presetId: 'fade'
		};
		p.clips.push(clip);
		this.select({ clip: clip.id });
		this.touch();
		return clip.id;
	}

	/** Changes clip fields from a panel control; rapid changes collapse into one undo step. */
	updateClip(id: string, patch: Partial<Omit<TextClip, 'id'>>): void {
		const c = this.clip(id);
		if (!c) return;
		this.burst();
		Object.assign(c, patch);
		if (patch.fontFamily) void this.loadFont();
		if (c.end < c.start + 0.2) c.end = c.start + 0.2;
		this.touch();
	}

	/** Timeline gesture. Callers bracket it with beginEdit/endEdit. */
	moveClip(id: string, start: number, end: number): void {
		const c = this.clip(id);
		if (!c) return;
		const max = this.duration || 12;
		const before = c.start;
		// a move (same length) carries the clip's keyframes along; a trim leaves them where they are
		const moved = Math.abs(end - start - (c.end - c.start)) < 0.005;
		c.start = Math.max(0, Math.min(start, max - 0.2));
		c.end = Math.max(c.start + 0.2, Math.min(end, max));
		if (moved && c.keyframes?.length && c.start !== before) c.keyframes = shiftTracks(c.keyframes, c.start - before);
	}

	removeClip(id: string): void {
		const p = this.project;
		if (!p) return;
		this.checkpoint();
		p.clips = p.clips.filter((c) => c.id !== id);
		if (this.clipSel.includes(id)) this.select(null);
		this.touch();
	}

	duplicateClip(id: string): void {
		const p = this.project;
		const c = this.clip(id);
		if (!p || !c) return;
		this.checkpoint();
		const length = c.end - c.start;
		const max = p.duration || 12;
		const start = c.end + length <= max ? c.end : Math.max(0, max - length);
		const copy: TextClip = { ...($state.snapshot(c) as TextClip), id: uid(), start: round2(start), end: round2(start + length) };
		copy.keyframes = shiftTracks(copy.keyframes ?? [], copy.start - c.start, uid);
		p.clips.push(copy);
		this.select({ clip: copy.id });
		this.touch();
	}

	splitClip(id: string, t: number): void {
		const p = this.project;
		const c = this.clip(id);
		if (!p || !c) return;
		if (t <= c.start + 0.1 || t >= c.end - 0.1) return void toasts.push('Move the playhead inside the clip to split it.');
		this.checkpoint();
		const at = round2(t);
		const second: TextClip = { ...($state.snapshot(c) as TextClip), id: uid(), start: at };
		second.keyframes = shiftTracks(second.keyframes ?? [], 0, uid);
		p.clips.push(second);
		c.end = at;
		this.touch();
	}

	// ---------- keyframes ----------

	/**
	 * The clip a transform property belongs to right now: the selected text clip. Null means the
	 * property is the project's (the primary lyrics, colours and effects).
	 */
	private keyOwner(prop: KeyProp): TextClip | null {
		if (!isMotionProp(prop) || !this.selectedClipId) return null;
		return this.clip(this.selectedClipId) ?? null;
	}

	private keyTracks(prop: KeyProp): KeyframeTrack[] {
		const owner = this.keyOwner(prop);
		return owner ? (owner.keyframes ?? []) : (this.project?.keyframes ?? []);
	}

	private setKeyTracks(prop: KeyProp, tracks: KeyframeTrack[]): void {
		const owner = this.keyOwner(prop);
		if (owner) owner.keyframes = tracks;
		else if (this.project) this.project.keyframes = tracks;
	}

	/** The timeline track a property's keyframes live on. */
	private keyTrackId(prop: KeyProp): TrackId {
		return this.keyOwner(prop)?.track ?? (isMotionProp(prop) ? 'T1' : 'V2');
	}

	/** Selects a keyframe without dropping the clip it belongs to. */
	private pickKey(prop: KeyProp, id: string): void {
		if (this.keyOwner(prop)) this.selectedKey = { prop, id };
		else this.select({ key: { prop, id } });
	}

	track(prop: KeyProp): KeyframeTrack | undefined {
		return findTrack(this.keyTracks(prop), prop);
	}

	/**
	 * Sets a keyframable value from a panel control. A property that already has keyframes gets a
	 * key at the playhead (or its key there is updated); otherwise the plain value changes.
	 */
	setProp(prop: KeyProp, value: number | string): void {
		const p = this.project;
		if (!p) return;
		const owner = this.keyOwner(prop);
		if (!this.track(prop)) {
			if (!owner) return this.setStyle({ [prop]: value } as Partial<StyleSettings>);
			if (this.locked(owner.track) || typeof value !== 'number' || !isMotionProp(prop)) return;
			this.burst();
			owner.motion = { ...NO_MOTION, ...owner.motion, [prop]: value };
			return this.touch();
		}
		if (this.locked(this.keyTrackId(prop))) return;
		this.burst();
		this.setKeyTracks(prop, setKey(this.keyTracks(prop), prop, round2(this.time), value, uid()));
		this.touch();
	}

	/** Adds a keyframe at the playhead holding the current value, or removes the one that is there. */
	toggleKeyframe(prop: KeyProp): void {
		const p = this.project;
		if (!p) return;
		const track = this.keyTrackId(prop);
		if (this.locked(track)) return void toasts.push(`Track ${track} is locked.`);
		const t = round2(this.time);
		const existing = keyAt(this.track(prop), t);
		if (existing) return this.removeKeyframe(prop, existing.id);
		this.checkpoint();
		const id = uid();
		const value = (this.motionStyle ?? p.style)[prop];
		this.setKeyTracks(prop, setKey(this.keyTracks(prop), prop, t, value, id));
		this.pickKey(prop, id);
		this.touch();
	}

	removeKeyframe(prop: KeyProp, id: string): void {
		if (!this.project) return;
		this.checkpoint();
		this.setKeyTracks(prop, removeKey(this.keyTracks(prop), prop, id));
		if (this.selectedKey?.id === id) this.selectedKey = null;
		this.touch();
	}

	/** Removes every keyframe of a property; the value at the playhead becomes the fixed value. */
	clearKeyframes(prop: KeyProp): void {
		const p = this.project;
		if (!p || !this.track(prop)) return;
		this.checkpoint();
		const value = (this.motionStyle ?? p.style)[prop];
		const owner = this.keyOwner(prop);
		this.setKeyTracks(prop, this.keyTracks(prop).filter((k) => k.prop !== prop));
		if (this.selectedKey?.prop === prop) this.selectedKey = null;
		if (!owner) return this.applyStyle({ [prop]: value } as Partial<StyleSettings>);
		if (typeof value === 'number' && isMotionProp(prop)) owner.motion = { ...NO_MOTION, ...owner.motion, [prop]: value };
		this.touch();
	}

	/** Timeline gesture. Callers bracket it with beginEdit/endEdit. */
	moveKeyframe(prop: KeyProp, id: string, t: number): void {
		if (!this.project) return;
		this.setKeyTracks(prop, moveKey(this.keyTracks(prop), prop, id, Math.max(0, Math.min(this.duration || 12, t))));
	}

	setKeyframeEase(prop: KeyProp, id: string, ease: Ease): void {
		if (!this.project) return;
		this.checkpoint();
		// a custom ease starts from the curve nearest to what the key had, so the motion does not jump
		const key = this.track(prop)?.keys.find((k) => k.id === id);
		this.setKeyTracks(prop, patchKey(this.keyTracks(prop), prop, id, ease === 'custom' ? { ease, curve: key?.curve ?? EASE_CURVES[key?.ease ?? 'ease-in-out'] } : { ease }));
		this.touch();
	}

	/** Sets the bezier of a custom ease. `live` is a drag in progress: callers bracket it with beginEdit/endEdit. */
	setKeyframeCurve(prop: KeyProp, id: string, curve: EaseCurve, live = false): void {
		const clean = cleanCurve(curve);
		if (!this.project || !clean) return;
		if (!live) this.checkpoint();
		this.setKeyTracks(prop, patchKey(this.keyTracks(prop), prop, id, { ease: 'custom', curve: clean }));
		if (!live) this.touch();
	}

	/** Moves the playhead to the previous (-1) or next (+1) keyframe of a property and selects it. */
	jumpToKeyframe(prop: KeyProp, dir: -1 | 1): void {
		const t = neighbourKey(this.track(prop), this.time, dir);
		if (t === null) return;
		const key = keyAt(this.track(prop), t);
		if (key) this.pickKey(prop, key.id);
		void this.seek(t);
	}

	hasKeyAtPlayhead(prop: KeyProp): boolean {
		return keyAt(this.track(prop), this.time) !== undefined;
	}

	/** Sets (or with null, clears) the animation preset of one line. */
	setLinePreset(id: string, presetId: string | null): void {
		const line = this.line(id);
		if (!line || (line.presetId ?? null) === presetId) return;
		this.checkpoint();
		line.presetId = presetId;
		this.touch();
	}

	/** Removes every per-line animation so all lines follow the project preset again. */
	clearLinePresets(): void {
		const p = this.project;
		if (!p || !p.lines.some((l) => l.presetId)) return;
		this.checkpoint();
		for (const l of p.lines) l.presetId = null;
		this.touch();
	}

	/** The background as the video frames it, downsampled for analysis. Null without a background. */
	private sampleBackground(): FrameAnalysis | null {
		const bg = this.background;
		const p = this.project;
		if (!bg || !p) return null;
		const sw = bg.kind === 'image' ? bg.width : bg.source.videoWidth;
		const sh = bg.kind === 'image' ? bg.height : bg.source.videoHeight;
		if (!sw || !sh) return null;
		const out = outputSize(p.output);
		const w = 96;
		const h = Math.max(8, Math.round((w * out.height) / out.width));
		const canvas = document.createElement('canvas');
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext('2d', { willReadFrequently: true });
		if (!ctx) return null;
		const scale = p.style.bgFit === 'cover' ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh);
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, w, h);
		try {
			ctx.drawImage(bg.source, (w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale);
			return analyseFrame(ctx.getImageData(0, 0, w, h).data, w, h);
		} catch {
			return null;
		}
	}

	/**
	 * Director Mode (local planner): analyses the song, the timed lyrics and the background, then
	 * writes the proposal into the project (style and per-line presets). The result is stored as
	 * `project.director`; every value it sets stays editable, and lyric changes can be undone.
	 */
	async direct(request: DirectorRequest, providerId: string = LOCAL_DIRECTOR): Promise<DirectorPlan> {
		const p = this.project;
		if (!p) throw new Error('Open a project first.');
		if (!this.analysis) throw new Error('Import a song first. Director Mode needs the audio analysis.');
		const token = this.openToken;
		const plan = await runDirector(providerId, {
			analysis: this.analysis,
			duration: p.duration,
			lines: this.timed,
			hasBackground: Boolean(this.background),
			frame: this.sampleBackground(),
			frameIsVideo: this.background?.kind === 'video',
			videoCuts: this.videoScan?.samples ? this.videoScan.cuts.length : undefined,
			request: $state.snapshot(request) as DirectorRequest
		});
		if (token !== this.openToken || this.project !== p) throw new Error('The project was closed before the Director finished.');
		this.directorBefore ??= {
			style: $state.snapshot(p.style) as StyleSettings,
			presets: Object.fromEntries(p.lines.map((l) => [l.id, l.presetId ?? null]))
		};
		this.checkpoint();
		for (const l of p.lines) l.presetId = plan.linePresets[l.id] ?? null;
		this.applyStyle(plan.style);
		p.director = plan;
		this.touch();
		return plan;
	}

	// ---------- storyboard (scenes of the last Director plan) ----------

	/** Lines whose start falls inside scene `index` of the storyboard. */
	sectionLines(index: number): LyricLine[] {
		const section = this.project?.director?.sections[index];
		if (!section || !this.project) return [];
		return this.project.lines.filter((l) => l.start !== null && l.start >= section.start && l.start < section.end);
	}

	/** The animation every line of a scene shares: a preset id, '' for the project preset, or null when they differ. */
	sectionPreset(index: number): string | null {
		const lines = this.sectionLines(index);
		if (!lines.length) return '';
		const first = lines[0].presetId ?? '';
		return lines.every((l) => (l.presetId ?? '') === first) ? first : null;
	}

	/** Gives every line of a scene one animation (null = follow the project preset). */
	setSectionPreset(index: number, presetId: string | null): void {
		const p = this.project;
		const lines = this.sectionLines(index);
		if (!p?.director || !lines.length) return;
		if (this.locked('T1')) return void toasts.push('Track T1 is locked.');
		this.checkpoint();
		for (const l of lines) {
			l.presetId = presetId;
			if (presetId) p.director.linePresets[l.id] = presetId;
			else delete p.director.linePresets[l.id];
		}
		this.touch();
	}

	setSectionLabel(index: number, label: SectionLabel): void {
		const section = this.project?.director?.sections[index];
		if (!section || section.label === label) return;
		section.label = label;
		this.touch();
	}

	/** Joins scene `index` with the one after it. */
	mergeSection(index: number): void {
		const sections = this.project?.director?.sections;
		if (!sections?.[index + 1]) return;
		const a = sections[index];
		const b = sections[index + 1];
		const la = a.end - a.start;
		const lb = b.end - b.start;
		a.energy = round2((a.energy * la + b.energy * lb) / (la + lb));
		a.end = b.end;
		a.lineCount += b.lineCount;
		sections.splice(index + 1, 1);
		this.touch();
	}

	/** Cuts the scene under the playhead in two at the playhead. */
	splitSectionAtPlayhead(): void {
		const sections = this.project?.director?.sections;
		if (!sections) return;
		const t = round2(this.time);
		const index = sections.findIndex((s) => t > s.start + 2 && t < s.end - 2);
		if (index < 0) return void toasts.push('Move the playhead at least two seconds inside a scene to split it.');
		const s = sections[index];
		sections.splice(index + 1, 0, { ...$state.snapshot(s), start: t });
		s.end = t;
		s.lineCount = this.sectionLines(index).length;
		sections[index + 1].lineCount = this.sectionLines(index + 1).length;
		this.touch();
	}

	/** Plays one scene from its start and stops at its end. */
	async previewSection(index: number): Promise<void> {
		const section = this.project?.director?.sections[index];
		if (!section || this.audioState !== 'ready') return;
		this.pause();
		await this.seek(section.start);
		await this.play();
		this.stopAt = section.end;
	}

	/** Restores the look from before the first Director run of this session. */
	revertDirector(): void {
		const p = this.project;
		const before = this.directorBefore;
		if (!p || !before) return;
		this.checkpoint();
		for (const l of p.lines) l.presetId = before.presets[l.id] ?? null;
		this.applyStyle(before.style);
		this.directorBefore = null;
		p.director = null;
		this.touch();
	}
}

export const studio = new Studio();
