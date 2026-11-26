<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		accept,
		label,
		onfile,
		disabled = false,
		compact = false,
		children
	}: { accept: string; label: string; onfile: (file: File) => void; disabled?: boolean; compact?: boolean; children: Snippet } = $props();

	let over = $state(false);
	let input = $state<HTMLInputElement>();

	function drop(e: DragEvent) {
		e.preventDefault();
		over = false;
		const file = e.dataTransfer?.files?.[0];
		if (file && !disabled) onfile(file);
	}
</script>

<button
	type="button"
	{disabled}
	aria-label={label}
	class="group relative flex w-full flex-col items-center justify-center gap-1.5 rounded-[4px] border border-dashed text-center transition-colors disabled:opacity-60
		{compact ? 'px-3 py-3' : 'px-4 py-7'}
		{over ? 'border-accent bg-accent-soft' : 'border-line-strong bg-bg hover:border-faint hover:bg-panel-2'}"
	onclick={() => input?.click()}
	ondragover={(e) => {
		e.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={drop}
>
	{@render children()}
</button>
<input
	bind:this={input}
	type="file"
	{accept}
	class="hidden"
	tabindex="-1"
	onchange={(e) => {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (file) onfile(file);
	}}
/>
