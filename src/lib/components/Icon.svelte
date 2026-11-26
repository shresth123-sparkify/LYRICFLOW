<script lang="ts" module>
	const PATHS = {
		play: 'M7 4.5v15l12-7.5z',
		pause: 'M8 5v14M16 5v14',
		music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
		image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01',
		film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4',
		mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
		text: 'M5 6V4h14v2M12 4v16M9 20h6',
		clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
		left: 'm15 6-6 6 6 6',
		volume: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
		target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
		restart: 'M6 5v14M19 5 9 12l10 7z',
		sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4v4M10 10v4M18 16v4',
		stop: 'M6 6h12v12H6z',
		link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
		plus: 'M12 5v14M5 12h14',
		folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
		library: 'M4 4v16M9 4v16M14 5l5 15',
		template: 'M4 4h16v5H4zM4 13h7v7H4zM15 13h5v7h-5z',
		settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.5l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 14H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.5 7.3l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z',
		undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
		redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
		copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
		download: 'M12 3v12m0 0-4-4m4 4 4-4M4 19h16',
		save: 'M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7',
		spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
		refresh: 'M20 11a8 8 0 0 0-14.9-3M4 5v3h3M4 13a8 8 0 0 0 14.9 3M20 19v-3h-3',
		trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
		up: 'm6 15 6-6 6 6',
		down: 'm6 9 6 6 6-6',
		right: 'm9 6 6 6-6 6',
		close: 'M6 6l12 12M18 6 6 18',
		star: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
		compare: 'M12 3v18M4 6h5v12H4zM15 6h5v12h-5z',
		layers: 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5',
		sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
		moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
		menu: 'M4 6h16M4 12h16M4 18h16',
		upload: 'M12 16V4m0 0-4 4m4-4 4 4M4 20h16',
		panel: 'M3 4h18v16H3zM15 4v16',
		check: 'm5 12 5 5 9-10',
		info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5',
		history: 'M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2',
		keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
		dots: 'M5 12h.01M12 12h.01M19 12h.01',
		search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
		edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
		eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
		'eye-off': 'M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.4 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2',
		lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
		unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2',
		scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12',
		magnet: 'M6 15V9a6 6 0 0 1 12 0v6h-4V9a2 2 0 0 0-4 0v6zM6 19h4M14 19h4',
		diamond: 'M12 3l9 9-9 9-9-9z',
		maximize: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
		merge: 'M3 6h5l4 6 4-6h5M12 12v8',
		cpu: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'
	} as const;
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name, size = 16, filled = false }: { name: IconName; size?: number; filled?: boolean } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill={filled ? 'currentColor' : 'none'}
	stroke="currentColor"
	stroke-width="1.6"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	class="shrink-0"
>
	<path d={PATHS[name]} />
</svg>
