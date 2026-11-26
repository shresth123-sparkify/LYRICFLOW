import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const ISOLATION = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };

const isolate = (_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void): void => {
	for (const [name, value] of Object.entries(ISOLATION)) res.setHeader(name, value);
	next();
};

export default defineConfig({
	// `#lib/...` imports src/lib; tsconfig.json declares the same mapping for the type checker
	resolve: { alias: { '#lib': fileURLToPath(new URL('./src/lib', import.meta.url)) } },
	plugins: [
		{
			name: 'lyricflow-cross-origin-isolation',
			// SvelteKit writes the page responses itself, and those skip `server.headers`
			configureServer: (server) => void server.middlewares.use(isolate),
			configurePreviewServer: (server) => void server.middlewares.use(isolate)
		},
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// LYRICFLOW is a browser-only app: build a static SPA with a fallback page.
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	worker: { format: 'es' },
	// parakeet.js is served as source, so the worker's import of its `backend.js` and the package's own
	// are one module (one ONNX runtime to configure); see lyrics/parakeet.worker.ts
	optimizeDeps: { exclude: ['parakeet.js'] },
	// Cross-origin isolation gives the page SharedArrayBuffer, so the in-browser speech model can use
	// every CPU core. `credentialless` still allows the model download from the Hugging Face hub.
	server: { headers: ISOLATION },
	preview: { headers: ISOLATION }
});
