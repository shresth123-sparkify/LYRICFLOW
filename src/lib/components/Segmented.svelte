<script lang="ts" generics="T extends string | number">
	let {
		label,
		value,
		options,
		onchange
	}: { label: string; value: T; options: { value: T; label: string; disabled?: boolean; title?: string }[]; onchange: (v: T) => void } = $props();
</script>

<div role="radiogroup" aria-label={label} class="flex overflow-hidden rounded-[3px] border border-line bg-bg">
	{#each options as o (o.value)}
		<button
			type="button"
			role="radio"
			aria-checked={value === o.value}
			disabled={o.disabled}
			title={o.title}
			class="h-[2.1rem] min-w-0 flex-1 border-r border-line px-2 text-[0.86rem] transition-colors last:border-r-0 disabled:opacity-40
				{value === o.value ? 'bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]' : 'text-dim hover:bg-panel-2 hover:text-fg'}"
			onclick={() => onchange(o.value)}
		>
			{o.label}
		</button>
	{/each}
</div>
