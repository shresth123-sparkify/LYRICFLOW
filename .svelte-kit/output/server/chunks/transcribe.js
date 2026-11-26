import { f as snapshot, p as attr } from "./server.js";
// src/lib/stores/toasts.svelte.ts
var next = 1;
var Toasts = class {
	items = [];
	push(message, kind = "info", ms = 3800) {
		const id = next++;
		this.items.push({
			id,
			kind,
			message
		});
		setTimeout(() => this.dismiss(id), kind === "error" ? ms * 1.8 : ms);
	}
	success = (m) => this.push(m, "success");
	error = (m) => this.push(m, "error");
	dismiss(id) {
		this.items = this.items.filter((t) => t.id !== id);
	}
};
var toasts = new Toasts();
var errorMessage = (err) => err instanceof Error ? err.message : String(err);
// src/lib/components/Icon.svelte
var PATHS = {
	play: "M7 4.5v15l12-7.5z",
	pause: "M8 5v14M16 5v14",
	music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
	image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01",
	film: "M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4",
	mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
	text: "M5 6V4h14v2M12 4v16M9 20h6",
	clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
	left: "m15 6-6 6 6 6",
	volume: "M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
	target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
	restart: "M6 5v14M19 5 9 12l10 7z",
	sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4v4M10 10v4M18 16v4",
	stop: "M6 6h12v12H6z",
	link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
	plus: "M12 5v14M5 12h14",
	folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
	library: "M4 4v16M9 4v16M14 5l5 15",
	template: "M4 4h16v5H4zM4 13h7v7H4zM15 13h5v7h-5z",
	settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.5l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 14H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.5 7.3l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z",
	undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
	redo: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
	copy: "M9 9h11v11H9zM5 15H4V4h11v1",
	download: "M12 3v12m0 0-4-4m4 4 4-4M4 19h16",
	save: "M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7",
	spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z",
	refresh: "M20 11a8 8 0 0 0-14.9-3M4 5v3h3M4 13a8 8 0 0 0 14.9 3M20 19v-3h-3",
	trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
	up: "m6 15 6-6 6 6",
	down: "m6 9 6 6 6-6",
	right: "m9 6 6 6-6 6",
	close: "M6 6l12 12M18 6 6 18",
	star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
	compare: "M12 3v18M4 6h5v12H4zM15 6h5v12h-5z",
	layers: "m12 3 9 5-9 5-9-5zM3 13l9 5 9-5",
	sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
	moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
	menu: "M4 6h16M4 12h16M4 18h16",
	upload: "M12 16V4m0 0-4 4m4-4 4 4M4 20h16",
	panel: "M3 4h18v16H3zM15 4v16",
	check: "m5 12 5 5 9-10",
	info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5",
	history: "M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2",
	keyboard: "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10",
	dots: "M5 12h.01M12 12h.01M19 12h.01",
	search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
	edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
	eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
	"eye-off": "M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.4 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2",
	lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
	unlock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2",
	scissors: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12",
	magnet: "M6 15V9a6 6 0 0 1 12 0v6h-4V9a2 2 0 0 0-4 0v6zM6 19h4M14 19h4",
	diamond: "M12 3l9 9-9 9-9-9z",
	maximize: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
	merge: "M3 6h5l4 6 4-6h5M12 12v8",
	cpu: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"
};
function Icon($$renderer, $$props) {
	let { name, size = 16, filled = false } = $$props;
	$$renderer.push(`<svg${attr("width", size)}${attr("height", size)} viewBox="0 0 24 24"${attr("fill", filled ? "currentColor" : "none")} stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0"><path${attr("d", PATHS[name])}></path></svg>`);
}
// src/lib/db.ts
var DB_NAME = "lyricflow";
var DB_VERSION = 1;
var PROJECTS = "projects";
var ASSETS = "assets";
var KV = "kv";
var dbPromise = null;
function open() {
	dbPromise ??= new Promise((resolve, reject) => {
		if (typeof indexedDB === "undefined") {
			reject(/* @__PURE__ */ new Error("IndexedDB is not available in this browser."));
			return;
		}
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: "id" });
			if (!db.objectStoreNames.contains(ASSETS)) db.createObjectStore(ASSETS, { keyPath: "id" }).createIndex("projectId", "projectId");
			if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? /* @__PURE__ */ new Error("Could not open the local database."));
		req.onblocked = () => reject(/* @__PURE__ */ new Error("The local database is blocked by another tab."));
	});
	dbPromise.catch(() => dbPromise = null);
	return dbPromise;
}
/** Runs `fn` inside one transaction and resolves with its request result once the transaction commits. */
function tx(stores, mode, fn) {
	return open().then((db) => new Promise((resolve, reject) => {
		const t = db.transaction(stores, mode);
		const req = fn(t);
		t.oncomplete = () => resolve(req ? req.result : void 0);
		t.onerror = () => reject(t.error ?? /* @__PURE__ */ new Error("Storage error."));
		t.onabort = () => reject(t.error ?? /* @__PURE__ */ new Error("Storage transaction aborted (is the disk quota exceeded?)."));
	}));
}
var db = {
	async listProjects() {
		return (await tx([PROJECTS], "readonly", (t) => t.objectStore(PROJECTS).getAll())).sort((a, b) => b.updatedAt - a.updatedAt);
	},
	getProject: (id) => tx([PROJECTS], "readonly", (t) => t.objectStore(PROJECTS).get(id)),
	putProject: (project) => tx([PROJECTS], "readwrite", (t) => t.objectStore(PROJECTS).put(project)),
	/** Deletes a project together with every media blob that belongs to it. */
	deleteProject: (id) => tx([PROJECTS, ASSETS], "readwrite", (t) => {
		t.objectStore(PROJECTS).delete(id);
		const cursor = t.objectStore(ASSETS).index("projectId").openKeyCursor(IDBKeyRange.only(id));
		cursor.onsuccess = () => {
			const c = cursor.result;
			if (!c) return;
			t.objectStore(ASSETS).delete(c.primaryKey);
			c.continue();
		};
	}),
	/** Every media blob of one project. */
	assetsOf: (projectId) => tx([ASSETS], "readonly", (t) => t.objectStore(ASSETS).index("projectId").getAll(IDBKeyRange.only(projectId))),
	getAsset: (id) => tx([ASSETS], "readonly", (t) => t.objectStore(ASSETS).get(id)),
	putAsset: (asset) => tx([ASSETS], "readwrite", (t) => t.objectStore(ASSETS).put(asset)),
	deleteAsset: (id) => tx([ASSETS], "readwrite", (t) => t.objectStore(ASSETS).delete(id)),
	getSettings: () => tx([KV], "readonly", (t) => t.objectStore(KV).get("settings")),
	putSettings: (settings) => tx([KV], "readwrite", (t) => t.objectStore(KV).put(settings, "settings"))
};
/** Browser storage estimate, when the browser exposes one. */
async function storageEstimate() {
	try {
		const e = await navigator.storage?.estimate?.();
		return e && e.quota ? {
			usage: e.usage ?? 0,
			quota: e.quota
		} : null;
	} catch {
		return null;
	}
}
// src/lib/engine/presets.ts
var DEFAULT_STYLE = {
	presetId: "fade",
	fontFamily: "Inter Variable",
	fontWeight: 700,
	fontSize: 7,
	letterSpacing: -.01,
	lineHeight: 1.18,
	uppercase: false,
	align: "center",
	posX: .5,
	posY: .5,
	maxWidth: .8,
	color: "#ffffff",
	accent: "#7c9cff",
	dim: .45,
	stroke: 0,
	strokeColor: "#000000",
	shadow: .5,
	glow: 0,
	gradient: 0,
	gradientColor: "#7c9cff",
	speed: 1,
	textX: 0,
	textY: 0,
	textScale: 1,
	textRotation: 0,
	textOpacity: 1,
	textBlur: 0,
	bgFit: "cover",
	bgDim: .45,
	bgBlur: 0,
	bgMotion: "zoom-in",
	bgTint: "#4d7cff",
	bgTintAmount: 0,
	vignette: .5,
	bgX: 0,
	bgY: 0,
	bgZoom: 1,
	bgSaturation: 1,
	bgContrast: 1,
	bgBrightness: 1,
	bgHue: 0,
	bgStart: 0,
	bgSpeed: 1,
	bgEnd: 0,
	beatPulse: .3,
	reactSensitivity: 1,
	bassScale: 0,
	volumeGlow: 0,
	energyZoom: 0,
	highsBokeh: 0,
	grain: 0,
	bokeh: 0,
	particles: 0,
	scanlines: 0,
	chroma: 0,
	vhs: 0,
	crt: 0,
	trails: 0,
	spectrum: false,
	progressBar: false,
	titleCard: true
};
var DEFAULT_OUTPUT = {
	aspect: "16:9",
	resolution: 1080,
	fps: 30,
	format: "mp4",
	quality: "high"
};
/** Typography shared by presets that do not need a specific look, so switching back resets it. */
var BASE = {
	fontFamily: "Inter Variable",
	fontWeight: 700,
	fontSize: 7,
	letterSpacing: -.01,
	uppercase: false,
	align: "center",
	posX: .5,
	posY: .5,
	maxWidth: .8,
	glow: 0,
	shadow: .5,
	dim: .45,
	stroke: 0,
	gradient: 0,
	scanlines: 0,
	chroma: 0,
	vhs: 0,
	crt: 0,
	trails: 0,
	particles: 0
};
var PRESETS = [
	{
		id: "fade",
		name: "Clean Fade",
		description: "Lines rise in softly; the sung word lights up.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			o: 0,
			y: .35,
			duration: .5,
			ease: "power2.out"
		},
		exit: {
			o: 0,
			y: -.25,
			duration: .35,
			ease: "power2.in"
		},
		highlight: "color",
		style: { ...BASE }
	},
	{
		id: "karaoke",
		name: "Karaoke Fill",
		description: "Colour sweeps through each word in time with the vocal.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			o: 0,
			duration: .3,
			ease: "power1.out"
		},
		exit: {
			o: 0,
			duration: .25,
			ease: "power1.in"
		},
		highlight: "fill",
		style: {
			...BASE,
			fontWeight: 800,
			dim: .6,
			posY: .78,
			fontSize: 6
		}
	},
	{
		id: "scroll",
		name: "Scroll",
		description: "A running list: past lines drift up, the current one stands out.",
		layout: "scroll",
		unit: "word",
		timing: "line",
		enter: {
			duration: .6,
			ease: "power3.inOut"
		},
		exit: {
			duration: .4,
			ease: "power2.out"
		},
		highlight: "color",
		style: {
			...BASE,
			align: "left",
			posX: .1,
			maxWidth: .7,
			fontSize: 6,
			dim: .35
		}
	},
	{
		id: "pop",
		name: "Word Pop",
		description: "Each word springs in exactly as it is sung.",
		layout: "block",
		unit: "word",
		timing: "sync",
		enter: {
			o: 0,
			s: .4,
			duration: .35,
			ease: "back.out(2.2)"
		},
		exit: {
			o: 0,
			s: .92,
			duration: .25,
			ease: "power2.in"
		},
		highlight: "color",
		style: {
			...BASE,
			fontFamily: "Space Grotesk Variable",
			fontSize: 8
		}
	},
	{
		id: "kinetic",
		name: "Kinetic",
		description: "One huge word at a time, slammed to the beat.",
		layout: "single",
		unit: "word",
		timing: "sync",
		enter: {
			o: 0,
			s: 1.7,
			duration: .2,
			ease: "expo.out"
		},
		exit: {
			o: 0,
			s: .86,
			duration: .1,
			ease: "power2.in"
		},
		highlight: "none",
		style: {
			...BASE,
			fontFamily: "Anton",
			fontWeight: 400,
			fontSize: 16,
			uppercase: true,
			letterSpacing: .01,
			maxWidth: .86
		}
	},
	{
		id: "rise",
		name: "Mask Rise",
		description: "Words slide up from behind a hidden edge, one after another.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			y: 1.15,
			duration: .65,
			ease: "power4.out",
			stagger: .06
		},
		exit: {
			y: -1.15,
			duration: .4,
			ease: "power3.in",
			stagger: .025
		},
		highlight: "color",
		mask: true,
		style: {
			...BASE,
			fontFamily: "Space Grotesk Variable",
			fontWeight: 600,
			shadow: 0,
			dim: .5
		}
	},
	{
		id: "typewriter",
		name: "Typewriter",
		description: "Characters are typed in step with the words, with a blinking caret.",
		layout: "block",
		unit: "char",
		timing: "sync",
		enter: {
			o: 0,
			duration: .02,
			ease: "none"
		},
		exit: {
			o: 0,
			duration: .2,
			ease: "power1.in"
		},
		highlight: "none",
		caret: true,
		style: {
			...BASE,
			fontFamily: "JetBrains Mono Variable",
			fontWeight: 500,
			fontSize: 5.2,
			letterSpacing: 0
		}
	},
	{
		id: "blur",
		name: "Dream Blur",
		description: "Letters drift into focus; the sung word glows.",
		layout: "block",
		unit: "char",
		timing: "line",
		enter: {
			o: 0,
			b: .45,
			s: 1.15,
			duration: .7,
			ease: "power2.out",
			stagger: .022
		},
		exit: {
			o: 0,
			b: .4,
			duration: .5,
			ease: "power2.in",
			stagger: .008
		},
		highlight: "glow",
		style: {
			...BASE,
			fontFamily: "Playfair Display Variable",
			fontWeight: 500,
			glow: .25,
			dim: .7
		}
	},
	{
		id: "bounce",
		name: "Bounce",
		description: "Words drop in and bounce as they are sung.",
		layout: "block",
		unit: "word",
		timing: "sync",
		enter: {
			o: 0,
			y: -1.1,
			duration: .6,
			ease: "bounce.out"
		},
		exit: {
			o: 0,
			y: .5,
			duration: .3,
			ease: "power2.in",
			stagger: .02
		},
		highlight: "pop",
		style: {
			...BASE,
			fontFamily: "Space Grotesk Variable",
			fontSize: 8
		}
	},
	{
		id: "glitch",
		name: "Glitch",
		description: "Hard cuts with an RGB split on every word.",
		layout: "block",
		unit: "word",
		timing: "sync",
		enter: {
			o: 0,
			x: -.25,
			duration: .18,
			ease: "steps(4)"
		},
		exit: {
			o: 0,
			x: .2,
			duration: .12,
			ease: "steps(3)"
		},
		highlight: "none",
		glitch: true,
		style: {
			...BASE,
			fontFamily: "JetBrains Mono Variable",
			fontWeight: 800,
			uppercase: true,
			fontSize: 6,
			shadow: 0
		}
	},
	{
		id: "neon",
		name: "Neon Pulse",
		description: "A soft neon sign: the sung word flares.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			o: 0,
			s: .94,
			duration: .5,
			ease: "sine.out",
			stagger: .03
		},
		exit: {
			o: 0,
			s: 1.04,
			duration: .4,
			ease: "sine.in"
		},
		highlight: "glow",
		style: {
			...BASE,
			fontFamily: "Caveat Variable",
			fontWeight: 700,
			fontSize: 10,
			glow: .7,
			shadow: 0,
			dim: .55
		}
	},
	{
		id: "cinematic",
		name: "Cinematic",
		description: "Wide capitals track in slowly along the lower third.",
		layout: "block",
		unit: "char",
		timing: "line",
		enter: {
			o: 0,
			sp: .35,
			b: .12,
			duration: 1.1,
			ease: "power3.out",
			stagger: .012
		},
		exit: {
			o: 0,
			sp: .12,
			duration: .7,
			ease: "power2.in"
		},
		highlight: "none",
		style: {
			...BASE,
			fontWeight: 400,
			fontSize: 4.2,
			uppercase: true,
			letterSpacing: .28,
			posY: .8,
			maxWidth: .86
		}
	},
	{
		id: "outline",
		name: "Neon Outline",
		description: "Glowing outlines trace themselves in; each word fills with light as it is sung.",
		layout: "block",
		unit: "char",
		timing: "line",
		enter: {
			o: 0,
			duration: .9,
			ease: "power2.out",
			stagger: .03
		},
		exit: {
			o: 0,
			duration: .45,
			ease: "power2.in",
			stagger: .008
		},
		highlight: "glow",
		outline: true,
		style: {
			...BASE,
			fontFamily: "Space Grotesk Variable",
			fontWeight: 700,
			fontSize: 9,
			letterSpacing: .04,
			uppercase: true,
			shadow: 0,
			glow: .45,
			dim: .7
		}
	},
	{
		id: "editorial",
		name: "Editorial",
		description: "Magazine type: huge serif words rise from behind an edge, set flush left.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			y: 1.1,
			r: 4,
			duration: .8,
			ease: "power4.out",
			stagger: .07
		},
		exit: {
			y: -1.1,
			duration: .45,
			ease: "power3.in",
			stagger: .02
		},
		main: {
			x: .12,
			duration: 1,
			ease: "none"
		},
		highlight: "color",
		mask: true,
		style: {
			...BASE,
			fontFamily: "DM Serif Display",
			fontWeight: 400,
			fontSize: 11.5,
			letterSpacing: -.025,
			lineHeight: 1.02,
			align: "left",
			posX: .07,
			posY: .56,
			maxWidth: .86,
			shadow: .25,
			dim: .5
		}
	},
	{
		id: "vhs",
		name: "VHS Tape",
		description: "A worn tape: scanlines, colour fringing and tracking tears on stepped type.",
		layout: "block",
		unit: "word",
		timing: "line",
		enter: {
			o: 0,
			x: -.18,
			duration: .24,
			ease: "steps(4)",
			stagger: .03
		},
		exit: {
			o: 0,
			x: .14,
			duration: .18,
			ease: "steps(3)"
		},
		highlight: "color",
		glitch: true,
		style: {
			...BASE,
			fontFamily: "JetBrains Mono Variable",
			fontWeight: 700,
			fontSize: 5.6,
			letterSpacing: .02,
			uppercase: true,
			shadow: .2,
			glow: .18,
			dim: .55,
			scanlines: .55,
			chroma: .5,
			vhs: .5
		}
	},
	{
		id: "ember",
		name: "Embers",
		description: "Glowing gradient words that throw sparks on every beat.",
		layout: "block",
		unit: "word",
		timing: "sync",
		enter: {
			o: 0,
			y: .3,
			s: .9,
			b: .1,
			g: .8,
			duration: .45,
			ease: "power3.out"
		},
		exit: {
			o: 0,
			y: -.2,
			b: .12,
			duration: .4,
			ease: "power2.in",
			stagger: .015
		},
		main: {
			y: -.06,
			duration: 1,
			ease: "none"
		},
		highlight: "glow",
		style: {
			...BASE,
			fontFamily: "Bebas Neue",
			fontWeight: 400,
			fontSize: 10,
			letterSpacing: .03,
			uppercase: true,
			shadow: .3,
			glow: .35,
			dim: .6,
			gradient: .85,
			particles: .6
		}
	}
];
/**
* The moment of a video background shown at song time `t`: trimmed start, playback speed, looping.
* Shared by the preview and the exporter so they pick the same frame.
*/
function videoTime(t, style, length) {
	if (!(length > 0)) return 0;
	const { start, span } = videoSpan(style, length);
	if (span <= .05) return start;
	return start + Math.max(0, t) * Math.max(.1, style.bgSpeed || 1) % span;
}
/** The part of a video background that plays: from the start point to the end point (or the clip's end). */
function videoSpan(style, length) {
	const start = Math.max(0, Math.min(length - .1, style.bgStart || 0));
	const end = style.bgEnd && style.bgEnd > start + .2 ? Math.min(length, style.bgEnd) : length;
	return {
		start,
		end,
		span: end - start
	};
}
var findPreset = (id) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
/** Frame size in pixels (both even, as video encoders require). */
function outputSize(o) {
	const even = (n) => Math.round(n / 2) * 2;
	const r = o.resolution;
	if (o.aspect === "custom") {
		const side = (v, fallback) => Math.max(240, Math.min(2160, even(typeof v === "number" && Number.isFinite(v) ? v : fallback)));
		return {
			width: side(o.customWidth, 1920),
			height: side(o.customHeight, 1080)
		};
	}
	switch (o.aspect) {
		case "9:16": return {
			width: r,
			height: even(r * 16 / 9)
		};
		case "1:1": return {
			width: r,
			height: r
		};
		case "4:5": return {
			width: r,
			height: even(r * 5 / 4)
		};
		default: return {
			width: even(r * 16 / 9),
			height: r
		};
	}
}
// src/lib/animation/custom.ts
var CUSTOM_PREFIX = "custom-";
var EASE_OPTIONS = [
	{
		value: "none",
		label: "Linear"
	},
	{
		value: "power1.out",
		label: "Soft out"
	},
	{
		value: "power2.out",
		label: "Smooth out"
	},
	{
		value: "power3.out",
		label: "Strong out"
	},
	{
		value: "expo.out",
		label: "Snap out"
	},
	{
		value: "power2.in",
		label: "Smooth in"
	},
	{
		value: "power2.inOut",
		label: "Smooth in-out"
	},
	{
		value: "sine.inOut",
		label: "Gentle in-out"
	},
	{
		value: "back.out(1.7)",
		label: "Overshoot"
	},
	{
		value: "back.out(2.2)",
		label: "Big overshoot"
	},
	{
		value: "elastic.out(1, 0.5)",
		label: "Elastic"
	},
	{
		value: "bounce.out",
		label: "Bounce"
	},
	{
		value: "steps(4)",
		label: "Stepped"
	}
];
/** Motion values a builder control can set, with their slider ranges. Offsets are in em. */
var MOTION_FIELDS = [
	{
		key: "o",
		label: "Opacity",
		min: 0,
		max: 1,
		step: .01,
		neutral: 1,
		format: (v) => `${Math.round(v * 100)}%`
	},
	{
		key: "x",
		label: "Move X",
		min: -3,
		max: 3,
		step: .05,
		neutral: 0,
		format: (v) => `${v.toFixed(2)} em`
	},
	{
		key: "y",
		label: "Move Y",
		min: -3,
		max: 3,
		step: .05,
		neutral: 0,
		format: (v) => `${v.toFixed(2)} em`
	},
	{
		key: "s",
		label: "Scale",
		min: 0,
		max: 3,
		step: .01,
		neutral: 1,
		format: (v) => `${Math.round(v * 100)}%`
	},
	{
		key: "r",
		label: "Rotation",
		min: -180,
		max: 180,
		step: 1,
		neutral: 0,
		format: (v) => `${Math.round(v)}°`
	},
	{
		key: "b",
		label: "Blur",
		min: 0,
		max: .6,
		step: .01,
		neutral: 0,
		format: (v) => `${v.toFixed(2)} em`
	},
	{
		key: "g",
		label: "Glow",
		min: 0,
		max: 1.5,
		step: .01,
		neutral: 0,
		format: (v) => `${Math.round(v * 100)}%`
	},
	{
		key: "sp",
		label: "Spread",
		min: 0,
		max: 1,
		step: .01,
		neutral: 0,
		format: (v) => `${Math.round(v * 100)}%`
	}
];
var clampTo = (v, min, max, fallback) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
var pick = (v, allowed, fallback) => allowed.includes(v) ? v : fallback;
var ease = (v, fallback) => EASE_OPTIONS.some((e) => e.value === v) ? v : fallback;
function cleanMotion$1(input, fallback, maxDuration) {
	const raw = typeof input === "object" && input !== null ? input : {};
	const out = {
		duration: clampTo(raw.duration, .02, maxDuration, fallback.duration),
		ease: ease(raw.ease, "power2.out")
	};
	for (const f of MOTION_FIELDS) {
		const v = raw[f.key];
		if (typeof v === "number" && Number.isFinite(v) && v !== f.neutral) out[f.key] = Math.min(f.max, Math.max(f.min, v));
	}
	const stagger = clampTo(raw.stagger, 0, .5, 0);
	if (stagger > 0) out.stagger = stagger;
	const delay = clampTo(raw.delay, 0, 2, 0);
	if (delay > 0) out.delay = delay;
	return out;
}
/** A safe copy of a stored custom preset, or null when it cannot be one. */
function cleanPreset(input) {
	if (typeof input !== "object" || input === null) return null;
	const raw = input;
	if (typeof raw.id !== "string" || !raw.id.startsWith("custom-") || raw.id.length > 60) return null;
	const base = findPreset("fade");
	const preset = {
		id: raw.id,
		name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 40) : "Custom",
		description: "Custom animation",
		layout: pick(raw.layout, ["block", "single"], "block"),
		unit: pick(raw.unit, ["word", "char"], "word"),
		timing: pick(raw.timing, ["line", "sync"], "line"),
		enter: cleanMotion$1(raw.enter, base.enter, 3),
		exit: cleanMotion$1(raw.exit, base.exit, 3),
		highlight: pick(raw.highlight, [
			"none",
			"color",
			"fill",
			"pop",
			"glow"
		], "color"),
		style: {}
	};
	if (raw.main && typeof raw.main === "object") {
		const main = cleanMotion$1(raw.main, {
			duration: 1,
			ease: "none"
		}, 3);
		const values = Object.fromEntries(MOTION_FIELDS.filter((f) => f.key !== "o" && main[f.key] !== void 0).map((f) => [f.key, main[f.key]]));
		if (Object.keys(values).length) preset.main = {
			...values,
			duration: 1,
			ease: ease(raw.main.ease, "none")
		};
	}
	if (raw.mask === true) preset.mask = true;
	if (raw.caret === true) preset.caret = true;
	if (raw.glitch === true) preset.glitch = true;
	if (raw.outline === true) preset.outline = true;
	if (preset.layout === "single") preset.unit = "word";
	return preset;
}
function cleanPresets(input) {
	if (!Array.isArray(input)) return [];
	const out = [];
	for (const raw of input.slice(0, 64)) {
		const preset = cleanPreset(raw);
		if (preset && !out.some((p) => p.id === preset.id)) out.push(preset);
	}
	return out;
}
/** A new custom preset that starts as a copy of `from` (built-in or custom). Scrolling presets become block ones. */
function customFrom(from, id, name) {
	return cleanPreset({
		...structuredClone(from),
		id: CUSTOM_PREFIX + id,
		name,
		layout: from.layout === "scroll" ? "block" : from.layout
	});
}
/** Looks a preset up among the project's custom ones first, then the built-in ones. */
function resolvePreset(id, custom) {
	if (!id) return null;
	return custom?.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === id) ?? null;
}
// src/lib/lyrics/local-models.ts
var LOCAL_MODELS = [
	{
		id: "turbo",
		label: "Whisper Large v3 Turbo",
		engine: "whisper",
		multilingual: true,
		repo: "onnx-community/whisper-large-v3-turbo_timestamped",
		summary: "Most accurate on singing over music. Needs WebGPU.",
		webgpu: {
			dtype: {
				encoder_model: "fp16",
				decoder_model_merged: "q4"
			},
			megabytes: 1610,
			needsF16: true
		},
		wasm: null
	},
	{
		id: "parakeet",
		label: "NVIDIA Parakeet TDT 0.6B v2",
		engine: "parakeet",
		multilingual: false,
		repo: "ysdede/parakeet-tdt-0.6b-v2-onnx",
		summary: "English only. A speech model with precise word timing and punctuation; not trained on singing.",
		webgpu: {
			dtype: {
				encoder: "fp16",
				decoder: "int8"
			},
			megabytes: 1250,
			needsF16: true
		},
		wasm: {
			dtype: {
				encoder: "int8",
				decoder: "int8"
			},
			megabytes: 665
		}
	},
	{
		id: "small",
		label: "Whisper Small",
		engine: "whisper",
		multilingual: true,
		repo: "onnx-community/whisper-small_timestamped",
		summary: "Good on clear vocals, much smaller download.",
		webgpu: {
			dtype: {
				encoder_model: "fp32",
				decoder_model_merged: "q4"
			},
			megabytes: 590,
			needsF16: false
		},
		wasm: {
			dtype: {
				encoder_model: "q8",
				decoder_model_merged: "q8"
			},
			megabytes: 250
		}
	},
	{
		id: "base",
		label: "Whisper Base",
		engine: "whisper",
		multilingual: true,
		repo: "onnx-community/whisper-base_timestamped",
		summary: "Fast and light; expect more wrong words.",
		webgpu: {
			dtype: {
				encoder_model: "fp32",
				decoder_model_merged: "q4"
			},
			megabytes: 210,
			needsF16: false
		},
		wasm: {
			dtype: {
				encoder_model: "q8",
				decoder_model_merged: "q8"
			},
			megabytes: 80
		}
	}
];
var DEFAULT_LOCAL_MODEL = "turbo";
var findLocalModel = (id) => LOCAL_MODELS.find((m) => m.id === id) ?? LOCAL_MODELS[0];
/** Asks the browser for a WebGPU adapter. Works on the page and in a worker. */
async function probeGpu() {
	try {
		const adapter = await navigator.gpu?.requestAdapter();
		return adapter ? {
			webgpu: true,
			f16: adapter.features.has("shader-f16")
		} : {
			webgpu: false,
			f16: false
		};
	} catch {
		return {
			webgpu: false,
			f16: false
		};
	}
}
/** Picks the build of a model this browser can run, or says why it cannot. */
function chooseBuild(model, caps) {
	if (caps.webgpu && (caps.f16 || !model.webgpu.needsF16)) return {
		ok: true,
		device: "webgpu",
		build: model.webgpu
	};
	if (model.wasm) return {
		ok: true,
		device: "wasm",
		build: model.wasm
	};
	const missing = caps.webgpu ? "a graphics adapter with half-float shader support" : "WebGPU";
	return {
		ok: false,
		reason: `${model.label} needs ${missing}, which this browser does not offer. Choose Whisper Small or Base instead.`
	};
}
/** Rough working memory of a model's CPU build, in gigabytes, for the warning shown before it runs. */
var cpuMemoryGb = (model) => model.id === "base" ? .6 : model.id === "small" ? 2 : model.id === "parakeet" ? 3 : 4;
var sizeLabel = (megabytes) => megabytes >= 1e3 ? `${(megabytes / 1e3).toFixed(1)} GB` : `${megabytes} MB`;
var cachedCaps = null;
var capsProbe = null;
/** The WebGPU probe, run once per page. `knownCaps()` returns its result once it has finished. */
function probeGpuOnce() {
	capsProbe ??= probeGpu().then((caps) => cachedCaps = caps);
	return capsProbe;
}
var knownCaps = () => cachedCaps;
/**
* The model that will really run: the preferred one when this browser can run it, otherwise the
* lightest one (Whisper Base), which runs on any browser with WebAssembly.
*/
function pickRunnable(preferredId, caps) {
	const preferred = findLocalModel(preferredId);
	const lightestFirst = [...LOCAL_MODELS].reverse().filter((m) => m !== preferred);
	for (const model of [preferred, ...lightestFirst]) {
		const choice = chooseBuild(model, caps);
		if (choice.ok) return {
			model,
			device: choice.device,
			build: choice.build,
			insteadOf: model === preferred ? null : preferred
		};
	}
	const base = LOCAL_MODELS[LOCAL_MODELS.length - 1];
	return {
		model: base,
		device: "wasm",
		build: base.wasm ?? base.webgpu,
		insteadOf: preferred
	};
}
// src/lib/stores/settings.svelte.ts
var DEFAULT_SETTINGS = {
	transcription: {
		localModel: DEFAULT_LOCAL_MODEL,
		language: ""
	},
	autosave: true,
	favourites: [],
	library: []
};
var SettingsStore = class {
	value = structuredClone(DEFAULT_SETTINGS);
	loaded = false;
	loading = null;
	load() {
		this.loading ??= (async () => {
			try {
				const stored = await db.getSettings();
				if (stored) {
					const old = stored.transcription;
					const localModel = LOCAL_MODELS.some((m) => m.id === old?.localModel) ? old.localModel : DEFAULT_LOCAL_MODEL;
					this.value = {
						...structuredClone(DEFAULT_SETTINGS),
						autosave: stored.autosave !== false,
						favourites: Array.isArray(stored.favourites) ? stored.favourites.filter((id) => typeof id === "string").slice(0, 64) : [],
						library: cleanPresets(stored.library),
						transcription: {
							localModel,
							language: typeof old?.language === "string" ? old.language : ""
						}
					};
				}
			} catch (err) {
				toasts.error(`Settings could not be loaded: ${errorMessage(err)}`);
			}
			this.loaded = true;
		})();
		return this.loading;
	}
	isFavourite(id) {
		return this.value.favourites.includes(id);
	}
	toggleFavourite(id) {
		const list = this.value.favourites;
		this.value.favourites = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
		this.save();
	}
	/** Saves (or replaces) a custom animation in the library shared by every project. Returns false when it is full. */
	saveToLibrary(preset) {
		const clean = cleanPreset(snapshot(preset));
		if (!clean) return false;
		const others = this.value.library.filter((p) => p.id !== clean.id);
		if (others.length >= 64) return false;
		this.value.library = [...others, clean];
		this.save();
		return true;
	}
	removeFromLibrary(id) {
		this.value.library = this.value.library.filter((p) => p.id !== id);
		this.save();
	}
	async save() {
		try {
			await db.putSettings(snapshot(this.value));
		} catch (err) {
			toasts.error(`Settings could not be saved: ${errorMessage(err)}`);
		}
	}
};
var settings = new SettingsStore();
// src/lib/animation/keyframes.ts
var pct = (v) => `${Math.round(v * 100)}%`;
var num = (min, max, step, format) => ({
	kind: "number",
	min,
	max,
	step,
	format
});
var colour = {
	kind: "colour",
	min: 0,
	max: 0,
	step: 0,
	format: String
};
var KEY_PROPS = {
	textX: {
		label: "Position X",
		group: "transform",
		...num(-.5, .5, .005, (v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`)
	},
	textY: {
		label: "Position Y",
		group: "transform",
		...num(-.5, .5, .005, (v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`)
	},
	textScale: {
		label: "Scale",
		group: "transform",
		...num(.2, 3, .01, pct)
	},
	textRotation: {
		label: "Rotation",
		group: "transform",
		...num(-180, 180, .5, (v) => `${v.toFixed(1)}°`)
	},
	textOpacity: {
		label: "Opacity",
		group: "transform",
		...num(0, 1, .01, pct)
	},
	textBlur: {
		label: "Blur",
		group: "transform",
		...num(0, 30, .1, (v) => `${v.toFixed(1)} px`)
	},
	color: {
		label: "Text colour",
		group: "colour",
		...colour
	},
	accent: {
		label: "Highlight colour",
		group: "colour",
		...colour
	},
	bgTint: {
		label: "Background tint",
		group: "colour",
		...colour
	},
	glow: {
		label: "Glow",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	bgDim: {
		label: "Background dim",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	bgBlur: {
		label: "Background blur",
		group: "effects",
		...num(0, 40, .5, (v) => `${v.toFixed(1)} px`)
	},
	bgTintAmount: {
		label: "Tint amount",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	vignette: {
		label: "Vignette",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	grain: {
		label: "Grain",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	bokeh: {
		label: "Bokeh",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	beatPulse: {
		label: "Beat pulse",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	bgX: {
		label: "Background pan X",
		group: "effects",
		...num(-1, 1, .01, pct)
	},
	bgY: {
		label: "Background pan Y",
		group: "effects",
		...num(-1, 1, .01, pct)
	},
	bgZoom: {
		label: "Background zoom",
		group: "effects",
		...num(1, 3, .01, pct)
	},
	bgSaturation: {
		label: "Background saturation",
		group: "effects",
		...num(0, 2, .01, pct)
	},
	bgBrightness: {
		label: "Background brightness",
		group: "effects",
		...num(.3, 1.7, .01, pct)
	},
	particles: {
		label: "Beat sparks",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	scanlines: {
		label: "Scanlines",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	chroma: {
		label: "Colour fringing",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	vhs: {
		label: "Tape wear",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	crt: {
		label: "CRT curve",
		group: "effects",
		...num(0, 1, .01, pct)
	},
	trails: {
		label: "Light trails",
		group: "effects",
		...num(0, 1, .01, pct)
	}
};
/** The transform properties: they exist for the primary lyrics and for every text clip. */
var MOTION_PROPS = [
	"textX",
	"textY",
	"textScale",
	"textRotation",
	"textOpacity",
	"textBlur"
];
var isMotionProp = (prop) => MOTION_PROPS.includes(prop);
var NO_MOTION = {
	textX: 0,
	textY: 0,
	textScale: 1,
	textRotation: 0,
	textOpacity: 1,
	textBlur: 0
};
/** A stored clip transform made safe: every value a finite number inside its property's range. */
function cleanMotion(input) {
	const out = { ...NO_MOTION };
	if (typeof input !== "object" || input === null) return out;
	for (const prop of MOTION_PROPS) {
		const v = input[prop];
		if (typeof v === "number" && Number.isFinite(v)) out[prop] = Math.min(KEY_PROPS[prop].max, Math.max(KEY_PROPS[prop].min, v));
	}
	return out;
}
var KEY_PROP_IDS = Object.keys(KEY_PROPS);
var EASES = [
	{
		value: "linear",
		label: "Linear"
	},
	{
		value: "ease-in",
		label: "Ease in"
	},
	{
		value: "ease-out",
		label: "Ease out"
	},
	{
		value: "ease-in-out",
		label: "Ease in-out"
	},
	{
		value: "hold",
		label: "Hold"
	},
	{
		value: "custom",
		label: "Custom curve"
	}
];
/** The bezier closest to each built-in ease: where the curve editor starts from. */
var EASE_CURVES = {
	linear: [
		.25,
		.25,
		.75,
		.75
	],
	"ease-in": [
		.42,
		0,
		1,
		1
	],
	"ease-out": [
		0,
		0,
		.58,
		1
	],
	"ease-in-out": [
		.42,
		0,
		.58,
		1
	],
	hold: [
		.25,
		.25,
		.75,
		.75
	],
	custom: [
		.42,
		0,
		.58,
		1
	]
};
/** Named starting points for the curve editor. The last two leave the 0..1 range on purpose. */
var CURVE_PRESETS = [
	{
		label: "Smooth",
		curve: [
			.42,
			0,
			.58,
			1
		]
	},
	{
		label: "Snap",
		curve: [
			.1,
			.9,
			.2,
			1
		]
	},
	{
		label: "Slow start",
		curve: [
			.7,
			0,
			.84,
			0
		]
	},
	{
		label: "Overshoot",
		curve: [
			.34,
			1.56,
			.64,
			1
		]
	},
	{
		label: "Wind-up",
		curve: [
			.36,
			-.5,
			.66,
			1
		]
	}
];
/** Vertical range a control point may reach: outside 0..1 the value overshoots or pulls back first. */
var CURVE_Y = [-1, 2];
/** A stored curve made safe: four finite numbers, x within 0..1, y within `CURVE_Y`; otherwise null. */
function cleanCurve(input) {
	if (!Array.isArray(input) || input.length !== 4 || input.some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
	const [x1, y1, x2, y2] = input;
	const x = (n) => Math.min(1, Math.max(0, n));
	const y = (n) => Math.min(CURVE_Y[1], Math.max(CURVE_Y[0], n));
	return [
		x(x1),
		y(y1),
		x(x2),
		y(y2)
	];
}
/** y of the cubic bezier (0,0) (x1,y1) (x2,y2) (1,1) at horizontal position `p` (0..1). */
function bezierValue([x1, y1, x2, y2], p) {
	if (p <= 0) return 0;
	if (p >= 1) return 1;
	const at = (a, b, s) => ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
	let lo = 0;
	let hi = 1;
	let s = p;
	for (let i = 0; i < 24; i++) {
		const x = at(x1, x2, s);
		if (Math.abs(x - p) < 1e-6) break;
		if (x < p) lo = s;
		else hi = s;
		s = (lo + hi) / 2;
	}
	return at(y1, y2, s);
}
/** Two keys closer than this are the same key (about one frame at 60 fps). */
var KEY_EPSILON = .017;
function easeValue(ease, p, curve) {
	switch (ease) {
		case "custom": return curve ? bezierValue(curve, p) : p;
		case "hold": return 0;
		case "ease-in": return p * p;
		case "ease-out": return 1 - (1 - p) * (1 - p);
		case "ease-in-out": return p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
		default: return p;
	}
}
var parsed = /* @__PURE__ */ new Map();
function rgb(hex) {
	let c = parsed.get(hex);
	if (!c) {
		const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
		c = m ? [
			parseInt(m[1], 16),
			parseInt(m[2], 16),
			parseInt(m[3], 16)
		] : [
			255,
			255,
			255
		];
		if (parsed.size > 512) parsed.clear();
		parsed.set(hex, c);
	}
	return c;
}
/** Blend of two #rrggbb colours as #rrggbb; `p` = 0 gives `a`, 1 gives `b`. */
function mixHex(a, b, p) {
	if (p <= 0) return a;
	if (p >= 1) return b;
	const x = rgb(a);
	const y = rgb(b);
	let out = "#";
	for (let i = 0; i < 3; i++) out += Math.round(x[i] + (y[i] - x[i]) * p).toString(16).padStart(2, "0");
	return out;
}
/** Value of a track at time `t`. Before the first key and after the last, the nearest key holds. */
function valueAt(track, t) {
	const keys = track.keys;
	if (t <= keys[0].t) return keys[0].value;
	const last = keys[keys.length - 1];
	if (t >= last.t) return last.value;
	let lo = 0;
	let hi = keys.length - 1;
	while (hi - lo > 1) {
		const mid = lo + hi >> 1;
		if (keys[mid].t <= t) lo = mid;
		else hi = mid;
	}
	const a = keys[lo];
	const b = keys[hi];
	const p = easeValue(a.ease, (t - a.t) / (b.t - a.t), a.curve);
	if (typeof a.value === "number" && typeof b.value === "number") {
		const v = a.value + (b.value - a.value) * p;
		const info = KEY_PROPS[track.prop];
		return p < 0 || p > 1 ? Math.min(info.max, Math.max(info.min, v)) : v;
	}
	return mixHex(String(a.value), String(b.value), p);
}
/** The style at time `t`. Returns `style` itself when nothing is keyframed. */
function applyKeyframes(style, tracks, t) {
	if (!tracks.length) return style;
	const out = { ...style };
	for (const track of tracks) if (track.keys.length) out[track.prop] = valueAt(track, t);
	return out;
}
var findTrack = (tracks, prop) => tracks.find((k) => k.prop === prop);
var keyAt = (track, t) => track?.keys.find((k) => Math.abs(k.t - t) <= KEY_EPSILON);
var sorted = (keys) => [...keys].sort((a, b) => a.t - b.t);
/** Sets the value at `t`, replacing a key that is already there. Returns new tracks. */
function setKey(tracks, prop, t, value, id, ease = "ease-in-out") {
	const track = findTrack(tracks, prop);
	if (!track) return [...tracks, {
		prop,
		keys: [{
			id,
			t,
			value,
			ease
		}]
	}];
	const existing = keyAt(track, t);
	const keys = existing ? track.keys.map((k) => k === existing ? {
		...k,
		value
	} : k) : sorted([...track.keys, {
		id,
		t,
		value,
		ease
	}]);
	return tracks.map((k) => k === track ? {
		prop,
		keys
	} : k);
}
/** Removes one key; a track with no keys left is dropped. */
function removeKey(tracks, prop, id) {
	return tracks.map((k) => k.prop === prop ? {
		prop,
		keys: k.keys.filter((key) => key.id !== id)
	} : k).filter((k) => k.keys.length > 0);
}
/** Moves a key in time. It cannot land on another key of the same track. */
function moveKey(tracks, prop, id, t) {
	return tracks.map((k) => {
		if (k.prop !== prop) return k;
		if (k.keys.some((key) => key.id !== id && Math.abs(key.t - t) <= .017)) return k;
		return {
			prop,
			keys: sorted(k.keys.map((key) => key.id === id ? {
				...key,
				t
			} : key))
		};
	});
}
function patchKey(tracks, prop, id, patch) {
	return tracks.map((k) => k.prop === prop ? {
		prop,
		keys: k.keys.map((key) => key.id === id ? {
			...key,
			...patch
		} : key)
	} : k);
}
/** Time of the nearest key strictly before (`dir` -1) or after (+1) `t`, or null. */
function neighbourKey(track, t, dir) {
	if (!track) return null;
	const times = track.keys.map((k) => k.t);
	return (dir < 0 ? times.filter((x) => x < t - .017).pop() : times.find((x) => x > t + .017)) ?? null;
}
/** Every key moved by `dt` seconds (never before 0); with `newId`, the keys get new ids (a copy). */
function shiftTracks(tracks, dt, newId) {
	return tracks.map((k) => ({
		prop: k.prop,
		keys: k.keys.map((key) => ({
			...key,
			id: newId ? newId() : key.id,
			t: Math.max(0, Math.round((key.t + dt) * 100) / 100)
		}))
	}));
}
/** Drops malformed keys and tracks from stored data. */
function cleanTracks(input) {
	if (!Array.isArray(input)) return [];
	const out = [];
	for (const raw of input) {
		const info = raw && KEY_PROPS[raw.prop];
		if (!info || !Array.isArray(raw.keys) || out.some((k) => k.prop === raw.prop)) continue;
		const keys = raw.keys.filter((k) => k && typeof k.id === "string" && Number.isFinite(k.t) && (info.kind === "number" ? typeof k.value === "number" && Number.isFinite(k.value) : typeof k.value === "string" && /^#[0-9a-f]{6}$/i.test(k.value)));
		if (!keys.length) continue;
		out.push({
			prop: raw.prop,
			keys: sorted(keys.map((k) => {
				const curve = k.ease === "custom" ? cleanCurve(k.curve) : null;
				const ease = k.ease === "custom" ? curve ? "custom" : "linear" : EASES.some((e) => e.value === k.ease) ? k.ease : "linear";
				const key = {
					id: k.id,
					t: k.t,
					value: k.value,
					ease
				};
				if (curve) key.curve = curve;
				return key;
			}))
		});
	}
	return out;
}
// src/lib/engine/fonts.ts
var FONTS = [
	{
		family: "Inter Variable",
		label: "Inter",
		weights: [
			300,
			400,
			500,
			600,
			700,
			800,
			900
		],
		kind: "sans"
	},
	{
		family: "Space Grotesk Variable",
		label: "Space Grotesk",
		weights: [
			300,
			400,
			500,
			600,
			700
		],
		kind: "sans"
	},
	{
		family: "Playfair Display Variable",
		label: "Playfair Display",
		weights: [
			400,
			500,
			600,
			700,
			800,
			900
		],
		kind: "serif"
	},
	{
		family: "DM Serif Display",
		label: "DM Serif Display",
		weights: [400],
		kind: "serif"
	},
	{
		family: "Bebas Neue",
		label: "Bebas Neue",
		weights: [400],
		kind: "display"
	},
	{
		family: "Anton",
		label: "Anton",
		weights: [400],
		kind: "display"
	},
	{
		family: "Caveat Variable",
		label: "Caveat",
		weights: [
			400,
			500,
			600,
			700
		],
		kind: "script"
	},
	{
		family: "JetBrains Mono Variable",
		label: "JetBrains Mono",
		weights: [
			300,
			400,
			500,
			700,
			800
		],
		kind: "mono"
	}
];
/** Fonts imported by the open project, registered with the document under their own family name. */
var imported = /* @__PURE__ */ new Map();
/** A single font file is one face: the browser synthesises nothing we can rely on, so it offers one weight. */
var importedOption = (family) => ({
	family,
	label: family.replace(/^LF /, ""),
	weights: [400],
	kind: "display"
});
var findFont = (family) => FONTS.find((f) => f.family === family) ?? (imported.has(family) ? importedOption(family) : FONTS[0]);
var FONT_FILE = /\.(ttf|otf|woff2?)$/i;
/** Family name for an imported file: its base name, prefixed so it cannot shadow a bundled or system font. */
function importedFamily(filename, taken) {
	const base = filename.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Font";
	let family = `LF ${base}`;
	for (let n = 2; taken.includes(family); n++) family = `LF ${base} ${n}`;
	return family;
}
/** Makes a font file usable on canvases. Rejects when the file is not a font the browser can read. */
async function registerFont(family, blob) {
	if (typeof FontFace === "undefined" || typeof document === "undefined") throw new Error("This browser cannot load font files.");
	unregisterFont(family);
	const face = new FontFace(family, await blob.arrayBuffer());
	try {
		await face.load();
	} catch {
		throw new Error("This file is not a font the browser can read. Use TTF, OTF, WOFF or WOFF2.");
	}
	document.fonts.add(face);
	imported.set(family, face);
}
function unregisterFont(family) {
	const face = imported.get(family);
	if (!face) return;
	document.fonts.delete(face);
	imported.delete(family);
}
/** Nearest weight the family actually ships. */
function nearestWeight(family, weight) {
	return findFont(family).weights.reduce((best, w) => Math.abs(w - weight) < Math.abs(best - weight) ? w : best);
}
var FALLBACK_STACK = "system-ui, \"Segoe UI\", \"Noto Sans\", sans-serif";
var cssFont = (family, weight, px) => `${weight} ${px}px "${family}", ${FALLBACK_STACK}`;
/** Resolves once the given face is usable on a canvas (or immediately where the Font Loading API is missing). */
async function ensureFont(family, weight) {
	if (typeof document === "undefined" || !document.fonts?.load) return;
	try {
		await document.fonts.load(cssFont(family, weight, 48), "Lyrics Żółć");
	} catch {}
}
// src/lib/utils/format.ts
var uid = () => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** 83.456 -> "1:23.4" (or "1:23" when `fraction` is 0). */
function formatTime(seconds, fraction = 1) {
	const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
	const scale = 10 ** fraction;
	const total = Math.round(s * scale) / scale;
	const m = Math.floor(total / 60);
	return `${m}:${(total - m * 60).toFixed(fraction).padStart(fraction ? 3 + fraction : 2, "0")}`;
}
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	const units = [
		"KB",
		"MB",
		"GB"
	];
	let v = bytes / 1024;
	let i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
function timeAgo(ts) {
	const s = Math.max(0, (Date.now() - ts) / 1e3);
	if (s < 45) return "just now";
	if (s < 3600) return `${Math.round(s / 60)}m ago`;
	if (s < 86400) return `${Math.round(s / 3600)}h ago`;
	if (s < 604800) return `${Math.round(s / 86400)}d ago`;
	return new Date(ts).toLocaleDateString(void 0, {
		day: "numeric",
		month: "short",
		year: "numeric"
	});
}
var slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "lyric-video";
function downloadBlob(filename, blob) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2e3);
}
var downloadText = (filename, content) => downloadBlob(filename, new Blob([content], { type: "text/plain;charset=utf-8" }));
/** "Artist - Title.mp3" -> { artist, title }; otherwise the cleaned file name as the title. */
function guessSongMeta(filename) {
	const base = filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
	const m = base.match(/^(.+?)\s+[-–—]\s+(.+)$/);
	return m ? {
		artist: m[1].trim(),
		title: m[2].trim()
	} : {
		artist: "",
		title: base
	};
}
// src/lib/lyrics/sync.ts
var splitWords = (text) => text.trim().split(/\s+/).filter(Boolean);
/** Rough singing weight of a word: vowel groups for Latin text, length otherwise. */
function wordWeight(word) {
	const latin = word.toLowerCase().match(/[aeiouyà-ɏ]+/g);
	const syllables = latin ? latin.length : Math.ceil(Array.from(word).length / 2);
	return Math.max(1, syllables) + .4;
}
var lineWeight = (text) => splitWords(text).reduce((sum, w) => sum + wordWeight(w), 0);
/** Slowest plausible delivery, in seconds per weight unit; stops words stretching over a long gap. */
var MAX_SECONDS_PER_WEIGHT = .6;
/** Spreads the words of a line across its time span in proportion to their weight. */
function distributeWords(text, start, end) {
	const words = splitWords(text);
	if (!words.length) return [];
	const weights = words.map(wordWeight);
	const total = weights.reduce((a, b) => a + b, 0);
	const span = Math.min(Math.max(.05, end - start), total * MAX_SECONDS_PER_WEIGHT);
	let t = start;
	return words.map((w, i) => {
		const d = weights[i] / total * span;
		const word = {
			text: w,
			start: t,
			end: t + d
		};
		t += d;
		return word;
	});
}
/** How long a line plausibly lasts when nothing says where it ends. */
var naturalLength = (text) => clamp(lineWeight(text) * .42 + 1.2, 1.5, 9);
/**
* Turns stored lines into fully-timed ones for the renderer, timeline and exporters. Lines without
* a start time are skipped; missing end times are derived from the next line.
*/
function resolveLines(lines, duration) {
	const limit = duration > 0 ? duration : Infinity;
	const timed = lines.filter((l) => l.start !== null && l.text.trim() !== "" && l.start < limit).sort((a, b) => a.start - b.start);
	return timed.map((l, index) => {
		const next = timed[index + 1]?.start ?? limit;
		let end = l.end !== null && l.end > l.start ? l.end : Math.min(next, l.start + naturalLength(l.text));
		end = Math.min(end, next, limit);
		if (end - l.start < .2) end = l.start + .2;
		const count = splitWords(l.text).length;
		const explicit = l.words && l.words.length === count ? l.words : null;
		const words = explicit ? explicit.map((w) => ({
			text: w.text,
			start: clamp(w.start, l.start, end),
			end: clamp(w.end, l.start, end)
		})) : distributeWords(l.text, l.start, end);
		return {
			id: l.id,
			index,
			text: l.text.trim(),
			start: l.start,
			end,
			words,
			presetId: l.presetId ?? null
		};
	});
}
/**
* Rough automatic timing: spreads lines over the song in proportion to their length, skipping
* quiet stretches when a loudness envelope is available. This is an estimate to refine by
* tapping or dragging, not forced alignment.
*/
function estimateTiming(lines, duration, activity) {
	const target = lines.filter((l) => l.text.trim());
	if (!target.length || duration <= 0) return lines;
	const rate = activity?.rate ?? 10;
	const n = Math.max(2, Math.floor(duration * rate));
	const cumulative = new Float64Array(n + 1);
	for (let i = 0; i < n; i++) {
		const e = activity ? activity.energy[Math.min(activity.energy.length - 1, i)] ?? 0 : 1;
		cumulative[i + 1] = cumulative[i] + (e > .12 ? 1 : .04);
	}
	const total = cumulative[n];
	const timeAt = (fraction) => {
		const want = fraction * total;
		let lo = 0;
		let hi = n;
		while (lo < hi) {
			const mid = lo + hi >> 1;
			if (cumulative[mid] < want) lo = mid + 1;
			else hi = mid;
		}
		return lo / rate;
	};
	const weights = target.map((l) => lineWeight(l.text) + 1.5);
	const sum = weights.reduce((a, b) => a + b, 0);
	const from = .06;
	let acc = 0;
	const starts = /* @__PURE__ */ new Map();
	target.forEach((l, i) => {
		starts.set(l.id, Math.min(duration - .3, timeAt(from + acc / sum * .8999999999999999)));
		acc += weights[i];
	});
	return lines.map((l) => starts.has(l.id) ? {
		...l,
		start: Math.round(starts.get(l.id) * 100) / 100,
		end: null,
		words: null
	} : l);
}
/** Moves every timed line (and its word timings) by `delta` seconds. */
function shiftLines(lines, delta) {
	const move = (t) => Math.max(0, Math.round((t + delta) * 1e3) / 1e3);
	return lines.map((l) => l.start === null ? l : {
		...l,
		start: move(l.start),
		end: l.end === null ? null : move(l.end),
		words: l.words?.map((w) => ({
			...w,
			start: move(w.start),
			end: move(w.end)
		})) ?? null
	});
}
/** Splits a word-timed line that is too long to read into shorter ones at the widest pauses. */
function splitLongLine(line, maxWords = 9) {
	const words = line.words;
	if (!words || words.length <= maxWords) return [line];
	let cut = Math.floor(words.length / 2);
	let best = -1;
	for (let i = Math.floor(words.length / 4); i < Math.ceil(words.length * 3 / 4); i++) {
		if (i < 1) continue;
		const gap = words[i].start - words[i - 1].end;
		if (gap > best) {
			best = gap;
			cut = i;
		}
	}
	const part = (ws, n) => ({
		id: `${line.id}-${n}`,
		text: ws.map((w) => w.text).join(" "),
		start: ws[0].start,
		end: ws[ws.length - 1].end,
		words: ws
	});
	return [...splitLongLine(part(words.slice(0, cut), 0), maxWords), ...splitLongLine(part(words.slice(cut), 1), maxWords)];
}
/**
* Moves line starts onto the nearest beat when one lies within `tolerance` seconds. A line never
* moves past its neighbours, and its word timings travel with it. Returns the new lines and how
* many moved.
*/
function snapLinesToBeats(lines, beats, tolerance = .18) {
	if (!beats.length) return {
		lines,
		moved: 0
	};
	const nearest = (t) => {
		let lo = 0;
		let hi = beats.length - 1;
		while (lo < hi) {
			const mid = lo + hi >> 1;
			if (beats[mid] < t) lo = mid + 1;
			else hi = mid;
		}
		return lo > 0 && t - beats[lo - 1] <= beats[lo] - t ? beats[lo - 1] : beats[lo];
	};
	const order = lines.map((l, i) => ({
		i,
		start: l.start
	})).filter((x) => x.start !== null).sort((a, b) => a.start - b.start);
	const out = [...lines];
	let moved = 0;
	let before = -Infinity;
	order.forEach(({ i, start }, k) => {
		const line = lines[i];
		const target = Math.round(nearest(start) * 100) / 100;
		const delta = target - start;
		const after = order[k + 1]?.start ?? Infinity;
		const ok = Math.abs(delta) >= .005 && Math.abs(delta) <= tolerance && target > before + .05 && target < after - .05 && (line.end === null || target < line.end - .1);
		if (ok) {
			moved++;
			out[i] = {
				...line,
				start: target,
				words: line.words?.map((w) => ({
					...w,
					start: Math.max(target, w.start + delta),
					end: Math.max(target, w.end + delta)
				})) ?? null
			};
		}
		before = ok ? target : start;
	});
	return {
		lines: out,
		moved
	};
}
// src/lib/lyrics/local.ts
/** Reads the 16-bit mono PCM WAV written by `encodeSpeechWav` back into samples. */
function decodeSpeechWav(data) {
	const view = new DataView(data);
	const tag = (at) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
	if (data.byteLength < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("The audio is not a WAV file.");
	let at = 12;
	let sampleRate = 0;
	while (at + 8 <= data.byteLength) {
		const id = tag(at);
		const size = view.getUint32(at + 4, true);
		if (id === "fmt ") {
			if (view.getUint16(at + 8, true) !== 1 || view.getUint16(at + 10, true) !== 1 || view.getUint16(at + 22, true) !== 16) throw new Error("Expected 16-bit mono PCM audio.");
			sampleRate = view.getUint32(at + 12, true);
		} else if (id === "data") {
			const count = Math.floor(Math.min(size, data.byteLength - at - 8) / 2);
			const samples = new Float32Array(count);
			for (let i = 0; i < count; i++) samples[i] = view.getInt16(at + 8 + i * 2, true) / 32768;
			return {
				samples,
				sampleRate
			};
		}
		at += 8 + size + size % 2;
	}
	throw new Error("The WAV file has no audio data.");
}
/** Starts the Parakeet runtime in a worker, without downloading the model, and reports how it is set up. */
function probeParakeetRuntime() {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL("./parakeet.worker.ts", import.meta.url), { type: "module" });
		const finish = (settle) => {
			clearTimeout(timer);
			worker.terminate();
			settle();
		};
		const timer = setTimeout(() => finish(() => reject(/* @__PURE__ */ new Error("The Parakeet runtime did not start in time."))), 3e4);
		worker.onerror = (event) => finish(() => reject(new Error(event.message || "The Parakeet runtime could not be loaded.")));
		worker.onmessage = (event) => {
			const msg = event.data;
			finish(() => msg.type === "probe" ? resolve(msg) : reject(new Error(msg.message)));
		};
		worker.postMessage({ probe: true });
	});
}
/** True when the page is cross-origin isolated, which lets the CPU build use every core. */
var threaded = () => typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
var LocalWhisperTranscriber = class {
	settings;
	name = "Speech model in this browser";
	constructor(settings) {
		this.settings = settings;
		if (typeof navigator !== "undefined") probeGpuOnce();
	}
	availability() {
		if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") return {
			available: false,
			detail: "This browser cannot run a speech model (no Web Workers or WebAssembly)."
		};
		const caps = knownCaps();
		if (!caps) return {
			available: true,
			detail: "Checking what this browser can run…"
		};
		return {
			available: true,
			detail: describe(pickRunnable(this.settings.localModel, caps))
		};
	}
	async test() {
		const caps = await probeGpuOnce();
		const run = pickRunnable(this.settings.localModel, caps);
		const base = `${caps.webgpu ? "WebGPU is available." : "No usable WebGPU adapter."} ${describe(run)}`;
		if (run.model.engine !== "parakeet") return base;
		const runtime = await probeParakeetRuntime();
		if (!runtime.sameRuntime || runtime.wasmFrom !== location.origin) throw new Error("The Parakeet runtime did not start from this app. Choose a Whisper model instead.");
		return `${base} Its runtime starts (${runtime.threads} thread${runtime.threads === 1 ? "" : "s"}).`;
	}
	async transcribe(audio, signal, onProgress) {
		const status = this.availability();
		if (!status.available) throw new Error(status.detail);
		const { samples, sampleRate } = decodeSpeechWav(await audio.arrayBuffer());
		if (sampleRate !== 16e3) throw new Error("The speech model needs 16 kHz audio.");
		signal?.throwIfAborted();
		const chosen = pickRunnable(this.settings.localModel, await probeGpuOnce());
		signal?.throwIfAborted();
		const label = chosen.model.label;
		const done = await new Promise((resolve, reject) => {
			const worker = chosen.model.engine === "parakeet" ? new Worker(new URL("./parakeet.worker.ts", import.meta.url), { type: "module" }) : new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
			const finish = (settle) => {
				worker.terminate();
				signal?.removeEventListener("abort", onAbort);
				settle();
			};
			const onAbort = () => finish(() => reject(new DOMException("Transcription cancelled.", "AbortError")));
			signal?.addEventListener("abort", onAbort);
			worker.onerror = (event) => finish(() => reject(new Error(event.message || "The speech model crashed, most likely out of memory. Try a smaller model.")));
			worker.onmessage = (event) => {
				const msg = event.data;
				if (msg.type === "done") return finish(() => resolve(msg));
				if (msg.type === "error") return finish(() => reject(new Error(msg.message)));
				const text = {
					download: `Getting ${label} (downloaded once, then kept by the browser)…`,
					load: `Starting ${label}${msg.device === "wasm" ? " on the CPU" : ""}…`,
					detect: "Detecting the language…",
					transcribe: msg.device === "wasm" ? `Transcribing with ${label} on the CPU… this takes a few minutes.` : `Transcribing with ${label}…`
				}[msg.phase];
				onProgress?.({
					text,
					fraction: msg.fraction
				});
			};
			const request = {
				samples,
				model: chosen.model.id,
				language: this.settings.language
			};
			worker.postMessage(request, [samples.buffer]);
		});
		const result = linesFromResponse({
			language: done.language,
			text: done.text,
			words: done.words.map((w) => ({
				word: w.text,
				start: w.start,
				end: w.end
			}))
		});
		if (!result.lines.length) throw new Error("The model heard no words. Is there singing in this file?");
		const notes = [];
		if (chosen.insteadOf) notes.push(`${chosen.insteadOf.label} cannot run in this browser, so ${label} was used.`);
		const hint = this.settings.language.trim().toLowerCase();
		if (!chosen.model.multilingual && hint && hint !== "en") notes.push(`${label} transcribes English only, so the language hint “${hint}” was ignored.`);
		if (done.detected) notes.push(`Detected language: ${done.language}. If that is wrong, set a language hint in Settings.`);
		if (notes.length) result.note = notes.join(" ");
		return result;
	}
};
/** One sentence saying which model will run, where, and why it is not the chosen one when it is not. */
function describe(run) {
	const where = run.device === "webgpu" ? "on the GPU" : threaded() ? "on the CPU (a few minutes per song)" : "on the CPU, single-threaded (slow: expect several minutes per song)";
	const swap = run.insteadOf ? `${run.insteadOf.label} needs ${run.insteadOf.webgpu.needsF16 ? "WebGPU with half-float shaders" : "WebGPU"}, which this browser does not offer, so ` : "";
	const memory = run.device === "wasm" ? ` It needs about ${cpuMemoryGb(run.model)} GB of free memory while it runs${cpuMemoryGb(run.model) >= 2 ? "; close other apps first, or choose Whisper Base" : ""}.` : "";
	const text = `${swap}${run.model.label} runs in this browser ${where}. First use downloads about ${sizeLabel(run.build.megabytes)}.${memory}`;
	return text.charAt(0).toUpperCase() + text.slice(1);
}
// src/lib/lyrics/transcribe.ts
var clean = (s) => s.replace(/\s+/g, " ").trim();
/** Converts a Whisper-style `verbose_json` response into lyric lines. Exported for tests. */
function linesFromResponse(data) {
	const language = data.language ?? "";
	const words = (data.words ?? []).map((w) => ({
		text: clean(w.word),
		start: w.start,
		end: w.end
	})).filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end));
	const segments = (data.segments ?? []).filter((s) => clean(s.text));
	let lines = [];
	if (segments.length) {
		let cursor = 0;
		lines = segments.map((seg) => {
			const own = [];
			while (cursor < words.length && (words[cursor].start + words[cursor].end) / 2 < seg.end + .02) own.push(words[cursor++]);
			const text = clean(seg.text);
			const matches = own.length > 0 && own.length === text.split(" ").length;
			return {
				id: uid(),
				text: matches ? own.map((w) => w.text).join(" ") : text,
				start: seg.start,
				end: seg.end,
				words: matches ? own : null
			};
		});
	} else if (words.length) {
		let current = [];
		const flush = () => {
			if (!current.length) return;
			lines.push({
				id: uid(),
				text: current.map((w) => w.text).join(" "),
				start: current[0].start,
				end: current[current.length - 1].end,
				words: current
			});
			current = [];
		};
		for (const w of words) {
			const prev = current[current.length - 1];
			const phraseEnd = prev && (/[.!?…]$/.test(prev.text) || current.length >= 4 && /[,;:]$/.test(prev.text));
			if (prev && (w.start - prev.end > .7 || current.length >= 9 || phraseEnd)) flush();
			current.push(w);
		}
		flush();
	} else if (data.text) lines = data.text.split(/\n+|(?<=[.!?])\s+/).map(clean).filter(Boolean).map((text) => ({
		id: uid(),
		text,
		start: null,
		end: null,
		words: null
	}));
	lines = lines.flatMap((l) => splitLongLine(l)).map((l) => ({
		...l,
		id: uid()
	}));
	return {
		lines,
		language,
		wordLevel: lines.some((l) => l.words !== null),
		timed: lines.some((l) => l.start !== null)
	};
}
/**
* Transcription is local only: Whisper runs inside this browser and the song is never uploaded.
* Another on-device backend can be plugged in by returning a different `TranscriptionProvider` here.
*/
var resolveTranscriber = (settings) => new LocalWhisperTranscriber(settings);
export { cleanPreset as $, KEY_PROP_IDS as A, mixHex as B, registerFont as C, EASES as D, CURVE_Y as E, cleanMotion as F, setKey as G, neighbourKey as H, cleanTracks as I, LOCAL_MODELS as J, shiftTracks as K, findTrack as L, applyKeyframes as M, bezierValue as N, EASE_CURVES as O, cleanCurve as P, MOTION_FIELDS as Q, isMotionProp as R, nearestWeight as S, CURVE_PRESETS as T, patchKey as U, moveKey as V, removeKey as W, sizeLabel as X, probeGpuOnce as Y, EASE_OPTIONS as Z, FONT_FILE as _, shiftLines as a, PRESETS as at, findFont as b, clamp as c, videoSpan as ct, formatTime as d, storageEstimate as dt, cleanPresets as et, guessSongMeta as f, Icon as ft, FONTS as g, uid as h, resolveLines as i, DEFAULT_STYLE as it, NO_MOTION as j, KEY_PROPS as k, downloadText as l, videoTime as lt, timeAgo as m, toasts as mt, distributeWords as n, resolvePreset as nt, snapLinesToBeats as o, findPreset as ot, slug as p, errorMessage as pt, settings as q, estimateTiming as r, DEFAULT_OUTPUT as rt, splitWords as s, outputSize as st, resolveTranscriber as t, customFrom as tt, formatBytes as u, db as ut, cssFont as v, unregisterFont as w, importedFamily as x, ensureFont as y, keyAt as z };

//# sourceMappingURL=transcribe.js.map