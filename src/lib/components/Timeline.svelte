<script lang="ts">
	import { KEY_PROPS } from '#lib/animation/keyframes';
	import { studio } from '#lib/stores/studio.svelte';
	import type { KeyProp, TextClip, TimedLine, TrackId } from '#lib/types';
	import { clamp, formatTime } from '#lib/utils/format';
	import Icon from './Icon.svelte';

	// Row heights in px. A1 holds the ruler and the waveform; T1 has a strip of motion keyframes under its blocks.
	const RULER = 18;
	const WAVE = 46;
	const ROWS = { A1: RULER + WAVE, V1: 22, V2: 22, T1: 44, T2: 28, T3: 28 } as const;
	const ORDER = ['A1', 'V1', 'V2', 'T1', 'T2', 'T3'] as const;
	type Row = (typeof ORDER)[number];
	const TOPS = Object.fromEntries(ORDER.map((id, i) => [id, ORDER.slice(0, i).reduce((sum, r) => sum + ROWS[r], 0)])) as Record<Row, number>;
	const TOTAL = ORDER.reduce((sum, r) => sum + ROWS[r], 0);
	const NAMES: Record<Row, string> = { A1: 'Song', V1: 'Background', V2: 'Effects', T1: 'Lyrics', T2: 'Secondary text', T3: 'Decorative text' };

	let scroller = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let viewWidth = $state(0);
	let scrollLeft = $state(0);
	/** Pixels per second; 0 = fit the whole song. */
	let zoom = $state(0);

	const p = $derived(studio.project);
	const duration = $derived(studio.duration);
	const fit = $derived(duration > 0 ? viewWidth / duration : 0);
	const pps = $derived(Math.max(zoom, fit, 0.5));
	const total = $derived(Math.max(viewWidth, duration * pps));
	const lines = $derived(studio.timed);
	const sections = $derived(p?.director?.sections ?? []);
	const clips = $derived(p?.clips ?? []);
	const tracks = $derived(p?.tracks);

	/** Keyframes as dots: the lyric transform on T1, colour and effects on V2. */
	const dots = $derived.by(() => {
		const out: { prop: KeyProp; id: string; t: number; row: 'T1' | 'V2'; lane: number; title: string }[] = [];
		const lanes = { T1: 0, V2: 0 };
		for (const track of p?.keyframes ?? []) {
			const info = KEY_PROPS[track.prop];
			const row = info.group === 'transform' ? 'T1' : 'V2';
			const lane = lanes[row]++ % 3;
			for (const key of track.keys) {
				const value = typeof key.value === 'number' ? info.format(key.value) : key.value;
				out.push({ prop: track.prop, id: key.id, t: key.t, row, lane, title: `${info.label}: ${value} at ${formatTime(key.t, 2)} (${key.ease})` });
			}
		}
		return out;
	});

	$effect(() => {
		if (!scroller) return;
		const observer = new ResizeObserver(([entry]) => (viewWidth = entry.contentRect.width));
		observer.observe(scroller);
		return () => observer.disconnect();
	});

	// ---------- ruler and waveform ----------

	$effect(() => {
		const analysis = studio.analysis;
		if (!canvas || !viewWidth) return;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const height = RULER + WAVE;
		canvas.width = Math.round(viewWidth * dpr);
		canvas.height = Math.round(height * dpr);
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, viewWidth, height);
		if (!duration) return;

		const from = scrollLeft / pps;
		const to = (scrollLeft + viewWidth) / pps;

		// ruler: pick a tick spacing that leaves at least ~70 px between labels
		const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
		const major = steps.find((s) => s * pps >= 70) ?? 300;
		ctx.font = '10px "JetBrains Mono Variable", ui-monospace, monospace';
		ctx.textBaseline = 'middle';
		for (let t = Math.floor(from / major) * major; t <= to; t += major) {
			const x = Math.round(t * pps - scrollLeft) + 0.5;
			ctx.fillStyle = '#243352';
			ctx.fillRect(x, 0, 1, RULER);
			ctx.fillStyle = '#5d6e90';
			ctx.fillText(formatTime(t, major < 1 ? 1 : 0), x + 4, RULER / 2);
		}

		// Director sections: tinted band and label along the top of the waveform
		ctx.font = '9px "JetBrains Mono Variable", ui-monospace, monospace';
		for (const section of sections) {
			if (section.end < from || section.start > to) continue;
			const x0 = Math.round(section.start * pps - scrollLeft);
			const x1 = Math.round(section.end * pps - scrollLeft);
			ctx.fillStyle = section.label === 'chorus' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(47, 123, 255, 0.08)';
			ctx.fillRect(x0, RULER, x1 - x0 - 1, 11);
			ctx.fillStyle = section.label === 'chorus' ? '#8fd6ff' : '#7b8cae';
			if (x1 - Math.max(0, x0) > 34) ctx.fillText(section.label.toUpperCase(), Math.max(0, x0) + 4, RULER + 6);
		}

		if (!analysis) return;
		// beats as faint ticks under the waveform
		ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
		if (pps >= 12) {
			for (const beat of analysis.beats) {
				if (beat < from) continue;
				if (beat > to) break;
				ctx.fillRect(Math.round(beat * pps - scrollLeft), RULER + WAVE - 5, 1, 5);
			}
		}
		// vocal-range activity as a thin strip along the bottom edge (an estimate, see analysis-core)
		if (analysis.vocal && analysis.bandRate) {
			const perPx = analysis.bandRate / pps;
			ctx.fillStyle = '#3ecf8e';
			for (let x = 0; x < viewWidth; x++) {
				const a = Math.floor((scrollLeft + x) * perPx);
				if (a >= analysis.vocal.length) break;
				const b = Math.min(analysis.vocal.length, Math.max(a + 1, Math.floor((scrollLeft + x + 1) * perPx)));
				let level = 0;
				for (let i = a; i < b; i++) if (analysis.vocal[i] > level) level = analysis.vocal[i];
				if (level < 0.2) continue;
				ctx.globalAlpha = 0.25 + 0.6 * level;
				ctx.fillRect(x, RULER + WAVE - 2, 1, 2);
			}
			ctx.globalAlpha = 1;
		}
		const mid = RULER + WAVE / 2;
		const gradient = ctx.createLinearGradient(0, RULER, 0, RULER + WAVE);
		gradient.addColorStop(0, '#38bdf8');
		gradient.addColorStop(0.5, '#2f7bff');
		gradient.addColorStop(1, '#38bdf8');
		ctx.fillStyle = gradient;
		const perPixel = analysis.peakRate / pps;
		for (let x = 0; x < viewWidth; x++) {
			const a = Math.floor((scrollLeft + x) * perPixel);
			const b = Math.max(a + 1, Math.floor((scrollLeft + x + 1) * perPixel));
			if (a >= analysis.peaks.length) break;
			let peak = 0;
			for (let i = a; i < b && i < analysis.peaks.length; i++) if (analysis.peaks[i] > peak) peak = analysis.peaks[i];
			const h = Math.max(1, peak * (WAVE - 8));
			ctx.fillRect(x, mid - h / 2, 1, h);
		}
	});

	// keep the playhead in view while the song plays
	$effect(() => {
		if (!scroller || !studio.playing) return;
		const x = studio.time * pps;
		if (x < scroller.scrollLeft || x > scroller.scrollLeft + viewWidth * 0.9) scroller.scrollLeft = Math.max(0, x - viewWidth * 0.15);
	});

	// ---------- pointer gestures ----------

	const round = (t: number): number => Math.round(t * 100) / 100;

	const timeAt = (clientX: number): number => {
		const rect = scroller!.getBoundingClientRect();
		return clamp((clientX - rect.left + scroller!.scrollLeft) / pps, 0, duration);
	};

	/** Pulls `t` to the nearest beat, playhead or item edge within a few pixels, when snapping is on. */
	function snap(t: number, skip = ''): number {
		if (!studio.snapping) return t;
		let best = t;
		let reach = 7 / pps;
		const consider = (c: number) => {
			const d = Math.abs(c - t);
			if (d < reach) {
				reach = d;
				best = c;
			}
		};
		consider(studio.time);
		for (const beat of studio.analysis?.beats ?? []) {
			if (beat > t + reach) break;
			consider(beat);
		}
		for (const l of lines) {
			if (l.id === skip) continue;
			consider(l.start);
			consider(l.end);
		}
		for (const c of clips) {
			if (c.id === skip) continue;
			consider(c.start);
			consider(c.end);
		}
		return best;
	}

	/** Runs a drag: `move` gets the pointer travel in seconds once it exceeds 3 px; `done` says whether a drag happened. */
	function drag(e: PointerEvent, move: (dt: number) => void, done: (dragged: boolean) => void) {
		const target = e.currentTarget as HTMLElement;
		target.setPointerCapture(e.pointerId);
		const originX = e.clientX;
		let dragging = false;
		const onMove = (ev: PointerEvent) => {
			const dx = ev.clientX - originX;
			if (!dragging && Math.abs(dx) < 3) return;
			if (!dragging) {
				dragging = true;
				studio.beginEdit();
			}
			move(dx / pps);
		};
		const up = () => {
			target.removeEventListener('pointermove', onMove);
			target.removeEventListener('pointerup', up);
			target.removeEventListener('pointercancel', up);
			if (dragging) studio.endEdit();
			done(dragging);
		};
		target.addEventListener('pointermove', onMove);
		target.addEventListener('pointerup', up);
		target.addEventListener('pointercancel', up);
	}

	function scrub(e: PointerEvent) {
		if (e.button !== 0 || !duration) return;
		const target = e.currentTarget as HTMLElement;
		target.setPointerCapture(e.pointerId);
		void studio.seek(timeAt(e.clientX));
		const move = (ev: PointerEvent) => void studio.seek(timeAt(ev.clientX));
		const up = () => {
			target.removeEventListener('pointermove', move);
			target.removeEventListener('pointerup', up);
			target.removeEventListener('pointercancel', up);
		};
		target.addEventListener('pointermove', move);
		target.addEventListener('pointerup', up);
		target.addEventListener('pointercancel', up);
	}

	type Grip = 'move' | 'start' | 'end';

	function grabLine(e: PointerEvent, line: TimedLine, grip: Grip) {
		if (e.button !== 0) return;
		e.stopPropagation();
		// shift adds to the selection; pressing an already selected block keeps the group for dragging
		if (e.shiftKey) return studio.select({ line: line.id }, true);
		const group = grip === 'move' && studio.lineSel.length > 1 && studio.lineSel.includes(line.id);
		if (!group) studio.select({ line: line.id });
		if (studio.locked('T1')) return;
		const stored = p?.lines.find((l) => l.id === line.id);
		const explicitEnd = stored?.end != null;
		const previous = lines[line.index - 1];
		const next = lines[line.index + 1];
		const length = line.end - line.start;

		if (group) {
			// the whole group moves by one offset, limited by the unselected lines around it
			const chosen = new Set(studio.lineSel);
			const members = lines.filter((l) => chosen.has(l.id));
			const explicit = new Map(members.map((m) => [m.id, p?.lines.find((l) => l.id === m.id)?.end != null]));
			let lo = -Infinity;
			let hi = Infinity;
			for (const m of members) {
				const before = lines[m.index - 1];
				const after = lines[m.index + 1];
				if (!before || !chosen.has(before.id)) lo = Math.max(lo, (before ? before.start + 0.1 : 0) - m.start);
				if (!after || !chosen.has(after.id)) hi = Math.min(hi, (after ? after.start - 0.1 : duration) - 0.1 - m.start);
			}
			drag(
				e,
				(dt) => {
					const d = clamp(snap(line.start + dt, line.id) - line.start, lo, Math.max(lo, hi));
					for (const m of members) studio.moveLine(m.id, round(m.start + d), explicit.get(m.id) ? round(m.end + d) : null);
				},
				(dragged) => {
					if (!dragged) studio.select({ line: line.id });
				}
			);
			return;
		}

		drag(
			e,
			(dt) => {
				if (grip === 'move') {
					// snap whichever edge lands on something
					const byStart = snap(line.start + dt, line.id);
					const byEnd = snap(line.end + dt, line.id) - length;
					const wanted = byStart !== line.start + dt ? byStart : byEnd;
					const start = clamp(wanted, previous ? previous.start + 0.1 : 0, (next ? next.start - 0.1 : duration) - 0.1);
					studio.moveLine(line.id, round(start), explicitEnd ? round(start + length) : null);
				} else if (grip === 'start') {
					studio.setLineStart(line.id, round(clamp(snap(line.start + dt, line.id), previous ? previous.start + 0.1 : 0, line.end - 0.15)));
				} else {
					studio.setLineEnd(line.id, round(clamp(snap(line.end + dt, line.id), line.start + 0.15, next ? next.start : duration)));
				}
			},
			(dragged) => {
				if (!dragged && grip === 'move') void studio.seek(line.start);
			}
		);
	}

	function grabClip(e: PointerEvent, clip: TextClip, grip: Grip) {
		if (e.button !== 0) return;
		e.stopPropagation();
		if (e.shiftKey) return studio.select({ clip: clip.id }, true);
		const group = grip === 'move' && studio.clipSel.length > 1 && studio.clipSel.includes(clip.id);
		if (!group) studio.select({ clip: clip.id });
		const members = group ? clips.filter((c) => studio.clipSel.includes(c.id)).map((c) => ({ id: c.id, track: c.track, start: c.start, end: c.end })) : [];
		if (studio.locked(clip.track) || members.some((m) => studio.locked(m.track))) return;
		const { start, end } = clip;
		const length = end - start;

		if (group) {
			const lo = -Math.min(...members.map((m) => m.start));
			const hi = duration - Math.max(...members.map((m) => m.end));
			drag(
				e,
				(dt) => {
					const d = clamp(snap(start + dt, clip.id) - start, lo, Math.max(lo, hi));
					for (const m of members) studio.moveClip(m.id, round(m.start + d), round(m.end + d));
				},
				(dragged) => {
					if (!dragged) studio.select({ clip: clip.id });
				}
			);
			return;
		}

		drag(
			e,
			(dt) => {
				if (grip === 'move') {
					const byStart = snap(start + dt, clip.id);
					const byEnd = snap(end + dt, clip.id) - length;
					const wanted = byStart !== start + dt ? byStart : byEnd;
					const s = clamp(wanted, 0, duration - length);
					studio.moveClip(clip.id, round(s), round(s + length));
				} else if (grip === 'start') {
					studio.moveClip(clip.id, round(clamp(snap(start + dt, clip.id), 0, end - 0.2)), end);
				} else {
					studio.moveClip(clip.id, start, round(clamp(snap(end + dt, clip.id), start + 0.2, duration)));
				}
			},
			(dragged) => {
				if (!dragged && grip === 'move') void studio.seek(clip.start);
			}
		);
	}

	function grabKey(e: PointerEvent, dot: { prop: KeyProp; id: string; t: number; row: 'T1' | 'V2' }) {
		if (e.button !== 0) return;
		e.stopPropagation();
		studio.select({ key: { prop: dot.prop, id: dot.id } });
		if (studio.locked(dot.row)) return;
		const origin = dot.t;
		drag(
			e,
			(dt) => studio.moveKeyframe(dot.prop, dot.id, round(clamp(snap(origin + dt), 0, duration))),
			(dragged) => {
				if (!dragged) void studio.seek(origin);
			}
		);
	}

	function addClipAt(e: MouseEvent, track: 'T2' | 'T3') {
		if (e.target !== e.currentTarget) return;
		studio.addClip(track, round(snap(timeAt(e.clientX))));
	}

	function setZoom(next: number) {
		if (!scroller) return;
		// zoom around the playhead
		const anchor = studio.time;
		const offset = anchor * pps - scroller.scrollLeft;
		zoom = next <= fit * 1.02 ? 0 : next;
		requestAnimationFrame(() => {
			if (scroller) scroller.scrollLeft = Math.max(0, anchor * Math.max(zoom, fit) - offset);
		});
	}

	function wheel(e: WheelEvent) {
		if (!(e.ctrlKey || e.metaKey)) return;
		e.preventDefault();
		setZoom(clamp(pps * (e.deltaY < 0 ? 1.25 : 0.8), fit, 400));
	}

	const picked = $derived(studio.lineSel.length + studio.clipSel.length);
	const canSplit = $derived(Boolean(studio.selectedId || studio.selectedClipId));
	const hiddenRow = (row: Row): boolean => row !== 'A1' && Boolean(tracks?.[row].hidden);
	const lockedRow = (row: Row): boolean => row !== 'A1' && Boolean(tracks?.[row].locked);
</script>

<div class="flex h-full min-h-0 flex-col bg-panel">
	<div class="flex h-8 shrink-0 items-center gap-2 border-b border-line px-3">
		<span class="eyebrow">Timeline</span>
		{#if studio.analysis}
			<span class="font-mono text-[0.74rem] text-faint max-lg:hidden">
				{studio.analysis.bpm ? `${studio.analysis.bpm} BPM · ` : ''}{studio.analysis.beats.length} beats
			</span>
		{/if}
		<span class="font-mono text-[0.74rem] text-faint max-lg:hidden">
			{#if picked > 1}{picked} selected{:else}{lines.length} synced line{lines.length === 1 ? '' : 's'}{/if}
		</span>
		<span class="mx-1 h-4 w-px bg-line-strong"></span>
		<button
			class="btn btn-ghost btn-sm !h-6 !px-2 {studio.snapping ? '!text-accent' : ''}"
			aria-pressed={studio.snapping}
			onclick={() => (studio.snapping = !studio.snapping)}
			title="Snap drags to beats, the playhead and other edges"
		>
			<Icon name="magnet" size={12} />Snap
		</button>
		<button class="btn btn-ghost btn-sm !h-6 !px-2" onclick={() => studio.splitSelection()} disabled={!canSplit} title="Split the selected line or clip at the playhead (S)"><Icon name="scissors" size={12} />Split</button>
		<button class="btn btn-ghost btn-sm !h-6 !px-2" onclick={() => studio.selectedId && studio.mergeLineWithNext(studio.selectedId)} disabled={!studio.selectedId} title="Merge the selected line with the next one (M)">
			<Icon name="merge" size={12} />Merge
		</button>
		<button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6" onclick={() => studio.duplicateSelection()} disabled={!canSplit} aria-label="Duplicate selection" title="Duplicate selection (Ctrl+D)"><Icon name="copy" size={12} /></button>
		<button class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-6" onclick={() => studio.deleteSelection()} disabled={!studio.hasSelection} aria-label="Delete selection" title="Delete selection (Delete)">
			<Icon name="trash" size={12} />
		</button>
		<span class="flex-1"></span>
		<span class="text-[0.78rem] text-faint max-xl:hidden">Drag to move, edges to trim · Shift-click to select several · double-click T2/T3 to add text · Ctrl + scroll to zoom</span>
		<button class="btn btn-ghost btn-sm !h-6 !px-2" onclick={() => setZoom(0)} disabled={zoom === 0}>Fit</button>
		<input
			type="range"
			class="!w-24"
			min="0"
			max="1"
			step="0.01"
			aria-label="Timeline zoom"
			value={fit > 0 ? Math.log(pps / fit) / Math.log(Math.max(1.01, 400 / fit)) : 0}
			style="--fill: {fit > 0 ? (Math.log(pps / fit) / Math.log(Math.max(1.01, 400 / fit))) * 100 : 0}%"
			oninput={(e) => setZoom(fit * Math.max(1.01, 400 / fit) ** Number(e.currentTarget.value))}
			disabled={!duration}
		/>
	</div>

	<div class="flex min-h-0 flex-1 overflow-y-auto">
		<!-- track headers -->
		<div class="w-[4.4rem] shrink-0 border-r border-line bg-panel" style="height: {TOTAL}px">
			{#each ORDER as row (row)}
				<div class="flex items-center gap-1 border-b border-line pr-1 pl-2" style="height: {ROWS[row]}px" title={NAMES[row]}>
					<span class="flex-1 font-mono text-[0.72rem] font-medium {hiddenRow(row) ? 'text-faint line-through' : 'text-dim'}">{row}</span>
					{#if row !== 'A1' && tracks}
						<button
							class="flex h-4 w-4 items-center justify-center rounded-[2px] hover:bg-panel-2 {tracks[row].hidden ? 'text-faint' : 'text-dim hover:text-fg'}"
							aria-pressed={!tracks[row].hidden}
							aria-label="{tracks[row].hidden ? 'Show' : 'Hide'} {NAMES[row]}"
							title="{tracks[row].hidden ? 'Show' : 'Hide'} {NAMES[row].toLowerCase()} in the video"
							onclick={() => studio.toggleTrack(row as TrackId, 'hidden')}
						>
							<Icon name={tracks[row].hidden ? 'eye-off' : 'eye'} size={11} />
						</button>
						{#if row !== 'V1'}
							<button
								class="flex h-4 w-4 items-center justify-center rounded-[2px] hover:bg-panel-2 {tracks[row].locked ? 'text-warn' : 'text-faint hover:text-fg'}"
								aria-pressed={tracks[row].locked}
								aria-label="{tracks[row].locked ? 'Unlock' : 'Lock'} {NAMES[row]}"
								title="{tracks[row].locked ? 'Unlock' : 'Lock'} this track against timeline edits"
								onclick={() => studio.toggleTrack(row as TrackId, 'locked')}
							>
								<Icon name={tracks[row].locked ? 'lock' : 'unlock'} size={11} />
							</button>
						{/if}
					{/if}
				</div>
			{/each}
		</div>

		<div bind:this={scroller} class="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden" onscroll={() => (scrollLeft = scroller!.scrollLeft)} onwheel={wheel}>
			{#if !duration}
				<div class="flex items-center justify-center text-[0.9rem] text-faint" style="height: {TOTAL}px">
					<Icon name="music" size={14} /><span class="ml-2">Import a song to see its waveform and tracks here.</span>
				</div>
			{:else}
				<div class="relative select-none" style="width: {total}px; height: {TOTAL}px">
					<!-- A1: ruler + waveform, click or drag to scrub -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div class="absolute inset-x-0 top-0 cursor-text border-b border-line" style="height: {ROWS.A1}px" onpointerdown={scrub}>
						<canvas bind:this={canvas} class="pointer-events-none sticky left-0 block" style="width: {viewWidth}px; height: {RULER + WAVE}px"></canvas>
					</div>

					<!-- V1: the background covers the whole song -->
					<div class="absolute inset-x-0 border-b border-line bg-bg/60 {hiddenRow('V1') ? 'opacity-40' : ''}" style="top: {TOPS.V1}px; height: {ROWS.V1}px">
						<div class="absolute top-[3px] bottom-[3px] left-0 flex items-center overflow-hidden rounded-[2px] border border-line-strong bg-raise px-2 text-[0.74rem] text-dim" style="width: {duration * pps - 1}px">
							<span class="sticky left-2 truncate">{p?.background ? `${p.background.name} · ${p.background.kind}` : 'Built-in backdrop'}</span>
						</div>
						{#each studio.sceneCuts as cut, i (i)}
							<span class="pointer-events-none absolute top-[3px] bottom-[3px] w-px bg-accent-2/80" style="left: {cut * pps}px" title="Scene change in the background video"></span>
						{/each}
					</div>

					<!-- V2: colour and effect keyframes -->
					<div class="absolute inset-x-0 border-b border-line bg-bg/60 {hiddenRow('V2') ? 'opacity-40' : ''}" style="top: {TOPS.V2}px; height: {ROWS.V2}px">
						{#if !dots.some((d) => d.row === 'V2')}
							<span class="sticky left-3 inline-block pt-[4px] text-[0.74rem] text-faint">Colour and effect keyframes appear here (Motion step).</span>
						{/if}
					</div>

					<!-- T1: lyric blocks, with lyric-motion keyframes underneath -->
					<div class="absolute inset-x-0 border-b border-line bg-bg/60 {hiddenRow('T1') ? 'opacity-40' : ''}" style="top: {TOPS.T1}px; height: {ROWS.T1}px">
						{#each lines as line (line.id)}
							{@const active = studio.time >= line.start && studio.time < line.end}
							<div
								class="group absolute top-[3px] flex h-[26px] items-center overflow-hidden rounded-[3px] border text-[0.8rem] transition-colors
									{studio.lineSel.includes(line.id)
									? 'border-accent bg-accent-soft text-fg'
									: active
										? 'border-accent-2 bg-sky-soft text-fg'
										: 'border-line-strong bg-raise text-dim hover:border-faint hover:text-fg'}"
								data-line={line.id}
								style="left: {line.start * pps}px; width: {Math.max(4, (line.end - line.start) * pps - 1)}px"
								title="{formatTime(line.start, 2)} – {formatTime(line.end, 2)}  {line.text}"
							>
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<span class="absolute inset-y-0 left-0 z-10 w-[6px] {lockedRow('T1') ? '' : 'cursor-ew-resize hover:bg-accent/60'}" onpointerdown={(e) => grabLine(e, line, 'start')}></span>
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<span class="min-w-0 flex-1 truncate px-2 {lockedRow('T1') ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}" onpointerdown={(e) => grabLine(e, line, 'move')}>{line.text}</span>
								{#if line.presetId}<span class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-accent-2" title="Has its own animation"></span>{/if}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<span class="absolute inset-y-0 right-0 z-10 w-[6px] {lockedRow('T1') ? '' : 'cursor-ew-resize hover:bg-accent/60'}" onpointerdown={(e) => grabLine(e, line, 'end')}></span>
							</div>
						{/each}
						{#if !lines.length}
							<span class="sticky left-3 inline-block pt-[7px] text-[0.8rem] text-faint">Synced lyric lines appear here as blocks.</span>
						{/if}
						<div class="absolute inset-x-0 bottom-0 h-[13px] border-t border-line/60"></div>
					</div>

					<!-- T2 / T3: free text clips -->
					{#each ['T2', 'T3'] as const as track (track)}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							class="absolute inset-x-0 border-b border-line bg-bg/60 {hiddenRow(track) ? 'opacity-40' : ''}"
							data-track={track}
							style="top: {TOPS[track]}px; height: {ROWS[track]}px"
							ondblclick={(e) => addClipAt(e, track)}
						>
							{#each clips.filter((c) => c.track === track) as clip (clip.id)}
								<div
									class="absolute top-[3px] flex h-[22px] items-center overflow-hidden rounded-[3px] border text-[0.76rem] transition-colors
										{studio.clipSel.includes(clip.id) ? 'border-accent bg-accent-soft text-fg' : 'border-line-strong bg-raise text-dim hover:border-faint hover:text-fg'}"
									data-clip={clip.id}
									style="left: {clip.start * pps}px; width: {Math.max(4, (clip.end - clip.start) * pps - 1)}px"
									title="{formatTime(clip.start, 2)} – {formatTime(clip.end, 2)}  {clip.text}"
								>
									<!-- svelte-ignore a11y_no_static_element_interactions -->
									<span class="absolute inset-y-0 left-0 z-10 w-[6px] {lockedRow(track) ? '' : 'cursor-ew-resize hover:bg-accent/60'}" onpointerdown={(e) => grabClip(e, clip, 'start')}></span>
									<!-- svelte-ignore a11y_no_static_element_interactions -->
									<span class="min-w-0 flex-1 truncate px-2 {lockedRow(track) ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}" onpointerdown={(e) => grabClip(e, clip, 'move')}>{clip.text || 'Empty'}</span>
									<!-- svelte-ignore a11y_no_static_element_interactions -->
									<span class="absolute inset-y-0 right-0 z-10 w-[6px] {lockedRow(track) ? '' : 'cursor-ew-resize hover:bg-accent/60'}" onpointerdown={(e) => grabClip(e, clip, 'end')}></span>
								</div>
							{/each}
							{#if !clips.some((c) => c.track === track)}
								<span class="pointer-events-none sticky left-3 inline-block pt-[6px] text-[0.74rem] text-faint">Double-click to add {NAMES[track].toLowerCase()}.</span>
							{/if}
						</div>
					{/each}

					<!-- keyframes -->
					{#each dots as dot (dot.prop + dot.id)}
						{@const chosen = studio.selectedKey?.id === dot.id}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<span
							class="absolute z-10 h-[9px] w-[9px] -translate-x-1/2 rotate-45 border {studio.locked(dot.row) ? 'cursor-default' : 'cursor-ew-resize'}
								{chosen ? 'border-white bg-accent' : dot.row === 'T1' ? 'border-accent-2 bg-accent-2/70 hover:bg-accent-2' : 'border-accent bg-accent/70 hover:bg-accent'}"
							data-key={dot.prop}
							style="left: {dot.t * pps}px; top: {dot.row === 'T1' ? TOPS.T1 + ROWS.T1 - 11 : TOPS.V2 + 3 + dot.lane * 4}px"
							title={dot.title}
							onpointerdown={(e) => grabKey(e, dot)}
						></span>
					{/each}

					<div class="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-white" style="left: {studio.time * pps}px">
						<span class="absolute -top-px -left-[4px] h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-white"></span>
					</div>
				</div>
			{/if}
		</div>
	</div>
</div>
