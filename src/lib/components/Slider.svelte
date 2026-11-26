<script lang="ts">
	let {
		label,
		value,
		min = 0,
		max = 1,
		step = 0.01,
		format = (v: number) => String(Math.round(v * 100)),
		onchange
	}: {
		label: string;
		value: number;
		min?: number;
		max?: number;
		step?: number;
		format?: (v: number) => string;
		onchange: (v: number) => void;
	} = $props();

	const id = $props.id();
	const fill = $derived(((value - min) / (max - min)) * 100);
</script>

<div>
	<div class="flex items-baseline justify-between">
		<label class="label !mb-0" for={id}>{label}</label>
		<span class="font-mono text-[0.78rem] text-faint tabular-nums">{format(value)}</span>
	</div>
	<input {id} type="range" {min} {max} {step} {value} style="--fill: {fill}%" oninput={(e) => onchange(Number(e.currentTarget.value))} />
</div>
