<script lang="ts">
	import { FONTS, findFont } from '#lib/engine/fonts';
	import { PRESETS } from '#lib/engine/presets';
	import { settings } from '#lib/stores/settings.svelte';
	import { studio } from '#lib/stores/studio.svelte';
	import { toasts } from '#lib/stores/toasts.svelte';
	import type { Align, BgFit, BgMotion } from '#lib/types';
	import { formatTime } from '#lib/utils/format';
	import ColorField from './ColorField.svelte';
	import Icon from './Icon.svelte';
	import MotionBuilder from './MotionBuilder.svelte';
	import Section from './Section.svelte';
	import Segmented from './Segmented.svelte';
	import Slider from './Slider.svelte';
	import Toggle from './Toggle.svelte';

	const s = $derived(studio.project!.style);
	const font = $derived(findFont(s.fontFamily));
	const set = studio.setStyle.bind(studio);
	const percent = (v: number) => `${Math.round(v * 100)}%`;
	const selected = $derived(studio.project!.lines.find((l) => l.id === studio.selectedId) ?? null);
	const overrides = $derived(studio.project!.lines.filter((l) => l.presetId).length);
	const clip = $derived(studio.project!.clips.find((c) => c.id === studio.selectedClipId) ?? null);
	const custom = $derived(studio.project!.customPresets);
	/** Every preset a line or clip can use: built-in (except scrolling) and custom. */
	const perItem = $derived([...PRESETS.filter((x) => x.layout !== 'scroll'), ...custom]);
	const scrolling = $derived(PRESETS.find((x) => x.id === s.presetId)?.layout === 'scroll');
	/** Id of the custom animation open in the motion builder, or null for the normal panel. */
	let building = $state<string | null>(null);
	function build() {
		building = studio.createCustomPreset();
	}

	const imported = $derived(studio.project!.fonts);
	const isVideo = $derived(studio.project!.background?.kind === 'video');
	/** Length of the video background in seconds (60 until it has loaded). */
	const videoLength = $derived(Math.max(1, Math.floor(((studio.background?.kind === 'video' ? studio.background.source.duration : 0) || 60) * 10) / 10));
	let fontInput = $state<HTMLInputElement>();
	function pickFont(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (file) void studio.importFont(file);
	}
	const signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

	/** Built-in presets with the starred ones first (the rest keep their order). */
	const ordered = $derived([...PRESETS.filter((x) => settings.isFavourite(x.id)), ...PRESETS.filter((x) => !settings.isFavourite(x.id))]);
	/** Library animations that are not in this project yet. */
	const shelf = $derived(settings.value.library.filter((x) => !custom.some((c) => c.id === x.id)));
	function keep(id: string) {
		const preset = custom.find((c) => c.id === id);
		if (!preset) return;
		if (settings.saveToLibrary(preset)) toasts.success(`"${preset.name}" saved to your library. It can be added to any project.`);
		else toasts.error('The library is full (64 animations). Remove one first.');
	}

	const WEIGHT_NAMES: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };
	const SWATCHES: [string, string][] = [
		['#ffffff', '#7c9cff'],
		['#ffffff', '#b08cff'],
		['#fff7e8', '#ffb347'],
		['#f2fff9', '#3ecf8e'],
		['#ffffff', '#ff5c8a'],
		['#e8f4ff', '#22d3ee'],
		['#fffbe0', '#ffe14d']
	];
</script>

{#if building}
	<MotionBuilder id={building} onclose={() => (building = null)} />
{:else}
<Section title="Animation preset">
	<div class="grid grid-cols-2 gap-1.5">
		{#each ordered as preset (preset.id)}
			{@const fav = settings.isFavourite(preset.id)}
			<div class="group relative flex">
			<button
				class="w-full rounded-[3px] border p-2.5 pr-6 text-left transition-colors
					{s.presetId === preset.id ? 'border-accent bg-accent-soft shadow-[inset_0_-2px_0_var(--accent)]' : 'border-line bg-bg hover:border-line-strong hover:bg-panel-2'}"
				aria-pressed={s.presetId === preset.id}
				onclick={() => studio.applyPreset(preset.id)}
			>
				<span class="block text-[0.92rem] font-medium">{preset.name}</span>
				<span class="mt-0.5 block text-[0.78rem] leading-snug text-faint">{preset.description}</span>
			</button>
			<button
				class="absolute top-1.5 right-1.5 {fav ? 'text-warn' : 'text-faint opacity-0 group-hover:opacity-100 focus-visible:opacity-100'} hover:text-warn"
				onclick={() => settings.toggleFavourite(preset.id)}
				aria-label="{fav ? 'Remove' : 'Add'} {preset.name} {fav ? 'from' : 'to'} favourites"
				title={fav ? 'Favourite: listed first. Click to remove.' : 'Add to favourites (listed first)'}
			>
				<Icon name="star" size={12} filled={fav} />
			</button>
			</div>
		{/each}
	</div>
	<div class="flex items-center justify-between gap-2">
		<span class="eyebrow">Custom animations</span>
		<button class="btn btn-sm" onclick={build} title="Start a new animation from the current preset and open the motion builder"><Icon name="plus" size={11} />New from current</button>
	</div>
	{#if custom.length}
		<ul class="m-0 flex list-none flex-col gap-1 p-0">
			{#each custom as preset (preset.id)}
				<li class="flex items-stretch overflow-hidden rounded-[3px] border {s.presetId === preset.id ? 'border-accent bg-accent-soft' : 'border-line bg-bg'}">
					<button class="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-[0.9rem] hover:bg-panel-2" aria-pressed={s.presetId === preset.id} onclick={() => studio.applyPreset(preset.id)}>
						<span>{preset.name}</span>
					</button>
					<button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-fg" onclick={() => keep(preset.id)} aria-label="Save {preset.name} to the library" title="Save to the library, for use in other projects">
							<Icon name="library" size={12} />
						</button>
						<button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-fg" onclick={() => (building = preset.id)} aria-label="Edit {preset.name}" title="Open in the motion builder">
						<Icon name="edit" size={12} />
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="m-0 text-[0.8rem] text-faint">Build your own entrance, main and exit motion. Custom animations are saved in this project and can be used by any line or text clip.</p>
	{/if}
	{#if shelf.length}
		<span class="eyebrow">Library</span>
		<ul class="m-0 flex list-none flex-col gap-1 p-0">
			{#each shelf as preset (preset.id)}
				<li class="flex items-stretch overflow-hidden rounded-[3px] border border-line bg-bg">
					<span class="min-w-0 flex-1 truncate px-2.5 py-1.5 text-[0.9rem] text-dim">{preset.name}</span>
					<button class="flex items-center gap-1 border-l border-line px-2 text-[0.8rem] text-dim hover:bg-panel-2 hover:text-fg" onclick={() => studio.addLibraryPreset(preset)} title="Add this animation to the project and use it"><Icon name="plus" size={11} />Use</button>
					<button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-danger" onclick={() => settings.removeFromLibrary(preset.id)} aria-label="Remove {preset.name} from the library" title="Remove from the library (projects that use it keep their copy)">
						<Icon name="trash" size={12} />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<p class="m-0 text-[0.8rem] text-faint">Choosing a built-in preset also sets its typography and position. Everything below can be changed afterwards.</p>
	<Slider label="Animation speed" value={s.speed} min={0.5} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onchange={(v) => set({ speed: v })} />
</Section>

<Section title="Line animation">
	{#snippet aside()}
		{#if overrides}
			<button class="btn btn-ghost btn-sm" onclick={() => studio.clearLinePresets()} title="Make every line follow the project preset">Clear {overrides}</button>
		{/if}
	{/snippet}
	{#if scrolling}
		<p class="m-0 text-[0.8rem] text-faint">The Scroll preset animates the whole song as one list, so lines cannot have their own animation.</p>
	{:else if selected}
		<div>
			<label class="label" for="line-preset">“{selected.text.length > 34 ? selected.text.slice(0, 34) + '…' : selected.text || 'Empty line'}”</label>
			<select id="line-preset" class="field" value={selected.presetId ?? ''} onchange={(e) => studio.setLinePreset(selected.id, e.currentTarget.value || null)}>
				<option value="">Project preset</option>
				{#each perItem as preset (preset.id)}<option value={preset.id}>{preset.name}</option>{/each}
			</select>
		</div>
	{:else}
		<p class="m-0 text-[0.8rem] text-faint">Select a line on the timeline to give it its own animation. {overrides ? `${overrides} line${overrides === 1 ? ' has' : 's have'} one now.` : ''}</p>
	{/if}
</Section>

<Section title="Text clips">
	{#snippet aside()}
		<span class="flex gap-1">
			<button class="btn btn-ghost btn-sm" onclick={() => studio.addClip('T2')} title="Add secondary text at the playhead (track T2)"><Icon name="plus" size={11} />T2</button>
			<button class="btn btn-ghost btn-sm" onclick={() => studio.addClip('T3')} title="Add decorative text at the playhead (track T3)"><Icon name="plus" size={11} />T3</button>
		</span>
	{/snippet}
	{#if clip}
		<div>
			<label class="label" for="clip-text">Text on {clip.track} · {formatTime(clip.start, 2)} – {formatTime(clip.end, 2)}</label>
			<input id="clip-text" class="field" value={clip.text} maxlength="200" spellcheck="false" oninput={(e) => studio.updateClip(clip.id, { text: e.currentTarget.value })} />
		</div>
		<div class="grid grid-cols-2 gap-2">
			<div>
				<label class="label" for="clip-preset">Animation</label>
				<select id="clip-preset" class="field" value={clip.presetId ?? ''} onchange={(e) => studio.updateClip(clip.id, { presetId: e.currentTarget.value || null })}>
					<option value="">Project preset</option>
					{#each perItem as preset (preset.id)}<option value={preset.id}>{preset.name}</option>{/each}
				</select>
			</div>
			<ColorField label="Colour" value={clip.color} onchange={(v) => studio.updateClip(clip.id, { color: v })} />
		</div>
		<div>
			<label class="label" for="clip-font">Font</label>
			<select id="clip-font" class="field" value={clip.fontFamily ?? ''} onchange={(e) => studio.updateClip(clip.id, { fontFamily: e.currentTarget.value || null })}>
				<option value="">Same as lyrics</option>
				{#each FONTS as f (f.family)}<option value={f.family}>{f.label}</option>{/each}
				{#each imported as f (f.id)}<option value={f.family}>{f.family.replace(/^LF /, '')}</option>{/each}
			</select>
		</div>
		<Slider label="Size" value={clip.fontSize} min={1.5} max={20} step={0.1} format={(v) => v.toFixed(1)} onchange={(v) => studio.updateClip(clip.id, { fontSize: v })} />
		<div class="grid grid-cols-2 gap-3">
			<Slider label="Position X" value={clip.posX} format={percent} onchange={(v) => studio.updateClip(clip.id, { posX: v })} />
			<Slider label="Position Y" value={clip.posY} format={percent} onchange={(v) => studio.updateClip(clip.id, { posY: v })} />
		</div>
		<Toggle label="React to the music" hint="Pulses with the beat and bass like the lyrics (Audio reactive amounts)" checked={clip.react === true} onchange={(v) => studio.updateClip(clip.id, { react: v })} />
		<p class="m-0 text-[0.8rem] text-faint">To move, scale, rotate or fade this clip over time, keep it selected and open Motion.</p>
		<div class="flex justify-between gap-2">
			<button class="btn btn-sm" onclick={() => studio.duplicateClip(clip.id)} title="Ctrl+D"><Icon name="copy" size={12} />Duplicate</button>
			<button class="btn btn-sm btn-danger" onclick={() => studio.removeClip(clip.id)} title="Delete"><Icon name="trash" size={12} />Delete clip</button>
		</div>
	{:else}
		<p class="m-0 text-[0.8rem] text-faint">
			Extra text on tracks T2 and T3 with its own place, size and animation: a credit, a section title, a decorative word. {studio.project!.clips.length ? 'Select a clip on the timeline to edit it.' : 'Add one at the playhead, or double-click a T2/T3 lane.'}
		</p>
	{/if}
</Section>

<Section title="Typography">
	<div class="grid grid-cols-[1fr_8.5rem] gap-2">
		<div>
			<label class="label" for="style-font">Font</label>
			<select id="style-font" class="field" value={s.fontFamily} onchange={(e) => set({ fontFamily: e.currentTarget.value })}>
				{#each FONTS as f (f.family)}<option value={f.family}>{f.label}</option>{/each}
				{#if imported.length}
					<optgroup label="Imported">
						{#each imported as f (f.id)}<option value={f.family}>{f.family.replace(/^LF /, '')}</option>{/each}
					</optgroup>
				{/if}
			</select>
		</div>
		<div>
			<label class="label" for="style-weight">Weight</label>
			<select id="style-weight" class="field" value={s.fontWeight} disabled={font.weights.length === 1} onchange={(e) => set({ fontWeight: Number(e.currentTarget.value) })}>
				{#each font.weights as w (w)}<option value={w}>{WEIGHT_NAMES[w]}</option>{/each}
			</select>
		</div>
	</div>
	<div class="flex flex-wrap items-center gap-1.5">
		<input bind:this={fontInput} type="file" class="hidden" accept=".ttf,.otf,.woff,.woff2,font/*" onchange={pickFont} />
		<button class="btn btn-sm" onclick={() => fontInput?.click()} title="Add a TTF, OTF, WOFF or WOFF2 file to this project"><Icon name="upload" size={12} />Import font</button>
		{#each imported as f (f.id)}
			<span class="chip !cursor-default gap-1 !pr-1" title={f.name}>
				{f.family.replace(/^LF /, '')}
				<button class="text-faint hover:text-danger" onclick={() => void studio.removeFont(f.id)} aria-label="Remove font {f.family.replace(/^LF /, '')}"><Icon name="close" size={10} /></button>
			</span>
		{/each}
	</div>
	<Slider label="Size" value={s.fontSize} min={2.5} max={24} step={0.1} format={(v) => v.toFixed(1)} onchange={(v) => set({ fontSize: v })} />
	<Slider label="Letter spacing" value={s.letterSpacing} min={-0.06} max={0.5} step={0.005} format={(v) => `${v.toFixed(3)} em`} onchange={(v) => set({ letterSpacing: v })} />
	<Slider label="Line height" value={s.lineHeight} min={0.9} max={1.8} step={0.01} format={(v) => v.toFixed(2)} onchange={(v) => set({ lineHeight: v })} />
	<Toggle label="Uppercase" checked={s.uppercase} onchange={(v) => set({ uppercase: v })} />
</Section>

<Section title="Position">
	<Segmented
		label="Alignment"
		value={s.align}
		options={[
			{ value: 'left', label: 'Left' },
			{ value: 'center', label: 'Centre' },
			{ value: 'right', label: 'Right' }
		]}
		onchange={(v: Align) => set({ align: v, posX: v === 'left' ? 0.1 : v === 'right' ? 0.9 : 0.5 })}
	/>
	<Segmented
		label="Vertical placement"
		value={s.posY <= 0.3 ? 'top' : s.posY >= 0.7 ? 'bottom' : 'middle'}
		options={[
			{ value: 'top', label: 'Top' },
			{ value: 'middle', label: 'Middle' },
			{ value: 'bottom', label: 'Lower third' }
		]}
		onchange={(v) => set({ posY: v === 'top' ? 0.2 : v === 'bottom' ? 0.8 : 0.5 })}
	/>
	<Slider label="Horizontal" value={s.posX} min={0.02} max={0.98} format={percent} onchange={(v) => set({ posX: v })} />
	<Slider label="Vertical" value={s.posY} min={0.05} max={0.95} format={percent} onchange={(v) => set({ posY: v })} />
	<Slider label="Maximum width" value={s.maxWidth} min={0.3} max={0.96} format={percent} onchange={(v) => set({ maxWidth: v })} />
	{#if isVideo && studio.videoScan?.cuts.length}
		<button class="btn btn-sm self-start" onclick={() => studio.followVideoScenes()} title="Adds Position Y keyframes that move the lyrics to the least detailed third of each scene">
			<Icon name="film" size={12} />Follow video scenes
		</button>
		<p class="m-0 text-[0.8rem] text-faint">Moves the lyrics to the calmest third of the picture at each of the {studio.videoScan.cuts.length} scene change{studio.videoScan.cuts.length === 1 ? '' : 's'}. It measures detail, not what is in the picture, so check the result.</p>
	{/if}
</Section>

<Section title="Colour">
	<div class="flex flex-wrap gap-1.5">
		{#each SWATCHES as [color, accent] (accent)}
			<button
				class="h-6 w-9 overflow-hidden rounded-[3px] border {s.color === color && s.accent === accent ? 'border-white' : 'border-line-strong hover:border-faint'}"
				style="background: linear-gradient(110deg, {color} 0 50%, {accent} 50% 100%)"
				aria-label="Text {color}, highlight {accent}"
				onclick={() => set({ color, accent })}
			></button>
		{/each}
	</div>
	<div class="grid grid-cols-2 gap-2">
		<ColorField label="Text" value={s.color} onchange={(v) => set({ color: v })} />
		<ColorField label="Sung word" value={s.accent} onchange={(v) => set({ accent: v })} />
	</div>
	<div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">
		<Slider label="Gradient fill" value={s.gradient} format={percent} onchange={(v) => set({ gradient: v })} />
		<ColorField label="Gradient colour" value={s.gradientColor} onchange={(v) => set({ gradientColor: v })} />
	</div>
	<Slider label="Unsung words opacity" value={s.dim} min={0.1} max={1} format={percent} onchange={(v) => set({ dim: v })} />
	<Slider label="Shadow" value={s.shadow} format={percent} onchange={(v) => set({ shadow: v })} />
	<Slider label="Glow" value={s.glow} format={percent} onchange={(v) => set({ glow: v })} />
	<div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">
		<Slider label="Outline" value={s.stroke} format={percent} onchange={(v) => set({ stroke: v })} />
		<ColorField label="Outline colour" value={s.strokeColor} onchange={(v) => set({ strokeColor: v })} />
	</div>
</Section>

<Section title="Background">
	<div class="grid grid-cols-2 gap-2">
		<div>
			<span class="label">Fit</span>
			<Segmented
				label="Background fit"
				value={s.bgFit}
				options={[
					{ value: 'cover', label: 'Fill' },
					{ value: 'contain', label: 'Fit' }
				]}
				onchange={(v: BgFit) => set({ bgFit: v })}
			/>
		</div>
		<div>
			<label class="label" for="style-motion">Camera</label>
			<select id="style-motion" class="field !min-h-[2.1rem] !py-0" value={s.bgMotion} onchange={(e) => set({ bgMotion: e.currentTarget.value as BgMotion })}>
				<option value="none">Still</option>
				<option value="zoom-in">Slow zoom in</option>
				<option value="zoom-out">Slow zoom out</option>
				<option value="drift">Drift</option>
			</select>
		</div>
	</div>
	<Slider label="Darken" value={s.bgDim} max={0.95} format={percent} onchange={(v) => set({ bgDim: v })} />
	<Slider label="Blur" value={s.bgBlur} min={0} max={40} step={0.5} format={(v) => `${v.toFixed(1)} px`} onchange={(v) => set({ bgBlur: v })} />
	<Slider label="Vignette" value={s.vignette} format={percent} onchange={(v) => set({ vignette: v })} />
	<div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">
		<Slider label="Tint" value={s.bgTintAmount} format={percent} onchange={(v) => set({ bgTintAmount: v })} />
		<ColorField label="Tint colour" value={s.bgTint} onchange={(v) => set({ bgTint: v })} />
	</div>
</Section>

<Section title="Background framing">
	{#snippet aside()}
		<button class="btn btn-ghost btn-sm" onclick={() => set({ bgX: 0, bgY: 0, bgZoom: 1 })} disabled={s.bgX === 0 && s.bgY === 0 && s.bgZoom === 1}>Reset</button>
	{/snippet}
	<Slider label="Zoom" value={s.bgZoom} min={1} max={3} step={0.01} format={(v) => `${v.toFixed(2)}×`} onchange={(v) => set({ bgZoom: v })} />
	<div class="grid grid-cols-2 gap-3">
		<Slider label="Pan X" value={s.bgX} min={-1} max={1} step={0.01} format={signed} onchange={(v) => set({ bgX: v })} />
		<Slider label="Pan Y" value={s.bgY} min={-1} max={1} step={0.01} format={signed} onchange={(v) => set({ bgY: v })} />
	</div>
	<p class="m-0 text-[0.8rem] text-faint">Panning moves across the part of the picture outside the frame, so zoom in first when the picture fits exactly. Zoom and pan can be keyframed in Motion for a custom Ken Burns move.</p>
	{#if isVideo}
		<div class="grid grid-cols-2 gap-3">
			<Slider label="Video start" value={s.bgStart} min={0} max={videoLength} step={0.1} format={(v) => formatTime(v, 1)} onchange={(v) => set({ bgStart: v })} />
			<Slider label="Video speed" value={s.bgSpeed} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onchange={(v) => set({ bgSpeed: v })} />
		</div>
		<Slider label="Video end" value={s.bgEnd > s.bgStart + 0.2 ? Math.min(s.bgEnd, videoLength) : videoLength} min={0} max={videoLength} step={0.1} format={(v) => (v >= videoLength - 0.05 ? 'End of clip' : formatTime(v, 1))} onchange={(v) => set({ bgEnd: v >= videoLength - 0.05 ? 0 : Math.max(v, s.bgStart + 0.3) })} />
		<p class="m-0 text-[0.8rem] text-faint">The video plays from the start point to the end point, then loops back to the start point.</p>
	{/if}
</Section>

<Section title="Background grade">
	{#snippet aside()}
		<button class="btn btn-ghost btn-sm" onclick={() => set({ bgSaturation: 1, bgContrast: 1, bgBrightness: 1, bgHue: 0 })} disabled={s.bgSaturation === 1 && s.bgContrast === 1 && s.bgBrightness === 1 && s.bgHue === 0}>Reset</button>
	{/snippet}
	<Slider label="Saturation" value={s.bgSaturation} min={0} max={2} step={0.01} format={percent} onchange={(v) => set({ bgSaturation: v })} />
	<Slider label="Contrast" value={s.bgContrast} min={0.5} max={1.5} step={0.01} format={percent} onchange={(v) => set({ bgContrast: v })} />
	<Slider label="Brightness" value={s.bgBrightness} min={0.3} max={1.7} step={0.01} format={percent} onchange={(v) => set({ bgBrightness: v })} />
	<Slider label="Hue shift" value={s.bgHue} min={-180} max={180} step={1} format={(v) => `${Math.round(v)}°`} onchange={(v) => set({ bgHue: v })} />
</Section>

<Section title="Audio reactive">
	<p class="m-0 text-[0.8rem] text-faint">Each slider links one measure of the song to one visual value. Leave a slider at 0 to keep that value still.</p>
	<Slider label="Beats → pulse" value={s.beatPulse} format={percent} onchange={(v) => set({ beatPulse: v })} />
	<Slider label="Bass → lyric size" value={s.bassScale} format={percent} onchange={(v) => set({ bassScale: v })} />
	<Slider label="Loudness → lyric glow" value={s.volumeGlow} format={percent} onchange={(v) => set({ volumeGlow: v })} />
	<Slider label="Loudness → background zoom" value={s.energyZoom} format={percent} onchange={(v) => set({ energyZoom: v })} />
	<Slider label="Highs → light particles" value={s.highsBokeh} format={percent} onchange={(v) => set({ highsBokeh: v })} />
	<Slider label="Sensitivity" value={s.reactSensitivity} min={0.2} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onchange={(v) => set({ reactSensitivity: v })} />
	{#if s.highsBokeh > 0 && s.bokeh === 0}<p class="m-0 text-[0.8rem] text-warn">Light particles are off (Effects below), so the highs have nothing to brighten.</p>{/if}
</Section>

<Section title="Effects">
	<Slider label="Film grain" value={s.grain} format={percent} onchange={(v) => set({ grain: v })} />
	<Slider label="Light particles" value={s.bokeh} format={percent} onchange={(v) => set({ bokeh: v })} />
	<Slider label="Beat sparks" value={s.particles} format={percent} onchange={(v) => set({ particles: v })} />
	{#if s.particles > 0 && studio.analysis && !studio.analysis.beats.length}<p class="m-0 text-[0.8rem] text-warn">No beats were detected in this song, so no sparks are thrown.</p>{/if}
	<span class="eyebrow">Retro</span>
	<Slider label="Scanlines" value={s.scanlines} format={percent} onchange={(v) => set({ scanlines: v })} />
	<Slider label="Colour fringing" value={s.chroma} format={percent} onchange={(v) => set({ chroma: v })} />
	<Slider label="Tape wear" value={s.vhs} format={percent} onchange={(v) => set({ vhs: v })} />
	<Slider label="CRT curve" value={s.crt} format={percent} onchange={(v) => set({ crt: v })} />
	<span class="eyebrow">Motion</span>
	<Slider label="Light trails" value={s.trails} format={percent} onchange={(v) => set({ trails: v })} />
	{#if s.trails > 0}<p class="m-0 text-[0.8rem] text-faint">Moving lyrics leave fading echoes. It shows most with lively animations (Kinetic, Bounce, Word Pop); the Scroll preset has no trails.</p>{/if}
	<Toggle label="Spectrum bars" hint="Audio-reactive bars along the bottom" checked={s.spectrum} onchange={(v) => set({ spectrum: v })} />
	<Toggle label="Progress line" hint="Thin song-position line at the bottom edge" checked={s.progressBar} onchange={(v) => set({ progressBar: v })} />
	<Toggle label="Title card" hint="Song title and artist before the first line" checked={s.titleCard} onchange={(v) => set({ titleCard: v })} />
</Section>
{/if}
