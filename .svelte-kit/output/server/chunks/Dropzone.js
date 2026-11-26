import { p as attr, t as attr_class } from "./server.js";
// src/lib/components/Dropzone.svelte
function Dropzone($$renderer, $$props) {
	$$renderer.component(($$renderer) => {
		let { accept, label, onfile, disabled = false, compact = false, children } = $$props;
		$$renderer.push(`<button type="button"${attr("disabled", disabled, true)}${attr("aria-label", label)}${attr_class(`group relative flex w-full flex-col items-center justify-center gap-1.5 rounded-[4px] border border-dashed text-center transition-colors disabled:opacity-60 ${compact ? "px-3 py-3" : "px-4 py-7"} border-line-strong bg-bg hover:border-faint hover:bg-panel-2`)}>`);
		children($$renderer);
		$$renderer.push(`<!----></button> <input type="file"${attr("accept", accept)} class="hidden" tabindex="-1"/>`);
	});
}
export { Dropzone as t };

//# sourceMappingURL=Dropzone.js.map