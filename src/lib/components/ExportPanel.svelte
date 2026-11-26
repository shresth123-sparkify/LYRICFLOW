<script lang="ts">
	import { outputSize } from '#lib/engine/presets';
	import { detectSupport, ExportCancelled, exportVideo, planUsable, type ExportProgress, type ExportResult, type ExportSupport } from '#lib/export/exporter';
	import { studio } from '#lib/stores/studio.svelte';
	import { errorMessage, toasts } from '#lib/stores/toasts.svelte';
	import type { AspectRatio, ContainerFormat, QualityLevel } from '#lib/types';
	import { downloadBlob, formatBytes, formatTime, slug } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';
	import Segmented from './Segmented.svelte';

	const p = $derived(studio.project!);
	const o = $derived(p.output);
	const size = $derived(outputSize(o));
	const frames = $derived(Math.ceil(p.duration * o.fps));

	let support = $state<ExportSupport | null>(null);
	let progress = $state<ExportProgress | null>(null);
	let result = $state<ExportResult | null>(null);
	let resultUrl = $state('');
	let error = $state('');
	let abort: AbortController | null = null;
	/** 0..1 while FFmpeg converts the result to MP4, -1 when idle. */
	let converting = $state(-1);

	const rendering = $derived(progress !== null);
	const plan = $derived(support ? support[o.format] : null);
	const canRender = $derived(studio.audioState === 'ready' && !!plan && planUsable(plan) && !rendering && converting < 0);

	$effect(() => {
		const { width, height } = size;
		let stale = false;
		void detectSupport(width, height).then((s) => {
			if (stale) return;
			support = s;
			// fall back to the container this browser can actually write
			if (!planUsable(s[p.output.format])) {
				const other: ContainerFormat = p.output.format === 'mp4' ? 'webm' : 'mp4';
				if (planUsable(s[other])) set({ format: other });
			}
		});
		return () => (stale = true);
	});

	$effect(() => () => {
		abort?.abort();
		if (resultUrl) URL.revokeObjectURL(resultUrl);
	});

	function set(patch: Partial<typeof o>) {
		Object.assign(p.output, patch);
		studio.touch();
	}

	/** A typed frame side as an even number within the encoder-safe range. */
	const dimension = (raw: string, fallback: number): number => {
		const n = Number(raw);
		return Number.isFinite(n) ? Math.max(240, Math.min(2160, Math.round(n / 2) * 2)) : fallback;
	};

	function setResult(next: ExportResult | null) {
		if (resultUrl) URL.revokeObjectURL(resultUrl);
		result = next;
		resultUrl = next ? URL.createObjectURL(next.blob) : '';
	}

	async function render() {
		const composition = studio.composition(studio.timed);
		if (!composition || !studio.audioBuffer || !plan) return;
		studio.pause();
		error = '';
		setResult(null);
		abort = new AbortController();
		progress = { stage: 'preparing', frame: 0, totalFrames: frames, speed: 0 };
		try {
			const done = await exportVideo({
				composition,
				audio: studio.audioBuffer,
				background: p.background && studio.backgroundBlob && (p.background.kind === 'image' || p.background.kind === 'video') ? { kind: p.background.kind, blob: studio.backgroundBlob } : null,
				width: size.width,
				height: size.height,
				fps: o.fps,
				plan,
				quality: o.quality,
				onProgress: (next) => (progress = next),
				signal: abort.signal
			});
			setResult(done);
			toasts.success(`Video rendered in ${formatTime(done.seconds, 0)}.`);
		} catch (err) {
			if (!(err instanceof ExportCancelled)) {
				error = errorMessage(err);
				toasts.error(`Export failed: ${error}`);
			}
		} finally {
			progress = null;
			abort = null;
		}
	}

	async function convertToMp4() {
		if (!result) return;
		converting = 0;
		try {
			const { webmToMp4 } = await import('#lib/media/ffmpeg');
			const started = performance.now();
			const blob = await webmToMp4(result.blob, (f) => (converting = f));
			setResult({ blob, mimeType: 'video/mp4', extension: 'mp4', seconds: result.seconds + (performance.now() - started) / 1000 });
			toasts.success('Converted to MP4.');
		} catch (err) {
			toasts.error(`Conversion failed: ${errorMessage(err)}`);
		} finally {
			converting = -1;
		}
	}

	const fraction = $derived(progress ? progress.frame / Math.max(1, progress.totalFrames) : 0);
	const remaining = $derived(progress && progress.speed > 0 ? (progress.totalFrames - progress.frame) / progress.speed : 0);
	const CODEC_NAMES: Record<string, string> = { avc: 'H.264', vp9: 'VP9', vp8: 'VP8', av1: 'AV1', aac: 'AAC', opus: 'Opus', vorbis: 'Vorbis' };
	const describe = (f: ContainerFormat) => {
		const pl = support?.[f];
		return pl && planUsable(pl) ? `${CODEC_NAMES[pl.video!]} + ${CODEC_NAMES[pl.audio!]}` : 'not available in this browser';
	};
</script>

<Section title="Frame">
	<div>
		<span class="label">Aspect ratio</span>
		<Segmented
			label="Aspect ratio"
			value={o.aspect}
			options={[
				{ value: '16:9', label: '16:9' },
				{ value: '9:16', label: '9:16' },
				{ value: '1:1', label: '1:1' },
				{ value: '4:5', label: '4:5' },
				{ value: 'custom', label: 'Custom' }
			]}
			onchange={(v: AspectRatio) => set(v === 'custom' ? { aspect: v, customWidth: o.customWidth ?? size.width, customHeight: o.customHeight ?? size.height } : { aspect: v })}
		/>
	</div>
	{#if o.aspect === 'custom'}
		<div class="grid grid-cols-2 gap-2">
			<div>
				<label class="label" for="out-w">Width (px)</label>
				<input id="out-w" class="field font-mono" type="number" min="240" max="2160" step="2" value={size.width} onchange={(e) => set({ customWidth: dimension(e.currentTarget.value, size.width) })} />
			</div>
			<div>
				<label class="label" for="out-h">Height (px)</label>
				<input id="out-h" class="field font-mono" type="number" min="240" max="2160" step="2" value={size.height} onchange={(e) => set({ customHeight: dimension(e.currentTarget.value, size.height) })} />
			</div>
		</div>
		<p class="m-0 text-[0.8rem] text-faint">240 to 2160 pixels per side, rounded to even numbers (video encoders need that). Rendering at {size.width}×{size.height}.</p>
	{:else}
	<div class="grid grid-cols-2 gap-2">
		<div>
			<span class="label">Resolution</span>
			<Segmented
				label="Resolution"
				value={o.resolution}
				options={[
					{ value: 480, label: '480p' },
					{ value: 720, label: '720p' },
					{ value: 1080, label: '1080p' }
				]}
				onchange={(v) => set({ resolution: v })}
			/>
		</div>
		<div>
			<span class="label">Frame rate</span>
			<Segmented
				label="Frame rate"
				value={o.fps}
				options={[
					{ value: 24, label: '24' },
					{ value: 30, label: '30' },
					{ value: 60, label: '60' }
				]}
				onchange={(v) => set({ fps: v })}
			/>
		</div>
	</div>
	{/if}
	{#if o.aspect === 'custom'}
		<div>
			<span class="label">Frame rate</span>
			<Segmented
				label="Frame rate"
				value={o.fps}
				options={[
					{ value: 24, label: '24' },
					{ value: 30, label: '30' },
					{ value: 60, label: '60' }
				]}
				onchange={(v) => set({ fps: v })}
			/>
		</div>
	{/if}
</Section>

<Section title="Encoding">
	<div>
		<span class="label">Format</span>
		<Segmented
			label="Format"
			value={o.format}
			options={[
				{ value: 'mp4', label: 'MP4', disabled: !!support && !planUsable(support.mp4), title: describe('mp4') },
				{ value: 'webm', label: 'WebM', disabled: !!support && !planUsable(support.webm), title: describe('webm') }
			]}
			onchange={(v: ContainerFormat) => set({ format: v })}
		/>
		<p class="m-0 mt-1.5 font-mono text-[0.76rem] text-faint">
			{#if !support}Checking this browser's encoders…{:else}{o.format.toUpperCase()}: {describe(o.format)}{/if}
		</p>
	</div>
	<div>
		<span class="label">Quality</span>
		<Segmented
			label="Quality"
			value={o.quality}
			options={[
				{ value: 'medium', label: 'Medium' },
				{ value: 'high', label: 'High' },
				{ value: 'very-high', label: 'Very high' }
			]}
			onchange={(v: QualityLevel) => set({ quality: v })}
		/>
	</div>
	{#if support && !support.webcodecs}
		<p class="m-0 rounded-[3px] border border-danger/40 bg-danger/10 px-3 py-2 text-[0.86rem] text-danger">
			This browser has no WebCodecs video encoder, so it cannot render the video. Use a current version of Chrome, Edge, Firefox or Safari.
		</p>
	{:else if support && !planUsable(support.mp4)}
		<p class="m-0 text-[0.82rem] text-faint">
			This browser has no H.264/AAC encoder, so the render is written as WebM. After rendering you can convert it to MP4 with the built-in FFmpeg.
		</p>
	{/if}
</Section>

<Section title="Render">
	<dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[0.8rem]">
		<dt class="text-faint">Frame</dt>
		<dd class="m-0">{size.width} × {size.height} at {o.fps} fps</dd>
		<dt class="text-faint">Length</dt>
		<dd class="m-0">{formatTime(p.duration, 0)} · {frames.toLocaleString()} frames</dd>
		<dt class="text-faint">Lyrics</dt>
		<dd class="m-0 {studio.timed.length ? '' : 'text-warn'}">{studio.timed.length} of {p.lines.length} lines synced</dd>
	</dl>

	{#if studio.audioState !== 'ready'}
		<p class="m-0 text-[0.86rem] text-warn">Import a song before rendering.</p>
	{:else if !studio.timed.length}
		<p class="m-0 text-[0.86rem] text-warn">No lyrics are synced yet, so the video would show only the background. The sample text in the preview is not exported.</p>
	{:else if studio.timed.length < p.lines.length}
		<p class="m-0 text-[0.86rem] text-warn">{p.lines.length - studio.timed.length} line{p.lines.length - studio.timed.length === 1 ? ' is' : 's are'} not timed and will be left out.</p>
	{/if}

	{#if progress}
		<div class="surface p-3" role="status">
			<div class="flex items-baseline justify-between gap-2">
				<span class="text-[0.92rem] font-medium">
					{progress.stage === 'preparing' ? 'Preparing…' : progress.stage === 'finalizing' ? 'Writing file…' : `Rendering frame ${progress.frame.toLocaleString()} of ${progress.totalFrames.toLocaleString()}`}
				</span>
				<span class="font-mono text-[0.8rem] text-dim">{Math.round(fraction * 100)}%</span>
			</div>
			<div class="mt-2 h-1.5 overflow-hidden rounded-full bg-line-strong">
				<div class="h-full bg-gradient-to-r from-accent to-accent-2 transition-[width] duration-150" style="width: {fraction * 100}%"></div>
			</div>
			<div class="mt-2 flex items-center justify-between">
				<span class="font-mono text-[0.76rem] text-faint">
					{#if progress.stage === 'rendering' && progress.speed > 0}{progress.speed.toFixed(0)} frames/s · about {formatTime(remaining, 0)} left{/if}
				</span>
				<button class="btn btn-sm" onclick={() => abort?.abort()}><Icon name="stop" size={11} />Cancel</button>
			</div>
			<p class="m-0 mt-2 text-[0.8rem] text-faint">Keep this tab open while it renders.</p>
		</div>
	{:else}
		<button class="btn btn-primary !h-11 text-[1rem]" onclick={() => void render()} disabled={!canRender}>
			<Icon name="film" size={15} />{result ? 'Render again' : 'Render video'}
		</button>
	{/if}

	{#if error}
		<p class="m-0 rounded-[3px] border border-danger/40 bg-danger/10 px-3 py-2 text-[0.86rem] text-danger">{error}</p>
	{/if}

	{#if result}
		<div class="surface overflow-hidden">
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src={resultUrl} controls class="block max-h-[16rem] w-full bg-black"></video>
			<div class="flex flex-col gap-2 p-3">
				<p class="m-0 font-mono text-[0.78rem] text-dim">
					{result.extension.toUpperCase()} · {formatBytes(result.blob.size)} · rendered in {formatTime(result.seconds, 0)}
				</p>
				<button class="btn btn-primary" onclick={() => downloadBlob(`${slug(p.title || p.name)}.${result!.extension}`, result!.blob)}>
					<Icon name="download" size={14} />Download {result.extension === 'webm' ? 'WebM' : 'MP4'}
				</button>
				{#if result.extension === 'webm'}
					{#if converting >= 0}
						<div>
							<div class="flex justify-between text-[0.84rem] text-dim"><span>Converting with FFmpeg…</span><span class="font-mono">{Math.round(converting * 100)}%</span></div>
							<div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-strong"><div class="h-full bg-accent-2" style="width: {converting * 100}%"></div></div>
						</div>
					{:else}
						<button class="btn" onclick={() => void convertToMp4()} title="Re-encodes to H.264 + AAC in the browser. Slow for long videos.">
							<Icon name="refresh" size={13} />Convert to MP4 with FFmpeg
						</button>
						<p class="m-0 text-[0.8rem] text-faint">Conversion runs in WebAssembly on one thread; expect it to take several times the length of the song at 1080p.</p>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</Section>

<Section title="Lyric files">
	<p class="m-0 text-[0.84rem] text-faint">Export the synced lyrics for players and subtitle tracks.</p>
	<div class="grid grid-cols-2 gap-2">
		<button class="btn" onclick={() => studio.exportLyrics('lrc')} disabled={!studio.timed.length}><Icon name="download" size={13} />LRC</button>
		<button class="btn" onclick={() => studio.exportLyrics('srt')} disabled={!studio.timed.length}><Icon name="download" size={13} />SRT</button>
	</div>
</Section>
