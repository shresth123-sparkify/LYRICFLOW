<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	let {
		open = $bindable(false),
		title,
		wide = false,
		onclose,
		children,
		footer
	}: { open?: boolean; title: string; wide?: boolean; onclose?: () => void; children: Snippet; footer?: Snippet } = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	function closed() {
		if (open) {
			open = false;
			onclose?.();
		}
	}
</script>

<dialog
	bind:this={dialog}
	onclose={closed}
	onclick={(e) => e.target === dialog && dialog?.close()}
	aria-label={title}
	class="m-auto w-[calc(100vw-1.5rem)] {wide ? 'max-w-6xl' : 'max-w-lg'} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[4px] border border-line-strong bg-panel p-0 text-fg shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
>
	{#if open}
		<div class="flex max-h-[calc(100dvh-2rem)] flex-col">
			<header class="flex items-center justify-between border-b border-line px-4 py-3">
				<h2 class="text-[1.05rem]">{title}</h2>
				<button class="btn btn-ghost btn-icon btn-sm" onclick={() => dialog?.close()} aria-label="Close dialog">
					<Icon name="close" />
				</button>
			</header>
			<div class="min-h-0 flex-1 overflow-y-auto p-4">{@render children()}</div>
			{#if footer}
				<footer class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">{@render footer()}</footer>
			{/if}
		</div>
	{/if}
</dialog>
