<script lang="ts">
	import { EASES, KEY_PROPS, KEY_PROP_IDS, type KeyPropInfo } from '#lib/animation/keyframes';
	import { studio } from '#lib/stores/studio.svelte';
	import type { Ease, KeyProp } from '#lib/types';
	import { formatTime } from '#lib/utils/format';
	import ColorField from './ColorField.svelte';
	import CurveEditor from './CurveEditor.svelte';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';
	import Slider from './Slider.svelte';

	const live = $derived(studio.motionStyle!);
	/** The selected text clip, whose own transform the first group then edits. */
	const clip = $derived(studio.project!.clips.find((c) => c.id === studio.selectedClipId) ?? null);
	const GROUPS: { id: KeyPropInfo['group']; title: string; note: string }[] = [
		{ id: 'transform', title: 'Lyrics transform', note: 'Moves the primary lyrics (T1) as one group, on top of their preset animation. Select a text clip on T2 or T3 to animate that clip instead.' },
		{ id: 'colour', title: 'Colour', note: '' },
		{ id: 'effects', title: 'Effects', note: '' }
	];
	const propsOf = (group: KeyPropInfo['group']): KeyProp[] => KEY_PROP_IDS.filter((id) => KEY_PROPS[id].group === group);

	const selected = $derived.by(() => {
		const sel = studio.selectedKey;
		const key = sel && studio.track(sel.prop)?.keys.find((k) => k.id === sel.id);
		return sel && key ? { prop: sel.prop, key, info: KEY_PROPS[sel.prop] } : null;
	});
	const total = $derived([...studio.project!.keyframes, ...studio.project!.clips.flatMap((c) => c.keyframes ?? [])].reduce((sum, t) => sum + t.keys.length, 0));
</script>

<Section title="Keyframes">
	{#snippet aside()}<span class="font-mono text-[0.74rem] text-faint">{total} key{total === 1 ? '' : 's'} · {formatTime(studio.time, 2)}</span>{/snippet}
	<p class="m-0 text-[0.8rem] text-faint">
		Move the playhead and press <span class="text-dim">◆</span> on a property to pin its value at that moment. Once a property has keyframes, changing its value at another time adds a keyframe there and the value travels between them.
	</p>
	{#if selected}
		<div class="rounded-[3px] border border-accent/50 bg-accent-soft p-2.5">
			<div class="mb-2 flex items-center justify-between gap-2">
				<span class="text-[0.86rem] font-medium">{selected.info.label} <span class="font-mono text-[0.76rem] font-normal text-faint">at {formatTime(selected.key.t, 2)}</span></span>
				<button class="btn btn-ghost btn-sm btn-danger !h-6 !px-2" onclick={() => studio.removeKeyframe(selected.prop, selected.key.id)} title="Delete"><Icon name="trash" size={11} />Delete</button>
			</div>
			<label class="label" for="key-ease">Easing towards the next keyframe</label>
			<select id="key-ease" class="field" value={selected.key.ease} onchange={(e) => studio.setKeyframeEase(selected.prop, selected.key.id, e.currentTarget.value as Ease)}>
				{#each EASES as ease (ease.value)}<option value={ease.value}>{ease.label}</option>{/each}
			</select>
			{#if selected.key.ease === 'custom' && selected.key.curve}
				<div class="mt-2">
					<CurveEditor
						curve={selected.key.curve}
						onstart={() => studio.beginEdit()}
						onend={() => studio.endEdit()}
						onchange={(curve, live) => studio.setKeyframeCurve(selected.prop, selected.key.id, curve, live)}
					/>
					<p class="m-0 mt-1.5 text-[0.8rem] text-faint">Drag the two handles. Outside the dashed box the value overshoots or pulls back first{selected.info.kind === 'colour' ? ' (a colour stops at either end instead)' : ''}.</p>
				</div>
			{/if}
		</div>
	{/if}
</Section>

{#each GROUPS as group (group.id)}
	<Section title={group.id === 'transform' && clip ? 'Clip transform' : group.title}>
		{#if group.id === 'transform' && clip}
			<p class="m-0 text-[0.8rem] text-faint" data-clip-motion>
				Moves the selected text clip <span class="text-dim">“{clip.text.length > 28 ? `${clip.text.slice(0, 28)}…` : clip.text}”</span> on {clip.track} around its own position. Its keyframes travel with the clip when you move it. Click an empty part of the timeline to get back to the lyrics.
			</p>
		{:else if group.note}<p class="m-0 text-[0.8rem] text-faint">{group.note}</p>{/if}
		{#each propsOf(group.id) as prop (prop)}
			{@const info = KEY_PROPS[prop]}
			{@const track = studio.track(prop)}
			{@const here = studio.hasKeyAtPlayhead(prop)}
			<div class="flex items-end gap-2" data-prop={prop}>
				<div class="min-w-0 flex-1">
					{#if info.kind === 'colour'}
						<ColorField label={info.label} value={String(live[prop])} onchange={(v) => studio.setProp(prop, v)} />
					{:else}
						<Slider label={info.label} value={Number(live[prop])} min={info.min} max={info.max} step={info.step} format={info.format} onchange={(v) => studio.setProp(prop, v)} />
					{/if}
				</div>
				<div class="flex shrink-0 items-center pb-px">
					<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-5" onclick={() => studio.jumpToKeyframe(prop, -1)} disabled={!track} aria-label="Previous {info.label} keyframe" title="Previous keyframe">
						<Icon name="left" size={11} />
					</button>
					<button
						class="btn btn-ghost btn-icon btn-sm !h-6 !w-6 {here ? '!text-accent' : track ? '!text-accent-2' : ''}"
						aria-pressed={here}
						aria-label="{here ? 'Remove' : 'Add'} {info.label} keyframe at the playhead"
						title={here ? 'Remove the keyframe at the playhead' : 'Add a keyframe at the playhead'}
						onclick={() => studio.toggleKeyframe(prop)}
					>
						<Icon name="diamond" size={11} filled={here} />
					</button>
					<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-5" onclick={() => studio.jumpToKeyframe(prop, 1)} disabled={!track} aria-label="Next {info.label} keyframe" title="Next keyframe">
						<Icon name="right" size={11} />
					</button>
					<button
						class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-5"
						onclick={() => studio.clearKeyframes(prop)}
						disabled={!track}
						aria-label="Remove all {info.label} keyframes"
						title="Remove all {track?.keys.length ?? 0} keyframes; keep the current value"
					>
						<Icon name="close" size={11} />
					</button>
				</div>
			</div>
		{/each}
	</Section>
{/each}
