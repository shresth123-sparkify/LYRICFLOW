import { a as ensure_array_like, h as escape_html, o as head, p as attr, t as attr_class } from "../../chunks/server.js";
import "../../chunks/index-server.js";
import { ft as Icon, mt as toasts, q as settings } from "../../chunks/transcribe.js";
import "../../chunks/studio.svelte.js";
// src/lib/assets/favicon.svg
var favicon_default = "data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3e%3cdefs%3e%3clinearGradient%20id='g'%20x1='0'%20y1='0'%20x2='1'%20y2='1'%3e%3cstop%20offset='0'%20stop-color='%232f7bff'/%3e%3cstop%20offset='1'%20stop-color='%2338bdf8'/%3e%3c/linearGradient%3e%3c/defs%3e%3crect%20width='32'%20height='32'%20rx='6'%20fill='%23060910'/%3e%3cpath%20d='M8%2010h10M8%2016h16M8%2022h7'%20stroke='url(%23g)'%20stroke-width='3'%20stroke-linecap='round'/%3e%3c/svg%3e";
// src/lib/components/Toasts.svelte
function Toasts($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		$$renderer.push(`<div class="pointer-events-none fixed right-3 bottom-3 z-[100] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2" role="status" aria-live="polite"><!--[-->`);
		const each_array = ensure_array_like(toasts.items);
		for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
			let t = each_array[$$index];
			$$renderer.push(`<div${attr_class(`pointer-events-auto flex items-start gap-2.5 border border-line-strong bg-raise px-3 py-2.5 shadow-xl rounded-[3px] ${t.kind === "error" ? "border-l-2 border-l-danger" : t.kind === "success" ? "border-l-2 border-l-ok" : "border-l-2 border-l-accent"}`)}><p class="m-0 flex-1 text-[0.95rem] leading-snug">${escape_html(t.message)}</p> <button class="text-faint hover:text-fg" aria-label="Dismiss notification">`);
			Icon($$renderer, {
				name: "close",
				size: 13
			});
			$$renderer.push(`<!----></button></div>`);
		}
		$$renderer.push(`<!--]--></div>`);
	});
}
// src/routes/+layout.svelte
function _layout($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { children } = $$props;
		head("12qhfyh", $$renderer, ($$renderer) => {
			$$renderer.title(($$renderer) => {
				$$renderer.push(`<title>LYRICFLOW — Lyric Video Engine</title>`);
			});
			$$renderer.push(`<link rel="icon"${attr("href", favicon_default)}/>`);
		});
		$$renderer.push(`<div class="h-dvh w-screen overflow-hidden bg-bg">`);
		if (settings.loaded) {
			$$renderer.push("<!--[0-->");
			children($$renderer);
			$$renderer.push(`<!---->`);
		} else $$renderer.push("<!--[-1-->");
		$$renderer.push(`<!--]--></div> `);
		Toasts($$renderer, {});
		$$renderer.push(`<!---->`);
	});
}
export { _layout as default };

//# sourceMappingURL=_layout.svelte.js.map