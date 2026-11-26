<script lang="ts">
	import '@fontsource-variable/inter';
	import '@fontsource-variable/space-grotesk';
	import '@fontsource-variable/playfair-display';
	import '@fontsource-variable/caveat';
	import '@fontsource-variable/jetbrains-mono';
	import '@fontsource/bebas-neue';
	import '@fontsource/anton';
	import '@fontsource/dm-serif-display';
	import '../app.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import Toasts from '#lib/components/Toasts.svelte';
	import { settings } from '#lib/stores/settings.svelte';
	import { studio } from '#lib/stores/studio.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		void settings.load();
		// never lose edits when the tab is closed or hidden
		const flush = () => void studio.flush();
		const hidden = () => document.visibilityState === 'hidden' && flush();
		window.addEventListener('pagehide', flush);
		document.addEventListener('visibilitychange', hidden);
		return () => {
			window.removeEventListener('pagehide', flush);
			document.removeEventListener('visibilitychange', hidden);
		};
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>LYRICFLOW — Lyric Video Engine</title>
</svelte:head>

<div class="h-dvh w-screen overflow-hidden bg-bg">
	{#if settings.loaded}
		{@render children()}
	{/if}
</div>

<Toasts />
