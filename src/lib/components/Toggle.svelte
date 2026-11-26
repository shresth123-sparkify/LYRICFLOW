<script lang="ts">
	let { label, checked, hint = '', onchange }: { label: string; checked: boolean; hint?: string; onchange: (v: boolean) => void } = $props();
</script>

<label class="flex cursor-pointer items-center justify-between gap-3 py-1">
	<span class="min-w-0">
		<span class="block text-[0.92rem]">{label}</span>
		{#if hint}<span class="block text-[0.8rem] text-faint">{hint}</span>{/if}
	</span>
	<input type="checkbox" class="peer sr-only" {checked} onchange={(e) => onchange(e.currentTarget.checked)} />
	<span
		class="relative h-[1.15rem] w-[2.1rem] shrink-0 rounded-full border border-line-strong bg-bg transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-accent
			after:absolute after:top-[2px] after:left-[2px] after:h-[0.8rem] after:w-[0.8rem] after:rounded-full after:bg-dim after:transition-transform peer-checked:after:translate-x-[0.95rem] peer-checked:after:bg-white"
	></span>
</label>
