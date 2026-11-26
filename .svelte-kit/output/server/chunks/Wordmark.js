import { p as attr, t as attr_class } from "./server.js";
// src/lib/components/Wordmark.svelte
function Wordmark($$renderer, $$props) {
	let { small = false } = $$props;
	$$renderer.push(`<span${attr_class(`inline-flex items-center gap-2 font-bold tracking-[0.26em] ${small ? "text-[0.9rem]" : "text-[1.05rem]"}`)}><svg${attr("width", small ? 16 : 20)}${attr("height", small ? 16 : 20)} viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="wm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7bff"></stop><stop offset="1" stop-color="#38bdf8"></stop></linearGradient></defs><path d="M5 9h13M5 16h22M5 23h9" stroke="url(#wm)" stroke-width="3.4" stroke-linecap="round" fill="none"></path></svg> <span>LYRIC<span class="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">FLOW</span></span></span>`);
}
export { Wordmark as t };

//# sourceMappingURL=Wordmark.js.map