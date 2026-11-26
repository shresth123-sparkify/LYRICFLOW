import { a as ensure_array_like, h as escape_html, i as derived, o as head, p as attr, t as attr_class } from "../../../chunks/server.js";
import "../../../chunks/index-server.js";
import { J as LOCAL_MODELS, X as sizeLabel, Y as probeGpuOnce, ft as Icon, q as settings, t as resolveTranscriber } from "../../../chunks/transcribe.js";
import { t as Toggle } from "../../../chunks/Toggle.js";
import { t as Wordmark } from "../../../chunks/Wordmark.js";
// src/routes/settings/+page.svelte
function _page($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		const t = derived(() => settings.value.transcription);
		/** Bumped when the WebGPU probe has answered, so the status below is recomputed. */
		let probed = 0;
		probeGpuOnce().then(() => probed++);
		const availability = derived(() => resolveTranscriber(t()).availability());
		let testing = false;
		const planText = (f) => {
			return "…";
		};
		head("1i19ct2", $$renderer, ($$renderer) => {
			$$renderer.title(($$renderer) => {
				$$renderer.push(`<title>Settings — LYRICFLOW</title>`);
			});
		});
		$$renderer.push(`<div class="page"><header class="flex h-12 items-center gap-3 border-b border-line px-5"><a href="/" class="btn btn-ghost btn-icon btn-sm no-underline" aria-label="Back to projects">`);
		Icon($$renderer, {
			name: "left",
			size: 15
		});
		$$renderer.push(`<!----></a> `);
		Wordmark($$renderer, { small: true });
		$$renderer.push(`<!----></header> <div class="page-inner !max-w-[46rem]"><h1 class="page-title">Settings</h1> <section class="surface mt-6 p-5"><div class="flex items-center justify-between gap-3"><h2 class="text-[1.05rem]">Automatic transcription</h2> <span${attr_class(`flex items-center gap-1.5 font-mono text-[0.76rem] ${availability().available ? "text-ok" : "text-faint"}`)}><span${attr_class(`h-1.5 w-1.5 rounded-full ${availability().available ? "bg-ok" : "bg-faint"}`)}></span>${escape_html(availability().available ? "Ready" : "Not available")}</span></div> <p class="mt-2 text-[0.92rem] text-dim">Recognising sung words needs a speech-to-text model; browsers do not ship one. LYRICFLOW runs a speech model (Whisper, or NVIDIA Parakeet for English) inside this browser, so the song is never uploaded. The result is a draft to correct,
				and pasting lyrics or importing an LRC/SRT file works without any model.</p> <div class="mt-4 grid gap-1.5" role="radiogroup" aria-label="Speech model"><!--[-->`);
		const each_array = ensure_array_like(LOCAL_MODELS);
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let m = each_array[$$index];
			$$renderer.push(`<label${attr_class(`flex cursor-pointer items-baseline gap-2.5 rounded-[3px] border px-3 py-2 ${t().localModel === m.id ? "border-accent" : "border-line"}`)}><input type="radio" name="stt-local-model" class="translate-y-[1px] accent-(--color-accent)"${attr("value", m.id)}${attr("checked", t().localModel === m.id, true)}/> <span class="min-w-0 flex-1"><span class="text-[0.92rem] font-medium">${escape_html(m.label)}</span> <span class="block text-[0.84rem] text-dim">${escape_html(m.summary)}</span></span> <span class="shrink-0 font-mono text-[0.76rem] text-faint">${escape_html(sizeLabel(m.webgpu.megabytes))} GPU${escape_html(m.wasm ? ` · ${sizeLabel(m.wasm.megabytes)} CPU` : "")}</span></label>`);
		}
		$$renderer.push(`<!--]--></div> <div class="mt-3 sm:w-1/2"><label class="label" for="stt-lang">Language hint <span class="text-faint">(optional, e.g. en, hi, es)</span></label> <input id="stt-lang" class="field font-mono text-[0.9rem]"${attr("value", t().language)} placeholder="auto" maxlength="5" spellcheck="false" autocomplete="off"/></div> <div class="mt-4 flex flex-wrap items-center gap-3"><button class="btn"${attr("disabled", !availability().available || testing, true)}>`);
		Icon($$renderer, {
			name: "cpu",
			size: 13
		});
		$$renderer.push(`<!---->${escape_html("Check this browser")}</button> `);
		if (!availability().available) $$renderer.push(`<!--[1--><span class="text-[0.88rem] text-faint">${escape_html(availability().detail)}</span>`);
		else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--></div> <p class="mt-3 text-[0.82rem] text-faint">The song never leaves this computer. The model itself is downloaded from huggingface.co the first time it is used and then kept by the browser; with no language hint, Whisper detects the language itself. The three
				Whisper models are multilingual; Parakeet is English only and ignores the hint. All of them were trained on speech, so over loud music they mishear and can invent words during instrumental passages.</p></section> <section class="surface mt-4 p-5"><h2 class="text-[1.05rem]">Rendering engines</h2> <p class="mt-2 text-[0.92rem] text-dim">What this browser can do. Frames are encoded with the browser's own WebCodecs encoders; FFmpeg (WebAssembly) fills the gaps.</p> <dl class="m-0 mt-3 grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2 text-[0.9rem]"><dt class="text-faint">WebCodecs</dt> <dd class="m-0">${escape_html("…")}</dd> <dt class="text-faint">MP4 export</dt> <dd class="m-0 font-mono text-[0.85rem]">${escape_html(planText("mp4"))}</dd> <dt class="text-faint">WebM export</dt> <dd class="m-0 font-mono text-[0.85rem]">${escape_html(planText("webm"))}</dd> <dt class="text-faint">FFmpeg (WASM)</dt> <dd class="m-0">`);
		$$renderer.push(`<!--[-1-->Loaded on demand for unsupported audio formats and WebM → MP4 conversion. <button class="ml-1 text-accent underline">Load now to check</button>`);
		$$renderer.push(`<!--]--></dd></dl></section> <section class="surface mt-4 p-5"><h2 class="text-[1.05rem]">Projects and storage</h2> <div class="mt-2">`);
		Toggle($$renderer, {
			label: "Save automatically",
			hint: "Changes are written to this browser's storage a moment after you make them.",
			checked: settings.value.autosave,
			onchange: (v) => {
				settings.value.autosave = v;
				settings.save();
			}
		});
		$$renderer.push(`<!----></div> <p class="mt-3 text-[0.9rem] text-dim">Projects, songs and backgrounds are kept in this browser's IndexedDB. Nothing is uploaded. `);
		$$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--></p></section></div></div>`);
	});
}
export { _page as default };

//# sourceMappingURL=_page.svelte.js.map