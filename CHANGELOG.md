# Changelog

All notable changes to LYRICFLOW are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- Initial public release preparation
- Comprehensive README.md with full feature documentation
- CONTRIBUTING.md with development guidelines
- CHANGELOG.md (this file)

### Changed
- None

### Fixed
- None

---

## [0.1.0] - 2026-11-27

### Added
- **Project Management**
  - Home page with project list, thumbnails, duplicate, import/export `.lyricflow.json`
  - IndexedDB persistence (projects, assets, settings)
  - Debounced autosave with save state indicator

- **Media Import**
  - Audio: MP3, WAV, FLAC, M4A, OGG, AAC, OPUS
  - Background: Image (JPG, PNG, WebP) and Video (MP4, WebM)
  - Drag-and-drop dropzones with validation

- **Lyrics & Synchronisation**
  - Plain text paste (one line per lyric)
  - LRC import (with word timing)
  - SRT import
  - In-browser Whisper transcription (Parakeet, Turbo, Small, Base models)
  - Tap-to-sync (Space/Enter per line)
  - Estimated timing distribution
  - Timeline drag, trim, snap to beats
  - Full undo/redo (Ctrl+Z / Shift+Z)

- **Animation Presets (16 Built-in)**
  - Clean Fade, Karaoke Fill, Scroll, Word Pop, Kinetic
  - Mask Rise, Typewriter, Dream Blur, Bounce, Glitch
  - Neon Pulse, Cinematic, Neon Outline, Editorial
  - VHS Tape, Embers
  - Per-line preset override

- **Timeline (6 Tracks)**
  - A1 (audio), V1 (background), V2 (effects), T1 (lyrics), T2/T3 (text clips)
  - Drag, trim, split (S), merge (M), duplicate (Ctrl+D), delete
  - Multi-selection (Shift-click), group operations
  - Track hide/lock, resizable height
  - Waveform, beat markers, playhead scrub

- **Keyframes**
  - 32 keyframable properties (transform, colours, effects)
  - Linear, ease-in/out/in-out, hold, custom cubic Bézier
  - Curve editor with overshoot clamping
  - Drag keys on timeline

- **Motion Builder (Custom Animations)**
  - Entrance / Main / Exit phases
  - Unit level: Line, Word, Letter, One-word
  - Properties: opacity, move, scale, rotation, blur, glow, spread
  - Stagger, delay, easing, duration
  - Highlight, Mask, Caret, Glitch options
  - Per-project + global library (starred presets first)

- **Audio-Reactive Routing**
  - Beats → Pulse, Bass → Size, Loudness → Glow, Loudness → Zoom, Highs → Bokeh
  - Independent amounts + global sensitivity
  - Spectrum bars overlay

- **Text Clips (T2/T3)**
  - Free text with own position, size, colour, preset, font
  - Transform + transform keyframes (travel with clip)
  - Optional beat/bass reaction

- **Director Mode**
  - 10 moods: Cinematic, Melancholic, Dreamy, Romantic, Dark, Energetic, Aggressive, Nostalgic, Minimal, Experimental
  - 5 direction sliders: Animation, Complexity, Typography, Colour, Transition
  - Local rule-based planner (not AI): section detection, preset catalogue, chorus detection, background analysis
  - Result written as editable project data

- **Background & Effects**
  - Fit (cover/contain), dim, blur, motion (zoom-in/out/drift)
  - Tint, vignette, grain, framing (pan/zoom), colour grade
  - Video: start point, speed, loop end
  - Frame effects: Scanlines, Chromatic Aberration, VHS (tracking tear, jitter, dropouts), CRT tube curve, Light trails, Particles
  - All keyframable, seeded randomness

- **Typography**
  - 10 variable fonts (Inter, Space Grotesk, JetBrains Mono, Playfair, Caveat, Anton, Bebas Neue, DM Serif Display)
  - Font import (TTF/OTF/WOFF/WOFF2) → registered as project asset
  - Size, weight, spacing, line height, alignment, case
  - Colour, gradient fill, stroke, shadow, glow

- **Export**
  - Frame-accurate WebCodecs rendering (mediabunny)
  - MP4 (H.264/AAC) or WebM (VP9/Opus) — capability probed
  - FFmpeg WASM conversion to MP4 when H.264 unavailable
  - Aspect: 16:9, 9:16, 1:1, 4:5, Custom
  - Resolution: 480p, 720p, 1080p
  - FPS: 24, 30, 60
  - Quality: Medium, High, Very High
  - Progress, cancel, ETA

- **Preview**
  - Same compositor as export (WYSIWYG)
  - Fullscreen (F)
  - Draft / Medium / High resolution
  - Custom frame size

- **Templates (8)**
  - Clean lyric video, Karaoke, Vertical kinetic reel, Cinematic
  - Editorial square, Neon sign, VHS memories, Embers anthem

- **Settings**
  - Transcription model + language
  - Autosave toggle
  - Favourite presets (starred = listed first)
  - Global custom animation library

- **Keyboard Shortcuts**
  - Global: Space, Ctrl+Z/Y, Ctrl+S, arrows, Home, Del, S, M, F, Esc
  - Tap mode: Space/Enter, G, Backspace, Esc

- **Architecture**
  - SvelteKit 3 + Svelte 5 (runes) + TypeScript + Tailwind 4
  - Static SPA (adapter-static, `ssr = false`)
  - Import alias `#lib/*` → `src/lib/`
  - Pure compositor `draw(t)` shared by preview & export
  - Data-driven presets (`AnimationPreset` = data)
  - Off-main-thread: audio analysis worker, Whisper worker
  - Capability probing (WebCodecs, H.264, WebGPU)

- **Testing**
  - Unit tests (bun:test): audio, lyrics, keyframes, custom, director, creative
  - E2E smoke test (Puppeteer): full workflow

### Changed
- N/A (initial release)

### Fixed
- N/A (initial release)

---

## Versioning Notes

- **0.x.y** — Pre-1.0, breaking changes may occur in minor versions
- **1.0.0** — Stable API, semantic versioning enforced
- Patch versions: bug fixes only
- Minor versions: new features, backward compatible
- Major versions: breaking changes

---

## Release Checklist

When cutting a release:

- [ ] Update version in `package.json`
- [ ] Update `CHANGELOG.md` (move Unreleased → version)
- [ ] Run `bun run check && bun test`
- [ ] Run `bun run build` and verify `./build`
- [ ] Tag: `git tag v0.1.0`
- [ ] Push tag: `git push origin v0.1.0`
- [ ] Create GitHub Release with changelog excerpt