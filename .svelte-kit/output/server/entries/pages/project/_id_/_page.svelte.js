import { a as ensure_array_like, f as snapshot, h as escape_html, i as derived, l as stringify, n as attr_style, o as head, p as attr, s as props_id, t as attr_class } from "../../../../chunks/server.js";
import { t as onDestroy } from "../../../../chunks/index-server.js";
import { t as page } from "../../../../chunks/state.js";
import { i as MOODS, r as listDirectors, t as studio } from "../../../../chunks/studio.svelte.js";
import { A as KEY_PROP_IDS, D as EASES, E as CURVE_Y, J as LOCAL_MODELS, N as bezierValue, Q as MOTION_FIELDS, T as CURVE_PRESETS, Y as probeGpuOnce, Z as EASE_OPTIONS, at as PRESETS, b as findFont, d as formatTime, ft as Icon, g as FONTS, k as KEY_PROPS, mt as toasts, pt as errorMessage, q as settings, st as outputSize, t as resolveTranscriber, u as formatBytes } from "../../../../chunks/transcribe.js";
import { r as planUsable, t as Toggle } from "../../../../chunks/Toggle.js";
import { t as Dropzone } from "../../../../chunks/Dropzone.js";
import { t as Wordmark } from "../../../../chunks/Wordmark.js";
// src/lib/components/Section.svelte
function Section($$renderer, $$props) {
	let { title, children, aside } = $$props;
	$$renderer.push(`<section class="border-b border-line px-4 py-4 last:border-b-0"><div class="mb-3 flex items-center justify-between gap-2"><h3 class="eyebrow">${escape_html(title)}</h3> `);
	if (aside) {
		$$renderer.push("<!--[0-->");
		aside($$renderer);
		$$renderer.push(`<!---->`);
	} else $$renderer.push("<!--[-1-->");
	$$renderer.push(`<!--]--></div> <div class="flex flex-col gap-3">`);
	children($$renderer);
	$$renderer.push(`<!----></div></section>`);
}
// src/lib/components/Segmented.svelte
function Segmented($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { label, value, options, onchange } = $$props;
		$$renderer.push(`<div role="radiogroup"${attr("aria-label", label)} class="flex overflow-hidden rounded-[3px] border border-line bg-bg"><!--[-->`);
		const each_array = ensure_array_like(options);
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let o = each_array[$$index];
			$$renderer.push(`<button type="button" role="radio"${attr("aria-checked", value === o.value)}${attr("disabled", o.disabled, true)}${attr("title", o.title)}${attr_class(`h-[2.1rem] min-w-0 flex-1 border-r border-line px-2 text-[0.86rem] transition-colors last:border-r-0 disabled:opacity-40 ${value === o.value ? "bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "text-dim hover:bg-panel-2 hover:text-fg"}`)}>${escape_html(o.label)}</button>`);
		}
		$$renderer.push(`<!--]--></div>`);
	});
}
// src/lib/components/Slider.svelte
function Slider($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const id = props_id($$renderer);
		let { label, value, min = 0, max = 1, step = .01, format = (v) => String(Math.round(v * 100)), onchange } = $$props;
		const fill = derived(() => (value - min) / (max - min) * 100);
		$$renderer.push(`<div><div class="flex items-baseline justify-between"><label class="label !mb-0"${attr("for", id)}>${escape_html(label)}</label> <span class="font-mono text-[0.78rem] text-faint tabular-nums">${escape_html(format(value))}</span></div> <input${attr("id", id)} type="range"${attr("min", min)}${attr("max", max)}${attr("step", step)}${attr("value", value)}${attr_style(`--fill: ${stringify(fill())}%`)}/></div>`);
	});
}
// src/lib/components/DirectorPanel.svelte
function DirectorPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const p = derived(() => studio.project);
		const plan = derived(() => p().director);
		let request = snapshot(studio.project.director?.request) ?? {
			mood: "cinematic",
			animation: .5,
			complexity: .4,
			typography: .4,
			colour: "natural",
			transition: .5
		};
		const COLOUR_OPTIONS = [
			{
				value: "natural",
				label: "Natural"
			},
			{
				value: "warm",
				label: "Warm"
			},
			{
				value: "cool",
				label: "Cool"
			},
			{
				value: "mono",
				label: "Mono"
			},
			{
				value: "vivid",
				label: "Vivid"
			}
		];
		const moods = Object.entries(MOODS);
		const ready = derived(() => studio.audioState === "ready" && studio.analysis !== null);
		const pct = (v) => `${Math.round(v * 100)}%`;
		const inputs = derived(() => [
			{
				label: "Song",
				state: ready() ? "ok" : "missing",
				detail: ready() ? formatTime(studio.duration, 0) : studio.audioState === "loading" ? studio.audioNote || "Loading…" : "Required",
				step: "media"
			},
			{
				label: "Background",
				state: p().background ? "ok" : "optional",
				detail: p().background ? p().background.kind : "Optional: used for text placement",
				step: "media"
			},
			{
				label: "Lyrics",
				state: studio.timed.length ? "ok" : "optional",
				detail: studio.timed.length ? `${studio.timed.length} timed line${studio.timed.length === 1 ? "" : "s"}` : studio.lineCount ? "Not timed yet: placeholder text is shown" : "None yet: placeholder text is shown",
				step: studio.lineCount ? "sync" : "lyrics"
			}
		]);
		const provider = listDirectors()[0];
		const LABELS = [
			"intro",
			"verse",
			"pre-chorus",
			"chorus",
			"bridge",
			"instrumental",
			"outro"
		];
		/** Animations a scene can use: built-in (except the whole-song scroll) and the project's custom ones. */
		const scenePresets = derived(() => [...PRESETS.filter((x) => x.layout !== "scroll"), ...p().customPresets]);
		const scrolling = derived(() => studio.presetById(p().style.presetId)?.layout === "scroll");
		let directing = false;
		Section($$renderer, {
			title: "Inputs",
			children: ($$renderer) => {
				$$renderer.push(`<ul class="m-0 flex list-none flex-col gap-1 p-0"><!--[-->`);
				const each_array = ensure_array_like(inputs());
				for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
					let item = each_array[$$index];
					$$renderer.push(`<li class="flex items-center gap-2 rounded-[3px] border border-line bg-bg px-2.5 py-1.5"><span${attr_class(`h-1.5 w-1.5 shrink-0 rounded-full ${item.state === "ok" ? "bg-ok" : item.state === "missing" ? "bg-danger" : "bg-line-strong"}`)}></span> <span class="w-[5.4rem] shrink-0 text-[0.88rem] font-medium">${escape_html(item.label)}</span> <span class="min-w-0 flex-1 truncate text-[0.8rem] text-faint">${escape_html(item.detail)}</span> <button class="btn btn-ghost btn-sm !h-6 !px-2">${escape_html(item.state === "ok" ? "Edit" : "Add")}</button></li>`);
				}
				$$renderer.push(`<!--]--></ul>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Mood",
			children: ($$renderer) => {
				$$renderer.push(`<div class="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Mood"><!--[-->`);
				const each_array_1 = ensure_array_like(moods);
				for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
					let [id, mood] = each_array_1[$$index_1];
					$$renderer.push(`<button role="radio"${attr("aria-checked", request.mood === id)}${attr_class(`h-[2.1rem] rounded-[3px] border px-2.5 text-left text-[0.88rem] transition-colors ${request.mood === id ? "border-accent bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "border-line bg-bg text-dim hover:border-line-strong hover:bg-panel-2 hover:text-fg"}`)}>${escape_html(mood.label)}</button>`);
				}
				$$renderer.push(`<!--]--></div>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Direction",
			children: ($$renderer) => {
				Slider($$renderer, {
					label: "Animation intensity",
					value: request.animation,
					format: pct,
					onchange: (v) => request.animation = v
				});
				$$renderer.push(`<!----> `);
				Slider($$renderer, {
					label: "Visual complexity",
					value: request.complexity,
					format: pct,
					onchange: (v) => request.complexity = v
				});
				$$renderer.push(`<!----> `);
				Slider($$renderer, {
					label: "Typography density",
					value: request.typography,
					format: pct,
					onchange: (v) => request.typography = v
				});
				$$renderer.push(`<!----> `);
				Slider($$renderer, {
					label: "Transition intensity",
					value: request.transition,
					format: pct,
					onchange: (v) => request.transition = v
				});
				$$renderer.push(`<!----> <div><span class="label">Colour direction</span> `);
				Segmented($$renderer, {
					label: "Colour direction",
					value: request.colour,
					options: COLOUR_OPTIONS,
					onchange: (v) => request.colour = v
				});
				$$renderer.push(`<!----></div>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Direct",
			children: ($$renderer) => {
				$$renderer.push(`<button class="btn btn-primary !h-10 w-full justify-center text-[0.92rem] font-semibold tracking-[0.08em]"${attr("disabled", !ready() || directing, true)}>`);
				Icon($$renderer, {
					name: "spark",
					size: 15
				});
				$$renderer.push(`<!---->${escape_html(plan() ? "DIRECT AGAIN" : "DIRECT MY VIDEO")}</button> `);
				if (!ready()) $$renderer.push(`<!--[0--><p class="m-0 text-[0.84rem] text-warn">Import a song first. The Director works from its audio analysis.</p>`);
				else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--> <p class="m-0 text-[0.8rem] text-faint"><strong class="font-medium text-dim">${escape_html(provider.name)}${escape_html(provider.kind === "ai" ? "" : ", not AI")}.</strong> ${escape_html(provider.description)} Running it replaces the current style and per-line animations.</p>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		if (plan()) {
			$$renderer.push("<!--[0-->");
			{
				function aside($$renderer) {
					$$renderer.push(`<span class="rounded-[2px] border border-line-strong px-1.5 py-px font-mono text-[0.68rem] tracking-wide text-faint uppercase">${escape_html(plan().source === "ai" ? "AI" : "Local heuristic")}</span>`);
				}
				Section($$renderer, {
					title: "Storyboard",
					aside,
					children: ($$renderer) => {
						$$renderer.push(`<ol class="m-0 list-none overflow-hidden rounded-[3px] border border-line bg-bg p-0"><!--[-->`);
						const each_array_2 = ensure_array_like(plan().sections);
						for (let i = 0, $$length = each_array_2.length; i < $$length; i++) {
							let section = each_array_2[i];
							const live = studio.time >= section.start && studio.time < section.end;
							const shared = studio.sectionPreset(i);
							$$renderer.push(`<li${attr_class(`border-b border-line last:border-b-0 ${live ? "bg-sky-soft" : ""}`)}><div class="flex items-center gap-1.5 px-2 pt-1.5"><button class="w-[5.4rem] shrink-0 text-left font-mono text-[0.74rem] text-faint tabular-nums hover:text-fg" title="Jump to this scene">${escape_html(formatTime(section.start, 0))}–${escape_html(formatTime(section.end, 0))}</button> `);
							$$renderer.select({
								class: `field !h-6 !min-h-0 min-w-0 flex-1 !py-0 !pl-1.5 !text-[0.8rem] capitalize ${section.label === "chorus" ? "font-medium" : ""}`,
								value: section.label,
								"aria-label": `Scene ${stringify(i + 1)} label`,
								onchange: (e) => studio.setSectionLabel(i, e.currentTarget.value)
							}, ($$renderer) => {
								$$renderer.push(`<!--[-->`);
								const each_array_3 = ensure_array_like(LABELS);
								for (let $$index_2 = 0, $$length = each_array_3.length; $$index_2 < $$length; $$index_2++) {
									let label = each_array_3[$$index_2];
									$$renderer.option({ value: label }, ($$renderer) => {
										$$renderer.push(`${escape_html(label)}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(` <span class="w-[2.6rem] shrink-0 text-right font-mono text-[0.72rem] text-faint">${escape_html(section.lineCount)} ln</span> <button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6"${attr("disabled", !ready(), true)}${attr("aria-label", `Play scene ${stringify(i + 1)}`)} title="Play this scene and stop at its end">`);
							Icon($$renderer, {
								name: "play",
								size: 11,
								filled: true
							});
							$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6"${attr("disabled", i === plan().sections.length - 1, true)}${attr("aria-label", `Merge scene ${stringify(i + 1)} with the next`)} title="Merge with the next scene">`);
							Icon($$renderer, {
								name: "merge",
								size: 11
							});
							$$renderer.push(`<!----></button></div> <div class="flex items-center gap-1.5 px-2 pt-1 pb-1.5"><span class="h-1 w-[5.4rem] shrink-0 overflow-hidden rounded-full bg-line"${attr("title", `Loudness ${stringify(pct(section.energy))}`)}><span${attr_class(`block h-full ${section.label === "chorus" ? "bg-accent-2" : "bg-accent"}`)}${attr_style(`width: ${stringify(section.energy * 100)}%`)}></span></span> `);
							$$renderer.select({
								class: "field !h-6 !min-h-0 min-w-0 flex-1 !py-0 !pl-1.5 !text-[0.8rem]",
								value: shared ?? "__mixed",
								disabled: !section.lineCount || scrolling(),
								"aria-label": `Scene ${stringify(i + 1)} animation`,
								title: scrolling() ? "The Scroll preset animates the whole song, so scenes cannot have their own animation" : section.lineCount ? "Animation for every line of this scene" : "No lyric lines in this scene",
								onchange: (e) => studio.setSectionPreset(i, e.currentTarget.value || null)
							}, ($$renderer) => {
								if (shared === null) {
									$$renderer.push("<!--[0-->");
									$$renderer.option({
										value: "__mixed",
										disabled: true
									}, ($$renderer) => {
										$$renderer.push(`Mixed`);
									});
								} else $$renderer.push("<!--[-1-->");
								$$renderer.push(`<!--]-->`);
								$$renderer.option({ value: "" }, ($$renderer) => {
									$$renderer.push(`Project: ${escape_html(studio.presetById(p().style.presetId)?.name ?? "preset")}`);
								});
								$$renderer.push(`<!--[-->`);
								const each_array_4 = ensure_array_like(scenePresets());
								for (let $$index_3 = 0, $$length = each_array_4.length; $$index_3 < $$length; $$index_3++) {
									let preset = each_array_4[$$index_3];
									$$renderer.option({ value: preset.id }, ($$renderer) => {
										$$renderer.push(`${escape_html(preset.name)}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(`</div></li>`);
						}
						$$renderer.push(`<!--]--></ol> <div class="flex items-center justify-between gap-2"><span class="text-[0.8rem] text-faint">Scenes share the timeline: an animation set here becomes each line's own.</span> <button class="btn btn-sm shrink-0" title="Cut the scene under the playhead in two">`);
						Icon($$renderer, {
							name: "scissors",
							size: 12
						});
						$$renderer.push(`<!---->Split at playhead</button></div> `);
						if (plan().placement) $$renderer.push(`<!--[0--><p class="m-0 text-[0.82rem] text-dim"><strong class="font-medium">Text placement:</strong> ${escape_html(plan().placement.reason)}</p>`);
						else $$renderer.push("<!--[-1-->");
						$$renderer.push(`<!--]--> <ul class="m-0 flex list-disc flex-col gap-1 pl-4 text-[0.8rem] text-faint"><!--[-->`);
						const each_array_5 = ensure_array_like(plan().notes);
						for (let $$index_5 = 0, $$length = each_array_5.length; $$index_5 < $$length; $$index_5++) {
							let note = each_array_5[$$index_5];
							$$renderer.push(`<li>${escape_html(note)}</li>`);
						}
						$$renderer.push(`<!--]--></ul> <div class="flex items-center justify-between gap-2"><button class="btn btn-sm"${attr("disabled", !studio.canRevertDirector, true)} title="Restore the style and line animations from before the Director ran (this session only)">`);
						Icon($$renderer, {
							name: "undo",
							size: 12
						});
						$$renderer.push(`<!---->Revert</button> <button class="btn btn-sm btn-primary">Refine in Studio`);
						Icon($$renderer, {
							name: "right",
							size: 12
						});
						$$renderer.push(`<!----></button></div>`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
		} else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/ExportPanel.svelte
function ExportPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const p = derived(() => studio.project);
		const o = derived(() => p().output);
		const size = derived(() => outputSize(o()));
		const frames = derived(() => Math.ceil(p().duration * o().fps));
		const rendering = derived(() => false);
		const plan = derived(() => null);
		const canRender = derived(() => studio.audioState === "ready" && !!plan() && planUsable(plan()) && !rendering() && true);
		function set(patch) {
			Object.assign(p().output, patch);
			studio.touch();
		}
		derived(() => 0);
		derived(() => 0);
		const describe = (f) => {
			return "not available in this browser";
		};
		Section($$renderer, {
			title: "Frame",
			children: ($$renderer) => {
				$$renderer.push(`<div><span class="label">Aspect ratio</span> `);
				Segmented($$renderer, {
					label: "Aspect ratio",
					value: o().aspect,
					options: [
						{
							value: "16:9",
							label: "16:9"
						},
						{
							value: "9:16",
							label: "9:16"
						},
						{
							value: "1:1",
							label: "1:1"
						},
						{
							value: "4:5",
							label: "4:5"
						},
						{
							value: "custom",
							label: "Custom"
						}
					],
					onchange: (v) => set(v === "custom" ? {
						aspect: v,
						customWidth: o().customWidth ?? size().width,
						customHeight: o().customHeight ?? size().height
					} : { aspect: v })
				});
				$$renderer.push(`<!----></div> `);
				if (o().aspect === "custom") $$renderer.push(`<!--[0--><div class="grid grid-cols-2 gap-2"><div><label class="label" for="out-w">Width (px)</label> <input id="out-w" class="field font-mono" type="number" min="240" max="2160" step="2"${attr("value", size().width)}/></div> <div><label class="label" for="out-h">Height (px)</label> <input id="out-h" class="field font-mono" type="number" min="240" max="2160" step="2"${attr("value", size().height)}/></div></div> <p class="m-0 text-[0.8rem] text-faint">240 to 2160 pixels per side, rounded to even numbers (video encoders need that). Rendering at ${escape_html(size().width)}×${escape_html(size().height)}.</p>`);
				else {
					$$renderer.push(`<!--[-1--><div class="grid grid-cols-2 gap-2"><div><span class="label">Resolution</span> `);
					Segmented($$renderer, {
						label: "Resolution",
						value: o().resolution,
						options: [
							{
								value: 480,
								label: "480p"
							},
							{
								value: 720,
								label: "720p"
							},
							{
								value: 1080,
								label: "1080p"
							}
						],
						onchange: (v) => set({ resolution: v })
					});
					$$renderer.push(`<!----></div> <div><span class="label">Frame rate</span> `);
					Segmented($$renderer, {
						label: "Frame rate",
						value: o().fps,
						options: [
							{
								value: 24,
								label: "24"
							},
							{
								value: 30,
								label: "30"
							},
							{
								value: 60,
								label: "60"
							}
						],
						onchange: (v) => set({ fps: v })
					});
					$$renderer.push(`<!----></div></div>`);
				}
				$$renderer.push(`<!--]--> `);
				if (o().aspect === "custom") {
					$$renderer.push(`<!--[0--><div><span class="label">Frame rate</span> `);
					Segmented($$renderer, {
						label: "Frame rate",
						value: o().fps,
						options: [
							{
								value: 24,
								label: "24"
							},
							{
								value: 30,
								label: "30"
							},
							{
								value: 60,
								label: "60"
							}
						],
						onchange: (v) => set({ fps: v })
					});
					$$renderer.push(`<!----></div>`);
				} else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Encoding",
			children: ($$renderer) => {
				$$renderer.push(`<div><span class="label">Format</span> `);
				Segmented($$renderer, {
					label: "Format",
					value: o().format,
					options: [{
						value: "mp4",
						label: "MP4",
						disabled: false,
						title: describe("mp4")
					}, {
						value: "webm",
						label: "WebM",
						disabled: false,
						title: describe("webm")
					}],
					onchange: (v) => set({ format: v })
				});
				$$renderer.push(`<!----> <p class="m-0 mt-1.5 font-mono text-[0.76rem] text-faint">`);
				$$renderer.push(`<!--[0-->Checking this browser's encoders…`);
				$$renderer.push(`<!--]--></p></div> <div><span class="label">Quality</span> `);
				Segmented($$renderer, {
					label: "Quality",
					value: o().quality,
					options: [
						{
							value: "medium",
							label: "Medium"
						},
						{
							value: "high",
							label: "High"
						},
						{
							value: "very-high",
							label: "Very high"
						}
					],
					onchange: (v) => set({ quality: v })
				});
				$$renderer.push(`<!----></div> `);
				$$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Render",
			children: ($$renderer) => {
				$$renderer.push(`<dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[0.8rem]"><dt class="text-faint">Frame</dt> <dd class="m-0">${escape_html(size().width)} × ${escape_html(size().height)} at ${escape_html(o().fps)} fps</dd> <dt class="text-faint">Length</dt> <dd class="m-0">${escape_html(formatTime(p().duration, 0))} · ${escape_html(frames().toLocaleString())} frames</dd> <dt class="text-faint">Lyrics</dt> <dd${attr_class(`m-0 ${studio.timed.length ? "" : "text-warn"}`)}>${escape_html(studio.timed.length)} of ${escape_html(p().lines.length)} lines synced</dd></dl> `);
				if (studio.audioState !== "ready") $$renderer.push(`<!--[0--><p class="m-0 text-[0.86rem] text-warn">Import a song before rendering.</p>`);
				else if (!studio.timed.length) $$renderer.push(`<!--[1--><p class="m-0 text-[0.86rem] text-warn">No lyrics are synced yet, so the video would show only the background. The sample text in the preview is not exported.</p>`);
				else if (studio.timed.length < p().lines.length) $$renderer.push(`<!--[2--><p class="m-0 text-[0.86rem] text-warn">${escape_html(p().lines.length - studio.timed.length)} line${escape_html(p().lines.length - studio.timed.length === 1 ? " is" : "s are")} not timed and will be left out.</p>`);
				else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--> `);
				$$renderer.push(`<!--[-1--><button class="btn btn-primary !h-11 text-[1rem]"${attr("disabled", !canRender(), true)}>`);
				Icon($$renderer, {
					name: "film",
					size: 15
				});
				$$renderer.push(`<!---->${escape_html("Render video")}</button>`);
				$$renderer.push(`<!--]--> `);
				$$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--> `);
				$$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Lyric files",
			children: ($$renderer) => {
				$$renderer.push(`<p class="m-0 text-[0.84rem] text-faint">Export the synced lyrics for players and subtitle tracks.</p> <div class="grid grid-cols-2 gap-2"><button class="btn"${attr("disabled", !studio.timed.length, true)}>`);
				Icon($$renderer, {
					name: "download",
					size: 13
				});
				$$renderer.push(`<!---->LRC</button> <button class="btn"${attr("disabled", !studio.timed.length, true)}>`);
				Icon($$renderer, {
					name: "download",
					size: 13
				});
				$$renderer.push(`<!---->SRT</button></div>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!---->`);
	});
}
// src/lib/components/LyricsPanel.svelte
function LyricsPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let method = "paste";
		let draft = studio.lyricsText;
		let lastLoaded = studio.lyricsText;
		const p = derived(() => studio.project);
		const stt = derived(() => settings.value.transcription);
		/** Bumped when the WebGPU probe has answered, so the status below is recomputed. */
		let probed = 0;
		probeGpuOnce().then(() => probed++);
		const availability = derived(() => resolveTranscriber(stt()).availability());
		const changed = derived(() => draft.trim() !== lastLoaded.trim());
		const draftLines = derived(() => draft.split("\n").filter((l) => l.trim()).length);
		function pickModel(id) {
			settings.value.transcription.localModel = id;
			settings.save();
		}
		async function fromFile(file) {
			if (file.size > 1e6) return toasts.error("That file is too large to be a lyrics file (limit 1 MB).");
			try {
				studio.importLyricsText(await file.text(), file.name);
			} catch (err) {
				toasts.error(`Could not read the file: ${errorMessage(err)}`);
			}
		}
		const SOURCE_LABEL = {
			paste: "Pasted text",
			lrc: "LRC file",
			srt: "SRT file",
			transcription: "Transcription"
		};
		Section($$renderer, {
			title: "Where do the lyrics come from?",
			children: ($$renderer) => {
				Segmented($$renderer, {
					label: "Lyrics method",
					value: method,
					options: [
						{
							value: "paste",
							label: "Paste"
						},
						{
							value: "file",
							label: "LRC / SRT file"
						},
						{
							value: "transcribe",
							label: "Transcribe"
						}
					],
					onchange: (v) => method = v
				});
				$$renderer.push(`<!----> `);
				if (method === "paste") {
					$$renderer.push(`<!--[0--><div><label class="label" for="lyrics-text">One lyric line per row</label> <textarea id="lyrics-text" class="field !min-h-[16rem] text-[0.95rem] leading-relaxed" spellcheck="false" placeholder="Paste or type the lyrics here.
Each row becomes one line on screen.

Timestamps like [00:12.50] are understood too.">`);
					const $$body = escape_html(draft);
					if ($$body) $$renderer.push(`${$$body}`);
					$$renderer.push(`</textarea> <div class="mt-2 flex items-center justify-between gap-2"><span class="font-mono text-[0.78rem] text-faint">${escape_html(draftLines())} line${escape_html(draftLines() === 1 ? "" : "s")}</span> <button class="btn btn-primary btn-sm"${attr("disabled", !draft.trim() || !changed(), true)}>`);
					Icon($$renderer, {
						name: "check",
						size: 13
					});
					$$renderer.push(`<!---->${escape_html(p().lines.length ? "Update lyrics" : "Use these lyrics")}</button></div> `);
					if (p().lines.length && changed()) $$renderer.push(`<!--[0--><p class="m-0 mt-2 text-[0.82rem] text-faint">Keeping the same number of lines preserves the timing you already have.</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--></div>`);
				} else if (method === "file") {
					$$renderer.push("<!--[1-->");
					Dropzone($$renderer, {
						accept: ".lrc,.srt,.vtt,.txt,text/plain",
						label: "Import a lyrics file",
						onfile: (f) => void fromFile(f),
						children: ($$renderer) => {
							$$renderer.push(`<span class="text-accent">`);
							Icon($$renderer, {
								name: "upload",
								size: 20
							});
							$$renderer.push(`<!----></span> <span class="text-[0.98rem] font-medium">Drop an LRC or SRT file</span> <span class="text-[0.84rem] text-faint">Timing in the file is kept. Plain .txt works too.</span>`);
						},
						$$slots: { default: true }
					});
					$$renderer.push(`<!----> <p class="m-0 text-[0.82rem] text-faint">Enhanced LRC with per-word tags (<span class="font-mono">&lt;00:12.50></span>) drives word-level animation directly.</p>`);
				} else {
					$$renderer.push(`<!--[-1--><div class="surface p-3"><div class="flex items-center gap-2"><span${attr_class(`h-2 w-2 shrink-0 rounded-full ${availability().available ? "bg-ok" : "bg-faint"}`)}></span> <span class="text-[0.92rem] font-medium">${escape_html(availability().available ? "Speech model in this browser" : "Speech model unavailable")}</span></div> <div class="mt-2"><label class="label" for="stt-local-model">Model</label> `);
					$$renderer.select({
						id: "stt-local-model",
						class: "field",
						value: stt().localModel,
						onchange: (e) => pickModel(e.currentTarget.value),
						disabled: studio.transcribing
					}, ($$renderer) => {
						$$renderer.push(`<!--[-->`);
						const each_array = ensure_array_like(LOCAL_MODELS);
						for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
							let m = each_array[$$index];
							$$renderer.option({ value: m.id }, ($$renderer) => {
								$$renderer.push(`${escape_html(m.label)} — ${escape_html(m.summary)}`);
							});
						}
						$$renderer.push(`<!--]-->`);
					});
					$$renderer.push(`</div> <p class="m-0 mt-1.5 text-[0.86rem] text-dim">${escape_html(availability().detail)}</p></div> `);
					if (availability().available) {
						$$renderer.push("<!--[0-->");
						if (studio.transcribing) {
							$$renderer.push("<!--[0-->");
							const progress = studio.transcribeProgress;
							$$renderer.push(`<div class="surface p-3"><div class="flex items-center gap-3"><span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span> <span class="flex-1 text-[0.9rem] text-dim">${escape_html(progress?.text ?? "Transcribing… this can take a minute for a full song.")}</span> <button class="btn btn-sm">Cancel</button></div> `);
							if (progress && progress.fraction !== null) $$renderer.push(`<!--[0--><div class="mt-2.5 h-1 overflow-hidden rounded-full bg-line" role="progressbar"${attr("aria-valuemin", 0)}${attr("aria-valuemax", 100)}${attr("aria-valuenow", Math.round(progress.fraction * 100))}><div class="h-full bg-accent"${attr_style("", { width: `${stringify(progress.fraction * 100)}%` })}></div></div>`);
							else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]--></div>`);
						} else {
							$$renderer.push(`<!--[-1--><button class="btn btn-primary"${attr("disabled", studio.audioState !== "ready", true)}>`);
							Icon($$renderer, {
								name: "mic",
								size: 14
							});
							$$renderer.push(`<!---->Transcribe the song</button> `);
							if (studio.audioState !== "ready") $$renderer.push(`<!--[0--><p class="m-0 text-[0.84rem] text-faint">Import a song first.</p>`);
							else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]--> <p class="m-0 text-[0.82rem] text-faint">The song stays on this computer; only the model is downloaded (from huggingface.co). The model mishears words over loud music and can invent some during instrumental passages, so check the result before
					syncing. The language hint is in <a href="/settings" class="text-accent">Settings</a>.</p>`);
						}
						$$renderer.push(`<!--]-->`);
					} else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]-->`);
				}
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		if (p().lines.length) {
			$$renderer.push("<!--[0-->");
			{
				function aside($$renderer) {
					$$renderer.push(`<span class="font-mono text-[0.76rem] text-faint">${escape_html(p().lyricsSource ? SOURCE_LABEL[p().lyricsSource] : "")} · ${escape_html(studio.syncedCount)}/${escape_html(p().lines.length)} timed</span>`);
				}
				Section($$renderer, {
					title: "Current lyrics",
					aside,
					children: ($$renderer) => {
						$$renderer.push(`<ol class="m-0 max-h-[18rem] list-none overflow-y-auto rounded-[3px] border border-line bg-bg p-0"><!--[-->`);
						const each_array_1 = ensure_array_like(p().lines);
						for (let i = 0, $$length = each_array_1.length; i < $$length; i++) {
							let line = each_array_1[i];
							$$renderer.push(`<li class="flex items-baseline gap-2 border-b border-line px-2.5 py-1.5 last:border-b-0"><span class="w-6 shrink-0 text-right font-mono text-[0.72rem] text-faint">${escape_html(i + 1)}</span> <span class="min-w-0 flex-1 text-[0.9rem]">${escape_html(line.text)}</span> <span${attr_class(`shrink-0 font-mono text-[0.74rem] ${line.start === null ? "text-faint" : "text-accent"}`)}>${escape_html(line.start === null ? "—" : formatTime(line.start, 2))}</span></li>`);
						}
						$$renderer.push(`<!--]--></ol>`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
		} else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/ColorField.svelte
function ColorField($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const id = props_id($$renderer);
		let { label, value, onchange } = $$props;
		$$renderer.push(`<div class="min-w-0"><label class="label"${attr("for", id)}>${escape_html(label)}</label> <div class="flex items-center gap-1.5"><input type="color"${attr("value", value)}${attr("aria-label", `${stringify(label)} picker`)}/> <input${attr("id", id)} class="field !min-h-[1.9rem] !px-2 !py-0 font-mono text-[0.84rem] uppercase"${attr("value", value)} maxlength="7" spellcheck="false"/></div></div>`);
	});
}
// src/lib/components/CurveEditor.svelte
function CurveEditor($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { curve, onchange, onstart, onend } = $$props;
		const PAD = 10;
		const [Y0, Y1] = CURVE_Y;
		const sx = (x) => PAD + x * 220;
		const sy = (y) => PAD + (Y1 - y) / (Y1 - Y0) * 130;
		const path = derived(() => {
			let d = "";
			for (let i = 0; i <= 48; i++) d += `${i ? "L" : "M"}${sx(i / 48).toFixed(1)} ${sy(bezierValue(curve, i / 48)).toFixed(1)}`;
			return d;
		});
		const handles = derived(() => [{
			i: 0,
			x: curve[0],
			y: curve[1],
			ax: 0,
			ay: 0,
			name: "Start handle"
		}, {
			i: 1,
			x: curve[2],
			y: curve[3],
			ax: 1,
			ay: 1,
			name: "End handle"
		}]);
		const same = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < .005);
		$$renderer.push(`<div class="flex flex-col gap-2" data-curve-editor=""><svg viewBox="0 0 240 150" class="block w-full touch-none rounded-[3px] border border-line bg-bg" role="group" aria-label="Easing curve"><rect${attr("x", sx(0))}${attr("y", sy(1))}${attr("width", sx(1) - sx(0))}${attr("height", sy(0) - sy(1))} fill="none" stroke="var(--line-strong)" stroke-dasharray="3 3"></rect><line${attr("x1", sx(0))}${attr("y1", sy(0))}${attr("x2", sx(1))}${attr("y2", sy(1))} stroke="var(--line)"></line><!--[-->`);
		const each_array = ensure_array_like(handles());
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let h = each_array[$$index];
			$$renderer.push(`<line${attr("x1", sx(h.ax))}${attr("y1", sy(h.ay))}${attr("x2", sx(h.x))}${attr("y2", sy(h.y))} stroke="var(--accent-2)" stroke-opacity="0.6"></line>`);
		}
		$$renderer.push(`<!--]--><path${attr("d", path())} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"></path><circle${attr("cx", sx(0))}${attr("cy", sy(0))} r="2.5" fill="var(--dim)"></circle><circle${attr("cx", sx(1))}${attr("cy", sy(1))} r="2.5" fill="var(--dim)"></circle><!--[-->`);
		const each_array_1 = ensure_array_like(handles());
		for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
			let h = each_array_1[$$index_1];
			$$renderer.push(`<circle${attr("cx", sx(h.x))}${attr("cy", sy(h.y))} r="5.5" fill="var(--bg)" stroke="var(--accent-2)" stroke-width="2" class="cursor-grab focus-visible:outline-none focus-visible:[stroke:var(--fg)] active:cursor-grabbing" tabindex="0" role="slider"${attr("aria-label", `${stringify(h.name)} (arrow keys move it)`)}${attr("aria-valuenow", h.y)}${attr("aria-valuemin", Y0)}${attr("aria-valuemax", Y1)}${attr("aria-valuetext", `time ${stringify(Math.round(h.x * 100))}%, value ${stringify(Math.round(h.y * 100))}%`)}${attr("data-handle", h.i)}></circle>`);
		}
		$$renderer.push(`<!--]--></svg> <div class="flex items-center justify-between gap-2"><div class="flex flex-wrap gap-1"><!--[-->`);
		const each_array_2 = ensure_array_like(CURVE_PRESETS);
		for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
			let preset = each_array_2[$$index_2];
			$$renderer.push(`<button class="chip !h-6 !px-2 !text-[0.8rem]"${attr("aria-pressed", same(curve, preset.curve))}>${escape_html(preset.label)}</button>`);
		}
		$$renderer.push(`<!--]--></div></div> <span class="font-mono text-[0.74rem] text-faint tabular-nums" data-curve-value="">cubic-bezier(${escape_html(curve.map((n) => n.toFixed(2)).join(", "))})</span></div>`);
	});
}
// src/lib/components/MotionPanel.svelte
function MotionPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const live = derived(() => studio.motionStyle);
		/** The selected text clip, whose own transform the first group then edits. */
		const clip = derived(() => studio.project.clips.find((c) => c.id === studio.selectedClipId) ?? null);
		const GROUPS = [
			{
				id: "transform",
				title: "Lyrics transform",
				note: "Moves the primary lyrics (T1) as one group, on top of their preset animation. Select a text clip on T2 or T3 to animate that clip instead."
			},
			{
				id: "colour",
				title: "Colour",
				note: ""
			},
			{
				id: "effects",
				title: "Effects",
				note: ""
			}
		];
		const propsOf = (group) => KEY_PROP_IDS.filter((id) => KEY_PROPS[id].group === group);
		const selected = derived(() => {
			const sel = studio.selectedKey;
			const key = sel && studio.track(sel.prop)?.keys.find((k) => k.id === sel.id);
			return sel && key ? {
				prop: sel.prop,
				key,
				info: KEY_PROPS[sel.prop]
			} : null;
		});
		const total = derived(() => [...studio.project.keyframes, ...studio.project.clips.flatMap((c) => c.keyframes ?? [])].reduce((sum, t) => sum + t.keys.length, 0));
		{
			function aside($$renderer) {
				$$renderer.push(`<span class="font-mono text-[0.74rem] text-faint">${escape_html(total())} key${escape_html(total() === 1 ? "" : "s")} · ${escape_html(formatTime(studio.time, 2))}</span>`);
			}
			Section($$renderer, {
				title: "Keyframes",
				aside,
				children: ($$renderer) => {
					$$renderer.push(`<p class="m-0 text-[0.8rem] text-faint">Move the playhead and press <span class="text-dim">◆</span> on a property to pin its value at that moment. Once a property has keyframes, changing its value at another time adds a keyframe there and the value travels between them.</p> `);
					if (selected()) {
						$$renderer.push(`<!--[0--><div class="rounded-[3px] border border-accent/50 bg-accent-soft p-2.5"><div class="mb-2 flex items-center justify-between gap-2"><span class="text-[0.86rem] font-medium">${escape_html(selected().info.label)} <span class="font-mono text-[0.76rem] font-normal text-faint">at ${escape_html(formatTime(selected().key.t, 2))}</span></span> <button class="btn btn-ghost btn-sm btn-danger !h-6 !px-2" title="Delete">`);
						Icon($$renderer, {
							name: "trash",
							size: 11
						});
						$$renderer.push(`<!---->Delete</button></div> <label class="label" for="key-ease">Easing towards the next keyframe</label> `);
						$$renderer.select({
							id: "key-ease",
							class: "field",
							value: selected().key.ease,
							onchange: (e) => studio.setKeyframeEase(selected().prop, selected().key.id, e.currentTarget.value)
						}, ($$renderer) => {
							$$renderer.push(`<!--[-->`);
							const each_array = ensure_array_like(EASES);
							for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
								let ease = each_array[$$index];
								$$renderer.option({ value: ease.value }, ($$renderer) => {
									$$renderer.push(`${escape_html(ease.label)}`);
								});
							}
							$$renderer.push(`<!--]-->`);
						});
						$$renderer.push(` `);
						if (selected().key.ease === "custom" && selected().key.curve) {
							$$renderer.push(`<!--[0--><div class="mt-2">`);
							CurveEditor($$renderer, {
								curve: selected().key.curve,
								onstart: () => studio.beginEdit(),
								onend: () => studio.endEdit(),
								onchange: (curve, live) => studio.setKeyframeCurve(selected().prop, selected().key.id, curve, live)
							});
							$$renderer.push(`<!----> <p class="m-0 mt-1.5 text-[0.8rem] text-faint">Drag the two handles. Outside the dashed box the value overshoots or pulls back first${escape_html(selected().info.kind === "colour" ? " (a colour stops at either end instead)" : "")}.</p></div>`);
						} else $$renderer.push("<!--[-1-->");
						$$renderer.push(`<!--]--></div>`);
					} else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]-->`);
				},
				$$slots: {
					aside: true,
					default: true
				}
			});
		}
		$$renderer.push(`<!----> <!--[-->`);
		const each_array_1 = ensure_array_like(GROUPS);
		for (let $$index_2 = 0, $$length = each_array_1.length; $$index_2 < $$length; $$index_2++) {
			let group = each_array_1[$$index_2];
			Section($$renderer, {
				title: group.id === "transform" && clip() ? "Clip transform" : group.title,
				children: ($$renderer) => {
					if (group.id === "transform" && clip()) $$renderer.push(`<!--[0--><p class="m-0 text-[0.8rem] text-faint" data-clip-motion="">Moves the selected text clip <span class="text-dim">“${escape_html(clip().text.length > 28 ? `${clip().text.slice(0, 28)}…` : clip().text)}”</span> on ${escape_html(clip().track)} around its own position. Its keyframes travel with the clip when you move it. Click an empty part of the timeline to get back to the lyrics.</p>`);
					else if (group.note) $$renderer.push(`<!--[1--><p class="m-0 text-[0.8rem] text-faint">${escape_html(group.note)}</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> <!--[-->`);
					const each_array_2 = ensure_array_like(propsOf(group.id));
					for (let $$index_1 = 0, $$length = each_array_2.length; $$index_1 < $$length; $$index_1++) {
						let prop = each_array_2[$$index_1];
						const info = KEY_PROPS[prop];
						const track = studio.track(prop);
						const here = studio.hasKeyAtPlayhead(prop);
						$$renderer.push(`<div class="flex items-end gap-2"${attr("data-prop", prop)}><div class="min-w-0 flex-1">`);
						if (info.kind === "colour") {
							$$renderer.push("<!--[0-->");
							ColorField($$renderer, {
								label: info.label,
								value: String(live()[prop]),
								onchange: (v) => studio.setProp(prop, v)
							});
						} else {
							$$renderer.push("<!--[-1-->");
							Slider($$renderer, {
								label: info.label,
								value: Number(live()[prop]),
								min: info.min,
								max: info.max,
								step: info.step,
								format: info.format,
								onchange: (v) => studio.setProp(prop, v)
							});
						}
						$$renderer.push(`<!--]--></div> <div class="flex shrink-0 items-center pb-px"><button class="btn btn-ghost btn-icon btn-sm !h-6 !w-5"${attr("disabled", !track, true)}${attr("aria-label", `Previous ${stringify(info.label)} keyframe`)} title="Previous keyframe">`);
						Icon($$renderer, {
							name: "left",
							size: 11
						});
						$$renderer.push(`<!----></button> <button${attr_class(`btn btn-ghost btn-icon btn-sm !h-6 !w-6 ${here ? "!text-accent" : track ? "!text-accent-2" : ""}`)}${attr("aria-pressed", here)}${attr("aria-label", `${here ? "Remove" : "Add"} ${stringify(info.label)} keyframe at the playhead`)}${attr("title", here ? "Remove the keyframe at the playhead" : "Add a keyframe at the playhead")}>`);
						Icon($$renderer, {
							name: "diamond",
							size: 11,
							filled: here
						});
						$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm !h-6 !w-5"${attr("disabled", !track, true)}${attr("aria-label", `Next ${stringify(info.label)} keyframe`)} title="Next keyframe">`);
						Icon($$renderer, {
							name: "right",
							size: 11
						});
						$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-5"${attr("disabled", !track, true)}${attr("aria-label", `Remove all ${stringify(info.label)} keyframes`)}${attr("title", `Remove all ${stringify(track?.keys.length ?? 0)} keyframes; keep the current value`)}>`);
						Icon($$renderer, {
							name: "close",
							size: 11
						});
						$$renderer.push(`<!----></button></div></div>`);
					}
					$$renderer.push(`<!--]-->`);
				},
				$$slots: { default: true }
			});
		}
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/MediaPanel.svelte
function MediaPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const p = derived(() => studio.project);
		/** Pixel size of the background, and its length when it is a video. */
		const bgInfo = derived(() => {
			const bg = studio.background;
			if (bg?.kind === "image") return `${bg.width}×${bg.height}`;
			if (bg?.kind === "video") return `${bg.source.videoWidth}×${bg.source.videoHeight} · ${formatTime(bg.source.duration || 0, 0)}`;
			return "";
		});
		const AUDIO_ACCEPT = "audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus";
		const BG_ACCEPT = "image/*,video/*";
		Section($$renderer, {
			title: "Song",
			children: ($$renderer) => {
				if (studio.audioState === "loading") $$renderer.push(`<!--[0--><div class="surface flex items-center gap-3 p-3"><span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span> <span class="text-[0.9rem] text-dim">${escape_html(studio.audioNote || "Working…")}</span></div>`);
				else if (p().audio && studio.audioState === "ready") {
					$$renderer.push(`<!--[1--><div class="surface p-3"><div class="flex items-start gap-3"><span class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-accent-soft text-accent">`);
					Icon($$renderer, {
						name: "music",
						size: 16
					});
					$$renderer.push(`<!----></span> <div class="min-w-0 flex-1"><p class="m-0 truncate text-[0.95rem] font-medium"${attr("title", p().audio.name)}>${escape_html(p().audio.name)}</p> <p class="m-0 font-mono text-[0.78rem] text-faint">${escape_html(formatTime(p().duration, 0))} · ${escape_html(formatBytes(p().audio.size))}${escape_html(studio.analysis?.bpm ? studio.analysis.tempo && !studio.analysis.tempo.steady ? ` · ${studio.analysis.tempo.low}–${studio.analysis.tempo.high} BPM (changes)` : ` · ${studio.analysis.bpm} BPM` : "")} `);
					if (studio.audioBuffer) $$renderer.push(`<!--[0-->· ${escape_html((studio.audioBuffer.sampleRate / 1e3).toFixed(1))} kHz`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--></p></div></div></div> `);
					Dropzone($$renderer, {
						accept: AUDIO_ACCEPT,
						label: "Replace the song",
						compact: true,
						onfile: (f) => void studio.importAudio(f),
						children: ($$renderer) => {
							$$renderer.push(`<span class="text-[0.86rem] text-dim">Replace song — drop a file or click</span>`);
						},
						$$slots: { default: true }
					});
					$$renderer.push(`<!---->`);
				} else {
					$$renderer.push("<!--[-1-->");
					if (studio.audioState === "error") $$renderer.push(`<!--[0--><p class="m-0 rounded-[3px] border border-danger/40 bg-danger/10 px-3 py-2 text-[0.88rem] text-danger">${escape_html(studio.audioNote)}</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> `);
					Dropzone($$renderer, {
						accept: AUDIO_ACCEPT,
						label: "Import a song",
						onfile: (f) => void studio.importAudio(f),
						children: ($$renderer) => {
							$$renderer.push(`<span class="text-accent">`);
							Icon($$renderer, {
								name: "music",
								size: 22
							});
							$$renderer.push(`<!----></span> <span class="text-[0.98rem] font-medium">Drop your song here</span> <span class="text-[0.84rem] text-faint">MP3, WAV, FLAC, M4A or OGG · or click to browse</span>`);
						},
						$$slots: { default: true }
					});
					$$renderer.push(`<!---->`);
				}
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Background",
			children: ($$renderer) => {
				if (studio.backgroundState === "loading") $$renderer.push(`<!--[0--><div class="surface flex items-center gap-3 p-3"><span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"></span> <span class="text-[0.9rem] text-dim">Loading background…</span></div>`);
				else if (p().background && studio.backgroundState === "ready") {
					$$renderer.push(`<!--[1--><div class="surface overflow-hidden"><div class="relative aspect-video bg-black">`);
					if (p().background.kind === "image") $$renderer.push(`<!--[0--><img${attr("src", studio.backgroundUrl)} alt="" class="h-full w-full object-cover"/>`);
					else $$renderer.push(`<!--[-1--><video${attr("src", studio.backgroundUrl)} muted="" loop="" autoplay="" playsinline="" class="h-full w-full object-cover"></video>`);
					$$renderer.push(`<!--]--> <span class="absolute top-2 left-2 rounded-[3px] bg-black/70 px-1.5 py-0.5 font-mono text-[0.7rem] text-dim uppercase">${escape_html(p().background.kind)}</span></div> <div class="flex items-center gap-2 p-2.5"><div class="min-w-0 flex-1"><p class="m-0 truncate text-[0.9rem]"${attr("title", p().background.name)}>${escape_html(p().background.name)}</p> <p class="m-0 font-mono text-[0.76rem] text-faint">${escape_html([
						bgInfo(),
						formatBytes(p().background.size),
						p().background.type.split("/")[1]?.toUpperCase()
					].filter(Boolean).join(" · "))}</p> `);
					if (p().background.kind === "video") $$renderer.push(`<!--[0--><p class="m-0 text-[0.76rem] text-faint">${escape_html(!studio.videoScan ? "Looking for scene changes…" : !studio.videoScan.samples ? "Not checked for scene changes (the clip is very short or could not be read)." : studio.videoScan.cuts.length ? `${studio.videoScan.cuts.length} scene change${studio.videoScan.cuts.length === 1 ? "" : "s"} found (marked on track V1)` : "No scene changes found.")}</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--></div> <button class="btn btn-ghost btn-icon btn-sm btn-danger" aria-label="Remove background">`);
					Icon($$renderer, {
						name: "trash",
						size: 14
					});
					$$renderer.push(`<!----></button></div></div> `);
					Dropzone($$renderer, {
						accept: BG_ACCEPT,
						label: "Replace the background",
						compact: true,
						onfile: (f) => void studio.importBackground(f),
						children: ($$renderer) => {
							$$renderer.push(`<span class="text-[0.86rem] text-dim">Replace background — drop a file or click</span>`);
						},
						$$slots: { default: true }
					});
					$$renderer.push(`<!---->`);
				} else {
					$$renderer.push("<!--[-1-->");
					if (studio.backgroundState === "error") $$renderer.push(`<!--[0--><p class="m-0 rounded-[3px] border border-warn/40 bg-warn/10 px-3 py-2 text-[0.88rem] text-warn">The saved background could not be loaded. Import it again.</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> `);
					Dropzone($$renderer, {
						accept: BG_ACCEPT,
						label: "Import a background image or video",
						onfile: (f) => void studio.importBackground(f),
						children: ($$renderer) => {
							$$renderer.push(`<span class="flex gap-2 text-accent-2">`);
							Icon($$renderer, {
								name: "image",
								size: 20
							});
							$$renderer.push(`<!---->`);
							Icon($$renderer, {
								name: "film",
								size: 20
							});
							$$renderer.push(`<!----></span> <span class="text-[0.98rem] font-medium">Drop an image or a video</span> <span class="text-[0.84rem] text-faint">JPG, PNG, WebP, MP4, WebM · optional</span>`);
						},
						$$slots: { default: true }
					});
					$$renderer.push(`<!----> <p class="m-0 text-[0.82rem] text-faint">Without a background the video uses a slow colour backdrop built from your accent colours. A video shorter than the song loops.</p>`);
				}
				$$renderer.push(`<!--]-->`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!----> `);
		Section($$renderer, {
			title: "Details",
			children: ($$renderer) => {
				$$renderer.push(`<div><label class="label" for="song-title">Song title</label> <input id="song-title" class="field"${attr("value", p().title)} placeholder="Shown on the title card" maxlength="120"/></div> <div><label class="label" for="song-artist">Artist</label> <input id="song-artist" class="field"${attr("value", p().artist)} placeholder="Optional" maxlength="120"/></div>`);
			},
			$$slots: { default: true }
		});
		$$renderer.push(`<!---->`);
	});
}
// src/lib/components/Preview.svelte
function Preview($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let box = {
			width: 0,
			height: 0
		};
		const p = derived(() => studio.project);
		const frame = derived(() => p() ? outputSize(p().output) : {
			width: 1920,
			height: 1080
		});
		/** The canvas as displayed: the largest box of the output aspect that fits the stage. */
		const shown = derived(() => {
			const scale = Math.min(box.width / frame().width, box.height / frame().height);
			return {
				width: Math.max(0, Math.floor(frame().width * scale)),
				height: Math.max(0, Math.floor(frame().height * scale))
			};
		});
		const ready = derived(() => studio.audioState === "ready");
		$$renderer.push(`<div class="flex h-full min-h-0 flex-col bg-bg"><div class="relative min-h-0 flex-1 overflow-hidden bg-[radial-gradient(ellipse_at_center,#0e1016_0%,#08090c_70%)]"><div class="absolute inset-0 flex items-center justify-center p-0"><canvas class="block bg-black shadow-[0_0_0_1px_var(--line-strong),0_30px_80px_-30px_rgba(0,0,0,0.9)]"${attr_style(`width: ${stringify(shown().width)}px; height: ${stringify(shown().height)}px`)} aria-label="Video preview"></canvas></div> `);
		if (studio.usingSampleLines && p()) $$renderer.push(`<!--[0--><span class="absolute top-3 left-3 rounded-[3px] border border-line-strong bg-black/60 px-2 py-1 font-mono text-[0.72rem] tracking-wide text-dim uppercase backdrop-blur">Sample text${escape_html(studio.lineCount ? " · sync your lyrics to see them here" : "")}</span>`);
		else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--> <span class="absolute top-3 right-3 rounded-[3px] border border-line-strong bg-black/60 px-2 py-1 font-mono text-[0.72rem] text-faint backdrop-blur">${escape_html(frame().width)}×${escape_html(frame().height)} · ${escape_html(p()?.output.fps ?? 30)} fps</span></div> <div class="flex h-12 shrink-0 items-center gap-3 border-t border-line bg-panel px-3 max-sm:gap-2"><button class="btn btn-ghost btn-icon btn-sm"${attr("disabled", !ready(), true)} aria-label="Back to start">`);
		Icon($$renderer, {
			name: "restart",
			size: 14
		});
		$$renderer.push(`<!----></button> <button class="btn btn-primary btn-icon !h-8 !w-8 !rounded-full"${attr("disabled", !ready(), true)}${attr("aria-label", studio.playing ? "Pause" : "Play")} title="Space">`);
		Icon($$renderer, {
			name: studio.playing ? "pause" : "play",
			size: 14,
			filled: !studio.playing
		});
		$$renderer.push(`<!----></button> <span class="min-w-[8.5rem] shrink-0 font-mono max-sm:min-w-0 text-[0.86rem] whitespace-nowrap tabular-nums">${escape_html(formatTime(studio.time))} <span class="text-faint">/ ${escape_html(formatTime(studio.duration))}</span></span> <input type="range" class="min-w-0 flex-1" min="0"${attr("max", studio.duration || 1)} step="0.01"${attr("value", studio.time)}${attr("disabled", !ready(), true)} aria-label="Playhead"${attr_style(`--fill: ${stringify(studio.duration ? studio.time / studio.duration * 100 : 0)}%`)}/> <span class="text-faint max-sm:hidden">`);
		Icon($$renderer, {
			name: "volume",
			size: 14
		});
		$$renderer.push(`<!----></span> <input type="range" class="!w-20 shrink-0 max-sm:hidden" min="0" max="1" step="0.01"${attr("value", studio.volume)} aria-label="Volume"${attr_style(`--fill: ${stringify(studio.volume * 100)}%`)}/> `);
		$$renderer.select({
			class: "field !h-7 !min-h-0 !w-auto shrink-0 !py-0 !pr-6 !pl-2 font-mono !text-[0.74rem]",
			value: studio.previewQuality,
			"aria-label": "Preview quality",
			title: "Preview resolution. Draft is fastest; the exported video always uses full quality.",
			onchange: (e) => studio.previewQuality = e.currentTarget.value
		}, ($$renderer) => {
			$$renderer.option({ value: "draft" }, ($$renderer) => {
				$$renderer.push(`Draft`);
			});
			$$renderer.option({ value: "medium" }, ($$renderer) => {
				$$renderer.push(`Medium`);
			});
			$$renderer.option({ value: "high" }, ($$renderer) => {
				$$renderer.push(`High`);
			});
		});
		$$renderer.push(` <button class="btn btn-ghost btn-icon btn-sm" aria-label="Fullscreen preview" title="Fullscreen preview (F)">`);
		Icon($$renderer, {
			name: "maximize",
			size: 14
		});
		$$renderer.push(`<!----></button></div></div>`);
	});
}
// src/lib/components/MotionBuilder.svelte
function MotionBuilder($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { id, onclose } = $$props;
		const preset = derived(() => studio.project.customPresets.find((c) => c.id === id) ?? null);
		const edit = (change) => studio.updateCustomPreset(id, change);
		const level = derived(() => !preset() ? "word" : preset().layout === "single" ? "single" : preset().unit === "char" ? "char" : preset().timing === "line" && !preset().enter.stagger ? "line" : "word");
		function setLevel(next) {
			edit((d) => {
				d.layout = next === "single" ? "single" : "block";
				d.unit = next === "char" ? "char" : "word";
				if (next === "line") {
					d.timing = "line";
					delete d.enter.stagger;
					delete d.exit.stagger;
				} else if (next === "single") d.timing = "sync";
				else if (d.timing === "line" && !d.enter.stagger) d.enter.stagger = next === "char" ? .02 : .08;
			});
		}
		const PHASES = [
			{
				key: "enter",
				title: "Entrance",
				note: "Where the text comes from. It ends at rest."
			},
			{
				key: "main",
				title: "Main",
				note: "What the text drifts towards while it is on screen."
			},
			{
				key: "exit",
				title: "Exit",
				note: "Where the text goes when the line ends."
			}
		];
		function value(phase, key, neutral) {
			return preset()?.[phase]?.[key] ?? neutral;
		}
		function setValue(phase, key, v, neutral) {
			edit((d) => {
				const motion = d[phase] ?? {
					duration: 1,
					ease: "none"
				};
				if (v === neutral) delete motion[key];
				else motion[key] = v;
				if (phase === "main") {
					if (MOTION_FIELDS.some((f) => f.key !== "o" && motion[f.key] !== void 0)) d.main = motion;
					else delete d.main;
				} else d[phase] = motion;
			});
		}
		const seconds = (v) => `${v.toFixed(2)} s`;
		if (!preset()) $$renderer.push(`<!--[0--><div class="p-4 text-[0.9rem] text-faint">This animation no longer exists. <button class="btn btn-sm ml-2">Back</button></div>`);
		else {
			$$renderer.push(`<!--[-1--><div class="flex items-center gap-2 border-b border-line px-3 py-2"><button class="btn btn-ghost btn-icon btn-sm" aria-label="Back to style" title="Back to style">`);
			Icon($$renderer, {
				name: "left",
				size: 14
			});
			$$renderer.push(`<!----></button> <span class="eyebrow">Motion builder</span> <span class="flex-1"></span> <button class="btn btn-sm"${attr("disabled", studio.audioState !== "ready", true)} title="Play a lyric line with this animation">`);
			Icon($$renderer, {
				name: "play",
				size: 11,
				filled: true
			});
			$$renderer.push(`<!---->Play a line</button></div> `);
			Section($$renderer, {
				title: "Animation",
				children: ($$renderer) => {
					$$renderer.push(`<div><label class="label" for="builder-name">Name</label> <input id="builder-name" class="field"${attr("value", preset().name)} maxlength="40"/></div> <div><span class="label">Animate</span> `);
					Segmented($$renderer, {
						label: "Animate",
						value: level(),
						options: [
							{
								value: "line",
								label: "Line",
								title: "The whole line moves together"
							},
							{
								value: "word",
								label: "Words",
								title: "Word by word"
							},
							{
								value: "char",
								label: "Letters",
								title: "Letter by letter"
							},
							{
								value: "single",
								label: "One word",
								title: "One big word on screen at a time"
							}
						],
						onchange: setLevel
					});
					$$renderer.push(`<!----></div> `);
					if (level() === "word" || level() === "char") {
						$$renderer.push(`<!--[0--><div><span class="label">Reveal</span> `);
						Segmented($$renderer, {
							label: "Reveal",
							value: preset().timing,
							options: [{
								value: "line",
								label: "When the line starts",
								title: "Units follow each other by the stagger time"
							}, {
								value: "sync",
								label: "As each word is sung",
								title: "Each word arrives at its own time in the song"
							}],
							onchange: (v) => edit((d) => d.timing = v)
						});
						$$renderer.push(`<!----></div>`);
					} else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> <div><label class="label" for="builder-highlight">Sung-word highlight</label> `);
					$$renderer.select({
						id: "builder-highlight",
						class: "field",
						value: preset().highlight,
						onchange: (e) => edit((d) => d.highlight = e.currentTarget.value)
					}, ($$renderer) => {
						$$renderer.option({ value: "none" }, ($$renderer) => {
							$$renderer.push(`None`);
						});
						$$renderer.option({ value: "color" }, ($$renderer) => {
							$$renderer.push(`Colour change`);
						});
						$$renderer.option({ value: "fill" }, ($$renderer) => {
							$$renderer.push(`Karaoke fill`);
						});
						$$renderer.option({ value: "pop" }, ($$renderer) => {
							$$renderer.push(`Colour and pop`);
						});
						$$renderer.option({ value: "glow" }, ($$renderer) => {
							$$renderer.push(`Glow`);
						});
					});
					$$renderer.push(`</div> `);
					Toggle($$renderer, {
						label: "Masked reveal",
						hint: "Text slides in from behind an invisible edge",
						checked: Boolean(preset().mask),
						onchange: (v) => edit((d) => v ? d.mask = true : delete d.mask)
					});
					$$renderer.push(`<!----> `);
					Toggle($$renderer, {
						label: "Typing caret",
						hint: "A blinking cursor follows the last letter",
						checked: Boolean(preset().caret),
						onchange: (v) => edit((d) => v ? d.caret = true : delete d.caret)
					});
					$$renderer.push(`<!----> `);
					Toggle($$renderer, {
						label: "Glitch on entry",
						hint: "A short RGB split as each unit arrives",
						checked: Boolean(preset().glitch),
						onchange: (v) => edit((d) => v ? d.glitch = true : delete d.glitch)
					});
					$$renderer.push(`<!---->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> <!--[-->`);
			const each_array = ensure_array_like(PHASES);
			for (let $$index_2 = 0, $$length = each_array.length; $$index_2 < $$length; $$index_2++) {
				let phase = each_array[$$index_2];
				const motion = preset()[phase.key];
				Section($$renderer, {
					title: phase.title,
					children: ($$renderer) => {
						$$renderer.push(`<p class="m-0 text-[0.8rem] text-faint">${escape_html(phase.note)}</p> `);
						if (phase.key !== "main" && motion) {
							$$renderer.push(`<!--[0--><div class="grid grid-cols-2 gap-3">`);
							Slider($$renderer, {
								label: "Duration",
								value: motion.duration,
								min: .02,
								max: 3,
								step: .01,
								format: seconds,
								onchange: (v) => edit((d) => d[phase.key].duration = v)
							});
							$$renderer.push(`<!----> <div><label class="label"${attr("for", `builder-ease-${stringify(phase.key)}`)}>Easing</label> `);
							$$renderer.select({
								id: `builder-ease-${stringify(phase.key)}`,
								class: "field",
								value: motion.ease,
								onchange: (e) => edit((d) => d[phase.key].ease = e.currentTarget.value)
							}, ($$renderer) => {
								$$renderer.push(`<!--[-->`);
								const each_array_1 = ensure_array_like(EASE_OPTIONS);
								for (let $$index = 0, $$length = each_array_1.length; $$index < $$length; $$index++) {
									let option = each_array_1[$$index];
									$$renderer.option({ value: option.value }, ($$renderer) => {
										$$renderer.push(`${escape_html(option.label)}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(`</div></div> `);
							if (preset().timing === "line" && level() !== "line" && level() !== "single") {
								$$renderer.push("<!--[0-->");
								Slider($$renderer, {
									label: "Stagger",
									value: motion.stagger ?? 0,
									min: 0,
									max: .5,
									step: .005,
									format: seconds,
									onchange: (v) => edit((d) => v > 0 ? d[phase.key].stagger = v : delete d[phase.key].stagger)
								});
							} else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]--> `);
							if (phase.key === "enter" && preset().timing === "line") {
								$$renderer.push("<!--[0-->");
								Slider($$renderer, {
									label: "Delay",
									value: motion.delay ?? 0,
									min: 0,
									max: 2,
									step: .01,
									format: seconds,
									onchange: (v) => edit((d) => v > 0 ? d.enter.delay = v : delete d.enter.delay)
								});
							} else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]-->`);
						} else $$renderer.push("<!--[-1-->");
						$$renderer.push(`<!--]--> <div class="grid grid-cols-2 gap-x-3 gap-y-3"${attr("data-phase", phase.key)}><!--[-->`);
						const each_array_2 = ensure_array_like(MOTION_FIELDS.filter((f) => phase.key !== "main" || f.key !== "o"));
						for (let $$index_1 = 0, $$length = each_array_2.length; $$index_1 < $$length; $$index_1++) {
							let field = each_array_2[$$index_1];
							Slider($$renderer, {
								label: field.label,
								value: value(phase.key, field.key, field.neutral),
								min: field.min,
								max: field.max,
								step: field.step,
								format: field.format,
								onchange: (v) => setValue(phase.key, field.key, v, field.neutral)
							});
						}
						$$renderer.push(`<!--]--></div>`);
					},
					$$slots: { default: true }
				});
			}
			$$renderer.push(`<!--]--> `);
			Section($$renderer, {
				title: "Manage",
				children: ($$renderer) => {
					$$renderer.push(`<div class="flex justify-between gap-2"><button class="btn btn-sm" title="Make a copy to try a variation">`);
					Icon($$renderer, {
						name: "copy",
						size: 12
					});
					$$renderer.push(`<!---->Duplicate</button> <button class="btn btn-sm btn-danger" title="Lines and clips that use it go back to the project preset">`);
					Icon($$renderer, {
						name: "trash",
						size: 12
					});
					$$renderer.push(`<!---->Delete animation</button></div>`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!---->`);
		}
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/StylePanel.svelte
function StylePanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const s = derived(() => studio.project.style);
		const font = derived(() => findFont(s().fontFamily));
		const set = studio.setStyle.bind(studio);
		const percent = (v) => `${Math.round(v * 100)}%`;
		const selected = derived(() => studio.project.lines.find((l) => l.id === studio.selectedId) ?? null);
		const overrides = derived(() => studio.project.lines.filter((l) => l.presetId).length);
		const clip = derived(() => studio.project.clips.find((c) => c.id === studio.selectedClipId) ?? null);
		const custom = derived(() => studio.project.customPresets);
		/** Every preset a line or clip can use: built-in (except scrolling) and custom. */
		const perItem = derived(() => [...PRESETS.filter((x) => x.layout !== "scroll"), ...custom()]);
		const scrolling = derived(() => PRESETS.find((x) => x.id === s().presetId)?.layout === "scroll");
		/** Id of the custom animation open in the motion builder, or null for the normal panel. */
		let building = null;
		const imported = derived(() => studio.project.fonts);
		const isVideo = derived(() => studio.project.background?.kind === "video");
		/** Length of the video background in seconds (60 until it has loaded). */
		const videoLength = derived(() => Math.max(1, Math.floor(((studio.background?.kind === "video" ? studio.background.source.duration : 0) || 60) * 10) / 10));
		const signed = (v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
		/** Built-in presets with the starred ones first (the rest keep their order). */
		const ordered = derived(() => [...PRESETS.filter((x) => settings.isFavourite(x.id)), ...PRESETS.filter((x) => !settings.isFavourite(x.id))]);
		/** Library animations that are not in this project yet. */
		const shelf = derived(() => settings.value.library.filter((x) => !custom().some((c) => c.id === x.id)));
		const WEIGHT_NAMES = {
			100: "Thin",
			200: "Extra light",
			300: "Light",
			400: "Regular",
			500: "Medium",
			600: "Semibold",
			700: "Bold",
			800: "Extra bold",
			900: "Black"
		};
		const SWATCHES = [
			["#ffffff", "#7c9cff"],
			["#ffffff", "#b08cff"],
			["#fff7e8", "#ffb347"],
			["#f2fff9", "#3ecf8e"],
			["#ffffff", "#ff5c8a"],
			["#e8f4ff", "#22d3ee"],
			["#fffbe0", "#ffe14d"]
		];
		if (building) {
			$$renderer.push("<!--[0-->");
			MotionBuilder($$renderer, {
				id: building,
				onclose: () => building = null
			});
		} else {
			$$renderer.push("<!--[-1-->");
			Section($$renderer, {
				title: "Animation preset",
				children: ($$renderer) => {
					$$renderer.push(`<div class="grid grid-cols-2 gap-1.5"><!--[-->`);
					const each_array = ensure_array_like(ordered());
					for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
						let preset = each_array[$$index];
						const fav = settings.isFavourite(preset.id);
						$$renderer.push(`<div class="group relative flex"><button${attr_class(`w-full rounded-[3px] border p-2.5 pr-6 text-left transition-colors ${s().presetId === preset.id ? "border-accent bg-accent-soft shadow-[inset_0_-2px_0_var(--accent)]" : "border-line bg-bg hover:border-line-strong hover:bg-panel-2"}`)}${attr("aria-pressed", s().presetId === preset.id)}><span class="block text-[0.92rem] font-medium">${escape_html(preset.name)}</span> <span class="mt-0.5 block text-[0.78rem] leading-snug text-faint">${escape_html(preset.description)}</span></button> <button${attr_class(`absolute top-1.5 right-1.5 ${fav ? "text-warn" : "text-faint opacity-0 group-hover:opacity-100 focus-visible:opacity-100"} hover:text-warn`)}${attr("aria-label", `${fav ? "Remove" : "Add"} ${stringify(preset.name)} ${fav ? "from" : "to"} favourites`)}${attr("title", fav ? "Favourite: listed first. Click to remove." : "Add to favourites (listed first)")}>`);
						Icon($$renderer, {
							name: "star",
							size: 12,
							filled: fav
						});
						$$renderer.push(`<!----></button></div>`);
					}
					$$renderer.push(`<!--]--></div> <div class="flex items-center justify-between gap-2"><span class="eyebrow">Custom animations</span> <button class="btn btn-sm" title="Start a new animation from the current preset and open the motion builder">`);
					Icon($$renderer, {
						name: "plus",
						size: 11
					});
					$$renderer.push(`<!---->New from current</button></div> `);
					if (custom().length) {
						$$renderer.push(`<!--[0--><ul class="m-0 flex list-none flex-col gap-1 p-0"><!--[-->`);
						const each_array_1 = ensure_array_like(custom());
						for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
							let preset = each_array_1[$$index_1];
							$$renderer.push(`<li${attr_class(`flex items-stretch overflow-hidden rounded-[3px] border ${s().presetId === preset.id ? "border-accent bg-accent-soft" : "border-line bg-bg"}`)}><button class="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-[0.9rem] hover:bg-panel-2"${attr("aria-pressed", s().presetId === preset.id)}><span>${escape_html(preset.name)}</span></button> <button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-fg"${attr("aria-label", `Save ${stringify(preset.name)} to the library`)} title="Save to the library, for use in other projects">`);
							Icon($$renderer, {
								name: "library",
								size: 12
							});
							$$renderer.push(`<!----></button> <button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-fg"${attr("aria-label", `Edit ${stringify(preset.name)}`)} title="Open in the motion builder">`);
							Icon($$renderer, {
								name: "edit",
								size: 12
							});
							$$renderer.push(`<!----></button></li>`);
						}
						$$renderer.push(`<!--]--></ul>`);
					} else $$renderer.push(`<!--[-1--><p class="m-0 text-[0.8rem] text-faint">Build your own entrance, main and exit motion. Custom animations are saved in this project and can be used by any line or text clip.</p>`);
					$$renderer.push(`<!--]--> `);
					if (shelf().length) {
						$$renderer.push(`<!--[0--><span class="eyebrow">Library</span> <ul class="m-0 flex list-none flex-col gap-1 p-0"><!--[-->`);
						const each_array_2 = ensure_array_like(shelf());
						for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
							let preset = each_array_2[$$index_2];
							$$renderer.push(`<li class="flex items-stretch overflow-hidden rounded-[3px] border border-line bg-bg"><span class="min-w-0 flex-1 truncate px-2.5 py-1.5 text-[0.9rem] text-dim">${escape_html(preset.name)}</span> <button class="flex items-center gap-1 border-l border-line px-2 text-[0.8rem] text-dim hover:bg-panel-2 hover:text-fg" title="Add this animation to the project and use it">`);
							Icon($$renderer, {
								name: "plus",
								size: 11
							});
							$$renderer.push(`<!---->Use</button> <button class="flex w-8 items-center justify-center border-l border-line text-dim hover:bg-panel-2 hover:text-danger"${attr("aria-label", `Remove ${stringify(preset.name)} from the library`)} title="Remove from the library (projects that use it keep their copy)">`);
							Icon($$renderer, {
								name: "trash",
								size: 12
							});
							$$renderer.push(`<!----></button></li>`);
						}
						$$renderer.push(`<!--]--></ul>`);
					} else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> <p class="m-0 text-[0.8rem] text-faint">Choosing a built-in preset also sets its typography and position. Everything below can be changed afterwards.</p> `);
					Slider($$renderer, {
						label: "Animation speed",
						value: s().speed,
						min: .5,
						max: 2,
						step: .05,
						format: (v) => `${v.toFixed(2)}×`,
						onchange: (v) => set({ speed: v })
					});
					$$renderer.push(`<!---->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			{
				function aside($$renderer) {
					if (overrides()) $$renderer.push(`<!--[0--><button class="btn btn-ghost btn-sm" title="Make every line follow the project preset">Clear ${escape_html(overrides())}</button>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]-->`);
				}
				Section($$renderer, {
					title: "Line animation",
					aside,
					children: ($$renderer) => {
						if (scrolling()) $$renderer.push(`<!--[0--><p class="m-0 text-[0.8rem] text-faint">The Scroll preset animates the whole song as one list, so lines cannot have their own animation.</p>`);
						else if (selected()) {
							$$renderer.push(`<!--[1--><div><label class="label" for="line-preset">“${escape_html(selected().text.length > 34 ? selected().text.slice(0, 34) + "…" : selected().text || "Empty line")}”</label> `);
							$$renderer.select({
								id: "line-preset",
								class: "field",
								value: selected().presetId ?? "",
								onchange: (e) => studio.setLinePreset(selected().id, e.currentTarget.value || null)
							}, ($$renderer) => {
								$$renderer.option({ value: "" }, ($$renderer) => {
									$$renderer.push(`Project preset`);
								});
								$$renderer.push(`<!--[-->`);
								const each_array_3 = ensure_array_like(perItem());
								for (let $$index_3 = 0, $$length = each_array_3.length; $$index_3 < $$length; $$index_3++) {
									let preset = each_array_3[$$index_3];
									$$renderer.option({ value: preset.id }, ($$renderer) => {
										$$renderer.push(`${escape_html(preset.name)}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(`</div>`);
						} else $$renderer.push(`<!--[-1--><p class="m-0 text-[0.8rem] text-faint">Select a line on the timeline to give it its own animation. ${escape_html(overrides() ? `${overrides()} line${overrides() === 1 ? " has" : "s have"} one now.` : "")}</p>`);
						$$renderer.push(`<!--]-->`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!----> `);
			{
				function aside($$renderer) {
					$$renderer.push(`<span class="flex gap-1"><button class="btn btn-ghost btn-sm" title="Add secondary text at the playhead (track T2)">`);
					Icon($$renderer, {
						name: "plus",
						size: 11
					});
					$$renderer.push(`<!---->T2</button> <button class="btn btn-ghost btn-sm" title="Add decorative text at the playhead (track T3)">`);
					Icon($$renderer, {
						name: "plus",
						size: 11
					});
					$$renderer.push(`<!---->T3</button></span>`);
				}
				Section($$renderer, {
					title: "Text clips",
					aside,
					children: ($$renderer) => {
						if (clip()) {
							$$renderer.push(`<!--[0--><div><label class="label" for="clip-text">Text on ${escape_html(clip().track)} · ${escape_html(formatTime(clip().start, 2))} – ${escape_html(formatTime(clip().end, 2))}</label> <input id="clip-text" class="field"${attr("value", clip().text)} maxlength="200" spellcheck="false"/></div> <div class="grid grid-cols-2 gap-2"><div><label class="label" for="clip-preset">Animation</label> `);
							$$renderer.select({
								id: "clip-preset",
								class: "field",
								value: clip().presetId ?? "",
								onchange: (e) => studio.updateClip(clip().id, { presetId: e.currentTarget.value || null })
							}, ($$renderer) => {
								$$renderer.option({ value: "" }, ($$renderer) => {
									$$renderer.push(`Project preset`);
								});
								$$renderer.push(`<!--[-->`);
								const each_array_4 = ensure_array_like(perItem());
								for (let $$index_4 = 0, $$length = each_array_4.length; $$index_4 < $$length; $$index_4++) {
									let preset = each_array_4[$$index_4];
									$$renderer.option({ value: preset.id }, ($$renderer) => {
										$$renderer.push(`${escape_html(preset.name)}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(`</div> `);
							ColorField($$renderer, {
								label: "Colour",
								value: clip().color,
								onchange: (v) => studio.updateClip(clip().id, { color: v })
							});
							$$renderer.push(`<!----></div> <div><label class="label" for="clip-font">Font</label> `);
							$$renderer.select({
								id: "clip-font",
								class: "field",
								value: clip().fontFamily ?? "",
								onchange: (e) => studio.updateClip(clip().id, { fontFamily: e.currentTarget.value || null })
							}, ($$renderer) => {
								$$renderer.option({ value: "" }, ($$renderer) => {
									$$renderer.push(`Same as lyrics`);
								});
								$$renderer.push(`<!--[-->`);
								const each_array_5 = ensure_array_like(FONTS);
								for (let $$index_5 = 0, $$length = each_array_5.length; $$index_5 < $$length; $$index_5++) {
									let f = each_array_5[$$index_5];
									$$renderer.option({ value: f.family }, ($$renderer) => {
										$$renderer.push(`${escape_html(f.label)}`);
									});
								}
								$$renderer.push(`<!--]--><!--[-->`);
								const each_array_6 = ensure_array_like(imported());
								for (let $$index_6 = 0, $$length = each_array_6.length; $$index_6 < $$length; $$index_6++) {
									let f = each_array_6[$$index_6];
									$$renderer.option({ value: f.family }, ($$renderer) => {
										$$renderer.push(`${escape_html(f.family.replace(/^LF /, ""))}`);
									});
								}
								$$renderer.push(`<!--]-->`);
							});
							$$renderer.push(`</div> `);
							Slider($$renderer, {
								label: "Size",
								value: clip().fontSize,
								min: 1.5,
								max: 20,
								step: .1,
								format: (v) => v.toFixed(1),
								onchange: (v) => studio.updateClip(clip().id, { fontSize: v })
							});
							$$renderer.push(`<!----> <div class="grid grid-cols-2 gap-3">`);
							Slider($$renderer, {
								label: "Position X",
								value: clip().posX,
								format: percent,
								onchange: (v) => studio.updateClip(clip().id, { posX: v })
							});
							$$renderer.push(`<!----> `);
							Slider($$renderer, {
								label: "Position Y",
								value: clip().posY,
								format: percent,
								onchange: (v) => studio.updateClip(clip().id, { posY: v })
							});
							$$renderer.push(`<!----></div> `);
							Toggle($$renderer, {
								label: "React to the music",
								hint: "Pulses with the beat and bass like the lyrics (Audio reactive amounts)",
								checked: clip().react === true,
								onchange: (v) => studio.updateClip(clip().id, { react: v })
							});
							$$renderer.push(`<!----> <p class="m-0 text-[0.8rem] text-faint">To move, scale, rotate or fade this clip over time, keep it selected and open Motion.</p> <div class="flex justify-between gap-2"><button class="btn btn-sm" title="Ctrl+D">`);
							Icon($$renderer, {
								name: "copy",
								size: 12
							});
							$$renderer.push(`<!---->Duplicate</button> <button class="btn btn-sm btn-danger" title="Delete">`);
							Icon($$renderer, {
								name: "trash",
								size: 12
							});
							$$renderer.push(`<!---->Delete clip</button></div>`);
						} else $$renderer.push(`<!--[-1--><p class="m-0 text-[0.8rem] text-faint">Extra text on tracks T2 and T3 with its own place, size and animation: a credit, a section title, a decorative word. ${escape_html(studio.project.clips.length ? "Select a clip on the timeline to edit it." : "Add one at the playhead, or double-click a T2/T3 lane.")}</p>`);
						$$renderer.push(`<!--]-->`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Typography",
				children: ($$renderer) => {
					$$renderer.push(`<div class="grid grid-cols-[1fr_8.5rem] gap-2"><div><label class="label" for="style-font">Font</label> `);
					$$renderer.select({
						id: "style-font",
						class: "field",
						value: s().fontFamily,
						onchange: (e) => set({ fontFamily: e.currentTarget.value })
					}, ($$renderer) => {
						$$renderer.push(`<!--[-->`);
						const each_array_7 = ensure_array_like(FONTS);
						for (let $$index_7 = 0, $$length = each_array_7.length; $$index_7 < $$length; $$index_7++) {
							let f = each_array_7[$$index_7];
							$$renderer.option({ value: f.family }, ($$renderer) => {
								$$renderer.push(`${escape_html(f.label)}`);
							});
						}
						$$renderer.push(`<!--]-->`);
						if (imported().length) {
							$$renderer.push(`<!--[0--><optgroup label="Imported"><!--[-->`);
							const each_array_8 = ensure_array_like(imported());
							for (let $$index_8 = 0, $$length = each_array_8.length; $$index_8 < $$length; $$index_8++) {
								let f = each_array_8[$$index_8];
								$$renderer.option({ value: f.family }, ($$renderer) => {
									$$renderer.push(`${escape_html(f.family.replace(/^LF /, ""))}`);
								});
							}
							$$renderer.push(`<!--]--></optgroup>`);
						} else $$renderer.push("<!--[-1-->");
						$$renderer.push(`<!--]-->`);
					});
					$$renderer.push(`</div> <div><label class="label" for="style-weight">Weight</label> `);
					$$renderer.select({
						id: "style-weight",
						class: "field",
						value: s().fontWeight,
						disabled: font().weights.length === 1,
						onchange: (e) => set({ fontWeight: Number(e.currentTarget.value) })
					}, ($$renderer) => {
						$$renderer.push(`<!--[-->`);
						const each_array_9 = ensure_array_like(font().weights);
						for (let $$index_9 = 0, $$length = each_array_9.length; $$index_9 < $$length; $$index_9++) {
							let w = each_array_9[$$index_9];
							$$renderer.option({ value: w }, ($$renderer) => {
								$$renderer.push(`${escape_html(WEIGHT_NAMES[w])}`);
							});
						}
						$$renderer.push(`<!--]-->`);
					});
					$$renderer.push(`</div></div> <div class="flex flex-wrap items-center gap-1.5"><input type="file" class="hidden" accept=".ttf,.otf,.woff,.woff2,font/*"/> <button class="btn btn-sm" title="Add a TTF, OTF, WOFF or WOFF2 file to this project">`);
					Icon($$renderer, {
						name: "upload",
						size: 12
					});
					$$renderer.push(`<!---->Import font</button> <!--[-->`);
					const each_array_10 = ensure_array_like(imported());
					for (let $$index_10 = 0, $$length = each_array_10.length; $$index_10 < $$length; $$index_10++) {
						let f = each_array_10[$$index_10];
						$$renderer.push(`<span class="chip !cursor-default gap-1 !pr-1"${attr("title", f.name)}>${escape_html(f.family.replace(/^LF /, ""))} <button class="text-faint hover:text-danger"${attr("aria-label", `Remove font ${stringify(f.family.replace(/^LF /, ""))}`)}>`);
						Icon($$renderer, {
							name: "close",
							size: 10
						});
						$$renderer.push(`<!----></button></span>`);
					}
					$$renderer.push(`<!--]--></div> `);
					Slider($$renderer, {
						label: "Size",
						value: s().fontSize,
						min: 2.5,
						max: 24,
						step: .1,
						format: (v) => v.toFixed(1),
						onchange: (v) => set({ fontSize: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Letter spacing",
						value: s().letterSpacing,
						min: -.06,
						max: .5,
						step: .005,
						format: (v) => `${v.toFixed(3)} em`,
						onchange: (v) => set({ letterSpacing: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Line height",
						value: s().lineHeight,
						min: .9,
						max: 1.8,
						step: .01,
						format: (v) => v.toFixed(2),
						onchange: (v) => set({ lineHeight: v })
					});
					$$renderer.push(`<!----> `);
					Toggle($$renderer, {
						label: "Uppercase",
						checked: s().uppercase,
						onchange: (v) => set({ uppercase: v })
					});
					$$renderer.push(`<!---->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Position",
				children: ($$renderer) => {
					Segmented($$renderer, {
						label: "Alignment",
						value: s().align,
						options: [
							{
								value: "left",
								label: "Left"
							},
							{
								value: "center",
								label: "Centre"
							},
							{
								value: "right",
								label: "Right"
							}
						],
						onchange: (v) => set({
							align: v,
							posX: v === "left" ? .1 : v === "right" ? .9 : .5
						})
					});
					$$renderer.push(`<!----> `);
					Segmented($$renderer, {
						label: "Vertical placement",
						value: s().posY <= .3 ? "top" : s().posY >= .7 ? "bottom" : "middle",
						options: [
							{
								value: "top",
								label: "Top"
							},
							{
								value: "middle",
								label: "Middle"
							},
							{
								value: "bottom",
								label: "Lower third"
							}
						],
						onchange: (v) => set({ posY: v === "top" ? .2 : v === "bottom" ? .8 : .5 })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Horizontal",
						value: s().posX,
						min: .02,
						max: .98,
						format: percent,
						onchange: (v) => set({ posX: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Vertical",
						value: s().posY,
						min: .05,
						max: .95,
						format: percent,
						onchange: (v) => set({ posY: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Maximum width",
						value: s().maxWidth,
						min: .3,
						max: .96,
						format: percent,
						onchange: (v) => set({ maxWidth: v })
					});
					$$renderer.push(`<!----> `);
					if (isVideo() && studio.videoScan?.cuts.length) {
						$$renderer.push(`<!--[0--><button class="btn btn-sm self-start" title="Adds Position Y keyframes that move the lyrics to the least detailed third of each scene">`);
						Icon($$renderer, {
							name: "film",
							size: 12
						});
						$$renderer.push(`<!---->Follow video scenes</button> <p class="m-0 text-[0.8rem] text-faint">Moves the lyrics to the calmest third of the picture at each of the ${escape_html(studio.videoScan.cuts.length)} scene change${escape_html(studio.videoScan.cuts.length === 1 ? "" : "s")}. It measures detail, not what is in the picture, so check the result.</p>`);
					} else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]-->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Colour",
				children: ($$renderer) => {
					$$renderer.push(`<div class="flex flex-wrap gap-1.5"><!--[-->`);
					const each_array_11 = ensure_array_like(SWATCHES);
					for (let $$index_11 = 0, $$length = each_array_11.length; $$index_11 < $$length; $$index_11++) {
						let [color, accent] = each_array_11[$$index_11];
						$$renderer.push(`<button${attr_class(`h-6 w-9 overflow-hidden rounded-[3px] border ${s().color === color && s().accent === accent ? "border-white" : "border-line-strong hover:border-faint"}`)}${attr_style(`background: linear-gradient(110deg, ${stringify(color)} 0 50%, ${stringify(accent)} 50% 100%)`)}${attr("aria-label", `Text ${stringify(color)}, highlight ${stringify(accent)}`)}></button>`);
					}
					$$renderer.push(`<!--]--></div> <div class="grid grid-cols-2 gap-2">`);
					ColorField($$renderer, {
						label: "Text",
						value: s().color,
						onchange: (v) => set({ color: v })
					});
					$$renderer.push(`<!----> `);
					ColorField($$renderer, {
						label: "Sung word",
						value: s().accent,
						onchange: (v) => set({ accent: v })
					});
					$$renderer.push(`<!----></div> <div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">`);
					Slider($$renderer, {
						label: "Gradient fill",
						value: s().gradient,
						format: percent,
						onchange: (v) => set({ gradient: v })
					});
					$$renderer.push(`<!----> `);
					ColorField($$renderer, {
						label: "Gradient colour",
						value: s().gradientColor,
						onchange: (v) => set({ gradientColor: v })
					});
					$$renderer.push(`<!----></div> `);
					Slider($$renderer, {
						label: "Unsung words opacity",
						value: s().dim,
						min: .1,
						max: 1,
						format: percent,
						onchange: (v) => set({ dim: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Shadow",
						value: s().shadow,
						format: percent,
						onchange: (v) => set({ shadow: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Glow",
						value: s().glow,
						format: percent,
						onchange: (v) => set({ glow: v })
					});
					$$renderer.push(`<!----> <div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">`);
					Slider($$renderer, {
						label: "Outline",
						value: s().stroke,
						format: percent,
						onchange: (v) => set({ stroke: v })
					});
					$$renderer.push(`<!----> `);
					ColorField($$renderer, {
						label: "Outline colour",
						value: s().strokeColor,
						onchange: (v) => set({ strokeColor: v })
					});
					$$renderer.push(`<!----></div>`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Background",
				children: ($$renderer) => {
					$$renderer.push(`<div class="grid grid-cols-2 gap-2"><div><span class="label">Fit</span> `);
					Segmented($$renderer, {
						label: "Background fit",
						value: s().bgFit,
						options: [{
							value: "cover",
							label: "Fill"
						}, {
							value: "contain",
							label: "Fit"
						}],
						onchange: (v) => set({ bgFit: v })
					});
					$$renderer.push(`<!----></div> <div><label class="label" for="style-motion">Camera</label> `);
					$$renderer.select({
						id: "style-motion",
						class: "field !min-h-[2.1rem] !py-0",
						value: s().bgMotion,
						onchange: (e) => set({ bgMotion: e.currentTarget.value })
					}, ($$renderer) => {
						$$renderer.option({ value: "none" }, ($$renderer) => {
							$$renderer.push(`Still`);
						});
						$$renderer.option({ value: "zoom-in" }, ($$renderer) => {
							$$renderer.push(`Slow zoom in`);
						});
						$$renderer.option({ value: "zoom-out" }, ($$renderer) => {
							$$renderer.push(`Slow zoom out`);
						});
						$$renderer.option({ value: "drift" }, ($$renderer) => {
							$$renderer.push(`Drift`);
						});
					});
					$$renderer.push(`</div></div> `);
					Slider($$renderer, {
						label: "Darken",
						value: s().bgDim,
						max: .95,
						format: percent,
						onchange: (v) => set({ bgDim: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Blur",
						value: s().bgBlur,
						min: 0,
						max: 40,
						step: .5,
						format: (v) => `${v.toFixed(1)} px`,
						onchange: (v) => set({ bgBlur: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Vignette",
						value: s().vignette,
						format: percent,
						onchange: (v) => set({ vignette: v })
					});
					$$renderer.push(`<!----> <div class="grid grid-cols-[1fr_8.5rem] items-end gap-2">`);
					Slider($$renderer, {
						label: "Tint",
						value: s().bgTintAmount,
						format: percent,
						onchange: (v) => set({ bgTintAmount: v })
					});
					$$renderer.push(`<!----> `);
					ColorField($$renderer, {
						label: "Tint colour",
						value: s().bgTint,
						onchange: (v) => set({ bgTint: v })
					});
					$$renderer.push(`<!----></div>`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			{
				function aside($$renderer) {
					$$renderer.push(`<button class="btn btn-ghost btn-sm"${attr("disabled", s().bgX === 0 && s().bgY === 0 && s().bgZoom === 1, true)}>Reset</button>`);
				}
				Section($$renderer, {
					title: "Background framing",
					aside,
					children: ($$renderer) => {
						Slider($$renderer, {
							label: "Zoom",
							value: s().bgZoom,
							min: 1,
							max: 3,
							step: .01,
							format: (v) => `${v.toFixed(2)}×`,
							onchange: (v) => set({ bgZoom: v })
						});
						$$renderer.push(`<!----> <div class="grid grid-cols-2 gap-3">`);
						Slider($$renderer, {
							label: "Pan X",
							value: s().bgX,
							min: -1,
							max: 1,
							step: .01,
							format: signed,
							onchange: (v) => set({ bgX: v })
						});
						$$renderer.push(`<!----> `);
						Slider($$renderer, {
							label: "Pan Y",
							value: s().bgY,
							min: -1,
							max: 1,
							step: .01,
							format: signed,
							onchange: (v) => set({ bgY: v })
						});
						$$renderer.push(`<!----></div> <p class="m-0 text-[0.8rem] text-faint">Panning moves across the part of the picture outside the frame, so zoom in first when the picture fits exactly. Zoom and pan can be keyframed in Motion for a custom Ken Burns move.</p> `);
						if (isVideo()) {
							$$renderer.push(`<!--[0--><div class="grid grid-cols-2 gap-3">`);
							Slider($$renderer, {
								label: "Video start",
								value: s().bgStart,
								min: 0,
								max: videoLength(),
								step: .1,
								format: (v) => formatTime(v, 1),
								onchange: (v) => set({ bgStart: v })
							});
							$$renderer.push(`<!----> `);
							Slider($$renderer, {
								label: "Video speed",
								value: s().bgSpeed,
								min: .25,
								max: 3,
								step: .05,
								format: (v) => `${v.toFixed(2)}×`,
								onchange: (v) => set({ bgSpeed: v })
							});
							$$renderer.push(`<!----></div> `);
							Slider($$renderer, {
								label: "Video end",
								value: s().bgEnd > s().bgStart + .2 ? Math.min(s().bgEnd, videoLength()) : videoLength(),
								min: 0,
								max: videoLength(),
								step: .1,
								format: (v) => v >= videoLength() - .05 ? "End of clip" : formatTime(v, 1),
								onchange: (v) => set({ bgEnd: v >= videoLength() - .05 ? 0 : Math.max(v, s().bgStart + .3) })
							});
							$$renderer.push(`<!----> <p class="m-0 text-[0.8rem] text-faint">The video plays from the start point to the end point, then loops back to the start point.</p>`);
						} else $$renderer.push("<!--[-1-->");
						$$renderer.push(`<!--]-->`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!----> `);
			{
				function aside($$renderer) {
					$$renderer.push(`<button class="btn btn-ghost btn-sm"${attr("disabled", s().bgSaturation === 1 && s().bgContrast === 1 && s().bgBrightness === 1 && s().bgHue === 0, true)}>Reset</button>`);
				}
				Section($$renderer, {
					title: "Background grade",
					aside,
					children: ($$renderer) => {
						Slider($$renderer, {
							label: "Saturation",
							value: s().bgSaturation,
							min: 0,
							max: 2,
							step: .01,
							format: percent,
							onchange: (v) => set({ bgSaturation: v })
						});
						$$renderer.push(`<!----> `);
						Slider($$renderer, {
							label: "Contrast",
							value: s().bgContrast,
							min: .5,
							max: 1.5,
							step: .01,
							format: percent,
							onchange: (v) => set({ bgContrast: v })
						});
						$$renderer.push(`<!----> `);
						Slider($$renderer, {
							label: "Brightness",
							value: s().bgBrightness,
							min: .3,
							max: 1.7,
							step: .01,
							format: percent,
							onchange: (v) => set({ bgBrightness: v })
						});
						$$renderer.push(`<!----> `);
						Slider($$renderer, {
							label: "Hue shift",
							value: s().bgHue,
							min: -180,
							max: 180,
							step: 1,
							format: (v) => `${Math.round(v)}°`,
							onchange: (v) => set({ bgHue: v })
						});
						$$renderer.push(`<!---->`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Audio reactive",
				children: ($$renderer) => {
					$$renderer.push(`<p class="m-0 text-[0.8rem] text-faint">Each slider links one measure of the song to one visual value. Leave a slider at 0 to keep that value still.</p> `);
					Slider($$renderer, {
						label: "Beats → pulse",
						value: s().beatPulse,
						format: percent,
						onchange: (v) => set({ beatPulse: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Bass → lyric size",
						value: s().bassScale,
						format: percent,
						onchange: (v) => set({ bassScale: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Loudness → lyric glow",
						value: s().volumeGlow,
						format: percent,
						onchange: (v) => set({ volumeGlow: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Loudness → background zoom",
						value: s().energyZoom,
						format: percent,
						onchange: (v) => set({ energyZoom: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Highs → light particles",
						value: s().highsBokeh,
						format: percent,
						onchange: (v) => set({ highsBokeh: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Sensitivity",
						value: s().reactSensitivity,
						min: .2,
						max: 3,
						step: .05,
						format: (v) => `${v.toFixed(2)}×`,
						onchange: (v) => set({ reactSensitivity: v })
					});
					$$renderer.push(`<!----> `);
					if (s().highsBokeh > 0 && s().bokeh === 0) $$renderer.push(`<!--[0--><p class="m-0 text-[0.8rem] text-warn">Light particles are off (Effects below), so the highs have nothing to brighten.</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]-->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!----> `);
			Section($$renderer, {
				title: "Effects",
				children: ($$renderer) => {
					Slider($$renderer, {
						label: "Film grain",
						value: s().grain,
						format: percent,
						onchange: (v) => set({ grain: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Light particles",
						value: s().bokeh,
						format: percent,
						onchange: (v) => set({ bokeh: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Beat sparks",
						value: s().particles,
						format: percent,
						onchange: (v) => set({ particles: v })
					});
					$$renderer.push(`<!----> `);
					if (s().particles > 0 && studio.analysis && !studio.analysis.beats.length) $$renderer.push(`<!--[0--><p class="m-0 text-[0.8rem] text-warn">No beats were detected in this song, so no sparks are thrown.</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> <span class="eyebrow">Retro</span> `);
					Slider($$renderer, {
						label: "Scanlines",
						value: s().scanlines,
						format: percent,
						onchange: (v) => set({ scanlines: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Colour fringing",
						value: s().chroma,
						format: percent,
						onchange: (v) => set({ chroma: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "Tape wear",
						value: s().vhs,
						format: percent,
						onchange: (v) => set({ vhs: v })
					});
					$$renderer.push(`<!----> `);
					Slider($$renderer, {
						label: "CRT curve",
						value: s().crt,
						format: percent,
						onchange: (v) => set({ crt: v })
					});
					$$renderer.push(`<!----> <span class="eyebrow">Motion</span> `);
					Slider($$renderer, {
						label: "Light trails",
						value: s().trails,
						format: percent,
						onchange: (v) => set({ trails: v })
					});
					$$renderer.push(`<!----> `);
					if (s().trails > 0) $$renderer.push(`<!--[0--><p class="m-0 text-[0.8rem] text-faint">Moving lyrics leave fading echoes. It shows most with lively animations (Kinetic, Bounce, Word Pop); the Scroll preset has no trails.</p>`);
					else $$renderer.push("<!--[-1-->");
					$$renderer.push(`<!--]--> `);
					Toggle($$renderer, {
						label: "Spectrum bars",
						hint: "Audio-reactive bars along the bottom",
						checked: s().spectrum,
						onchange: (v) => set({ spectrum: v })
					});
					$$renderer.push(`<!----> `);
					Toggle($$renderer, {
						label: "Progress line",
						hint: "Thin song-position line at the bottom edge",
						checked: s().progressBar,
						onchange: (v) => set({ progressBar: v })
					});
					$$renderer.push(`<!----> `);
					Toggle($$renderer, {
						label: "Title card",
						hint: "Song title and artist before the first line",
						checked: s().titleCard,
						onchange: (v) => set({ titleCard: v })
					});
					$$renderer.push(`<!---->`);
				},
				$$slots: { default: true }
			});
			$$renderer.push(`<!---->`);
		}
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/SyncPanel.svelte
function SyncPanel($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const p = derived(() => studio.project);
		const ready = derived(() => studio.audioState === "ready");
		const activeId = derived(() => studio.timed.find((l) => studio.time >= l.start && studio.time < l.end)?.id ?? null);
		const target = derived(() => studio.tapping ? p().lines[studio.tapIndex] : void 0);
		if (!p().lines.length) {
			$$renderer.push("<!--[0-->");
			Section($$renderer, {
				title: "Synchronise",
				children: ($$renderer) => {
					$$renderer.push(`<p class="m-0 text-[0.92rem] text-dim">There are no lyrics yet. Add them in the Lyrics step, then come back to time them to the song.</p> <button class="btn">`);
					Icon($$renderer, {
						name: "left",
						size: 13
					});
					$$renderer.push(`<!---->Go to Lyrics</button>`);
				},
				$$slots: { default: true }
			});
		} else {
			$$renderer.push("<!--[-1-->");
			{
				function aside($$renderer) {
					$$renderer.push(`<span${attr_class(`font-mono text-[0.76rem] ${studio.syncedCount === p().lines.length ? "text-ok" : "text-faint"}`)}>${escape_html(studio.syncedCount)}/${escape_html(p().lines.length)} lines timed</span>`);
				}
				Section($$renderer, {
					title: "Synchronise",
					aside,
					children: ($$renderer) => {
						if (studio.tapping) {
							$$renderer.push(`<!--[0--><div class="rounded-[4px] border border-accent bg-accent-soft p-3"><p class="eyebrow m-0 !text-accent">Tap when this line starts</p> <p class="m-0 mt-1.5 text-[1.15rem] leading-snug font-semibold">${escape_html(target()?.text ?? "")}</p> `);
							if (p().lines[studio.tapIndex + 1]) $$renderer.push(`<!--[0--><p class="m-0 mt-1 truncate text-[0.88rem] text-faint">then: ${escape_html(p().lines[studio.tapIndex + 1].text)}</p>`);
							else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]--> <div class="mt-3 grid grid-cols-2 gap-2"><button class="btn btn-primary col-span-2 !h-11 text-[1rem]">Tap <span class="kbd !border-white/30 !bg-white/15 !text-white">Space</span></button> <button class="btn btn-sm" title="Marks where the previous line ends, for an instrumental break">End line <span class="kbd">G</span></button> <button class="btn btn-sm"${attr("disabled", studio.tapIndex === 0, true)}>Undo tap <span class="kbd">⌫</span></button></div> <div class="mt-2 flex items-center justify-between"><span class="font-mono text-[0.78rem] text-dim">line ${escape_html(Math.min(studio.tapIndex + 1, p().lines.length))} of ${escape_html(p().lines.length)}</span> <button class="btn btn-ghost btn-sm">Done <span class="kbd">Esc</span></button></div></div>`);
						} else {
							$$renderer.push(`<!--[-1--><div class="grid grid-cols-2 gap-2"><button class="btn btn-primary"${attr("disabled", !ready(), true)} title="Play the song and tap at the start of each line">`);
							Icon($$renderer, {
								name: "target",
								size: 14
							});
							$$renderer.push(`<!---->${escape_html(studio.syncedCount > 0 && studio.syncedCount < p().lines.length ? "Continue tapping" : "Tap to sync")}</button> <button class="btn"${attr("disabled", !ready() || !studio.syncedCount || !studio.analysis?.beats.length, true)} title="Move each line start onto the nearest detected beat when one is within 180 ms">`);
							Icon($$renderer, {
								name: "magnet",
								size: 13
							});
							$$renderer.push(`<!---->Snap to beats</button> <button class="btn"${attr("disabled", !ready(), true)} title="Spread the lines over the song by their length and the song's loudness">`);
							Icon($$renderer, {
								name: "spark",
								size: 14
							});
							$$renderer.push(`<!---->Estimate timing</button></div> `);
							if (!ready()) $$renderer.push(`<!--[0--><p class="m-0 text-[0.84rem] text-warn">Import a song first: lyrics are timed against it.</p>`);
							else $$renderer.push("<!--[-1-->");
							$$renderer.push(`<!--]--> <p class="m-0 text-[0.82rem] text-faint"><strong class="font-medium text-dim">Tap to sync</strong> plays the song; press Space as each line begins. <strong class="font-medium text-dim">Estimate</strong> gives a rough starting point to correct. Word timing inside
				a line is interpolated unless the lyrics came with per-word times.</p>`);
						}
						$$renderer.push(`<!--]-->`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!----> `);
			{
				function aside($$renderer) {
					$$renderer.push(`<div class="flex items-center gap-1"><button class="btn btn-ghost btn-icon btn-sm"${attr("disabled", !studio.undoStack.length, true)} aria-label="Undo" title="Undo (Ctrl+Z)">`);
					Icon($$renderer, {
						name: "undo",
						size: 13
					});
					$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm"${attr("disabled", !studio.redoStack.length, true)} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">`);
					Icon($$renderer, {
						name: "redo",
						size: 13
					});
					$$renderer.push(`<!----></button></div>`);
				}
				Section($$renderer, {
					title: "Lines",
					aside,
					children: ($$renderer) => {
						$$renderer.push(`<div class="flex flex-wrap items-center gap-1.5"><span class="mr-1 text-[0.82rem] text-dim">Shift all</span> <!--[-->`);
						const each_array = ensure_array_like([
							-.5,
							-.1,
							.1,
							.5
						]);
						for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
							let delta = each_array[$$index];
							$$renderer.push(`<button class="chip font-mono !text-[0.78rem]"${attr("disabled", !studio.syncedCount, true)}>${escape_html(delta > 0 ? "+" : "−")}${escape_html(Math.abs(delta * 1e3))} ms</button>`);
						}
						$$renderer.push(`<!--]--> <span class="flex-1"></span> <button class="btn btn-ghost btn-sm btn-danger"${attr("disabled", !studio.syncedCount, true)}>Clear timing</button></div> <ol class="m-0 max-h-[26rem] list-none overflow-y-auto rounded-[3px] border border-line bg-bg p-0"><!--[-->`);
						const each_array_1 = ensure_array_like(p().lines);
						for (let i = 0, $$length = each_array_1.length; i < $$length; i++) {
							let line = each_array_1[i];
							$$renderer.push(`<li${attr("data-line", line.id)}${attr_class(`group flex items-center gap-1.5 border-b border-line py-1 pr-1 pl-2 last:border-b-0 ${target()?.id === line.id ? "bg-accent-soft" : activeId() === line.id ? "bg-sky-soft" : studio.selectedId === line.id ? "bg-panel-2" : ""}`)}><button${attr_class(`w-[3.9rem] shrink-0 rounded-[2px] py-1 text-left font-mono text-[0.76rem] tabular-nums hover:text-fg ${line.start === null ? "text-faint" : "text-accent"}`)}${attr("title", line.start === null ? "Not timed yet" : "Jump to this line")}>${escape_html(line.start === null ? `${String(i + 1).padStart(2, "0")}  —` : formatTime(line.start, 2))}</button> <input class="min-w-0 flex-1 rounded-[2px] border border-transparent bg-transparent px-1.5 py-1 text-[0.9rem] text-fg hover:border-line focus:border-accent focus:bg-bg focus:outline-none"${attr("value", line.text)}${attr("aria-label", `Line ${stringify(i + 1)} text`)} spellcheck="false"/> <span class="hidden shrink-0 group-focus-within:flex group-hover:flex"><button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6"${attr("disabled", !ready(), true)} aria-label="Set start to the playhead" title="Set start to the playhead">`);
							Icon($$renderer, {
								name: "clock",
								size: 12
							});
							$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6"${attr("disabled", !ready(), true)} aria-label="Tap-sync from this line" title="Tap-sync from this line">`);
							Icon($$renderer, {
								name: "target",
								size: 12
							});
							$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-6" aria-label="Delete line" title="Delete line">`);
							Icon($$renderer, {
								name: "close",
								size: 12
							});
							$$renderer.push(`<!----></button></span></li>`);
						}
						$$renderer.push(`<!--]--></ol> <div class="flex items-center justify-between gap-2"><button class="btn btn-ghost btn-sm">`);
						Icon($$renderer, {
							name: "plus",
							size: 12
						});
						$$renderer.push(`<!---->Add line</button> <span class="flex gap-1.5"><button class="btn btn-sm"${attr("disabled", !studio.timed.length, true)}>`);
						Icon($$renderer, {
							name: "download",
							size: 12
						});
						$$renderer.push(`<!---->LRC</button> <button class="btn btn-sm"${attr("disabled", !studio.timed.length, true)}>`);
						Icon($$renderer, {
							name: "download",
							size: 12
						});
						$$renderer.push(`<!---->SRT</button></span></div>`);
					},
					$$slots: {
						aside: true,
						default: true
					}
				});
			}
			$$renderer.push(`<!---->`);
		}
		$$renderer.push(`<!--]-->`);
	});
}
// src/lib/components/Timeline.svelte
function Timeline($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const ROWS = {
			A1: 64,
			V1: 22,
			V2: 22,
			T1: 44,
			T2: 28,
			T3: 28
		};
		const ORDER = [
			"A1",
			"V1",
			"V2",
			"T1",
			"T2",
			"T3"
		];
		const TOPS = Object.fromEntries(ORDER.map((id, i) => [id, ORDER.slice(0, i).reduce((sum, r) => sum + ROWS[r], 0)]));
		const TOTAL = ORDER.reduce((sum, r) => sum + ROWS[r], 0);
		const NAMES = {
			A1: "Song",
			V1: "Background",
			V2: "Effects",
			T1: "Lyrics",
			T2: "Secondary text",
			T3: "Decorative text"
		};
		let viewWidth = 0;
		/** Pixels per second; 0 = fit the whole song. */
		let zoom = 0;
		const p = derived(() => studio.project);
		const duration = derived(() => studio.duration);
		const fit = derived(() => duration() > 0 ? viewWidth / duration() : 0);
		const pps = derived(() => Math.max(zoom, fit(), .5));
		const total = derived(() => Math.max(viewWidth, duration() * pps()));
		const lines = derived(() => studio.timed);
		derived(() => p()?.director?.sections ?? []);
		const clips = derived(() => p()?.clips ?? []);
		const tracks = derived(() => p()?.tracks);
		/** Keyframes as dots: the lyric transform on T1, colour and effects on V2. */
		const dots = derived(() => {
			const out = [];
			const lanes = {
				T1: 0,
				V2: 0
			};
			for (const track of p()?.keyframes ?? []) {
				const info = KEY_PROPS[track.prop];
				const row = info.group === "transform" ? "T1" : "V2";
				const lane = lanes[row]++ % 3;
				for (const key of track.keys) {
					const value = typeof key.value === "number" ? info.format(key.value) : key.value;
					out.push({
						prop: track.prop,
						id: key.id,
						t: key.t,
						row,
						lane,
						title: `${info.label}: ${value} at ${formatTime(key.t, 2)} (${key.ease})`
					});
				}
			}
			return out;
		});
		const picked = derived(() => studio.lineSel.length + studio.clipSel.length);
		const canSplit = derived(() => Boolean(studio.selectedId || studio.selectedClipId));
		const hiddenRow = (row) => row !== "A1" && Boolean(tracks()?.[row].hidden);
		const lockedRow = (row) => row !== "A1" && Boolean(tracks()?.[row].locked);
		$$renderer.push(`<div class="flex h-full min-h-0 flex-col bg-panel"><div class="flex h-8 shrink-0 items-center gap-2 border-b border-line px-3"><span class="eyebrow">Timeline</span> `);
		if (studio.analysis) $$renderer.push(`<!--[0--><span class="font-mono text-[0.74rem] text-faint max-lg:hidden">${escape_html(studio.analysis.bpm ? `${studio.analysis.bpm} BPM · ` : "")}${escape_html(studio.analysis.beats.length)} beats</span>`);
		else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--> <span class="font-mono text-[0.74rem] text-faint max-lg:hidden">`);
		if (picked() > 1) $$renderer.push(`<!--[0-->${escape_html(picked())} selected`);
		else $$renderer.push(`<!--[-1-->${escape_html(lines().length)} synced line${escape_html(lines().length === 1 ? "" : "s")}`);
		$$renderer.push(`<!--]--></span> <span class="mx-1 h-4 w-px bg-line-strong"></span> <button${attr_class(`btn btn-ghost btn-sm !h-6 !px-2 ${studio.snapping ? "!text-accent" : ""}`)}${attr("aria-pressed", studio.snapping)} title="Snap drags to beats, the playhead and other edges">`);
		Icon($$renderer, {
			name: "magnet",
			size: 12
		});
		$$renderer.push(`<!---->Snap</button> <button class="btn btn-ghost btn-sm !h-6 !px-2"${attr("disabled", !canSplit(), true)} title="Split the selected line or clip at the playhead (S)">`);
		Icon($$renderer, {
			name: "scissors",
			size: 12
		});
		$$renderer.push(`<!---->Split</button> <button class="btn btn-ghost btn-sm !h-6 !px-2"${attr("disabled", !studio.selectedId, true)} title="Merge the selected line with the next one (M)">`);
		Icon($$renderer, {
			name: "merge",
			size: 12
		});
		$$renderer.push(`<!---->Merge</button> <button class="btn btn-ghost btn-icon btn-sm !h-6 !w-6"${attr("disabled", !canSplit(), true)} aria-label="Duplicate selection" title="Duplicate selection (Ctrl+D)">`);
		Icon($$renderer, {
			name: "copy",
			size: 12
		});
		$$renderer.push(`<!----></button> <button class="btn btn-ghost btn-icon btn-sm btn-danger !h-6 !w-6"${attr("disabled", !studio.hasSelection, true)} aria-label="Delete selection" title="Delete selection (Delete)">`);
		Icon($$renderer, {
			name: "trash",
			size: 12
		});
		$$renderer.push(`<!----></button> <span class="flex-1"></span> <span class="text-[0.78rem] text-faint max-xl:hidden">Drag to move, edges to trim · Shift-click to select several · double-click T2/T3 to add text · Ctrl + scroll to zoom</span> <button class="btn btn-ghost btn-sm !h-6 !px-2"${attr("disabled", true, true)}>Fit</button> <input type="range" class="!w-24" min="0" max="1" step="0.01" aria-label="Timeline zoom"${attr("value", fit() > 0 ? Math.log(pps() / fit()) / Math.log(Math.max(1.01, 400 / fit())) : 0)}${attr_style(`--fill: ${stringify(fit() > 0 ? Math.log(pps() / fit()) / Math.log(Math.max(1.01, 400 / fit())) * 100 : 0)}%`)}${attr("disabled", !duration(), true)}/></div> <div class="flex min-h-0 flex-1 overflow-y-auto"><div class="w-[4.4rem] shrink-0 border-r border-line bg-panel"${attr_style(`height: ${stringify(TOTAL)}px`)}><!--[-->`);
		const each_array = ensure_array_like(ORDER);
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let row = each_array[$$index];
			$$renderer.push(`<div class="flex items-center gap-1 border-b border-line pr-1 pl-2"${attr_style(`height: ${stringify(ROWS[row])}px`)}${attr("title", NAMES[row])}><span${attr_class(`flex-1 font-mono text-[0.72rem] font-medium ${hiddenRow(row) ? "text-faint line-through" : "text-dim"}`)}>${escape_html(row)}</span> `);
			if (row !== "A1" && tracks()) {
				$$renderer.push(`<!--[0--><button${attr_class(`flex h-4 w-4 items-center justify-center rounded-[2px] hover:bg-panel-2 ${tracks()[row].hidden ? "text-faint" : "text-dim hover:text-fg"}`)}${attr("aria-pressed", !tracks()[row].hidden)}${attr("aria-label", `${tracks()[row].hidden ? "Show" : "Hide"} ${stringify(NAMES[row])}`)}${attr("title", `${tracks()[row].hidden ? "Show" : "Hide"} ${stringify(NAMES[row].toLowerCase())} in the video`)}>`);
				Icon($$renderer, {
					name: tracks()[row].hidden ? "eye-off" : "eye",
					size: 11
				});
				$$renderer.push(`<!----></button> `);
				if (row !== "V1") {
					$$renderer.push(`<!--[0--><button${attr_class(`flex h-4 w-4 items-center justify-center rounded-[2px] hover:bg-panel-2 ${tracks()[row].locked ? "text-warn" : "text-faint hover:text-fg"}`)}${attr("aria-pressed", tracks()[row].locked)}${attr("aria-label", `${tracks()[row].locked ? "Unlock" : "Lock"} ${stringify(NAMES[row])}`)}${attr("title", `${tracks()[row].locked ? "Unlock" : "Lock"} this track against timeline edits`)}>`);
					Icon($$renderer, {
						name: tracks()[row].locked ? "lock" : "unlock",
						size: 11
					});
					$$renderer.push(`<!----></button>`);
				} else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]-->`);
			} else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--></div>`);
		}
		$$renderer.push(`<!--]--></div> <div class="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden">`);
		if (!duration()) {
			$$renderer.push(`<!--[0--><div class="flex items-center justify-center text-[0.9rem] text-faint"${attr_style(`height: ${stringify(TOTAL)}px`)}>`);
			Icon($$renderer, {
				name: "music",
				size: 14
			});
			$$renderer.push(`<!----><span class="ml-2">Import a song to see its waveform and tracks here.</span></div>`);
		} else {
			$$renderer.push(`<!--[-1--><div class="relative select-none"${attr_style(`width: ${stringify(total())}px; height: ${stringify(TOTAL)}px`)}><div class="absolute inset-x-0 top-0 cursor-text border-b border-line"${attr_style(`height: ${stringify(ROWS.A1)}px`)}><canvas class="pointer-events-none sticky left-0 block"${attr_style(`width: ${stringify(viewWidth)}px; height: 64px`)}></canvas></div> <div${attr_class(`absolute inset-x-0 border-b border-line bg-bg/60 ${hiddenRow("V1") ? "opacity-40" : ""}`)}${attr_style(`top: ${stringify(TOPS.V1)}px; height: ${stringify(ROWS.V1)}px`)}><div class="absolute top-[3px] bottom-[3px] left-0 flex items-center overflow-hidden rounded-[2px] border border-line-strong bg-raise px-2 text-[0.74rem] text-dim"${attr_style(`width: ${stringify(duration() * pps() - 1)}px`)}><span class="sticky left-2 truncate">${escape_html(p()?.background ? `${p().background.name} · ${p().background.kind}` : "Built-in backdrop")}</span></div> <!--[-->`);
			const each_array_1 = ensure_array_like(studio.sceneCuts);
			for (let i = 0, $$length = each_array_1.length; i < $$length; i++) {
				let cut = each_array_1[i];
				$$renderer.push(`<span class="pointer-events-none absolute top-[3px] bottom-[3px] w-px bg-accent-2/80"${attr_style(`left: ${stringify(cut * pps())}px`)} title="Scene change in the background video"></span>`);
			}
			$$renderer.push(`<!--]--></div> <div${attr_class(`absolute inset-x-0 border-b border-line bg-bg/60 ${hiddenRow("V2") ? "opacity-40" : ""}`)}${attr_style(`top: ${stringify(TOPS.V2)}px; height: ${stringify(ROWS.V2)}px`)}>`);
			if (!dots().some((d) => d.row === "V2")) $$renderer.push(`<!--[0--><span class="sticky left-3 inline-block pt-[4px] text-[0.74rem] text-faint">Colour and effect keyframes appear here (Motion step).</span>`);
			else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--></div> <div${attr_class(`absolute inset-x-0 border-b border-line bg-bg/60 ${hiddenRow("T1") ? "opacity-40" : ""}`)}${attr_style(`top: ${stringify(TOPS.T1)}px; height: ${stringify(ROWS.T1)}px`)}><!--[-->`);
			const each_array_2 = ensure_array_like(lines());
			for (let $$index_2 = 0, $$length = each_array_2.length; $$index_2 < $$length; $$index_2++) {
				let line = each_array_2[$$index_2];
				const active = studio.time >= line.start && studio.time < line.end;
				$$renderer.push(`<div${attr_class(`group absolute top-[3px] flex h-[26px] items-center overflow-hidden rounded-[3px] border text-[0.8rem] transition-colors ${studio.lineSel.includes(line.id) ? "border-accent bg-accent-soft text-fg" : active ? "border-accent-2 bg-sky-soft text-fg" : "border-line-strong bg-raise text-dim hover:border-faint hover:text-fg"}`)}${attr("data-line", line.id)}${attr_style(`left: ${stringify(line.start * pps())}px; width: ${stringify(Math.max(4, (line.end - line.start) * pps() - 1))}px`)}${attr("title", `${stringify(formatTime(line.start, 2))} – ${stringify(formatTime(line.end, 2))}  ${stringify(line.text)}`)}><span${attr_class(`absolute inset-y-0 left-0 z-10 w-[6px] ${lockedRow("T1") ? "" : "cursor-ew-resize hover:bg-accent/60"}`)}></span> <span${attr_class(`min-w-0 flex-1 truncate px-2 ${lockedRow("T1") ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`)}>${escape_html(line.text)}</span> `);
				if (line.presetId) $$renderer.push(`<!--[0--><span class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-accent-2" title="Has its own animation"></span>`);
				else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--> <span${attr_class(`absolute inset-y-0 right-0 z-10 w-[6px] ${lockedRow("T1") ? "" : "cursor-ew-resize hover:bg-accent/60"}`)}></span></div>`);
			}
			$$renderer.push(`<!--]--> `);
			if (!lines().length) $$renderer.push(`<!--[0--><span class="sticky left-3 inline-block pt-[7px] text-[0.8rem] text-faint">Synced lyric lines appear here as blocks.</span>`);
			else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--> <div class="absolute inset-x-0 bottom-0 h-[13px] border-t border-line/60"></div></div> <!--[-->`);
			const each_array_3 = ensure_array_like(["T2", "T3"]);
			for (let $$index_4 = 0, $$length = each_array_3.length; $$index_4 < $$length; $$index_4++) {
				let track = each_array_3[$$index_4];
				$$renderer.push(`<div${attr_class(`absolute inset-x-0 border-b border-line bg-bg/60 ${hiddenRow(track) ? "opacity-40" : ""}`)}${attr("data-track", track)}${attr_style(`top: ${stringify(TOPS[track])}px; height: ${stringify(ROWS[track])}px`)}><!--[-->`);
				const each_array_4 = ensure_array_like(clips().filter((c) => c.track === track));
				for (let $$index_3 = 0, $$length = each_array_4.length; $$index_3 < $$length; $$index_3++) {
					let clip = each_array_4[$$index_3];
					$$renderer.push(`<div${attr_class(`absolute top-[3px] flex h-[22px] items-center overflow-hidden rounded-[3px] border text-[0.76rem] transition-colors ${studio.clipSel.includes(clip.id) ? "border-accent bg-accent-soft text-fg" : "border-line-strong bg-raise text-dim hover:border-faint hover:text-fg"}`)}${attr("data-clip", clip.id)}${attr_style(`left: ${stringify(clip.start * pps())}px; width: ${stringify(Math.max(4, (clip.end - clip.start) * pps() - 1))}px`)}${attr("title", `${stringify(formatTime(clip.start, 2))} – ${stringify(formatTime(clip.end, 2))}  ${stringify(clip.text)}`)}><span${attr_class(`absolute inset-y-0 left-0 z-10 w-[6px] ${lockedRow(track) ? "" : "cursor-ew-resize hover:bg-accent/60"}`)}></span> <span${attr_class(`min-w-0 flex-1 truncate px-2 ${lockedRow(track) ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`)}>${escape_html(clip.text || "Empty")}</span> <span${attr_class(`absolute inset-y-0 right-0 z-10 w-[6px] ${lockedRow(track) ? "" : "cursor-ew-resize hover:bg-accent/60"}`)}></span></div>`);
				}
				$$renderer.push(`<!--]--> `);
				if (!clips().some((c) => c.track === track)) $$renderer.push(`<!--[0--><span class="pointer-events-none sticky left-3 inline-block pt-[6px] text-[0.74rem] text-faint">Double-click to add ${escape_html(NAMES[track].toLowerCase())}.</span>`);
				else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--></div>`);
			}
			$$renderer.push(`<!--]--> <!--[-->`);
			const each_array_5 = ensure_array_like(dots());
			for (let $$index_5 = 0, $$length = each_array_5.length; $$index_5 < $$length; $$index_5++) {
				let dot = each_array_5[$$index_5];
				const chosen = studio.selectedKey?.id === dot.id;
				$$renderer.push(`<span${attr_class(`absolute z-10 h-[9px] w-[9px] -translate-x-1/2 rotate-45 border ${studio.locked(dot.row) ? "cursor-default" : "cursor-ew-resize"} ${chosen ? "border-white bg-accent" : dot.row === "T1" ? "border-accent-2 bg-accent-2/70 hover:bg-accent-2" : "border-accent bg-accent/70 hover:bg-accent"}`)}${attr("data-key", dot.prop)}${attr_style(`left: ${stringify(dot.t * pps())}px; top: ${stringify(dot.row === "T1" ? TOPS.T1 + ROWS.T1 - 11 : TOPS.V2 + 3 + dot.lane * 4)}px`)}${attr("title", dot.title)}></span>`);
			}
			$$renderer.push(`<!--]--> <div class="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-white"${attr_style(`left: ${stringify(studio.time * pps())}px`)}><span class="absolute -top-px -left-[4px] h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-white"></span></div></div>`);
		}
		$$renderer.push(`<!--]--></div></div></div>`);
	});
}
// src/routes/project/[id]/+page.svelte
function _page($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		derived(() => page.params.id ?? "");
		onDestroy(() => void studio.close());
		const p = derived(() => studio.project);
		const TIMELINE_KEY = "lyricflow:timeline-height";
		let timelineHeight = 256;
		try {
			const saved = Number(localStorage.getItem(TIMELINE_KEY));
			if (saved >= 120 && saved <= 900) timelineHeight = saved;
		} catch {}
		const STEPS = [
			{
				id: "media",
				label: "Media",
				icon: "music"
			},
			{
				id: "lyrics",
				label: "Lyrics",
				icon: "text"
			},
			{
				id: "sync",
				label: "Sync",
				icon: "clock"
			},
			{
				id: "style",
				label: "Style",
				icon: "sliders"
			},
			{
				id: "motion",
				label: "Motion",
				icon: "diamond"
			},
			{
				id: "export",
				label: "Export",
				icon: "film"
			}
		];
		const stepIndex = derived(() => STEPS.findIndex((s) => s.id === studio.step));
		const next = derived(() => STEPS[stepIndex() + 1]);
		const SAVE_TEXT = {
			saved: "Saved",
			dirty: "Unsaved changes",
			saving: "Saving…",
			error: "Save failed"
		};
		/** What still has to happen in the current step before moving on makes sense. */
		const hint = derived(() => {
			if (!p()) return "";
			if (studio.step === "media" && !studio.stepDone.media) return "Import a song to continue.";
			if (studio.step === "lyrics" && !studio.stepDone.lyrics) return "Add lyrics to continue.";
			if (studio.step === "sync" && !studio.stepDone.sync) return `${studio.lineCount - studio.syncedCount} line(s) still need timing.`;
			return "";
		});
		head("32i0xi", $$renderer, ($$renderer) => {
			$$renderer.title(($$renderer) => {
				$$renderer.push(`<title>${escape_html(p() ? `${p().name} — LYRICFLOW` : "LYRICFLOW")}</title>`);
			});
		});
		if (studio.loadError) {
			$$renderer.push(`<!--[0--><div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><p class="m-0 max-w-md text-[1rem] text-dim">${escape_html(studio.loadError)}</p> <a href="/" class="btn no-underline">`);
			Icon($$renderer, {
				name: "left",
				size: 13
			});
			$$renderer.push(`<!---->All projects</a></div>`);
		} else if (!p()) $$renderer.push(`<!--[1--><div class="flex h-full items-center justify-center text-faint">Opening project…</div>`);
		else {
			$$renderer.push(`<!--[-1--><div class="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]"><header class="flex h-12 min-w-0 items-center gap-3 border-b max-sm:gap-1.5 border-line bg-panel px-3"><a href="/" class="btn btn-ghost btn-icon btn-sm no-underline" aria-label="All projects" title="All projects">`);
			Icon($$renderer, {
				name: "left",
				size: 15
			});
			$$renderer.push(`<!----></a> <span class="max-lg:hidden">`);
			Wordmark($$renderer, { small: true });
			$$renderer.push(`<!----></span> <span class="h-5 w-px bg-line-strong max-lg:hidden"></span> <input class="w-[13rem] min-w-0 shrink max-sm:w-0 max-sm:flex-1 rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-[0.95rem] font-medium hover:border-line focus:border-accent focus:outline-none"${attr("value", p().name)} aria-label="Project name" maxlength="80"/> <div class="flex shrink-0 overflow-hidden rounded-[3px] border border-line bg-bg" role="tablist" aria-label="Workspace"><!--[-->`);
			const each_array = ensure_array_like([[
				"director",
				"Director",
				"spark"
			], [
				"studio",
				"Studio",
				"layers"
			]]);
			for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
				let [mode, label, icon] = each_array[$$index];
				$$renderer.push(`<button role="tab"${attr("aria-selected", studio.mode === mode)}${attr_class(`flex h-8 items-center gap-1.5 border-r border-line px-3 text-[0.86rem] transition-colors last:border-r-0 ${studio.mode === mode ? "bg-accent-soft font-medium text-fg shadow-[inset_0_-2px_0_var(--accent)]" : "text-dim hover:bg-panel-2 hover:text-fg"}`)}>`);
				Icon($$renderer, {
					name: icon,
					size: 13
				});
				$$renderer.push(`<!----><span class="max-sm:hidden">${escape_html(label)}</span></button>`);
			}
			$$renderer.push(`<!--]--></div> <nav${attr_class(`mx-auto flex shrink-0 items-center max-sm:mx-0 ${studio.mode === "director" ? "invisible" : ""}`)} aria-label="Workflow"${attr("inert", studio.mode === "director", true)}><!--[-->`);
			const each_array_1 = ensure_array_like(STEPS);
			for (let i = 0, $$length = each_array_1.length; i < $$length; i++) {
				let step = each_array_1[i];
				if (i > 0) $$renderer.push(`<!--[0--><span class="h-px w-4 bg-line-strong max-md:w-2 max-sm:w-1"></span>`);
				else $$renderer.push("<!--[-1-->");
				$$renderer.push(`<!--]--> <button${attr_class(`flex h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[0.88rem] max-sm:px-1.5 transition-colors ${studio.step === step.id ? "border-accent bg-accent-soft font-medium text-fg" : "border-transparent text-dim hover:bg-panel-2 hover:text-fg"}`)}${attr("aria-current", studio.step === step.id ? "step" : void 0)}><span${attr_class(`flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full font-mono text-[0.68rem] ${studio.stepDone[step.id] ? "bg-ok/20 text-ok" : studio.step === step.id ? "bg-accent text-white" : "bg-line-strong text-dim"}`)}>`);
				if (studio.stepDone[step.id]) {
					$$renderer.push("<!--[0-->");
					Icon($$renderer, {
						name: "check",
						size: 10
					});
				} else $$renderer.push(`<!--[-1-->${escape_html(i + 1)}`);
				$$renderer.push(`<!--]--></span> <span class="max-md:hidden">${escape_html(step.label)}</span></button>`);
			}
			$$renderer.push(`<!--]--></nav> <span${attr_class(`flex items-center gap-1.5 font-mono text-[0.76rem] ${studio.saveState === "error" ? "text-danger" : "text-faint"}`)} role="status"><span${attr_class(`h-1.5 w-1.5 rounded-full ${studio.saveState === "saved" ? "bg-ok" : studio.saveState === "error" ? "bg-danger" : "bg-warn"}`)}></span> <span class="max-sm:hidden">${escape_html(SAVE_TEXT[studio.saveState])}</span></span></header> <div class="grid min-h-0 grid-cols-[25.5rem_minmax(0,1fr)] max-lg:grid-cols-[21rem_minmax(0,1fr)] max-md:grid-cols-1 max-md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]"><aside class="flex min-h-0 flex-col border-r border-line bg-panel max-md:order-2 max-md:border-t max-md:border-r-0"><div class="min-h-0 flex-1 overflow-y-auto">`);
			if (studio.mode === "director") {
				$$renderer.push("<!--[0-->");
				DirectorPanel($$renderer, {});
			} else if (studio.step === "media") {
				$$renderer.push("<!--[1-->");
				MediaPanel($$renderer, {});
			} else if (studio.step === "lyrics") {
				$$renderer.push("<!--[2-->");
				LyricsPanel($$renderer, {});
			} else if (studio.step === "sync") {
				$$renderer.push("<!--[3-->");
				SyncPanel($$renderer, {});
			} else if (studio.step === "style") {
				$$renderer.push("<!--[4-->");
				StylePanel($$renderer, {});
			} else if (studio.step === "motion") {
				$$renderer.push("<!--[5-->");
				MotionPanel($$renderer, {});
			} else {
				$$renderer.push("<!--[-1-->");
				ExportPanel($$renderer, {});
			}
			$$renderer.push(`<!--]--></div> `);
			if (next() && studio.mode === "studio") {
				$$renderer.push(`<!--[0--><div class="flex shrink-0 items-center justify-between gap-3 border-t border-line px-4 py-2.5"><span class="min-w-0 truncate text-[0.82rem] text-faint">${escape_html(hint())}</span> <button${attr_class(`btn btn-sm shrink-0 ${hint() ? "" : "btn-primary"}`)}>${escape_html(next().label)}`);
				Icon($$renderer, {
					name: "right",
					size: 12
				});
				$$renderer.push(`<!----></button></div>`);
			} else $$renderer.push("<!--[-1-->");
			$$renderer.push(`<!--]--></aside> <main class="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_var(--timeline)] max-md:order-1 max-md:grid-rows-[minmax(0,1fr)_8rem]"${attr_style(`--timeline: ${stringify(timelineHeight)}px`)}>`);
			Preview($$renderer, {});
			$$renderer.push(`<!----> <div class="relative min-h-0 border-t border-line"><div class="absolute inset-x-0 -top-[3px] z-30 h-[6px] cursor-ns-resize hover:bg-accent/50 max-md:hidden" title="Drag to resize the timeline"></div> `);
			Timeline($$renderer, {});
			$$renderer.push(`<!----></div></main></div></div>`);
		}
		$$renderer.push(`<!--]-->`);
	});
}
export { _page as default };

//# sourceMappingURL=_page.svelte.js.map