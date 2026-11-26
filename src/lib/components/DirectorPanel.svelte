<script lang="ts">
	import { MOODS } from '#lib/director/catalogue';
	import { listDirectors } from '#lib/director/providers';
	import { findPreset, PRESETS } from '#lib/engine/presets';
	import { studio } from '#lib/stores/studio.svelte';
	import { errorMessage, toasts } from '#lib/stores/toasts.svelte';
	import type { ColourDirection, DirectorMood, DirectorRequest, SectionLabel, Step } from '#lib/types';
	import { formatTime } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';
	import Segmented from './Segmented.svelte';
	import Slider from './Slider.svelte';

	const p = $derived(studio.project!);
	const plan = $derived(p.director);

	// start from the last request so re-directing tweaks it instead of starting over
	let request = $state<DirectorRequest>(
		$state.snapshot(studio.project!.director?.request) ?? { mood: 'cinematic', animation: 0.5, complexity: 0.4, typography: 0.4, colour: 'natural', transition: 0.5 }
	);

	const COLOUR_OPTIONS: { value: ColourDirection; label: string }[] = [
		{ value: 'natural', label: 'Natural' },
		{ value: 'warm', label: 'Warm' },
		{ value: 'cool', label: 'Cool' },
		{ value: 'mono', label: 'Mono' },
		{ value: 'vivid', label: 'Vivid' }
	];
	const moods = Object.entries(MOODS) as [DirectorMood, (typeof MOODS)[DirectorMood]][];
	const ready = $derived(studio.audioState === 'ready' && studio.analysis !== null);
	const pct = (v: number) => `${Math.round(v * 100)}%`;

	const inputs = $derived<{ label: string; state: 'ok' | 'missing' | 'optional'; detail: string; step: Step }[]>([
		{ label: 'Song', state: ready ? 'ok' : 'missing', detail: ready ? formatTime(studio.duration, 0) : studio.audioState === 'loading' ? studio.audioNote || 'Loading…' : 'Required', step: 'media' },
		{ label: 'Background', state: p.background ? 'ok' : 'optional', detail: p.background ? p.background.kind : 'Optional: used for text placement', step: 'media' },
		{
			label: 'Lyrics',
			state: studio.timed.length ? 'ok' : 'optional',
			detail: studio.timed.length ? `${studio.timed.length} timed line${studio.timed.length === 1 ? '' : 's'}` : studio.lineCount ? 'Not timed yet: placeholder text is shown' : 'None yet: placeholder text is shown',
			step: studio.lineCount ? 'sync' : 'lyrics'
		}
	]);

	const provider = listDirectors()[0];
	const LABELS: SectionLabel[] = ['intro', 'verse', 'pre-chorus', 'chorus', 'bridge', 'instrumental', 'outro'];
	/** Animations a scene can use: built-in (except the whole-song scroll) and the project's custom ones. */
	const scenePresets = $derived([...PRESETS.filter((x) => x.layout !== 'scroll'), ...p.customPresets]);
	const scrolling = $derived(studio.presetById(p.style.presetId)?.layout === 'scroll');

	function go(step: Step) {
		studio.step = step;
		studio.mode = 'studio';
	}

	let directing = $state(false);
	async function direct() {
		if (directing) return;
		directing = true;
		try {
			const result = await studio.direct(request);
			toasts.success(`Directed: ${findPreset(result.style.presetId ?? '').name}, ${result.sections.length} section${result.sections.length === 1 ? '' : 's'}.`);
		} catch (err) {
			toasts.error(errorMessage(err));
		} finally {
			directing = false;
		}
	}
</script>

<Section title="Inputs">
	<ul class="m-0 flex list-none flex-col gap-1 p-0">
		{#each inputs as item (item.label)}
			<li class="flex items-center gap-2 rounded-[3px] border border-line bg-bg px-2.5 py-1.5">
				<span class="h-1.5 w-1.5 shrink-0 rounded-full {item.state === 'ok' ? 'bg-ok' : item.state === 'missing' ? 'bg-danger' : 'bg-line-strong'}"></span>
				<span class="w-[5.4rem] shrink-0 text-[0.88rem] font-medium">{item.label}</span>
				<span class="min-w-0 flex-1 truncate text-[0.8rem] text-faint">{item.detail}</span>
				<button class="btn btn-ghost btn-sm !h-6 !px-2" onclick={() => go(item.step)}>{item.state === 'ok' ? 'Edit' : 'Add'}</button>
			</li>
		{/each}
	</ul>
</Section>

<Section title="Mood">
	<div class="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Mood">
		{#each moods as [id, mood] (id)}
			<button
				role="radio"
				aria-checked={request.mood === id}
				class="h-[2.1rem] rounded-[3px] border px-2.5 text-left text-[0.88rem] transition-colors
					{request.mood === id ? 'border-accent bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]' : 'border-line bg-bg text-dim hover:border-line-strong hover:bg-panel-2 hover:text-fg'}"
				onclick={() => (request.mood = id)}
			>
				{mood.label}
			</button>
		{/each}
	</div>
</Section>

<Section title="Direction">
	<Slider label="Animation intensity" value={request.animation} format={pct} onchange={(v) => (request.animation = v)} />
	<Slider label="Visual complexity" value={request.complexity} format={pct} onchange={(v) => (request.complexity = v)} />
	<Slider label="Typography density" value={request.typography} format={pct} onchange={(v) => (request.typography = v)} />
	<Slider label="Transition intensity" value={request.transition} format={pct} onchange={(v) => (request.transition = v)} />
	<div>
		<span class="label">Colour direction</span>
		<Segmented label="Colour direction" value={request.colour} options={COLOUR_OPTIONS} onchange={(v) => (request.colour = v)} />
	</div>
</Section>

<Section title="Direct">
	<button class="btn btn-primary !h-10 w-full justify-center text-[0.92rem] font-semibold tracking-[0.08em]" onclick={() => void direct()} disabled={!ready || directing}>
		<Icon name="spark" size={15} />{plan ? 'DIRECT AGAIN' : 'DIRECT MY VIDEO'}
	</button>
	{#if !ready}<p class="m-0 text-[0.84rem] text-warn">Import a song first. The Director works from its audio analysis.</p>{/if}
	<p class="m-0 text-[0.8rem] text-faint">
		<strong class="font-medium text-dim">{provider.name}{provider.kind === 'ai' ? '' : ', not AI'}.</strong> {provider.description} Running it replaces the current style and per-line animations.
	</p>
</Section>

{#if plan}
	<Section title="Storyboard">
		{#snippet aside()}
			<span class="rounded-[2px] border border-line-strong px-1.5 py-px font-mono text-[0.68rem] tracking-wide text-faint uppercase">{plan.source === 'ai' ? 'AI' : 'Local heuristic'}</span>
		{/snippet}
		<ol class="m-0 list-none overflow-hidden rounded-[3px] border border-line bg-bg p-0">
			{#each plan.sections as section, i (i)}
				{@const live = studio.time >= section.start && studio.time < section.end}
				{@const shared = studio.sectionPreset(i)}
				<li class="border-b border-line last:border-b-0 {live ? 'bg-sky-soft' : ''}">
					<div class="flex items-center gap-1.5 px-2 pt-1.5">
						<button class="w-[5.4rem] shrink-0 text-left font-mono text-[0.74rem] text-faint tabular-nums hover:text-fg" onclick={() => void studio.seek(section.start)} title="Jump to this scene">
							{formatTime(section.start, 0)}–{formatTime(section.end, 0)}
						</button>
						<select
							class="field !h-6 !min-h-0 min-w-0 flex-1 !py-0 !pl-1.5 !text-[0.8rem] capitalize {section.label === 'chorus' ? 'font-medium' : ''}"
							value={section.label}
							aria-label="Scene {i + 1} label"
							onchange={(e) => studio.setSectionLabel(i, e.currentTarget.value as SectionLabel)}
						>
							{#each LABELS as label (label)}<option value={label}>{label}</option>{/each}
						</select>
						<span class="w-[2.6rem] shrink-0 text-right font-mono text-[0.72rem] text-faint">{section.lineCount} ln</span>
						<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6" onclick={() => void studio.previewSection(i)} disabled={!ready} aria-label="Play scene {i + 1}" title="Play this scene and stop at its end">
							<Icon name="play" size={11} filled />
						</button>
						<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6" onclick={() => studio.mergeSection(i)} disabled={i === plan.sections.length - 1} aria-label="Merge scene {i + 1} with the next" title="Merge with the next scene">
							<Icon name="merge" size={11} />
						</button>
					</div>
					<div class="flex items-center gap-1.5 px-2 pt-1 pb-1.5">
						<span class="h-1 w-[5.4rem] shrink-0 overflow-hidden rounded-full bg-line" title="Loudness {pct(section.energy)}">
							<span class="block h-full {section.label === 'chorus' ? 'bg-accent-2' : 'bg-accent'}" style="width: {section.energy * 100}%"></span>
						</span>
						<select
							class="field !h-6 !min-h-0 min-w-0 flex-1 !py-0 !pl-1.5 !text-[0.8rem]"
							value={shared ?? '__mixed'}
							disabled={!section.lineCount || scrolling}
							aria-label="Scene {i + 1} animation"
							title={scrolling ? 'The Scroll preset animates the whole song, so scenes cannot have their own animation' : section.lineCount ? 'Animation for every line of this scene' : 'No lyric lines in this scene'}
							onchange={(e) => studio.setSectionPreset(i, e.currentTarget.value || null)}
						>
							{#if shared === null}<option value="__mixed" disabled>Mixed</option>{/if}
							<option value="">Project: {studio.presetById(p.style.presetId)?.name ?? 'preset'}</option>
							{#each scenePresets as preset (preset.id)}<option value={preset.id}>{preset.name}</option>{/each}
						</select>
					</div>
				</li>
			{/each}
		</ol>
		<div class="flex items-center justify-between gap-2">
			<span class="text-[0.8rem] text-faint">Scenes share the timeline: an animation set here becomes each line's own.</span>
			<button class="btn btn-sm shrink-0" onclick={() => studio.splitSectionAtPlayhead()} title="Cut the scene under the playhead in two"><Icon name="scissors" size={12} />Split at playhead</button>
		</div>
		{#if plan.placement}
			<p class="m-0 text-[0.82rem] text-dim"><strong class="font-medium">Text placement:</strong> {plan.placement.reason}</p>
		{/if}
		<ul class="m-0 flex list-disc flex-col gap-1 pl-4 text-[0.8rem] text-faint">
			{#each plan.notes as note (note)}<li>{note}</li>{/each}
		</ul>
		<div class="flex items-center justify-between gap-2">
			<button class="btn btn-sm" onclick={() => studio.revertDirector()} disabled={!studio.canRevertDirector} title="Restore the style and line animations from before the Director ran (this session only)">
				<Icon name="undo" size={12} />Revert
			</button>
			<button class="btn btn-sm btn-primary" onclick={() => go('style')}>Refine in Studio<Icon name="right" size={12} /></button>
		</div>
	</Section>
{/if}
