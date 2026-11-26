<script lang="ts">
	import { onMount } from 'svelte';
	import { Compositor } from '#lib/engine/compositor';
	import { outputSize, videoTime } from '#lib/engine/presets';
	import { studio } from '#lib/stores/studio.svelte';
	import { formatTime } from '#lib/utils/format';
	import Icon from './Icon.svelte';

	let stage = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let box = $state({ width: 0, height: 0 });
	let compositor: Compositor | null = null;
	let root = $state<HTMLDivElement>();

	/** Fullscreen shows the preview with its transport bar; Esc leaves it. */
	function fullscreen() {
		if (document.fullscreenElement) void document.exitFullscreen();
		else void root?.requestFullscreen?.().catch(() => undefined);
	}
	let dirty = true;

	const p = $derived(studio.project);
	const frame = $derived(p ? outputSize(p.output) : { width: 1920, height: 1080 });
	/** The canvas as displayed: the largest box of the output aspect that fits the stage. */
	const shown = $derived.by(() => {
		const scale = Math.min(box.width / frame.width, box.height / frame.height);
		return { width: Math.max(0, Math.floor(frame.width * scale)), height: Math.max(0, Math.floor(frame.height * scale)) };
	});
	const ready = $derived(studio.audioState === 'ready');

	onMount(() => {
		compositor = new Compositor(canvas!);
		// a save can land right after a resize cleared the canvas, so the thumbnail gets a freshly drawn frame
		studio.thumbSource = () => {
			if (!compositor || !canvas) return null;
			compositor.render(studio.audioState === 'ready' ? studio.transport.time : 1.6);
			return canvas;
		};
		const observer = new ResizeObserver(([entry]) => (box = { width: entry.contentRect.width, height: entry.contentRect.height }));
		observer.observe(stage!);

		let raf = 0;
		let last = -1;
		const loop = () => {
			raf = requestAnimationFrame(loop);
			if (!compositor) return;
			// without a song there is no clock: hold a frame where the sample text is on screen
			const t = studio.audioState === 'ready' ? studio.transport.time : 1.6;
			const waiting = syncVideo(t);
			if (!dirty && !waiting && !studio.transport.playing && t === last) return;
			dirty = false;
			last = t;
			compositor.render(t);
		};
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			studio.thumbSource = null;
			observer.disconnect();
			compositor?.dispose();
			compositor = null;
		};
	});

	/** Keeps a video background in step with the song. Returns true while a new frame is pending. */
	function syncVideo(t: number): boolean {
		const bg = studio.background;
		if (bg?.kind !== 'video') return false;
		const video = bg.source;
		const length = video.duration;
		if (!Number.isFinite(length) || length <= 0) return false;
		const style = studio.project?.style;
		const target = style ? videoTime(t, style, length) : t % length;
		const rate = Math.max(0.25, Math.min(4, style?.bgSpeed ?? 1));
		if (video.playbackRate !== rate) video.playbackRate = rate;
		if (studio.transport.playing) {
			if (video.paused) void video.play().catch(() => undefined);
			if (Math.abs(video.currentTime - target) > 0.3 && !video.seeking) video.currentTime = target;
			return true;
		}
		if (!video.paused) video.pause();
		if (Math.abs(video.currentTime - target) > 0.04 && !video.seeking) video.currentTime = target;
		return video.seeking;
	}

	// canvas resolution: what is displayed (times the pixel ratio), never more than the output size
	$effect(() => {
		if (!compositor || !shown.width) return;
		const quality = { draft: 0.4, medium: 0.7, high: 1 }[studio.previewQuality];
		const scale = Math.min(1, (shown.width * Math.min(2, window.devicePixelRatio || 1) * quality) / frame.width);
		compositor.setSize(Math.max(2, Math.round(frame.width * scale)), Math.max(2, Math.round(frame.height * scale)));
		dirty = true;
	});

	$effect(() => {
		void studio.fontEpoch;
		const composition = studio.composition();
		if (!compositor || !composition) return;
		compositor.setComposition(composition);
		dirty = true;
	});

	$effect(() => {
		const bg = studio.background;
		compositor?.setBackground(bg);
		dirty = true;
		if (bg?.kind !== 'video') return;
		// a paused video delivers its frame some time after a seek
		const redraw = () => (dirty = true);
		bg.source.addEventListener('seeked', redraw);
		bg.source.addEventListener('loadeddata', redraw);
		return () => {
			bg.source.removeEventListener('seeked', redraw);
			bg.source.removeEventListener('loadeddata', redraw);
		};
	});
</script>

<div bind:this={root} class="flex h-full min-h-0 flex-col bg-bg">
	<div bind:this={stage} class="relative min-h-0 flex-1 overflow-hidden bg-[radial-gradient(ellipse_at_center,#0e1016_0%,#08090c_70%)]">
		<div class="absolute inset-0 flex items-center justify-center p-0">
			<canvas
				bind:this={canvas}
				class="block bg-black shadow-[0_0_0_1px_var(--line-strong),0_30px_80px_-30px_rgba(0,0,0,0.9)]"
				style="width: {shown.width}px; height: {shown.height}px"
				aria-label="Video preview"
			></canvas>
		</div>
		{#if studio.usingSampleLines && p}
			<span class="absolute top-3 left-3 rounded-[3px] border border-line-strong bg-black/60 px-2 py-1 font-mono text-[0.72rem] tracking-wide text-dim uppercase backdrop-blur">
				Sample text{studio.lineCount ? ' · sync your lyrics to see them here' : ''}
			</span>
		{/if}
		<span class="absolute top-3 right-3 rounded-[3px] border border-line-strong bg-black/60 px-2 py-1 font-mono text-[0.72rem] text-faint backdrop-blur">
			{frame.width}×{frame.height} · {p?.output.fps ?? 30} fps
		</span>
	</div>

	<div class="flex h-12 shrink-0 items-center gap-3 border-t border-line bg-panel px-3 max-sm:gap-2">
		<button class="btn btn-ghost btn-icon btn-sm" onclick={() => void studio.seek(0)} disabled={!ready} aria-label="Back to start"><Icon name="restart" size={14} /></button>
		<button
			class="btn btn-primary btn-icon !h-8 !w-8 !rounded-full"
			onclick={() => studio.toggle()}
			disabled={!ready}
			aria-label={studio.playing ? 'Pause' : 'Play'}
			title="Space"
		>
			<Icon name={studio.playing ? 'pause' : 'play'} size={14} filled={!studio.playing} />
		</button>
		<span class="min-w-[8.5rem] shrink-0 font-mono max-sm:min-w-0 text-[0.86rem] whitespace-nowrap tabular-nums">
			{formatTime(studio.time)} <span class="text-faint">/ {formatTime(studio.duration)}</span>
		</span>
		<input
			type="range"
			class="min-w-0 flex-1"
			min="0"
			max={studio.duration || 1}
			step="0.01"
			value={studio.time}
			disabled={!ready}
			aria-label="Playhead"
			style="--fill: {studio.duration ? (studio.time / studio.duration) * 100 : 0}%"
			oninput={(e) => void studio.seek(Number(e.currentTarget.value))}
		/>
		<span class="text-faint max-sm:hidden"><Icon name="volume" size={14} /></span>
		<input
			type="range"
			class="!w-20 shrink-0 max-sm:hidden"
			min="0"
			max="1"
			step="0.01"
			value={studio.volume}
			aria-label="Volume"
			style="--fill: {studio.volume * 100}%"
			oninput={(e) => studio.setVolume(Number(e.currentTarget.value))}
		/>
		<select
			class="field !h-7 !min-h-0 !w-auto shrink-0 !py-0 !pr-6 !pl-2 font-mono !text-[0.74rem]"
			value={studio.previewQuality}
			aria-label="Preview quality"
			title="Preview resolution. Draft is fastest; the exported video always uses full quality."
			onchange={(e) => (studio.previewQuality = e.currentTarget.value as typeof studio.previewQuality)}
		>
			<option value="draft">Draft</option>
			<option value="medium">Medium</option>
			<option value="high">High</option>
		</select>
		<button class="btn btn-ghost btn-icon btn-sm" onclick={fullscreen} aria-label="Fullscreen preview" title="Fullscreen preview (F)"><Icon name="maximize" size={14} /></button>
	</div>
</div>
