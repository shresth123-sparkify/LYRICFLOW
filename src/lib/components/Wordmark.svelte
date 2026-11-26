<script lang="ts">
	let { small = false }: { small?: boolean } = $props();
</script>

<span class="inline-flex items-center gap-2 font-bold tracking-[0.26em] {small ? 'text-[0.9rem]' : 'text-[1.05rem]'}">
	<svg width={small ? 16 : 20} height={small ? 16 : 20} viewBox="0 0 32 32" aria-hidden="true">
		<defs><linearGradient id="wm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7bff" /><stop offset="1" stop-color="#38bdf8" /></linearGradient></defs>
		<path d="M5 9h13M5 16h22M5 23h9" stroke="url(#wm)" stroke-width="3.4" stroke-linecap="round" fill="none" />
	</svg>
	<span>LYRIC<span class="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">FLOW</span></span>
</span>
