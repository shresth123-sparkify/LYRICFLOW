<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Toggle from '#lib/components/Toggle.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { storageEstimate } from '#lib/db';
	import { detectSupport, planUsable, type ExportSupport } from '#lib/export/exporter';
	import { LOCAL_MODELS, sizeLabel, probeGpuOnce } from '#lib/lyrics/local-models';
	import { resolveTranscriber } from '#lib/lyrics/transcribe';
	import { settings } from '#lib/stores/settings.svelte';
	import { errorMessage } from '#lib/stores/toasts.svelte';
	import { formatBytes } from '#lib/utils/format';

	const t = $derived(settings.value.transcription);
	/** Bumped when the WebGPU probe has answered, so the status below is recomputed. */
	let probed = $state(0);
	void probeGpuOnce().then(() => probed++);
	const availability = $derived((void probed, resolveTranscriber(t).availability()));
	let testing = $state(false);
	let testResult = $state<{ ok: boolean; text: string } | null>(null);
	let support = $state<ExportSupport | null>(null);
	let storage = $state<{ usage: number; quota: number } | null>(null);
	let ffmpeg = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	let ffmpegError = $state('');
	let saveTimer: ReturnType<typeof setTimeout> | null = null;

	onMount(async () => {
		support = await detectSupport(1920, 1080);
		storage = await storageEstimate();
	});

	function changed() {
		testResult = null;
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => void settings.save(), 400);
	}

	async function test() {
		testing = true;
		testResult = null;
		try {
			testResult = { ok: true, text: await resolveTranscriber($state.snapshot(t)).test(AbortSignal.timeout(10000)) };
		} catch (err) {
			testResult = { ok: false, text: errorMessage(err) };
		} finally {
			testing = false;
		}
	}

	async function loadEngine() {
		ffmpeg = 'loading';
		try {
			await (await import('#lib/media/ffmpeg')).loadFFmpeg();
			ffmpeg = 'ready';
		} catch (err) {
			ffmpeg = 'error';
			ffmpegError = errorMessage(err);
		}
	}

	const CODECS: Record<string, string> = { avc: 'H.264', vp9: 'VP9', vp8: 'VP8', av1: 'AV1', aac: 'AAC', opus: 'Opus', vorbis: 'Vorbis' };
	const planText = (f: 'mp4' | 'webm') => {
		const plan = support?.[f];
		if (!plan) return '…';
		return planUsable(plan) ? `${CODECS[plan.video!]} + ${CODECS[plan.audio!]}` : `unavailable (${plan.video ? '' : 'no video encoder'}${!plan.video && !plan.audio ? ', ' : ''}${plan.audio ? '' : 'no audio encoder'})`;
	};
</script>

<svelte:head><title>Settings — LYRICFLOW</title></svelte:head>

<div class="page">
	<header class="flex h-12 items-center gap-3 border-b border-line px-5">
		<a href="/" class="btn btn-ghost btn-icon btn-sm no-underline" aria-label="Back to projects"><Icon name="left" size={15} /></a>
		<Wordmark small />
	</header>

	<div class="page-inner !max-w-[46rem]">
		<h1 class="page-title">Settings</h1>

		<section class="surface mt-6 p-5">
			<div class="flex items-center justify-between gap-3">
				<h2 class="text-[1.05rem]">Automatic transcription</h2>
				<span class="flex items-center gap-1.5 font-mono text-[0.76rem] {availability.available ? 'text-ok' : 'text-faint'}">
					<span class="h-1.5 w-1.5 rounded-full {availability.available ? 'bg-ok' : 'bg-faint'}"></span>{availability.available ? 'Ready' : 'Not available'}
				</span>
			</div>
			<p class="mt-2 text-[0.92rem] text-dim">
				Recognising sung words needs a speech-to-text model; browsers do not ship one. LYRICFLOW runs a speech model (Whisper, or NVIDIA Parakeet for English) inside this browser, so the song is never uploaded. The result is a draft to correct,
				and pasting lyrics or importing an LRC/SRT file works without any model.
			</p>

				<div class="mt-4 grid gap-1.5" role="radiogroup" aria-label="Speech model">
					{#each LOCAL_MODELS as m (m.id)}
						<label class="flex cursor-pointer items-baseline gap-2.5 rounded-[3px] border px-3 py-2 {t.localModel === m.id ? 'border-accent' : 'border-line'}">
							<input type="radio" name="stt-local-model" class="translate-y-[1px] accent-(--color-accent)" value={m.id} bind:group={t.localModel} onchange={changed} />
							<span class="min-w-0 flex-1">
								<span class="text-[0.92rem] font-medium">{m.label}</span>
								<span class="block text-[0.84rem] text-dim">{m.summary}</span>
							</span>
							<span class="shrink-0 font-mono text-[0.76rem] text-faint">{sizeLabel(m.webgpu.megabytes)} GPU{m.wasm ? ` · ${sizeLabel(m.wasm.megabytes)} CPU` : ''}</span>
						</label>
					{/each}
				</div>
				<div class="mt-3 sm:w-1/2">
					<label class="label" for="stt-lang">Language hint <span class="text-faint">(optional, e.g. en, hi, es)</span></label>
					<input id="stt-lang" class="field font-mono text-[0.9rem]" bind:value={t.language} oninput={changed} placeholder="auto" maxlength="5" spellcheck="false" autocomplete="off" />
				</div>
			<div class="mt-4 flex flex-wrap items-center gap-3">
				<button class="btn" onclick={() => void test()} disabled={!availability.available || testing}>
					<Icon name="cpu" size={13} />{testing ? 'Checking…' : 'Check this browser'}
				</button>
				{#if testResult}
					<span class="text-[0.88rem] {testResult.ok ? 'text-ok' : 'text-danger'}">{testResult.text}</span>
				{:else if !availability.available}
					<span class="text-[0.88rem] text-faint">{availability.detail}</span>
				{/if}
			</div>
			<p class="mt-3 text-[0.82rem] text-faint">
				The song never leaves this computer. The model itself is downloaded from huggingface.co the first time it is used and then kept by the browser; with no language hint, Whisper detects the language itself. The three
				Whisper models are multilingual; Parakeet is English only and ignores the hint. All of them were trained on speech, so over loud music they mishear and can invent words during instrumental passages.
			</p>
		</section>

		<section class="surface mt-4 p-5">
			<h2 class="text-[1.05rem]">Rendering engines</h2>
			<p class="mt-2 text-[0.92rem] text-dim">What this browser can do. Frames are encoded with the browser's own WebCodecs encoders; FFmpeg (WebAssembly) fills the gaps.</p>
			<dl class="m-0 mt-3 grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2 text-[0.9rem]">
				<dt class="text-faint">WebCodecs</dt>
				<dd class="m-0">{support ? (support.webcodecs ? 'Available' : 'Not available: video cannot be rendered in this browser') : '…'}</dd>
				<dt class="text-faint">MP4 export</dt>
				<dd class="m-0 font-mono text-[0.85rem]">{planText('mp4')}</dd>
				<dt class="text-faint">WebM export</dt>
				<dd class="m-0 font-mono text-[0.85rem]">{planText('webm')}</dd>
				<dt class="text-faint">FFmpeg (WASM)</dt>
				<dd class="m-0">
					{#if ffmpeg === 'ready'}<span class="text-ok">Loaded and working</span>
					{:else if ffmpeg === 'loading'}Loading (about 32 MB)…
					{:else if ffmpeg === 'error'}<span class="text-danger">Failed to load: {ffmpegError}</span>
					{:else}
						Loaded on demand for unsupported audio formats and WebM → MP4 conversion.
						<button class="ml-1 text-accent underline" onclick={() => void loadEngine()}>Load now to check</button>
					{/if}
				</dd>
			</dl>
		</section>

		<section class="surface mt-4 p-5">
			<h2 class="text-[1.05rem]">Projects and storage</h2>
			<div class="mt-2">
				<Toggle
					label="Save automatically"
					hint="Changes are written to this browser's storage a moment after you make them."
					checked={settings.value.autosave}
					onchange={(v) => {
						settings.value.autosave = v;
						void settings.save();
					}}
				/>
			</div>
			<p class="mt-3 text-[0.9rem] text-dim">
				Projects, songs and backgrounds are kept in this browser's IndexedDB. Nothing is uploaded.
				{#if storage}Currently using <span class="font-mono text-[0.85rem]">{formatBytes(storage.usage)}</span> of about <span class="font-mono text-[0.85rem]">{formatBytes(storage.quota)}</span> available to this site.{/if}
			</p>
		</section>
	</div>
</div>
