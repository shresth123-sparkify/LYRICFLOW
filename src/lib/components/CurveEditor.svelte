<script lang="ts">
	import { bezierValue, CURVE_PRESETS, CURVE_Y } from '#lib/animation/keyframes';
	import type { EaseCurve } from '#lib/types';

	// Editor for the bezier between a keyframe and the next one. Time runs left to right, the value
	// bottom to top; the dashed box is the 0..1 range, and a handle outside it makes the value
	// overshoot. `onchange(curve, live)` is called with live = true while a handle is dragged.
	let {
		curve,
		onchange,
		onstart,
		onend
	}: { curve: EaseCurve; onchange: (curve: EaseCurve, live: boolean) => void; onstart: () => void; onend: () => void } = $props();

	const W = 240;
	const H = 150;
	const PAD = 10;
	const [Y0, Y1] = CURVE_Y;
	const sx = (x: number) => PAD + x * (W - PAD * 2);
	const sy = (y: number) => PAD + ((Y1 - y) / (Y1 - Y0)) * (H - PAD * 2);

	const path = $derived.by(() => {
		let d = '';
		for (let i = 0; i <= 48; i++) d += `${i ? 'L' : 'M'}${sx(i / 48).toFixed(1)} ${sy(bezierValue(curve, i / 48)).toFixed(1)}`;
		return d;
	});
	const handles = $derived([
		{ i: 0 as const, x: curve[0], y: curve[1], ax: 0, ay: 0, name: 'Start handle' },
		{ i: 1 as const, x: curve[2], y: curve[3], ax: 1, ay: 1, name: 'End handle' }
	]);

	let svg: SVGSVGElement;
	const round = (n: number) => Math.round(n * 100) / 100;
	const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

	function withHandle(i: 0 | 1, x: number, y: number): EaseCurve {
		const next = [...curve] as EaseCurve;
		next[i * 2] = round(clamp(x, 0, 1));
		next[i * 2 + 1] = round(clamp(y, Y0, Y1));
		return next;
	}

	function grab(e: PointerEvent, i: 0 | 1) {
		e.preventDefault();
		const target = e.currentTarget as SVGCircleElement;
		target.setPointerCapture(e.pointerId);
		target.focus();
		onstart();
		const move = (ev: PointerEvent) => {
			const box = svg.getBoundingClientRect();
			const x = ((ev.clientX - box.left) / box.width) * W;
			const y = ((ev.clientY - box.top) / box.height) * H;
			onchange(withHandle(i, (x - PAD) / (W - PAD * 2), Y1 - ((y - PAD) / (H - PAD * 2)) * (Y1 - Y0)), true);
		};
		const up = () => {
			target.removeEventListener('pointermove', move);
			target.removeEventListener('pointerup', up);
			target.removeEventListener('pointercancel', up);
			onend();
		};
		target.addEventListener('pointermove', move);
		target.addEventListener('pointerup', up);
		target.addEventListener('pointercancel', up);
	}

	function nudge(e: KeyboardEvent, i: 0 | 1) {
		const step = e.shiftKey ? 0.1 : 0.01;
		const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
		const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
		if (!dx && !dy) return;
		e.preventDefault();
		e.stopPropagation();
		onchange(withHandle(i, curve[i * 2] + dx, curve[i * 2 + 1] + dy), false);
	}

	const same = (a: EaseCurve, b: EaseCurve) => a.every((n, i) => Math.abs(n - b[i]) < 0.005);
</script>

<div class="flex flex-col gap-2" data-curve-editor>
	<svg bind:this={svg} viewBox="0 0 {W} {H}" class="block w-full touch-none rounded-[3px] border border-line bg-bg" role="group" aria-label="Easing curve">
		<rect x={sx(0)} y={sy(1)} width={sx(1) - sx(0)} height={sy(0) - sy(1)} fill="none" stroke="var(--line-strong)" stroke-dasharray="3 3" />
		<line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="var(--line)" />
		{#each handles as h (h.i)}
			<line x1={sx(h.ax)} y1={sy(h.ay)} x2={sx(h.x)} y2={sy(h.y)} stroke="var(--accent-2)" stroke-opacity="0.6" />
		{/each}
		<path d={path} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />
		<circle cx={sx(0)} cy={sy(0)} r="2.5" fill="var(--dim)" />
		<circle cx={sx(1)} cy={sy(1)} r="2.5" fill="var(--dim)" />
		{#each handles as h (h.i)}
			<circle
				cx={sx(h.x)}
				cy={sy(h.y)}
				r="5.5"
				fill="var(--bg)"
				stroke="var(--accent-2)"
				stroke-width="2"
				class="cursor-grab focus-visible:outline-none focus-visible:[stroke:var(--fg)] active:cursor-grabbing"
				tabindex="0"
				role="slider"
				aria-label="{h.name} (arrow keys move it)"
				aria-valuenow={h.y}
				aria-valuemin={Y0}
				aria-valuemax={Y1}
				aria-valuetext="time {Math.round(h.x * 100)}%, value {Math.round(h.y * 100)}%"
				data-handle={h.i}
				onpointerdown={(e) => grab(e, h.i)}
				onkeydown={(e) => nudge(e, h.i)}
			/>
		{/each}
	</svg>
	<div class="flex items-center justify-between gap-2">
		<div class="flex flex-wrap gap-1">
			{#each CURVE_PRESETS as preset (preset.label)}
				<button class="chip !h-6 !px-2 !text-[0.8rem]" aria-pressed={same(curve, preset.curve)} onclick={() => onchange([...preset.curve], false)}>{preset.label}</button>
			{/each}
		</div>
	</div>
	<span class="font-mono text-[0.74rem] text-faint tabular-nums" data-curve-value>cubic-bezier({curve.map((n) => n.toFixed(2)).join(', ')})</span>
</div>
