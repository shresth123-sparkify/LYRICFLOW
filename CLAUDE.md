# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

LYRICFLOW is a browser-only lyric video studio: SvelteKit 3 + Svelte 5 (runes) + TypeScript + Tailwind 4, built as a static SPA. A song, an optional background image or video, and lyrics become an animated, music-synchronised video. There is no backend: projects and media live in IndexedDB, and rendering and encoding happen in the browser.

The product spec is long and only partly built. `docs/SPEC-AUDIT.md` lists what exists and what is missing; update it when a gap is closed.

## Commands

Bun is the package manager and test runner (its cache is kept in `./.cache` via `bunfig.toml`).

```sh
bun install
bun run dev            # dev server, http://localhost:5173
bun run build          # static site into ./build
bun run preview        # serve the production build
bun run check          # svelte-kit sync + svelte-check (the only type/lint check)
bun test               # unit tests in tests/ (bun:test)
bun test -t "director" # tests whose name matches
bun run smoke [outDir] # end-to-end run in a real browser, see below
```

`bun run smoke` drives the whole workflow (import, sync, presets, Director and storyboard, tracks, keyframes, clips, export, FFmpeg conversion, effects, fonts, home page) with puppeteer-core. It needs the dev server running and a Chromium started with `--headless=new --remote-debugging-port=9333` (override with `APP_URL` / `BROWSER_URL`); on this machine that is `flatpak run org.chromium.Chromium --headless=new --remote-debugging-port=9333 about:blank`. Give that Chromium its own `--user-data-dir` (under `~/.var/app/org.chromium.Chromium/`) so test projects never land in the user's profile, and delete the directory afterwards. `SMOKE_LIGHT=1` skips rendering, FFmpeg and the video background. Stop them by PID (`pgrep -af`), not with `pkill -f` on a pattern that also appears in your own command line. Check `free -m` first and stop the server and browser when done: this machine has 7 GB of RAM. It prints a `== problems` list at the end and writes screenshots to `outDir`. A `favicon.ico` 404 in that list is expected.

## Architecture

### Configuration quirks

- There is no `svelte.config.js`: the SvelteKit options (static adapter with `index.html` fallback, forced runes mode for all non-`node_modules` files) are passed inline to `sveltekit()` in `vite.config.ts`.
- Import alias is `#lib/...` → `src/lib` (not `$lib`): a Vite `resolve.alias` in `vite.config.ts`, mirrored by `paths` in `tsconfig.json` for the type checker. Routes and components use `#lib`; files inside `src/lib` use relative imports.
- `src/routes/+layout.ts` sets `ssr = false`. Code can assume a browser, but nothing is prerendered either.
- Stores that use runes must be named `*.svelte.ts`.

### One composition model, one renderer

A `Project` (`src/lib/types.ts`) holds the lyric lines, one `StyleSettings` object, output settings and asset references. `studio.composition()` turns it into a `Composition`, and `engine/compositor.ts` draws any time `t` of it onto a 2D canvas. The live preview and the exporter use the same `Compositor`, so they produce the same picture; keep it a pure function of `t` (GSAP timelines are built paused and scrubbed, random effects use a seeded PRNG).

- `engine/presets.ts`: animation presets are data (`AnimationPreset`), not code. `engine/scene.ts` turns a preset plus one timed line into a GSAP timeline over plain state objects. A new look is normally a new entry in `PRESETS`.
- A line may carry its own `presetId`; the compositor falls back to the project preset. The `scroll` layout animates the whole song as one list, so it cannot be a per-line preset.
- `animation/keyframes.ts` (pure, tested): `Project.keyframes` animate style values over song time. The compositor evaluates them every frame into its `live` style. Only values read at draw time can be keyframed (`KeyProp`); anything that changes text layout cannot, which is why lyric position, scale, rotation, opacity and blur are group offsets (`textX`, `textScale`, …) applied after layout. Draw code must read `this.live`, not `comp.style`; scene building uses `comp.style`. A key's ease towards the next key is a named ease or `'custom'` with a `curve` (cubic bezier, x within 0..1, y within `CURVE_Y`); `cleanCurve` is the only way a stored curve becomes trusted, and `valueAt` clamps overshoot to the property's range.
- `animation/custom.ts`: custom animations from the motion builder are plain `AnimationPreset` data with a `custom-` id, stored in `Project.customPresets` and passed to the compositor as `Composition.presets`. Look presets up with `resolvePreset` / `studio.presetById`, not `findPreset`, wherever a custom one may appear. `cleanPreset` is the only way stored preset data becomes trusted.
- Frame effects (`drawChroma`, `drawVhs`, `drawScanlines`, `drawCrt`, `drawParticles`) work on the finished frame and take all randomness from `rng(seed derived from t or the beat index)`; the smoke test checks a frame is identical after seeking away and back. Presets that own a look (`vhs`, `ember`) set those style amounts, and `BASE` in `presets.ts` resets them so switching preset clears the look: add any new look-specific style value to `BASE` too.
- `videoTime(t, style, length)` in `presets.ts` maps song time to video-background time (start point, end point, speed, loop; `videoSpan` gives the played part, also used by `vision/scenes.ts`); the preview and the exporter must both use it.
- In `scene.ts`, a line whose successor starts within 0.35 s exits early and fast (`tight`), so consecutive lines never sit on top of each other.
- Imported fonts (`engine/fonts.ts`): the file is an asset of kind `font`, registered with `document.fonts` under an `LF `-prefixed family listed in `Project.fonts`; `studio.restoreFonts` re-registers them on open, before the first layout.
- Audio-reactive routing: the compositor's `levels(t)` measures bass, highs and loudness from the samples around `t` (three averaged FFT windows, so still a pure function of `t`) and applies the `bassScale` / `volumeGlow` / `energyZoom` / `highsBokeh` style amounts.
- `Project.clips` are free text on timeline tracks T2/T3. Each resolves to a timed line plus a complete style and goes through the same `buildScene`. A clip has its own transform (`motion`) and transform keyframes (`keyframes`, song time, shifted by `moveClip`); the compositor applies them with the same `beginGroup` as the lyrics. In the store, the keyframe methods act on the selected clip for transform properties (`keyOwner`) and on the project otherwise, and the Motion panel reads `studio.motionStyle`. `Project.tracks` holds hidden/locked flags per track; hidden tracks are skipped by the compositor, so they are also absent from the export.
- `export/exporter.ts` renders frame by frame (not real time) through WebCodecs via mediabunny; `media/ffmpeg.ts` converts WebM to MP4 with FFmpeg WASM when the browser has no H.264/AAC encoder. Capabilities are probed, never assumed.

### Audio and lyrics

- `audio/analysis-core.ts` (pure, tested) computes peaks, a loudness envelope, beats and BPM; `analysis.worker.ts` runs it off the main thread. `audio/decode.ts` has decoding and the playback `Transport`.
- `lyrics/parse.ts` reads plain text, LRC and SRT. `lyrics/sync.ts` resolves stored `LyricLine`s into fully timed `TimedLine`s (`resolveLines`) and estimates timing. `lyrics/transcribe.ts` is the provider interface; the only provider is Whisper running in the browser (`lyrics/local.ts`, `whisper.worker.ts`, models in `local-models.ts`). Transcription is local only by the user's decision: do not add a provider that uploads the song. `pickRunnable` in `local-models.ts` decides what really runs: the chosen model when the browser can run it, otherwise the lightest one (Whisper Base on the CPU). Never make the fallback a heavier model, and never run a real model to test a change: Whisper Small on the CPU ran this 7 GB development machine out of memory. The dev and preview servers send cross-origin isolation headers (`vite.config.ts`) so the CPU build can use threads (capped at four); a static host has to send the same two headers for that. Transcripts are always presented as something to correct.

### Director Mode

`src/lib/director/` proposes a whole look from the song, the lyric timing, the background and a mood.

- `local.ts`: the deterministic rule-based planner. It finds sections from loudness changes, labels them approximately, picks presets from `catalogue.ts`, gives chorus lines a livelier preset (the repeated lyric passages found by `lyrics/repeats.ts` when there are at least two, otherwise the loud sections), and places text using `vision/frame.ts`.
- Every preset id used in `catalogue.ts` needs a `PRESET_INTENSITY` entry, and every style key a preset or mood sets must be whitelisted in `schema.ts` (`tests/creative.test.ts` checks both). It is **not AI** and its plans say `source: 'local-heuristic'`; keep UI wording honest about that.
- `schema.ts`: `validatePlan` is the only way a plan becomes trusted. Any future AI provider must return data that passes it; a provider never touches rendering code.
- `vision/scenes.ts` finds hard cuts in a video background by comparing brightness grids of sampled frames (`studio.scanVideo`, on its own `<video>` element); `cutsOnTimeline` maps them to song time and must stay the inverse of `videoTime`.
- `vision/frame.ts` is pixel statistics (brightness, edge detail, dominant colour), not subject recognition. Do not describe it as more.
- `studio.direct()` writes the plan into ordinary project fields (style, per-line presets) and stores it as `project.director`, so everything the Director sets is editable in Studio.

### State and persistence

- `stores/settings.svelte.ts` also holds what is shared by every project: starred preset ids (`favourites`) and the custom-animation `library`, which is cleaned with `cleanPresets` on load like a project's own presets.
- `src/lib/db.ts`: promise wrapper over IndexedDB with `projects`, `assets` (media blobs, indexed by project) and a `kv` store for settings.
- `src/lib/stores/studio.svelte.ts`: the `studio` singleton owns the open project and nearly all editor behaviour: media import, transport, editing with undo/redo, tap sync, debounced autosave (`touch()` → `save()`), style changes, clips, keyframes and Director runs. Undo snapshots cover style, lines, clips and keyframes; bracket drags with `beginEdit`/`endEdit`, call `checkpoint()` before one-shot changes, and note that `setStyle` records its own undo step (use the private `applyStyle` after a checkpoint). Components go through its methods instead of writing to the project or the DB.
- `src/lib/project.ts`: `createProject`, `normaliseProject`, and the project file format (`serialiseProject` / `parseProjectFile`: editable data only, no media, always re-normalised on import). Loaded projects pass through `normaliseProject`; when adding a field to `Project`, `LyricLine`, `TextClip` or `StyleSettings`, default it there (and in `DEFAULT_STYLE` in `engine/presets.ts`) instead of bumping the DB version.

### UI

The project page (`src/routes/project/[id]/+page.svelte`) has two workspaces over the same store: **Director** (`DirectorPanel`) and **Studio** (the Media → Lyrics → Sync → Style → Motion → Export panels; Motion is the keyframe editor). Preview and timeline are shared. `Timeline.svelte` is the multi-track editor (A1, V1, V2, T1, T2, T3): selection goes through `studio.select()` (Shift adds; `lineSel`/`clipSel` hold the full selection), and a locked track refuses timeline edits. Global keyboard shortcuts live in that page.

Tailwind 4 via the Vite plugin, with theme tokens as CSS variables in `src/app.css` (an all-blue scheme: `--accent` electric blue, `--accent-2` sky; use the tokens, and keep the few canvas colours in `Timeline.svelte` in step with them). Shared component classes (`btn`, `field`, `label`, `eyebrow`, `chip`, …) are defined there. The look is a dense, dark creative workstation: small radii, thin borders, no decorative cards.

### Copyright

The app processes songs and lyrics the user supplies. It ships no lyric database and never generates substitute lyrics.
