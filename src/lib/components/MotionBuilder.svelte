<script lang="ts">
	import { EASE_OPTIONS, MOTION_FIELDS, type MotionKey } from '#lib/animation/custom';
	import type { AnimationPreset, Motion } from '#lib/engine/presets';
	import { studio } from '#lib/stores/studio.svelte';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';
	import Segmented from './Segmented.svelte';
	import Slider from './Slider.svelte';
	import Toggle from './Toggle.svelte';

	let { id, onclose }: { id: string; onclose: () => void } = $props();

	const preset = $derived(studio.project!.customPresets.find((c) => c.id === id) ?? null);
	const edit = (change: (draft: AnimationPreset) => void) => studio.updateCustomPreset(id, change);

	// "Animate" combines unit and layout into the three levels people think in
	type Level = 'line' | 'word' | 'char' | 'single';
	const level = $derived<Level>(!preset ? 'word' : preset.layout === 'single' ? 'single' : preset.unit === 'char' ? 'char' : preset.timing === 'line' && !preset.enter.stagger ? 'line' : 'word');
	function setLevel(next: Level) {
		edit((d) => {
			d.layout = next === 'single' ? 'single' : 'block';
			d.unit = next === 'char' ? 'char' : 'word';
			if (next === 'line') {
				d.timing = 'line';
				delete d.enter.stagger;
				delete d.exit.stagger;
			} else if (next === 'single') d.timing = 'sync';
			else if (d.timing === 'line' && !d.enter.stagger) d.enter.stagger = next === 'char' ? 0.02 : 0.08;
		});
	}

	const PHASES: { key: 'enter' | 'main' | 'exit'; title: string; note: string }[] = [
		{ key: 'enter', title: 'Entrance', note: 'Where the text comes from. It ends at rest.' },
		{ key: 'main', title: 'Main', note: 'What the text drifts towards while it is on screen.' },
		{ key: 'exit', title: 'Exit', note: 'Where the text goes when the line ends.' }
	];

	function value(phase: 'enter' | 'main' | 'exit', key: MotionKey, neutral: number): number {
		return preset?.[phase]?.[key] ?? neutral;
	}

	function setValue(phase: 'enter' | 'main' | 'exit', key: MotionKey, v: number, neutral: number) {
		edit((d) => {
			const motion: Motion = d[phase] ?? { duration: 1, ease: 'none' };
			if (v === neutral) delete motion[key];
			else motion[key] = v;
			if (phase === 'main') {
				// a main motion with no values is no main motion
				const any = MOTION_FIELDS.some((f) => f.key !== 'o' && motion[f.key] !== undefined);
				if (any) d.main = motion;
				else delete d.main;
			} else d[phase] = motion;
		});
	}

	const seconds = (v: number) => `${v.toFixed(2)} s`;
</script>

{#if !preset}
	<div class="p-4 text-[0.9rem] text-faint">This animation no longer exists. <button class="btn btn-sm ml-2" onclick={onclose}>Back</button></div>
{:else}
	<div class="flex items-center gap-2 border-b border-line px-3 py-2">
		<button class="btn btn-ghost btn-icon btn-sm" onclick={onclose} aria-label="Back to style" title="Back to style"><Icon name="left" size={14} /></button>
		<span class="eyebrow">Motion builder</span>
		<span class="flex-1"></span>
		<button class="btn btn-sm" onclick={() => void studio.auditionLine()} disabled={studio.audioState !== 'ready'} title="Play a lyric line with this animation"><Icon name="play" size={11} filled />Play a line</button>
	</div>

	<Section title="Animation">
		<div>
			<label class="label" for="builder-name">Name</label>
			<input id="builder-name" class="field" value={preset.name} maxlength="40" oninput={(e) => edit((d) => (d.name = e.currentTarget.value.slice(0, 40) || 'Custom'))} />
		</div>
		<div>
			<span class="label">Animate</span>
			<Segmented
				label="Animate"
				value={level}
				options={[
					{ value: 'line', label: 'Line', title: 'The whole line moves together' },
					{ value: 'word', label: 'Words', title: 'Word by word' },
					{ value: 'char', label: 'Letters', title: 'Letter by letter' },
					{ value: 'single', label: 'One word', title: 'One big word on screen at a time' }
				]}
				onchange={setLevel}
			/>
		</div>
		{#if level === 'word' || level === 'char'}
			<div>
				<span class="label">Reveal</span>
				<Segmented
					label="Reveal"
					value={preset.timing}
					options={[
						{ value: 'line', label: 'When the line starts', title: 'Units follow each other by the stagger time' },
						{ value: 'sync', label: 'As each word is sung', title: 'Each word arrives at its own time in the song' }
					]}
					onchange={(v) => edit((d) => (d.timing = v))}
				/>
			</div>
		{/if}
		<div>
			<label class="label" for="builder-highlight">Sung-word highlight</label>
			<select id="builder-highlight" class="field" value={preset.highlight} onchange={(e) => edit((d) => (d.highlight = e.currentTarget.value as AnimationPreset['highlight']))}>
				<option value="none">None</option>
				<option value="color">Colour change</option>
				<option value="fill">Karaoke fill</option>
				<option value="pop">Colour and pop</option>
				<option value="glow">Glow</option>
			</select>
		</div>
		<Toggle label="Masked reveal" hint="Text slides in from behind an invisible edge" checked={Boolean(preset.mask)} onchange={(v) => edit((d) => (v ? (d.mask = true) : delete d.mask))} />
		<Toggle label="Typing caret" hint="A blinking cursor follows the last letter" checked={Boolean(preset.caret)} onchange={(v) => edit((d) => (v ? (d.caret = true) : delete d.caret))} />
		<Toggle label="Glitch on entry" hint="A short RGB split as each unit arrives" checked={Boolean(preset.glitch)} onchange={(v) => edit((d) => (v ? (d.glitch = true) : delete d.glitch))} />
	</Section>

	{#each PHASES as phase (phase.key)}
		{@const motion = preset[phase.key]}
		<Section title={phase.title}>
			<p class="m-0 text-[0.8rem] text-faint">{phase.note}</p>
			{#if phase.key !== 'main' && motion}
				<div class="grid grid-cols-2 gap-3">
					<Slider label="Duration" value={motion.duration} min={0.02} max={3} step={0.01} format={seconds} onchange={(v) => edit((d) => (d[phase.key]!.duration = v))} />
					<div>
						<label class="label" for="builder-ease-{phase.key}">Easing</label>
						<select id="builder-ease-{phase.key}" class="field" value={motion.ease} onchange={(e) => edit((d) => (d[phase.key]!.ease = e.currentTarget.value))}>
							{#each EASE_OPTIONS as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
						</select>
					</div>
				</div>
				{#if preset.timing === 'line' && level !== 'line' && level !== 'single'}
					<Slider
						label="Stagger"
						value={motion.stagger ?? 0}
						min={0}
						max={0.5}
						step={0.005}
						format={seconds}
						onchange={(v) => edit((d) => (v > 0 ? (d[phase.key]!.stagger = v) : delete d[phase.key]!.stagger))}
					/>
				{/if}
				{#if phase.key === 'enter' && preset.timing === 'line'}
					<Slider label="Delay" value={motion.delay ?? 0} min={0} max={2} step={0.01} format={seconds} onchange={(v) => edit((d) => (v > 0 ? (d.enter.delay = v) : delete d.enter.delay))} />
				{/if}
			{/if}
			<div class="grid grid-cols-2 gap-x-3 gap-y-3" data-phase={phase.key}>
				{#each MOTION_FIELDS.filter((f) => phase.key !== 'main' || f.key !== 'o') as field (field.key)}
					<Slider
						label={field.label}
						value={value(phase.key, field.key, field.neutral)}
						min={field.min}
						max={field.max}
						step={field.step}
						format={field.format}
						onchange={(v) => setValue(phase.key, field.key, v, field.neutral)}
					/>
				{/each}
			</div>
		</Section>
	{/each}

	<Section title="Manage">
		<div class="flex justify-between gap-2">
			<button class="btn btn-sm" onclick={() => studio.createCustomPreset(id)} title="Make a copy to try a variation"><Icon name="copy" size={12} />Duplicate</button>
			<button
				class="btn btn-sm btn-danger"
				onclick={() => {
					studio.deleteCustomPreset(id);
					onclose();
				}}
				title="Lines and clips that use it go back to the project preset"
			>
				<Icon name="trash" size={12} />Delete animation
			</button>
		</div>
	</Section>
{/if}
