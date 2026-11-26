<script lang="ts">
	import { fly } from 'svelte/transition';
	import { toasts } from '#lib/stores/toasts.svelte';
	import Icon from './Icon.svelte';
</script>

<div class="pointer-events-none fixed right-3 bottom-3 z-[100] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2" role="status" aria-live="polite">
	{#each toasts.items as t (t.id)}
		<div
			transition:fly={{ y: 12, duration: 180 }}
			class="pointer-events-auto flex items-start gap-2.5 border border-line-strong bg-raise px-3 py-2.5 shadow-xl rounded-[3px]
				{t.kind === 'error' ? 'border-l-2 border-l-danger' : t.kind === 'success' ? 'border-l-2 border-l-ok' : 'border-l-2 border-l-accent'}"
		>
			<p class="m-0 flex-1 text-[0.95rem] leading-snug">{t.message}</p>
			<button class="text-faint hover:text-fg" onclick={() => toasts.dismiss(t.id)} aria-label="Dismiss notification">
				<Icon name="close" size={13} />
			</button>
		</div>
	{/each}
</div>
