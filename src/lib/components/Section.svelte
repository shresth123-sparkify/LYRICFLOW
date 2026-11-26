<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, children, aside }: { title: string; children: Snippet; aside?: Snippet } = $props();
</script>

<section class="border-b border-line px-4 py-4 last:border-b-0">
	<div class="mb-3 flex items-center justify-between gap-2">
		<h3 class="eyebrow">{title}</h3>
		{#if aside}{@render aside()}{/if}
	</div>
	<div class="flex flex-col gap-3">{@render children()}</div>
</section>
