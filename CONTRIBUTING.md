# Contributing to LYRICFLOW

Thank you for considering a contribution! This document outlines the development workflow, code conventions, and how to propose changes.

---

## Table of Contents

- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Code Conventions](#code-conventions)
- [Testing](#testing)
- [Pull Request Process](#pull-request-process)
- [Architecture Decisions](#architecture-decisions)
- [Common Tasks](#common-tasks)

---

## Getting Started

### Prerequisites

- **Bun** ≥ 1.1 (package manager + test runner)
- **Node.js** ≥ 20 (for some tooling)
- **Chromium** with remote debugging (for smoke tests)

### Setup

```bash
# Clone and install
git clone https://github.com/yourusername/lyricflow.git
cd lyricflow
bun install

# Start dev server
bun run dev
# → http://localhost:5173

# Verify everything works
bun run check   # Type-check + lint
bun test        # Unit tests
```

---

## Development Workflow

### Branch Strategy

- `main` — Protected, deployable at all times
- Feature branches: `feat/short-description`
- Fix branches: `fix/short-description`
- Docs branches: `docs/short-description`

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[optional scope]: <description>

[optional body]

[optional footer]
```

**Types**: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `chore`, `build`, `ci`

**Examples**:
```
feat(presets): add "strobe" animation preset
fix(timeline): prevent overlap when snapping to beats
docs(readme): document keyboard shortcuts
refactor(compositor): extract frame effect helpers
test(keyframes): add custom curve clamping tests
```

### Before Pushing

```bash
bun run check   # Must pass (type-check + svelte-check)
bun test        # Must pass
```

---

## Code Conventions

### TypeScript

- **Strict mode** — No `any` without `// @ts-expect-error` comment + justification
- **Explicit types** for exported functions and component props
- **Interfaces** for object shapes, `type` for unions/aliases
- **No enums** — Use `const` objects or union types
- **Runes mode** — All components use Svelte 5 runes (`$state`, `$derived`, `$effect`)

```ts
// ✅ Good
interface AudioAnalysis {
  duration: number;
  beats: Float32Array;
}

// ❌ Avoid
type AudioAnalysis = { duration: number; beats: Float32Array }; // for exported shapes
```

### Svelte 5 (Runes)

- **Stores** are `.svelte.ts` files exporting a single singleton
- **Components** use `$state`, `$derived`, `$effect` — no `writable`/`readable` stores
- **Reactivity**: Prefer `$derived` over `$effect` for computed values
- **Events**: Use `onclick={() => action()}` not `on:click={action}`

```svelte
<!-- ✅ Good -->
<script lang="ts">
  let count = $state(0);
  const doubled = $derived(count * 2);
  function increment() { count++; }
</script>
<button onclick={increment}>{doubled}</button>

<!-- ❌ Old Svelte 4 style -->
<script>
  import { writable } from 'svelte/store';
  const count = writable(0);
</script>
<button on:click={() => $count++}>{$count * 2}</button>
```

### Tailwind 4 + CSS Variables

- **Theme tokens** defined in `src/app.css` as CSS variables
- **Use tokens**, not raw colours: `bg-accent`, `text-fg`, `border-line`, `bg-panel`
- **Component classes** (`btn`, `field`, `label`, `chip`, `eyebrow`) defined in `app.css`
- **Dark-only** — No light mode, no `dark:` prefix needed

```css
/* src/app.css - tokens */
:root {
  --accent: #4d7cff;
  --accent-2: #00d4ff;
  --fg: #f5f5f5;
  --dim: #a0a0a0;
  --faint: #666;
  --panel: #121212;
  --panel-2: #1a1a1a;
  --bg: #0a0a0a;
  --line: #2a2a2a;
  --line-strong: #333;
  --ok: #22c55e;
  --warn: #f59e0b;
  --danger: #ef4444;
  --accent-soft: #4d7cff22;
}
```

```svelte
<!-- ✅ Use tokens -->
<button class="btn btn-primary">Save</button>
<div class="bg-panel border border-line p-3">Content</div>

<!-- ❌ Raw colours -->
<button class="bg-blue-500 text-white">Save</button>
```

### File Organisation

| Pattern | Location |
|---------|----------|
| Core types | `src/lib/types.ts` |
| Pure logic (testable) | `src/lib/<domain>/` (e.g., `audio/`, `animation/`, `lyrics/`) |
| Side effects (workers, DOM) | `src/lib/<domain>/*.worker.ts`, `src/lib/engine/compositor.ts` |
| Svelte components | `src/lib/components/` |
| Stores (runes) | `src/lib/stores/*.svelte.ts` |
| Pages | `src/routes/` |
| Styles | `src/app.css` (global), component `<style>` (scoped, rare) |

### Import Aliases

```ts
// vite.config.ts + tsconfig.json
// #lib/* → src/lib/*

// ✅ Correct
import { studio } from '#lib/stores/studio.svelte';
import { findPreset } from '#lib/engine/presets';

// ❌ Wrong
import { studio } from '$lib/stores/studio.svelte'; // $lib not configured
import { findPreset } from '../../engine/presets';   // relative from routes
```

---

## Testing

### Unit Tests (`bun test`)

- Location: `tests/*.test.ts`
- Framework: `bun:test` (Jest-compatible API)
- **Test pure functions only** — no DOM, no Svelte components
- **Domains covered**:
  - `audio.test.ts` — Analysis core (peaks, beats, BPM)
  - `lyrics.test.ts` — Parsing, sync, repeat detection
  - `keyframes.test.ts` — Interpolation, easing, curve clamping
  - `custom.test.ts` — Custom preset cleaning, resolution
  - `creative.test.ts` — Director schema validation, catalogue completeness
  - `director.test.ts` — Local planner output shape

```bash
# Run all
bun test

# Filter by name
bun test -t "director"

# Watch mode
bun test --watch
```

### Smoke Test (`bun run smoke`)

End-to-end browser test via Puppeteer. Exercises the full workflow.

**Requirements**:
- Dev server running on `http://localhost:5173`
- Chromium with `--remote-debugging-port=9333`
- ~7 GB RAM

```bash
# Terminal 1: Dev server
bun run dev

# Terminal 2: Chromium (separate profile)
flatpak run org.chromium.Chromium \
  --headless=new \
  --remote-debugging-port=9333 \
  --user-data-dir=~/.var/app/org.chromium.Chromium/smoke-profile \
  about:blank

# Terminal 3: Run smoke test
bun run smoke

# Light mode (skips rendering, FFmpeg, video background)
SMOKE_LIGHT=1 bun run smoke
```

**Cleanup**: Stop by PID (`pgrep -af chromium`), not `pkill -f`.

---

## Pull Request Process

### 1. Prepare

```bash
# Create branch
git checkout -b feat/your-feature

# Make changes, commit conventionally
git add -A
git commit -m "feat(scope): description"
```

### 2. Validate

```bash
bun run check
bun test
```

### 3. Update Documentation

- **README.md** — If user-facing feature changes
- **docs/SPEC-AUDIT.md** — If closing a spec gap (move from "Not built yet" to "Built")
- **CHANGELOG.md** — Add entry under `## Unreleased`

### 4. Submit

- Push branch
- Open PR against `main`
- Fill PR template (description, testing done, screenshots if UI)
- Ensure CI passes (if configured)

### 5. Review

- At least one approval required
- Address feedback with new commits (no force-push after review starts)
- Squash on merge (maintainer will handle)

---

## Architecture Decisions

### Why These Choices?

| Decision | Rationale |
|----------|-----------|
| **No backend** | Privacy-first; works offline; zero hosting cost |
| **IndexedDB** | Large media blobs; persists across sessions; no quota issues like localStorage |
| **Svelte 5 runes** | Fine-grained reactivity; less boilerplate; better DX |
| **Canvas 2D + GSAP** | Performant text animation; GSAP handles complex timelines |
| **WebCodecs + mediabunny** | Frame-accurate, hardware-accelerated encoding in browser |
| **FFmpeg WASM fallback** | MP4/H.264 support on browsers without native encoder (Firefox, Safari) |
| **Whisper in browser** | Transcription without uploading audio; Transformers.js + WebGPU/CPU |
| **Data-driven presets** | Easy to add/modify; no code changes for new looks |
| **Single compositor** | Preview = Export guarantee; pure `draw(t)` enables seeking, keyframes |
| **Keyframes at draw time** | Only style values read during draw can be animated (no layout thrash) |

### Adding a New Feature: Checklist

- [ ] Types in `types.ts` (if new domain objects)
- [ ] Pure logic in `lib/<domain>/` (testable)
- [ ] Worker for heavy computation (if >16ms)
- [ ] Store methods in `studio.svelte.ts` (for undo/redo, autosave)
- [ ] UI in `components/` + panel in project page
- [ ] Tests for pure logic
- [ ] Update `SPEC-AUDIT.md` if spec-related
- [ ] Update `README.md` if user-facing

---

## Common Tasks

### Add an Animation Preset

1. **Edit** `src/lib/engine/presets.ts`
2. **Add** to `PRESETS` array (follow existing pattern)
3. **Add** `PRESET_INTENSITY` entry in `src/lib/director/catalogue.ts`
4. **Run** `bun run check && bun test`
5. **Test** manually in Style panel

### Add a Keyframable Property

1. **Add** to `KeyProp` union in `types.ts`
2. **Add** default to `DEFAULT_STYLE` in `presets.ts`
3. **Add** to `BASE` reset object in `presets.ts`
4. **Read** via `this.live.propName` in `compositor.ts`
5. **Add** to property picker in `MotionPanel.svelte`
6. **Test** keyframe interpolation

### Add a Frame Effect

1. **Add** style property to `StyleSettings` in `types.ts`
2. **Add** default to `DEFAULT_STYLE` + `BASE` in `presets.ts`
3. **Implement** `drawEffect(ctx, canvas, style, t, rng)` in `compositor.ts`
4. **Call** from `compositor.ts` frame pipeline (after main draw, before UI overlays)
5. **Add** UI control in `StylePanel.svelte` (Effects section)
6. **Seed RNG** from `t` or beat index for determinism

### Add a Director Mood

1. **Add** to `DirectorMood` type in `types.ts`
2. **Add** preset mappings in `catalogue.ts` (per section label)
3. **Add** colour grade logic in `local.ts` → `applyMoodColours()`
4. **Test** via Director panel

### Modify Audio Analysis

1. **Edit** `audio/analysis-core.ts` (pure, tested)
2. **Update** `AudioAnalysis` type in `types.ts` if new fields
3. **Worker** (`analysis.worker.ts`) auto-picks up changes
4. **Run** `bun test -t "audio"`

### Add a Transcription Provider

1. **Implement** `TranscriptionProvider` interface in `lyrics/transcribe.ts`
2. **Register** in `providers.ts` (like Whisper in `local.ts`)
3. **Add** UI in `LyricsPanel.svelte` (model picker)
4. **Must** run locally — no audio upload

---

## Questions?

- Open a **Discussion** for design questions
- Open an **Issue** for bugs or feature requests
- Check `CLAUDE.md` for AI assistant guidance

---

## Code of Conduct

Be respectful, inclusive, and constructive. This project follows the [Contributor Covenant](https://www.contributor-covenant.org/version/2/1/code_of_conduct/).

---

*Thank you for contributing to LYRICFLOW!*