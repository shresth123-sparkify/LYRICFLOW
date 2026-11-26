<script lang="ts">
	import { studio } from '#lib/stores/studio.svelte';
	import { formatBytes, formatTime } from '#lib/utils/format';
	import Dropzone from './Dropzone.svelte';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';

	const p = $derived(studio.project!);
	/** Pixel size of the background, and its length when it is a video. */
	const bgInfo = $derived.by(() => {
		const bg = studio.background;
		if (bg?.kind === 'image') return `${bg.width}×${bg.height}`;
		if (bg?.kind === 'video') return `${bg.source.videoWidth}×${bg.source.videoHeight} · ${formatTime(bg.source.duration || 0, 0)}`;
		return '';
	});
	const AUDIO_ACCEPT = 'audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus';
	const BG_ACCEPT = 'image/*,video/*';
</script>

<Section title="Song">
	{#if studio.audioState === 'loading'}
		<div class="surface flex items-center gap-3 p-3">
			<span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span>
			<span class="text-[0.9rem] text-dim">{studio.audioNote || 'Working…'}</span>
		</div>
	{:else if p.audio && studio.audioState === 'ready'}
		<div class="surface p-3">
			<div class="flex items-start gap-3">
				<span class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-accent-soft text-accent"><Icon name="music" size={16} /></span>
				<div class="min-w-0 flex-1">
					<p class="m-0 truncate text-[0.95rem] font-medium" title={p.audio.name}>{p.audio.name}</p>
					<p class="m-0 font-mono text-[0.78rem] text-faint">
						{formatTime(p.duration, 0)} · {formatBytes(p.audio.size)}{studio.analysis?.bpm ? (studio.analysis.tempo && !studio.analysis.tempo.steady ? ` · ${studio.analysis.tempo.low}–${studio.analysis.tempo.high} BPM (changes)` : ` · ${studio.analysis.bpm} BPM`) : ''}
						{#if studio.audioBuffer}· {(studio.audioBuffer.sampleRate / 1000).toFixed(1)} kHz{/if}
					</p>
				</div>
			</div>
		</div>
		<Dropzone accept={AUDIO_ACCEPT} label="Replace the song" compact onfile={(f) => void studio.importAudio(f)}>
			<span class="text-[0.86rem] text-dim">Replace song — drop a file or click</span>
		</Dropzone>
	{:else}
		{#if studio.audioState === 'error'}
			<p class="m-0 rounded-[3px] border border-danger/40 bg-danger/10 px-3 py-2 text-[0.88rem] text-danger">{studio.audioNote}</p>
		{/if}
		<Dropzone accept={AUDIO_ACCEPT} label="Import a song" onfile={(f) => void studio.importAudio(f)}>
			<span class="text-accent"><Icon name="music" size={22} /></span>
			<span class="text-[0.98rem] font-medium">Drop your song here</span>
			<span class="text-[0.84rem] text-faint">MP3, WAV, FLAC, M4A or OGG · or click to browse</span>
		</Dropzone>
	{/if}
</Section>

<Section title="Background">
	{#if studio.backgroundState === 'loading'}
		<div class="surface flex items-center gap-3 p-3">
			<span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span>
			<span class="text-[0.9rem] text-dim">Loading background…</span>
		</div>
	{:else if p.background && studio.backgroundState === 'ready'}
		<div class="surface overflow-hidden">
			<div class="relative aspect-video bg-black">
				{#if p.background.kind === 'image'}
					<img src={studio.backgroundUrl} alt="" class="h-full w-full object-cover" />
				{:else}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src={studio.backgroundUrl} muted loop autoplay playsinline class="h-full w-full object-cover"></video>
				{/if}
				<span class="absolute top-2 left-2 rounded-[3px] bg-black/70 px-1.5 py-0.5 font-mono text-[0.7rem] text-dim uppercase">{p.background.kind}</span>
			</div>
			<div class="flex items-center gap-2 p-2.5">
				<div class="min-w-0 flex-1">
					<p class="m-0 truncate text-[0.9rem]" title={p.background.name}>{p.background.name}</p>
					<p class="m-0 font-mono text-[0.76rem] text-faint">{[bgInfo, formatBytes(p.background.size), p.background.type.split('/')[1]?.toUpperCase()].filter(Boolean).join(' · ')}</p>
					{#if p.background.kind === 'video'}
						<p class="m-0 text-[0.76rem] text-faint">
							{!studio.videoScan ? 'Looking for scene changes…' : !studio.videoScan.samples ? 'Not checked for scene changes (the clip is very short or could not be read).' : studio.videoScan.cuts.length ? `${studio.videoScan.cuts.length} scene change${studio.videoScan.cuts.length === 1 ? '' : 's'} found (marked on track V1)` : 'No scene changes found.'}
						</p>
					{/if}
				</div>
				<button class="btn btn-ghost btn-icon btn-sm btn-danger" onclick={() => void studio.removeBackground()} aria-label="Remove background"><Icon name="trash" size={14} /></button>
			</div>
		</div>
		<Dropzone accept={BG_ACCEPT} label="Replace the background" compact onfile={(f) => void studio.importBackground(f)}>
			<span class="text-[0.86rem] text-dim">Replace background — drop a file or click</span>
		</Dropzone>
	{:else}
		{#if studio.backgroundState === 'error'}
			<p class="m-0 rounded-[3px] border border-warn/40 bg-warn/10 px-3 py-2 text-[0.88rem] text-warn">The saved background could not be loaded. Import it again.</p>
		{/if}
		<Dropzone accept={BG_ACCEPT} label="Import a background image or video" onfile={(f) => void studio.importBackground(f)}>
			<span class="flex gap-2 text-accent-2"><Icon name="image" size={20} /><Icon name="film" size={20} /></span>
			<span class="text-[0.98rem] font-medium">Drop an image or a video</span>
			<span class="text-[0.84rem] text-faint">JPG, PNG, WebP, MP4, WebM · optional</span>
		</Dropzone>
		<p class="m-0 text-[0.82rem] text-faint">Without a background the video uses a slow colour backdrop built from your accent colours. A video shorter than the song loops.</p>
	{/if}
</Section>

<Section title="Details">
	<div>
		<label class="label" for="song-title">Song title</label>
		<input id="song-title" class="field" bind:value={p.title} oninput={() => studio.touch()} placeholder="Shown on the title card" maxlength="120" />
	</div>
	<div>
		<label class="label" for="song-artist">Artist</label>
		<input id="song-artist" class="field" bind:value={p.artist} oninput={() => studio.touch()} placeholder="Optional" maxlength="120" />
	</div>
</Section>
