<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { page } from '$app/state';
	import DirectorPanel from '#lib/components/DirectorPanel.svelte';
	import ExportPanel from '#lib/components/ExportPanel.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import LyricsPanel from '#lib/components/LyricsPanel.svelte';
	import MotionPanel from '#lib/components/MotionPanel.svelte';
	import MediaPanel from '#lib/components/MediaPanel.svelte';
	import Preview from '#lib/components/Preview.svelte';
	import StylePanel from '#lib/components/StylePanel.svelte';
	import SyncPanel from '#lib/components/SyncPanel.svelte';
	import Timeline from '#lib/components/Timeline.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { studio } from '#lib/stores/studio.svelte';
	import type { Step } from '#lib/types';

	const id = $derived(page.params.id ?? '');
	$effect(() => {
		const target = id;
		// the home page may already have opened this project (and started importing a dropped song)
		if (target && untrack(() => studio.project?.id) !== target) untrack(() => void studio.open(target));
	});
	onDestroy(() => void studio.close());

	const p = $derived(studio.project);

	// timeline height: drag the bar above it; remembered on this device
	const TIMELINE_KEY = 'lyricflow:timeline-height';
	let timelineHeight = $state(256);
	try {
		const saved = Number(localStorage.getItem(TIMELINE_KEY));
		if (saved >= 120 && saved <= 900) timelineHeight = saved;
	} catch {
		/* storage unavailable: keep the default */
	}
	function resizeTimeline(e: PointerEvent) {
		const target = e.currentTarget as HTMLElement;
		target.setPointerCapture(e.pointerId);
		const originY = e.clientY;
		const origin = timelineHeight;
		const move = (ev: PointerEvent) => (timelineHeight = Math.round(Math.max(120, Math.min(window.innerHeight * 0.65, origin + originY - ev.clientY))));
		const up = () => {
			target.removeEventListener('pointermove', move);
			target.removeEventListener('pointerup', up);
			target.removeEventListener('pointercancel', up);
			try {
				localStorage.setItem(TIMELINE_KEY, String(timelineHeight));
			} catch {
				/* not remembered */
			}
		};
		target.addEventListener('pointermove', move);
		target.addEventListener('pointerup', up);
		target.addEventListener('pointercancel', up);
	}

	const STEPS: { id: Step; label: string; icon: IconName }[] = [
		{ id: 'media', label: 'Media', icon: 'music' },
		{ id: 'lyrics', label: 'Lyrics', icon: 'text' },
		{ id: 'sync', label: 'Sync', icon: 'clock' },
		{ id: 'style', label: 'Style', icon: 'sliders' },
		{ id: 'motion', label: 'Motion', icon: 'diamond' },
		{ id: 'export', label: 'Export', icon: 'film' }
	];
	const stepIndex = $derived(STEPS.findIndex((s) => s.id === studio.step));
	const next = $derived(STEPS[stepIndex + 1]);
	const SAVE_TEXT = { saved: 'Saved', dirty: 'Unsaved changes', saving: 'Saving…', error: 'Save failed' } as const;

	/** What still has to happen in the current step before moving on makes sense. */
	const hint = $derived.by(() => {
		if (!p) return '';
		if (studio.step === 'media' && !studio.stepDone.media) return 'Import a song to continue.';
		if (studio.step === 'lyrics' && !studio.stepDone.lyrics) return 'Add lyrics to continue.';
		if (studio.step === 'sync' && !studio.stepDone.sync) return `${studio.lineCount - studio.syncedCount} line(s) still need timing.`;
		return '';
	});

	function keydown(e: KeyboardEvent) {
		if (!p) return;
		const el = e.target as HTMLElement;
		const typing = el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'color'].includes((el as HTMLInputElement).type));
		const mod = e.ctrlKey || e.metaKey;

		if (mod && e.key.toLowerCase() === 's') {
			e.preventDefault();
			void studio.save(true);
			return;
		}
		if (typing || document.querySelector('dialog[open]')) return;
		if (mod && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) studio.redo();
			else studio.undo();
			return;
		}
		if (mod && e.key.toLowerCase() === 'y') {
			e.preventDefault();
			studio.redo();
			return;
		}
		if (mod && e.key.toLowerCase() === 'd') {
			e.preventDefault();
			studio.duplicateSelection();
			return;
		}
		if (mod || e.altKey) return;

		if (studio.tapping) {
			if (e.key === ' ' || e.key === 'Enter') {
				e.preventDefault();
				if (!e.repeat) studio.tap();
			} else if (e.key.toLowerCase() === 'g') studio.tapGap();
			else if (e.key === 'Backspace') studio.untap();
			else if (e.key === 'Escape') {
				studio.stopTapping();
				studio.pause();
			}
			return;
		}
		if (e.key === ' ') {
			e.preventDefault();
			// a focused button would otherwise be "clicked" by the same key press
			if (el.tagName === 'BUTTON') el.blur();
			studio.toggle();
		} else if (e.key === 'ArrowLeft') {
			if (el.tagName === 'INPUT') return;
			studio.nudge(e.shiftKey ? -5 : -1);
		} else if (e.key === 'ArrowRight') {
			if (el.tagName === 'INPUT') return;
			studio.nudge(e.shiftKey ? 5 : 1);
		} else if (e.key === 'Home') void studio.seek(0);
		else if ((e.key === 'Delete' || e.key === 'Backspace') && studio.hasSelection) {
			e.preventDefault();
			studio.deleteSelection();
		} else if (e.key.toLowerCase() === 's') studio.splitSelection();
		else if (e.key.toLowerCase() === 'm' && studio.selectedId) studio.mergeLineWithNext(studio.selectedId);
		else if (e.key === 'Escape') studio.select(null);
		else if (e.key.toLowerCase() === 'f') document.querySelector<HTMLButtonElement>('[aria-label="Fullscreen preview"]')?.click();
	}
</script>

<svelte:window onkeydown={keydown} />
<svelte:head><title>{p ? `${p.name} — LYRICFLOW` : 'LYRICFLOW'}</title></svelte:head>

{#if studio.loadError}
	<div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
		<p class="m-0 max-w-md text-[1rem] text-dim">{studio.loadError}</p>
		<a href="/" class="btn no-underline"><Icon name="left" size={13} />All projects</a>
	</div>
{:else if !p}
	<div class="flex h-full items-center justify-center text-faint">Opening project…</div>
{:else}
	<div class="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]">
		<header class="flex h-12 min-w-0 items-center gap-3 border-b max-sm:gap-1.5 border-line bg-panel px-3">
			<a href="/" class="btn btn-ghost btn-icon btn-sm no-underline" aria-label="All projects" title="All projects"><Icon name="left" size={15} /></a>
			<span class="max-lg:hidden"><Wordmark small /></span>
			<span class="h-5 w-px bg-line-strong max-lg:hidden"></span>
			<input
				class="w-[13rem] min-w-0 shrink max-sm:w-0 max-sm:flex-1 rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-[0.95rem] font-medium hover:border-line focus:border-accent focus:outline-none"
				bind:value={p.name}
				oninput={() => studio.touch()}
				aria-label="Project name"
				maxlength="80"
			/>

			<div class="flex shrink-0 overflow-hidden rounded-[3px] border border-line bg-bg" role="tablist" aria-label="Workspace">
				{#each [['director', 'Director', 'spark'], ['studio', 'Studio', 'layers']] as const as [mode, label, icon] (mode)}
					<button
						role="tab"
						aria-selected={studio.mode === mode}
						class="flex h-8 items-center gap-1.5 border-r border-line px-3 text-[0.86rem] transition-colors last:border-r-0
							{studio.mode === mode ? 'bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]' : 'text-dim hover:bg-panel-2 hover:text-fg'}"
						onclick={() => (studio.mode = mode)}
					>
						<Icon name={icon} size={13} /><span class="max-sm:hidden">{label}</span>
					</button>
				{/each}
			</div>

			<nav class="mx-auto flex shrink-0 items-center max-sm:mx-0 {studio.mode === 'director' ? 'invisible' : ''}" aria-label="Workflow" inert={studio.mode === 'director'}>
				{#each STEPS as step, i (step.id)}
					{#if i > 0}<span class="h-px w-4 bg-line-strong max-md:w-2 max-sm:w-1"></span>{/if}
					<button
						class="flex h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[0.88rem] max-sm:px-1.5 transition-colors
							{studio.step === step.id ? 'border-accent bg-accent-soft font-medium text-fg' : 'border-transparent text-dim hover:bg-panel-2 hover:text-fg'}"
						aria-current={studio.step === step.id ? 'step' : undefined}
						onclick={() => (studio.step = step.id)}
					>
						<span
							class="flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full font-mono text-[0.68rem]
								{studio.stepDone[step.id] ? 'bg-ok/20 text-ok' : studio.step === step.id ? 'bg-accent text-white' : 'bg-line-strong text-dim'}"
						>
							{#if studio.stepDone[step.id]}<Icon name="check" size={10} />{:else}{i + 1}{/if}
						</span>
						<span class="max-md:hidden">{step.label}</span>
					</button>
				{/each}
			</nav>

			<span class="flex items-center gap-1.5 font-mono text-[0.76rem] {studio.saveState === 'error' ? 'text-danger' : 'text-faint'}" role="status">
				<span class="h-1.5 w-1.5 rounded-full {studio.saveState === 'saved' ? 'bg-ok' : studio.saveState === 'error' ? 'bg-danger' : 'bg-warn'}"></span>
				<span class="max-sm:hidden">{SAVE_TEXT[studio.saveState]}</span>
			</span>
		</header>

		<div class="grid min-h-0 grid-cols-[25.5rem_minmax(0,1fr)] max-lg:grid-cols-[21rem_minmax(0,1fr)] max-md:grid-cols-1 max-md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
			<aside class="flex min-h-0 flex-col border-r border-line bg-panel max-md:order-2 max-md:border-t max-md:border-r-0">
				<div class="min-h-0 flex-1 overflow-y-auto">
					{#if studio.mode === 'director'}<DirectorPanel />
					{:else if studio.step === 'media'}<MediaPanel />
					{:else if studio.step === 'lyrics'}<LyricsPanel />
					{:else if studio.step === 'sync'}<SyncPanel />
					{:else if studio.step === 'style'}<StylePanel />
					{:else if studio.step === 'motion'}<MotionPanel />
					{:else}<ExportPanel />{/if}
				</div>
				{#if next && studio.mode === 'studio'}
					<div class="flex shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-2.5">
						<span class="min-w-0 truncate text-[0.82rem] text-faint">{hint}</span>
						<button class="btn btn-sm shrink-0 {hint ? '' : 'btn-primary'}" onclick={() => (studio.step = next.id)}>
							{next.label}<Icon name="right" size={12} />
						</button>
					</div>
				{/if}
			</aside>

			<main class="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_var(--timeline)] max-md:order-1 max-md:grid-rows-[minmax(0,1fr)_8rem]" style="--timeline: {timelineHeight}px">
				<Preview />
				<div class="relative min-h-0 border-t border-line">
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div class="absolute inset-x-0 -top-[3px] z-30 h-[6px] cursor-ns-resize hover:bg-accent/50 max-md:hidden" title="Drag to resize the timeline" onpointerdown={resizeTimeline}></div>
					<Timeline />
				</div>
			</main>
		</div>
	</div>
{/if}
