<script lang="ts">
	import { tick } from 'svelte';
	import { studio } from '#lib/stores/studio.svelte';
	import { formatTime } from '#lib/utils/format';
	import Icon from './Icon.svelte';
	import Section from './Section.svelte';

	const p = $derived(studio.project!);
	const ready = $derived(studio.audioState === 'ready');
	const activeId = $derived(studio.timed.find((l) => studio.time >= l.start && studio.time < l.end)?.id ?? null);
	const target = $derived(studio.tapping ? p.lines[studio.tapIndex] : undefined);
	let list = $state<HTMLOListElement>();

	// follow the line being sung (or the line waiting for a tap)
	$effect(() => {
		const id = studio.tapping ? target?.id : studio.playing ? activeId : null;
		if (!id || !list) return;
		list.querySelector(`[data-line="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	});

	async function addAfter(id: string | null) {
		const fresh = studio.addLineAfter(id);
		await tick();
		list?.querySelector<HTMLInputElement>(`[data-line="${fresh}"] input`)?.focus();
	}
</script>

{#if !p.lines.length}
	<Section title="Synchronise">
		<p class="m-0 text-[0.92rem] text-dim">There are no lyrics yet. Add them in the Lyrics step, then come back to time them to the song.</p>
		<button class="btn" onclick={() => (studio.step = 'lyrics')}><Icon name="left" size={13} />Go to Lyrics</button>
	</Section>
{:else}
	<Section title="Synchronise">
		{#snippet aside()}
			<span class="font-mono text-[0.76rem] {studio.syncedCount === p.lines.length ? 'text-ok' : 'text-faint'}">{studio.syncedCount}/{p.lines.length} lines timed</span>
		{/snippet}

		{#if studio.tapping}
			<div class="rounded-[4px] border border-accent bg-accent-soft p-3">
				<p class="eyebrow m-0 !text-accent">Tap when this line starts</p>
				<p class="m-0 mt-1.5 text-[1.15rem] leading-snug font-semibold">{target?.text ?? ''}</p>
				{#if p.lines[studio.tapIndex + 1]}
					<p class="m-0 mt-1 truncate text-[0.88rem] text-faint">then: {p.lines[studio.tapIndex + 1].text}</p>
				{/if}
				<div class="mt-3 grid grid-cols-2 gap-2">
					<button class="btn btn-primary col-span-2 !h-11 text-[1rem]" onclick={() => studio.tap()}>Tap <span class="kbd !border-white/30 !bg-white/15 !text-white">Space</span></button>
					<button class="btn btn-sm" onclick={() => studio.tapGap()} title="Marks where the previous line ends, for an instrumental break">End line <span class="kbd">G</span></button>
					<button class="btn btn-sm" onclick={() => studio.untap()} disabled={studio.tapIndex === 0}>Undo tap <span class="kbd">⌫</span></button>
				</div>
				<div class="mt-2 flex items-center justify-between">
					<span class="font-mono text-[0.78rem] text-dim">line {Math.min(studio.tapIndex + 1, p.lines.length)} of {p.lines.length}</span>
					<button class="btn btn-ghost btn-sm" onclick={() => (studio.stopTapping(), studio.pause())}>Done <span class="kbd">Esc</span></button>
				</div>
			</div>
		{:else}
			<div class="grid grid-cols-2 gap-2">
				<button class="btn btn-primary" onclick={() => void studio.startTapping()} disabled={!ready} title="Play the song and tap at the start of each line">
					<Icon name="target" size={14} />{studio.syncedCount > 0 && studio.syncedCount < p.lines.length ? 'Continue tapping' : 'Tap to sync'}
				</button>
				<button class="btn" onclick={() => studio.snapToBeats()} disabled={!ready || !studio.syncedCount || !studio.analysis?.beats.length} title="Move each line start onto the nearest detected beat when one is within 180 ms">
					<Icon name="magnet" size={13} />Snap to beats
				</button>
				<button class="btn" onclick={() => studio.estimate()} disabled={!ready} title="Spread the lines over the song by their length and the song's loudness">
					<Icon name="spark" size={14} />Estimate timing
				</button>
			</div>
			{#if !ready}<p class="m-0 text-[0.84rem] text-warn">Import a song first: lyrics are timed against it.</p>{/if}
			<p class="m-0 text-[0.82rem] text-faint">
				<strong class="font-medium text-dim">Tap to sync</strong> plays the song; press Space as each line begins. <strong class="font-medium text-dim">Estimate</strong> gives a rough starting point to correct. Word timing inside
				a line is interpolated unless the lyrics came with per-word times.
			</p>
		{/if}
	</Section>

	<Section title="Lines">
		{#snippet aside()}
			<div class="flex items-center gap-1">
				<button class="btn btn-ghost btn-icon btn-sm" onclick={() => studio.undo()} disabled={!studio.undoStack.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" size={13} /></button>
				<button class="btn btn-ghost btn-icon btn-sm" onclick={() => studio.redo()} disabled={!studio.redoStack.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Icon name="redo" size={13} /></button>
			</div>
		{/snippet}

		<div class="flex flex-wrap items-center gap-1.5">
			<span class="mr-1 text-[0.82rem] text-dim">Shift all</span>
			{#each [-0.5, -0.1, 0.1, 0.5] as delta (delta)}
				<button class="chip font-mono !text-[0.78rem]" onclick={() => studio.shiftAll(delta)} disabled={!studio.syncedCount}>{delta > 0 ? '+' : '−'}{Math.abs(delta * 1000)} ms</button>
			{/each}
			<span class="flex-1"></span>
			<button class="btn btn-ghost btn-sm btn-danger" onclick={() => studio.clearAllTiming()} disabled={!studio.syncedCount}>Clear timing</button>
		</div>

		<ol bind:this={list} class="m-0 max-h-[26rem] list-none overflow-y-auto rounded-[3px] border border-line bg-bg p-0">
			{#each p.lines as line, i (line.id)}
				<li
					data-line={line.id}
					class="group flex items-center gap-1.5 border-b border-line py-1 pr-1 pl-2 last:border-b-0
						{target?.id === line.id ? 'bg-accent-soft' : activeId === line.id ? 'bg-sky-soft' : studio.selectedId === line.id ? 'bg-panel-2' : ''}"
				>
					<button
						class="w-[3.9rem] shrink-0 rounded-[2px] py-1 text-left font-mono text-[0.76rem] tabular-nums hover:text-fg {line.start === null ? 'text-faint' : 'text-accent'}"
						onclick={() => {
							studio.select({ line: line.id });
							if (line.start !== null) void studio.seek(line.start);
						}}
						title={line.start === null ? 'Not timed yet' : 'Jump to this line'}
					>
						{line.start === null ? `${String(i + 1).padStart(2, '0')}  —` : formatTime(line.start, 2)}
					</button>
					<input
						class="min-w-0 flex-1 rounded-[2px] border border-transparent bg-transparent px-1.5 py-1 text-[0.9rem] text-fg hover:border-line focus:border-accent focus:bg-bg focus:outline-none"
						value={line.text}
						aria-label="Line {i + 1} text"
						spellcheck="false"
						onfocus={() => {
							studio.select({ line: line.id });
							studio.beginEdit();
						}}
						oninput={(e) => studio.setLineText(line.id, e.currentTarget.value)}
						onblur={() => studio.endEdit()}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								void addAfter(line.id);
							}
						}}
					/>
					<span class="hidden shrink-0 group-focus-within:flex group-hover:flex">
						<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6" onclick={() => studio.stampLine(line.id)} disabled={!ready} aria-label="Set start to the playhead" title="Set start to the playhead">
							<Icon name="clock" size={12} />
						</button>
						<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6" onclick={() => void studio.startTapping(i)} disabled={!ready} aria-label="Tap-sync from this line" title="Tap-sync from this line">
							<Icon name="target" size={12} />
						</button>
						<button class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-6" onclick={() => studio.removeLine(line.id)} aria-label="Delete line" title="Delete line">
							<Icon name="close" size={12} />
						</button>
					</span>
				</li>
			{/each}
		</ol>
		<div class="flex items-center justify-between gap-2">
			<button class="btn btn-ghost btn-sm" onclick={() => void addAfter(null)}><Icon name="plus" size={12} />Add line</button>
			<span class="flex gap-1.5">
				<button class="btn btn-sm" onclick={() => studio.exportLyrics('lrc')} disabled={!studio.timed.length}><Icon name="download" size={12} />LRC</button>
				<button class="btn btn-sm" onclick={() => studio.exportLyrics('srt')} disabled={!studio.timed.length}><Icon name="download" size={12} />SRT</button>
			</span>
		</div>
	</Section>
{/if}
