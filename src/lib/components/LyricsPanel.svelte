<script lang="ts">
	import { LOCAL_MODELS, probeGpuOnce } from '#lib/lyrics/local-models';
	import { resolveTranscriber } from '#lib/lyrics/transcribe';
	import type { LocalModelId } from '#lib/types';
	import { settings } from '#lib/stores/settings.svelte';
	import { studio } from '#lib/stores/studio.svelte';
	import { errorMessage, toasts } from '#lib/stores/toasts.svelte';
	import { formatTime } from '#lib/utils/format';
	import Dropzone from './Dropzone.svelte';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';
	import Segmented from './Segmented.svelte';

	type Method = 'paste' | 'file' | 'transcribe';
	let method = $state<Method>('paste');
	let draft = $state(studio.lyricsText);
	let lastLoaded = $state(studio.lyricsText);

	const p = $derived(studio.project!);
	const stt = $derived(settings.value.transcription);
	/** Bumped when the WebGPU probe has answered, so the status below is recomputed. */
	let probed = $state(0);
	void probeGpuOnce().then(() => probed++);
	const availability = $derived((void probed, resolveTranscriber(stt).availability()));
	const changed = $derived(draft.trim() !== lastLoaded.trim());
	const draftLines = $derived(draft.split('\n').filter((l) => l.trim()).length);

	// keep the editor in step when lyrics arrive from a file, a transcription or undo
	$effect(() => {
		const text = studio.lyricsText;
		if (text !== lastLoaded) {
			lastLoaded = text;
			draft = text;
		}
	});

	function pickModel(id: string) {
		settings.value.transcription.localModel = id as LocalModelId;
		void settings.save();
	}

	function apply() {
		studio.importLyricsText(draft);
	}

	async function fromFile(file: File) {
		if (file.size > 1_000_000) return toasts.error('That file is too large to be a lyrics file (limit 1 MB).');
		try {
			studio.importLyricsText(await file.text(), file.name);
		} catch (err) {
			toasts.error(`Could not read the file: ${errorMessage(err)}`);
		}
	}

	const SOURCE_LABEL = { paste: 'Pasted text', lrc: 'LRC file', srt: 'SRT file', transcription: 'Transcription' } as const;
</script>

<Section title="Where do the lyrics come from?">
	<Segmented
		label="Lyrics method"
		value={method}
		options={[
			{ value: 'paste', label: 'Paste' },
			{ value: 'file', label: 'LRC / SRT file' },
			{ value: 'transcribe', label: 'Transcribe' }
		]}
		onchange={(v) => (method = v)}
	/>

	{#if method === 'paste'}
		<div>
			<label class="label" for="lyrics-text">One lyric line per row</label>
			<textarea
				id="lyrics-text"
				class="field !min-h-[16rem] text-[0.95rem] leading-relaxed"
				bind:value={draft}
				spellcheck="false"
				placeholder={'Paste or type the lyrics here.\nEach row becomes one line on screen.\n\nTimestamps like [00:12.50] are understood too.'}
			></textarea>
			<div class="mt-2 flex items-center justify-between gap-2">
				<span class="font-mono text-[0.78rem] text-faint">{draftLines} line{draftLines === 1 ? '' : 's'}</span>
				<button class="btn btn-primary btn-sm" onclick={apply} disabled={!draft.trim() || !changed}>
					<Icon name="check" size={13} />{p.lines.length ? 'Update lyrics' : 'Use these lyrics'}
				</button>
			</div>
			{#if p.lines.length && changed}
				<p class="m-0 mt-2 text-[0.82rem] text-faint">Keeping the same number of lines preserves the timing you already have.</p>
			{/if}
		</div>
	{:else if method === 'file'}
		<Dropzone accept=".lrc,.srt,.vtt,.txt,text/plain" label="Import a lyrics file" onfile={(f) => void fromFile(f)}>
			<span class="text-accent"><Icon name="upload" size={20} /></span>
			<span class="text-[0.98rem] font-medium">Drop an LRC or SRT file</span>
			<span class="text-[0.84rem] text-faint">Timing in the file is kept. Plain .txt works too.</span>
		</Dropzone>
		<p class="m-0 text-[0.82rem] text-faint">Enhanced LRC with per-word tags (<span class="font-mono">&lt;00:12.50&gt;</span>) drives word-level animation directly.</p>
	{:else}
		<div class="surface p-3">
			<div class="flex items-center gap-2">
				<span class="h-2 w-2 shrink-0 rounded-full {availability.available ? 'bg-ok' : 'bg-faint'}"></span>
				<span class="text-[0.92rem] font-medium">
					{availability.available ? 'Speech model in this browser' : 'Speech model unavailable'}
				</span>
			</div>
				<div class="mt-2">
					<label class="label" for="stt-local-model">Model</label>
					<select id="stt-local-model" class="field" value={stt.localModel} onchange={(e) => pickModel(e.currentTarget.value)} disabled={studio.transcribing}>
						{#each LOCAL_MODELS as m (m.id)}
							<option value={m.id}>{m.label} — {m.summary}</option>
						{/each}
					</select>
				</div>
			<p class="m-0 mt-1.5 text-[0.86rem] text-dim">{availability.detail}</p>
		</div>
		{#if availability.available}
			{#if studio.transcribing}
				{@const progress = studio.transcribeProgress}
				<div class="surface p-3">
					<div class="flex items-center gap-3">
						<span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span>
						<span class="flex-1 text-[0.9rem] text-dim">{progress?.text ?? 'Transcribing… this can take a minute for a full song.'}</span>
						<button class="btn btn-sm" onclick={() => studio.cancelTranscription()}>Cancel</button>
					</div>
					{#if progress && progress.fraction !== null}
						<div class="mt-2.5 h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
							<div class="h-full bg-accent" style:width="{progress.fraction * 100}%"></div>
						</div>
					{/if}
				</div>
			{:else}
				<button class="btn btn-primary" onclick={() => void studio.transcribe()} disabled={studio.audioState !== 'ready'}>
					<Icon name="mic" size={14} />Transcribe the song
				</button>
				{#if studio.audioState !== 'ready'}<p class="m-0 text-[0.84rem] text-faint">Import a song first.</p>{/if}
				<p class="m-0 text-[0.82rem] text-faint">
					The song stays on this computer; only the model is downloaded (from huggingface.co). The model mishears words over loud music and can invent some during instrumental passages, so check the result before
					syncing. The language hint is in <a href="/settings" class="text-accent">Settings</a>.
				</p>
			{/if}
		{/if}
	{/if}
</Section>

{#if p.lines.length}
	<Section title="Current lyrics">
		{#snippet aside()}
			<span class="font-mono text-[0.76rem] text-faint">{p.lyricsSource ? SOURCE_LABEL[p.lyricsSource] : ''} · {studio.syncedCount}/{p.lines.length} timed</span>
		{/snippet}
		<ol class="m-0 max-h-[18rem] list-none overflow-y-auto rounded-[3px] border border-line bg-bg p-0">
			{#each p.lines as line, i (line.id)}
				<li class="flex items-baseline gap-2 border-b border-line px-2.5 py-1.5 last:border-b-0">
					<span class="w-6 shrink-0 text-right font-mono text-[0.72rem] text-faint">{i + 1}</span>
					<span class="min-w-0 flex-1 text-[0.9rem]">{line.text}</span>
					<span class="shrink-0 font-mono text-[0.74rem] {line.start === null ? 'text-faint' : 'text-accent'}">{line.start === null ? '—' : formatTime(line.start, 2)}</span>
				</li>
			{/each}
		</ol>
	</Section>
{/if}
