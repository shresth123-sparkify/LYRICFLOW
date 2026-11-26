# LYRICFLOW spec audit

Status of the code in `src/` against the product spec (sections 1–23). Update this when a gap is closed.

## Built

| Spec area | Where | Notes |
| --- | --- | --- |
| Media import (§4) | `stores/studio.svelte.ts`, `MediaPanel`, `Dropzone` | Audio, image, video; size limits; object URLs released. |
| Lyrics: paste, LRC, SRT, transcription (§5) | `lyrics/` | Line timing, word timing when the source has it, tap sync, estimate, timeline drag, snap to beats (`snapLinesToBeats`), repeated-passage detection (`repeats.ts`). Transcription is Whisper in the browser only; nothing is uploaded. Without WebGPU it falls back to Whisper Base on the CPU (never a heavier model) and says so. |
| Audio analysis: peaks, energy, beats, BPM (§6) | `audio/` | In a worker. |
| Section detection (§6) | `director/local.ts` | From loudness changes; labels are approximate. Shown on the timeline and in the storyboard. |
| Director Mode, local planner (§7) | `director/`, `DirectorPanel` | Provider registry (`providers.ts`): a provider's result is validated and labelled by its declared kind. 10 moods, 5 direction controls, validated plan schema, per-chorus presets (from repeated lyric passages when there are any, otherwise from loudness), revert. Labelled "local heuristic". |
| Storyboard editing (§15) | `DirectorPanel`, store `setSection*` | Per scene: relabel, set one animation for its lines, play it alone, split at the playhead, merge with the next. Scene animations are the lines' own presets, so the timeline stays the source of truth. |
| Background analysis (§8) | `vision/frame.ts`, `vision/scenes.ts` | Brightness, edge detail per third, dominant colour, text placement (one frame for video). Video scene changes are found by comparing small frames (up to 150 samples) and marked on track V1, loops included. Style → Position → Follow video scenes moves the lyrics to each scene's calmest third (hold keyframes on Position Y). |
| Animation presets (§9) | `engine/presets.ts`, `scene.ts` | 16 presets as data, including Editorial, VHS Tape, Embers and Neon Outline (letters trace themselves in); per-line preset override. A line followed straight away by another leaves quickly so the two never overlap. |
| Retro and particle effects (§9) | `engine/compositor.ts`, Style → Effects | Scanlines, chromatic aberration, tape wear (tracking band, line jitter, dropouts), CRT tube curve, light trails behind moving lyrics, beat sparks. All seeded from the time, keyframable. |
| Custom motion builder (§10) | `animation/custom.ts`, `MotionBuilder` | Entrance, main and exit motion (opacity, move, scale, rotation, blur, glow, spread), easing, duration, delay, stagger; line, word, letter or one-word level; highlight, mask, caret, glitch. Saved in the project, usable by any line or clip. Live in the main preview. |
| Audio-reactive routing (§11) | `engine/compositor.ts`, Style → Audio reactive | Beats → pulse, bass → lyric size, loudness → glow, loudness → background zoom, highs → light particles, each with its own amount, plus sensitivity. Spectrum bars. |
| Typography (§12) | `StylePanel`, `engine/fonts.ts` | Font, weight, size, spacing, alignment, colour, gradient fill, stroke, shadow, glow. Font import (TTF/OTF/WOFF/WOFF2, stored as a project asset). |
| Background (§13) | `StylePanel`, compositor | Fit, dim, blur, tint, vignette, grain, zoom/drift motion; framing (zoom, pan, keyframable); grade (saturation, contrast, brightness, hue); video start point, end point and speed (`videoTime`, `videoSpan`). |
| Multi-track timeline (§14) | `Timeline.svelte`, store | A1, V1, V2, T1, T2, T3. Playhead, waveform, zoom, scrub, drag, trim, split, merge, duplicate, delete, snap, multi-selection (Shift-click; group move and delete), undo/redo, track visibility and lock. Resizable height. |
| Keyframes (§14) | `animation/keyframes.ts`, `MotionPanel` | Position, scale, rotation, opacity, blur (lyrics group), three colours, seven effect amounts. Linear, ease in/out/in-out, hold, or a custom cubic bezier per key (curve editor in Motion, with overshoot; values stay inside the property's range). Drag keys on the timeline. |
| Text layers (§12, §14) | `Project.clips`, Style → Text clips | T2/T3 clips with own position, size, colour, preset and font; own transform and keyframes (Motion, while the clip is selected), which move with the clip; optional reaction to beat and bass. |
| Preview (§16) | `Preview` | Same compositor as export. Fullscreen (F). Draft / medium / high preview resolution. Custom frame size (Export → Frame). |
| Export (§17) | `export/exporter.ts`, `media/ffmpeg.ts` | WebCodecs frame-by-frame, capability checks, progress, cancel, FFmpeg MP4 conversion. |
| Persistence and project management (§18, §3A) | `db.ts`, `project.ts`, home page | IndexedDB, autosave. Thumbnails, duplicate with media, export/import of a `.lyricflow.json` project file (no media; the song is imported again and timing is kept). |
| Shortcuts (§19) | project page | Space, Ctrl+Z / Shift+Z, Ctrl+S, arrows, Home, Delete, Ctrl+D, S (split), M (merge), F (fullscreen), Esc. |

## Not built yet

| Spec area | Gap |
| --- | --- |
| AI director provider (§7) | The provider interface and registry exist, but the only registered provider is the local planner; no AI provider is implemented. Not to be added without asking the user: it would send lyrics to a model, and they keep inference on the device. |
| Storyboard (§15) | Scenes cannot be reordered or duplicated, and do not carry their own typography or background. |
| Timeline (§14) | No track duplication. V1 is display only (the background cannot be trimmed or split). Multi-selection covers lines or clips, not keyframes or a mix. |
| Keyframes (§14) | No per-line keyframes. A clip's keyframes are edited in Motion only: they are not drawn on the timeline. The curve editor shapes one segment at a time; there is no multi-key graph editor. |
| Custom motion builder (§10) | Custom animations can be saved to a library shared by all projects (Style → Custom animations), and built-in presets can be starred to list them first. No looping main motion (it is a single drift). |
| Audio-reactive mapping (§11) | The five routes are fixed pairs; sources and targets cannot be combined freely. |
| Advanced typography (§12) | No text masks or perspective. An imported font is one face (no weights). |
| Background editor (§13) | No free crop or overlays. |
| Animation categories (§9) | The CRT curve is drawn in strips on the 2D canvas (no WebGL lens shader); the Scroll preset has no light trails. |
| Lyrics (§5) | No syllable timing. |
| Music analysis (§6) | No frequency bands in the analysis result, vocal activity, or tempo-change detection. |
| Home (§3A) | Templates (`templates.ts`) set a preset, style values and frame for a new project; they do not carry clips or keyframes. |
| Project management (§18) | No recovery of unsaved work after a crash. Media relinking is manual (import the file again). |
| Stack (§1) | Icons are hand-drawn SVG paths, not Lucide. No WebGL, OffscreenCanvas or OPFS use. |
| Folder layout (§20) | Flatter than the suggested tree; modules are split by the same concerns. |
