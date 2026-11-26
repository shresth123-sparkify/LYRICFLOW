# LYRICFLOW

<div align="center">

A **browser-only** lyric video studio. Import a song, an optional background image or video, and lyrics; get an animated, music-synchronised video you can edit and export.

**SvelteKit 3 · Svelte 5 (runes) · TypeScript · Tailwind 4 · GSAP · Canvas 2D · WebCodecs**

No backend · Everything stays on your device · Runs offline after first load

</div>

---

# This is AI SLOP 100% 
If you don't like AI, DON'T even look at this it is AI. I don't like AI also but as know LLMs with harnesses are just too addictive. 

## Table of Contents

- [Quick Start](#quick-start)
- [Features](#features)
- [Architecture](#architecture)
- [Commands](#commands)
- [Project Structure](#project-structure)
- [Workflow](#workflow)
- [Animation Presets](#animation-presets)
- [Director Mode](#director-mode)
- [Export](#export)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Privacy & Data](#privacy--data)
- [Contributing](#contributing)
- [License](#license)

---

## Quick Start

```bash
# Install dependencies
bun install

# Start development server
bun run dev
# → http://localhost:5173

# Type-check and lint
bun run check

# Run unit tests
bun test

# Build static site for deployment
bun run build
# → ./build

# Preview production build
bun run preview

# End-to-end smoke test (requires dev server + headless Chromium on port 9333)
bun run smoke
```

---

## Features

### Media Import
- **Audio**: MP3, WAV, FLAC, M4A, OGG — stored in IndexedDB
- **Background**: Image (JPG, PNG, WebP) or Video (MP4, WebM) — optional
- Drag-and-drop or click to choose files

### Lyrics
- **Paste** plain text — one line per lyric line
- **Import** LRC or SRT files (with word-level timing when available)
- **Transcribe** with Whisper running entirely in the browser (song never uploaded)
  - Models: Parakeet, Whisper Turbo, Small, Base
  - Automatic fallback to lightest model when WebGPU unavailable
  - Results presented for correction

### Synchronisation
- **Tap sync**: Press Space/Enter on each word/line as the song plays
- **Estimated timing**: Auto-distribute untimed lines using beat grid
- **Timeline drag & trim**: Fine-tune line boundaries visually
- **Snap to beats**: Align line starts/ends to detected beats
- Full undo/redo

### Animation Presets (16 built-in)
| Preset | Layout | Best For |
|--------|--------|----------|
| Clean Fade | Block/word | General purpose |
| Karaoke Fill | Block/word | Karaoke-style videos |
| Scroll | Scroll/word | Long songs, dense lyrics |
| Word Pop | Block/word (sync) | Pop/EDM |
| Kinetic | Single/word (sync) | Vertical reels, high energy |
| Mask Rise | Block/word | Stylish intros |
| Typewriter | Block/char (sync) | Retro/lo-fi |
| Dream Blur | Block/char | Atmospheric, slow songs |
| Bounce | Block/word (sync) | Upbeat, playful |
| Glitch | Block/word (sync) | Electronic, experimental |
| Neon Pulse | Block/word | Night-time, synth |
| Cinematic | Block/char | Film-like, wide aspect |
| Neon Outline | Block/char | Neon sign aesthetic |
| Editorial | Block/word | Magazine-style, serif |
| VHS Tape | Block/word | Retro, nostalgia |
| Embers | Block/word (sync) | Anthems, high energy |

**Per-line preset override**: Any line can use a different preset.

### Timeline (6 Tracks)
| Track | Content |
|-------|---------|
| A1 | Song audio (waveform, playhead) |
| V1 | Background video/image (display only) |
| V2 | Effects (reserved) |
| T1 | Primary lyrics (editable) |
| T2 | Secondary text clips |
| T3 | Decorative text clips |

**Operations**: Drag, trim, split (S), merge (M), duplicate (Ctrl+D), delete (Del), snap to beats, multi-select (Shift-click), group move/delete, hide/lock tracks, resize timeline height.

### Keyframes
Animate over song time:
- **Transform**: Position (X/Y), Scale, Rotation, Opacity, Blur
- **Colours**: Primary, Accent, Background Tint
- **Effects**: Grain, Bokeh, Beat Pulse, Dim, Blur, Vignette, Particles, Scanlines, Chroma, VHS, CRT, Trails
- **Easing**: Linear, Ease In/Out/In-Out, Hold, Custom Cubic Bézier (curve editor)

### Motion Builder (Custom Animations)
Create your own presets visually:
- **Entrance / Main / Exit** motion phases
- Properties: Opacity, Move (X/Y), Scale, Rotation, Blur, Glow, Spread
- Easing, duration, delay, stagger
- Unit level: Line / Word / Letter / One-word
- Special: Highlight, Mask, Caret, Glitch
- Saved per-project and to a global library (starred presets listed first)

### Audio-Reactive Routing
Route audio analysis to visual parameters:
- **Beats** → Pulse (lyric scale pop)
- **Bass** → Lyric size
- **Loudness** → Glow
- **Loudness** → Background zoom
- **Highs** → Bokeh brightness
- Each with independent amount + global sensitivity
- Spectrum bars overlay

### Text Clips (T2 / T3)
Free text on timeline tracks with:
- Own position, size, colour, preset, font
- Own transform + transform keyframes (edited in Motion panel while clip selected)
- Keyframes travel with clip when moved
- Optional beat/bass reaction

### Director Mode
**One-click video look from mood**:
1. Pick a mood (10 options): Cinematic, Melancholic, Dreamy, Romantic, Dark, Energetic, Aggressive, Nostalgic, Minimal, Experimental
2. Adjust 5 sliders: Animation, Complexity, Typography, Colour, Transition
3. Press **Direct my video**

**What it does** (local rule-based planner, not AI):
- Sections the song by loudness changes (Intro, Verse, Chorus, Bridge, Outro…)
- Picks presets per section from a curated catalogue
- Gives chorus lines livelier presets (detected by repeated lyric passages)
- Analyses background image/video for calm regions, places text there
- Writes result as ordinary project data — fully editable in Studio

### Export
- **Frame-accurate** rendering via WebCodecs (mediabunny)
- **Formats**: MP4 (H.264/AAC) or WebM (VP9/Opus) — capability probed, never assumed
- **FFmpeg WASM** conversion to MP4 when browser lacks H.264 encoder
- **Quality**: Medium / High / Very High
- **Resolution**: 480p / 720p / 1080p (short side)
- **Aspect**: 16:9, 9:16, 1:1, 4:5, Custom
- **FPS**: 24, 30, 60
- Progress bar, cancel, estimated time remaining

### Persistence & Project Management
- **IndexedDB** storage (projects, assets, settings)
- **Autosave** (debounced, every change)
- **Project files**: `.lyricflow.json` (editable data only, no media)
  - Import: song/background re-imported, timing preserved
- **Duplicate** project with all media (independent copies)
- **Thumbnails** on project list

---

## Architecture

```
src/
├── lib/
│   ├── audio/           # Decoding, playback (Transport), analysis (worker)
│   ├── animation/       # Keyframes, custom presets
│   ├── components/      # Svelte 5 components (runes)
│   ├── db.ts            # IndexedDB wrapper (projects, assets, kv)
│   ├── director/        # Director Mode (local planner, schema, catalogue)
│   ├── engine/
│   │   ├── compositor.ts    # Pure draw(t) → canvas (shared by preview & export)
│   │   ├── scene.ts         # GSAP timelines from preset + timed line
│   │   ├── layout.ts        # Text measurement, line breaking
│   │   ├── fonts.ts         # Font registration (FontFace)
│   │   └── presets.ts       # 16 AnimationPreset data + videoTime()
│   ├── export/          # WebCodecs exporter, FFmpeg WASM
│   ├── lyrics/          # Parse (LRC/SRT/text), sync, transcribe (Whisper)
│   ├── media/           # FFmpeg wrapper
│   ├── stores/
│   │   ├── studio.svelte.ts   # Singleton: open project, all editor actions
│   │   ├── settings.svelte.ts # Global settings, favourites, custom library
│   │   └── toasts.svelte.ts   # Toast notifications
│   ├── types.ts         # Core domain types (Project, StyleSettings, etc.)
│   ├── utils/           # Format, motion helpers
│   └── vision/          # Background analysis (brightness, edges, scenes)
├── routes/
│   ├── +page.svelte           # Home: project list, templates, new/import/duplicate
│   ├── +layout.ts             # ssr = false
│   ├── project/[id]/+page.svelte  # Studio (Director / Studio workspaces)
│   └── settings/+page.svelte  # Transcription model, autosave, library
├── app.css              # Tailwind 4 + CSS variables (theme tokens)
└── app.html             # HTML shell
```

### Key Principles

| Principle | Implementation |
|-----------|----------------|
| **One composition model** | `Project` → `Composition` → `Compositor.draw(t)` |
| **Single renderer** | Preview and export use the exact same `Compositor` |
| **Pure draw function** | `Compositor.draw(t)` is pure: no side effects, seeded randomness |
| **Data-driven presets** | AnimationPreset = data; `scene.ts` builds GSAP timelines |
| **Keyframes at draw time** | Only values read at draw time can be keyframed (`KeyProp`) |
| **Off-main-thread** | Audio analysis, Whisper transcription run in workers |
| **Capability probing** | WebCodecs / H.264 / WebGPU checked at runtime |

---

## Commands

| Command | Description |
|---------|-------------|
| `bun install` | Install dependencies |
| `bun run dev` | Dev server at `http://localhost:5173` |
| `bun run build` | Static build → `./build` (deploy anywhere) |
| `bun run preview` | Serve production build |
| `bun run check` | `svelte-kit sync` + `svelte-check` (only type/lint check) |
| `bun test` | Unit tests (`tests/`) |
| `bun test -t "director"` | Filter tests by name |
| `bun run smoke` | E2E with Puppeteer (needs dev server + Chromium `--remote-debugging-port=9333`) |
| `SMOKE_LIGHT=1 bun run smoke` | Skip rendering, FFmpeg, video background |

**Smoke test requirements**:
- Dev server running on port 5173
- Chromium: `flatpak run org.chromium.Chromium --headless=new --remote-debugging-port=9333 --user-data-dir=~/.var/app/org.chromium.Chromium/smoke-profile about:blank`
- 7 GB RAM recommended (check `free -m`)
- Stop by PID (`pgrep -af`), not `pkill -f`

---

## Project Structure

```
lyricflow/
├── src/
│   ├── lib/                      # Core library (see Architecture)
│   ├── routes/                   # SvelteKit pages
│   ├── app.css                   # Tailwind 4 + theme tokens
│   ├── app.html                  # HTML shell
│   └── app.d.ts                  # Global types
├── tests/                        # Unit tests (bun:test)
│   ├── audio.test.ts
│   ├── creative.test.ts
│   ├── custom.test.ts
│   ├── director.test.ts
│   ├── keyframes.test.ts
│   └── lyrics.test.ts
├── scripts/
│   └── smoke.ts                  # E2E smoke test
├── docs/
│   └── SPEC-AUDIT.md             # Spec vs. implementation status
├── static/
│   └── robots.txt
├── build/                        # Production output (gitignored)
├── package.json
├── tsconfig.json
├── vite.config.ts                # SvelteKit inline config, aliases
├── bunfig.toml                   # Bun config (cache dir)
├── CLAUDE.md                     # Guidance for AI assistants
└── README.md                     # This file
```

---

## Workflow

### 1. Create Project
- Home page → Drop audio file **or** click "Start without a song"
- Choose a template (8 presets with frame + style)
- Project auto-saves to IndexedDB

### 2. Media (optional)
- **Background**: Drag image/video onto dropzone
- **Song**: Already imported or add here

### 3. Lyrics
- Paste text, import `.lrc`/`.srt`, or **Transcribe**
- Transcription: pick model → runs locally → correct the result
- Each line gets an ID, text, and (eventually) start/end times

### 4. Sync
- **Tap**: Play song → press Space/Enter on each line
- **Estimate**: Button distributes untimed lines evenly
- **Timeline**: Drag line edges, snap to beats (magnet icon)
- **Undo/Redo**: Ctrl+Z / Shift+Z

### 5. Style
- Pick animation preset (16 built-in + custom)
- Typography: font, weight, size, spacing, alignment, case
- Colours: primary, accent, gradient, stroke, shadow, glow
- Position: anchor (posX/posY), max width
- Background: fit, dim, blur, motion, tint, vignette, grain, framing, grade
- Video: start point, speed, loop end
- Effects: scanlines, chroma, VHS, CRT, trails, particles, bokeh, spectrum bars, progress bar, title card

### 6. Motion (Keyframes + Motion Builder)
- **Keyframes**: Select property → add keys on timeline → drag keys → edit ease/curve
- **Motion Builder**: Design custom animations → save to project / global library

### 7. Export
- Choose aspect, resolution, FPS, format, quality
- Click **Render** → frame-by-frame via WebCodecs
- Auto-converts to MP4 via FFmpeg WASM if needed
- Download `.mp4` or `.webm`

---

## Animation Presets

All 16 presets are defined in `src/lib/engine/presets.ts` as `AnimationPreset` data.

### Preset Properties

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Unique identifier (e.g., `fade`, `kinetic`) |
| `name` | string | Display name |
| `description` | string | Tooltip / picker description |
| `layout` | `'block' \| 'single' \| 'scroll'` | How lines are arranged |
| `unit` | `'word' \| 'char'` | Animation granularity |
| `timing` | `'line' \| 'sync'` | Entrance per line or per sung unit |
| `enter` | `Motion` | Entrance animation |
| `exit` | `Motion` | Exit animation |
| `main?` | `Motion` | Drift while on screen |
| `highlight` | `'none' \| 'color' \| 'fill' \| 'pop' \| 'glow'` | Sung word emphasis |
| `mask?` | boolean | Slide from behind edge |
| `caret?` | boolean | Blinking caret (typewriter) |
| `glitch?` | boolean | RGB split per word |
| `outline?` | boolean | Neon outline trace-in |
| `style` | `Partial<StyleSettings>` | Style values applied when preset chosen |

### Layout Types

- **Block**: Lines stacked vertically, each animates as a unit
- **Single**: One word at a time, huge (for vertical reels)
- **Scroll**: Running list — past lines drift up, current highlighted

### Motion Object

```typescript
interface Motion {
  duration: number;           // seconds at speed 1
  ease: string;               // GSAP ease string
  stagger?: number;           // delay between units (line timing)
  delay?: number;             // seconds after line start (line timing)
  // Target values (from current state):
  o?: number;  // opacity
  x?: number;  // offset X (em)
  y?: number;  // offset Y (em)
  s?: number;  // scale
  r?: number;  // rotation (degrees)
  b?: number;  // blur (em)
  sp?: number; // spread from centre
  g?: number;  // extra glow
}
```

### Creating Custom Presets

Use the **Motion Builder** (Style → Motion panel):
1. Choose unit level (Line / Word / Letter / One-word)
2. Design Entrance, Main, Exit motions
3. Add Highlight, Mask, Caret, Glitch options
4. Click **Save as Custom Preset** → enters project's `customPresets`
5. Optionally **Add to Library** → available in all projects

---

## Director Mode

### How It Works

**Not AI** — a deterministic rule-based planner (`src/lib/director/local.ts`):

1. **Section detection**: Finds loudness changes → labels (Intro, Verse, Chorus, Bridge, Instrumental, Outro)
2. **Preset catalogue**: Maps mood + section → preset (see `catalogue.ts`)
3. **Chorus detection**: Repeated lyric passages (`lyrics/repeats.ts`) → livelier preset
4. **Background analysis**: Samples video frames → brightness/edge grids → calmest third → places text
5. **Style synthesis**: Merges mood colours, animation intensity, complexity layers

### Moods (10)

| Mood | Vibe | Typical Presets |
|------|------|-----------------|
| Cinematic | Film-like, wide | Cinematic, Editorial |
| Melancholic | Sad, slow | Dream Blur, Clean Fade |
| Dreamy | Ethereal | Neon Pulse, Dream Blur |
| Romantic | Warm, intimate | Neon Pulse, Editorial |
| Dark | Moody, low-key | VHS Tape, Cinematic |
| Energetic | Upbeat, pop | Kinetic, Word Pop, Embers |
| Aggressive | Hard, electronic | Glitch, Kinetic, Embers |
| Nostalgic | Retro, warm | VHS Tape, Clean Fade |
| Minimal | Clean, sparse | Clean Fade, Typewriter |
| Experimental | Unconventional | Glitch, Neon Outline |

### Direction Controls (5 sliders, 0–1)

| Slider | Effect |
|--------|--------|
| **Animation** | How much text moves/pulses (preset energy) |
| **Complexity** | Atmospheric layers: grain, bokeh, glow, spectrum |
| **Typography** | 0 = few large lines, 1 = dense small type |
| **Colour** | Natural / Warm / Cool / Mono / Vivid grade |
| **Transition** | How energetic section transitions are |

### Result

- Written to `project.style`, `project.director`, and per-line `presetId`
- Stored as `DirectorPlan` with `source: 'local-heuristic'`
- **Fully editable** in Studio — nothing is locked

---

## Export

### Pipeline

```
Project + Style + Timing
        │
        ▼
Compositor.draw(t)  ──► Canvas 2D (offscreen)
        │                    │
        │              read frame
        ▼                    ▼
WebCodecs VideoEncoder ◄── ImageBitmap
        │
        ▼
MP4 (H.264/AAC)  or  WebM (VP9/Opus)
        │
        ├─► Browser supports H.264? ──► Direct MP4
        │
        └─► No? ──► FFmpeg WASM (WebM → MP4)
```

### Settings

| Setting | Options |
|---------|---------|
| Aspect | 16:9, 9:16, 1:1, 4:5, Custom |
| Resolution | 480, 720, 1080 (short side) |
| FPS | 24, 30, 60 |
| Format | MP4, WebM |
| Quality | Medium, High, Very High |

### Technical Details

- **Frame-accurate**: Not real-time; seeks audio/video to exact `t` for each frame
- **Same compositor as preview**: Guarantees WYSIWYG
- **Progress**: Frame counter, elapsed/remaining time, cancel button
- **Audio**: Mixed from original song (decoded via `audio/decode.ts`)
- **Capabilities probed**: `VideoEncoder.isConfigSupported()`, `MediaCapabilities.decodingInfo()`

---

## Keyboard Shortcuts

### Global (Project Page)

| Shortcut | Action |
|----------|--------|
| `Space` | Play / Pause |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + S` | Force save |
| `← / →` | Nudge playhead (±1s) |
| `Shift + ← / →` | Nudge playhead (±5s) |
| `Home` | Seek to start |
| `Delete / Backspace` | Delete selection |
| `S` | Split selection |
| `M` | Merge line with next |
| `F` | Fullscreen preview |
| `Esc` | Clear selection / Stop tap / Close dialog |

### Tap Sync Mode

| Shortcut | Action |
|----------|--------|
| `Space / Enter` | Tap (set line start) |
| `G` | Tap gap (set line end = next start) |
| `Backspace` | Untap last |
| `Esc` | Stop tapping + pause |

### Timeline

| Action | Method |
|--------|--------|
| Select line/clip | Click |
| Multi-select | Shift-click |
| Drag selection | Drag |
| Trim edge | Drag line start/end handle |
| Snap to beats | Magnet toggle + drag |

---

## Privacy & Data

| Aspect | Policy |
|--------|--------|
| **Audio files** | Stored in your browser's IndexedDB — never leave your device |
| **Lyrics** | Same — local only |
| **Transcription** | Runs 100% in-browser (Whisper via Transformers.js) — song never uploaded |
| **Exported video** | Generated client-side via WebCodecs — no server involvement |
| **Project files** | `.lyricflow.json` contains only editable data (no media blobs) |
| **Settings** | Stored in IndexedDB `kv` store — local only |
| **Analytics** | None — no tracking, no telemetry |
| **Network** | Only for: initial load, font downloads (Fontsource), Whisper model weights (Hugging Face CDN, cached) |

**To clear all data**: Open DevTools → Application → IndexedDB → Delete `lyricflow` database.

---

## Contributing

### Development Setup

```bash
bun install
bun run dev
```

### Code Style

- **TypeScript**: Strict mode, no `any` without justification
- **Svelte 5**: Use runes (`$state`, `$derived`, `$effect`) — stores in `*.svelte.ts`
- **Tailwind 4**: Use CSS variables from `app.css` (`--accent`, `--fg`, `--panel`, etc.)
- **Tests**: `bun test` — pure functions in `audio/`, `animation/`, `engine/`, `lyrics/`, `director/`
- **Commits**: Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`)

### Adding a New Animation Preset

1. Add entry to `PRESETS` in `src/lib/engine/presets.ts`
2. Follow existing pattern: `id`, `name`, `description`, `layout`, `unit`, `timing`, `enter`, `exit`, `highlight`, `style`
3. Add `PRESET_INTENSITY` entry in `src/lib/director/catalogue.ts` (for Director Mode)
4. Run `bun run check` and `bun test`

### Adding a Keyframable Property

1. Add to `KeyProp` type in `src/lib/types.ts`
2. Add default to `DEFAULT_STYLE` in `src/lib/engine/presets.ts`
3. Add to `BASE` reset object (so switching presets clears it)
4. Read via `this.live.propName` in `compositor.ts` draw code
5. Add UI in `MotionPanel.svelte` (property picker)

### Updating SPEC-AUDIT.md

When closing a spec gap, update `docs/SPEC-AUDIT.md`:
- Move item from "Not built yet" to "Built" table
- Add `Where` (file paths) and `Notes`

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

## Acknowledgments

- **GSAP** — Animation engine
- **mediabunny** — WebCodecs encoding
- **@ffmpeg/ffmpeg** — WASM FFmpeg for MP4 conversion
- **Transformers.js / Hugging Face** — In-browser Whisper transcription
- **Fontsource** — Self-hosted variable fonts
- **SvelteKit / Tailwind / TypeScript** — The stack

---

<div align="center">

**Made for creators who want lyric videos without the cloud.**

</div>
