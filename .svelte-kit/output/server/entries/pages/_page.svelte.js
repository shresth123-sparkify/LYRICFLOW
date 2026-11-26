import { a as ensure_array_like, h as escape_html, p as attr, r as bind_props, t as attr_class } from "../../chunks/server.js";
import "../../chunks/index-server.js";
import { n as goto } from "../../chunks/navigation.js";
import { t as Dropzone } from "../../chunks/Dropzone.js";
import { f as guessSongMeta, ft as Icon, mt as toasts, ot as findPreset, pt as errorMessage, ut as db } from "../../chunks/transcribe.js";
import { t as Wordmark } from "../../chunks/Wordmark.js";
import { a as isAudioFile, n as createProject, t as studio } from "../../chunks/studio.svelte.js";
// src/lib/components/Modal.svelte
function Modal($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { open = false, title, wide = false, onclose, children, footer } = $$props;
		$$renderer.push(`<dialog${attr("aria-label", title)}${attr_class(`m-auto w-[calc(100vw-1.5rem)] ${wide ? "max-w-6xl" : "max-w-lg"} max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[4px] border border-line-strong bg-panel p-0 text-fg shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop:bg-black/70 backdrop:backdrop-blur-[2px]`)}>`);
		if (open) {
			$$renderer.push(`<!--[0--><div class="flex max-h-[calc(100dvh-2rem)] flex-col"><header class="flex items-center justify-between border-b border-line px-4 py-3"><h2 class="text-[1.05rem]">${escape_html(title)}</h2> <button class="btn btn-ghost btn-icon btn-sm" aria-label="Close dialog">`);
			Icon($$renderer, { name: "close" });
			$$renderer.push(`<!----></button></header> <div class="min-h-0 flex-1 overflow-y-auto p-4">`);
			children($$renderer);
			$$renderer.push(`<!----></div> `);
			if (footer) {
				$$renderer.push(`<!--[0--><footer class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">`);
				footer($$renderer);
				$$renderer.push(`<!----></footer>`);
			} else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--></div>`);
		} else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--></dialog>`);
		bind_props($$props, { open });
	});
}
// src/lib/templates.ts
var TEMPLATES = [
	{
		id: "clean",
		name: "Clean lyric video",
		description: "Centred lines that rise in softly. A safe start for any song.",
		presetId: "fade"
	},
	{
		id: "karaoke",
		name: "Karaoke",
		description: "Words fill with colour along the lower third, with a progress line.",
		presetId: "karaoke",
		style: {
			progressBar: true,
			bgDim: .55
		}
	},
	{
		id: "reel",
		name: "Vertical kinetic reel",
		description: "One huge word at a time for a 9:16 short, pulsing on the bass.",
		presetId: "kinetic",
		style: {
			bassScale: .5,
			beatPulse: .6,
			fontSize: 18,
			titleCard: false
		},
		output: { aspect: "9:16" }
	},
	{
		id: "film",
		name: "Cinematic",
		description: "Wide capitals on the lower third, film grain, drifting camera.",
		presetId: "cinematic",
		style: {
			grain: .18,
			vignette: .75,
			bgMotion: "drift",
			bgSaturation: .85
		}
	},
	{
		id: "magazine",
		name: "Editorial square",
		description: "Large serif type set flush left on a 1:1 frame.",
		presetId: "editorial",
		style: {
			fontSize: 12.5,
			bgDim: .55
		},
		output: { aspect: "1:1" }
	},
	{
		id: "neon",
		name: "Neon sign",
		description: "Glowing outlines that fill as each word is sung, on a dark tinted backdrop.",
		presetId: "outline",
		style: {
			bgDim: .65,
			bgTint: "#8b5cf6",
			bgTintAmount: .25,
			accent: "#22d3ee",
			volumeGlow: .4
		}
	},
	{
		id: "tape",
		name: "VHS memories",
		description: "Scanlines, colour fringing and tape wear with a warm faded grade.",
		presetId: "vhs",
		style: {
			grain: .3,
			bgSaturation: .75,
			bgTint: "#d9a441",
			bgTintAmount: .15,
			titleCard: true
		}
	},
	{
		id: "anthem",
		name: "Embers anthem",
		description: "Gradient capitals throwing sparks on every beat, with spectrum bars.",
		presetId: "ember",
		style: {
			spectrum: true,
			energyZoom: .3,
			gradientColor: "#ffb347",
			accent: "#ffb347"
		}
	}
];
var findTemplate = (id) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
/** Writes a template into a (new) project. */
function applyTemplate(project, template) {
	const preset = findPreset(template.presetId);
	Object.assign(project.style, preset.style, template.style, { presetId: preset.id });
	Object.assign(project.output, template.output);
}
// src/routes/+page.svelte
function _page($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let creating = false;
		/** Preset whose look a new project starts with. */
		let look = TEMPLATES[0].id;
		let doomed = null;
		/** Creates a project and opens the studio; a dropped song is imported on the way in. */
		async function start(file) {
			if (creating) return;
			if (file && !isAudioFile(file)) return toasts.error("Start with an audio file: MP3, WAV, FLAC, M4A or OGG.");
			creating = true;
			try {
				const project = createProject(file ? guessSongMeta(file.name).title : "");
				applyTemplate(project, findTemplate(look));
				await db.putProject(project);
				await studio.open(project.id);
				if (file) studio.importAudio(file);
				await goto(`/project/${project.id}`);
			} catch (err) {
				toasts.error(`Could not create the project: ${errorMessage(err)}`);
			} finally {
				creating = false;
			}
		}
		const STEPS = [
			["Song", "MP3, WAV or FLAC"],
			["Background", "An image or a video"],
			["Lyrics", "Paste, import or transcribe"],
			["Sync", "Tap along to the song"],
			["Style", "Presets and typography"],
			["Export", "MP4 or WebM"]
		];
		$$renderer.push(`<div class="page"><header class="flex h-12 items-center justify-between border-b border-line px-5">`);
		Wordmark($$renderer, {});
		$$renderer.push(`<!----> <a href="/settings" class="btn btn-ghost btn-sm no-underline">`);
		Icon($$renderer, {
			name: "settings",
			size: 14
		});
		$$renderer.push(`<!---->Settings</a></header> <div class="page-inner !max-w-[60rem]"><div><p class="eyebrow m-0">Lyric video engine</p> <h1 class="mt-3 text-[2.4rem] leading-[1.08] tracking-[-0.03em]">A song, a picture,<br/>and words that <span class="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">move in time</span>.</h1> <p class="mt-3 max-w-[38rem] text-[1.05rem] text-dim">Import a track, time the lyrics to it and render an animated lyric video. Everything runs in this browser; your files stay on this device.</p></div> <div class="mt-7">`);
		Dropzone($$renderer, {
			accept: "audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus",
			label: "Start a new video from a song",
			disabled: creating,
			onfile: (f) => void start(f),
			children: ($$renderer) => {
				$$renderer.push(`<span class="text-accent">`);
				Icon($$renderer, {
					name: "music",
					size: 26
				});
				$$renderer.push(`<!----></span> <span class="text-[1.1rem] font-semibold">${escape_html(creating ? "Creating project…" : "Drop a song to start a new video")}</span> <span class="text-[0.88rem] text-faint">MP3, WAV, FLAC, M4A or OGG · or click to choose a file</span>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> <div class="mt-2 flex flex-wrap items-center gap-1.5"><span class="eyebrow mr-1">Template</span> <!--[-->`);
		const each_array = ensure_array_like(TEMPLATES);
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let template = each_array[$$index];
			$$renderer.push(`<button${attr_class(`chip ${look === template.id ? "!border-accent !bg-accent-soft !text-fg" : ""}`)}${attr("aria-pressed", look === template.id)}${attr("title", template.description)}>${escape_html(template.name)}`);
			if (template.output?.aspect) $$renderer.push(`<!--[0--><span class="ml-1 font-mono text-[0.7rem] text-faint">${escape_html(template.output.aspect)}</span>`);
			else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--></button>`);
		}
		$$renderer.push(`<!--]--> <button class="btn btn-ghost btn-sm ml-auto"${attr("disabled", creating, true)}>`);
		Icon($$renderer, {
			name: "plus",
			size: 13
		});
		$$renderer.push(`<!---->Start without a song</button></div></div> <ol class="m-0 mt-6 grid list-none grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line p-0 sm:grid-cols-3 md:grid-cols-6"><!--[-->`);
		const each_array_1 = ensure_array_like(STEPS);
		for (let i = 0, $$length = each_array_1.length; i < $$length; i++) {
			let [name, text] = each_array_1[i];
			$$renderer.push(`<li class="bg-panel p-3"><span class="font-mono text-[0.72rem] text-accent">${escape_html(String(i + 1).padStart(2, "0"))}</span> <span class="mt-0.5 block text-[0.95rem] font-medium">${escape_html(name)}</span> <span class="block text-[0.8rem] leading-snug text-faint">${escape_html(text)}</span></li>`);
		}
		$$renderer.push(`<!--]--></ol> <section class="mt-10"><div class="flex items-center justify-between gap-2"><h2 class="eyebrow">Projects</h2> <input type="file" class="hidden" accept=".json,application/json"/> <button class="btn btn-ghost btn-sm" title="Open a .lyricflow.json project file">`);
		Icon($$renderer, {
			name: "upload",
			size: 13
		});
		$$renderer.push(`<!---->Import project file</button></div> `);
		$$renderer.push(`<!--[0--><p class="mt-3 text-faint">Loading…</p>`);
		$$renderer.push(`<!--]--></section></div></div> `);
		{
			function footer($$renderer) {
				$$renderer.push(`<button class="btn">Cancel</button> <button class="btn btn-danger !border-danger !text-danger">Delete</button>`);
			}
			Modal($$renderer, {
				open: doomed !== null,
				title: "Delete project?",
				onclose: () => doomed = null,
				footer,
				children: ($$renderer) => {
					$$renderer.push(`<p class="m-0 text-[0.95rem]"><strong>${escape_html(doomed?.name)}</strong> and its imported song and background will be removed from this device. This cannot be undone.</p>`);
				},
				$$slots: {
					footer: true,
					default: true
				}
			});
		}
		$$renderer.push(`<!---->`);
	});
}
export { _page as default };

//# sourceMappingURL=_page.svelte.js.map