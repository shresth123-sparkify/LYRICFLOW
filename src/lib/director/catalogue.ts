import type { ColourDirection, DirectorMood, StyleSettings } from '../types';

/**
 * Creative vocabulary for the local Director. Presets are listed best-first for each mood. The
 * style patch is applied on top of the chosen preset's own style.
 */
export const MOODS: Record<DirectorMood, { label: string; presets: string[]; style: Partial<StyleSettings> }> = {
	cinematic: { label: 'Cinematic', presets: ['cinematic', 'fade', 'blur', 'editorial'], style: { grain: 0.12, vignette: 0.7, bgMotion: 'drift', bgDim: 0.5, shadow: 0.6 } },
	melancholic: { label: 'Melancholic', presets: ['fade', 'blur', 'cinematic'], style: { bgTint: '#3d5a80', bgTintAmount: 0.25, vignette: 0.6, bgBlur: 5, bgSaturation: 0.75, grain: 0.08 } },
	dreamy: { label: 'Dreamy', presets: ['blur', 'fade', 'karaoke'], style: { bokeh: 0.5, glow: 0.3, bgBlur: 9, bgMotion: 'drift', bgTint: '#b08cff', bgTintAmount: 0.2, volumeGlow: 0.3, highsBokeh: 0.5 } },
	romantic: { label: 'Romantic', presets: ['fade', 'rise', 'karaoke'], style: { bgTint: '#ff8a6b', bgTintAmount: 0.15, glow: 0.15, shadow: 0.4 } },
	dark: { label: 'Dark', presets: ['glitch', 'cinematic', 'outline', 'neon'], style: { vignette: 0.9, bgSaturation: 0.7, bgContrast: 1.12, bgDim: 0.6, bgTint: '#2a0f3d', bgTintAmount: 0.3 } },
	energetic: { label: 'Energetic', presets: ['pop', 'ember', 'kinetic', 'bounce'], style: { spectrum: true, beatPulse: 0.7, bgMotion: 'zoom-in', bassScale: 0.4, energyZoom: 0.3 } },
	aggressive: { label: 'Aggressive', presets: ['glitch', 'kinetic', 'pop'], style: { grain: 0.3, stroke: 0.03, strokeColor: '#000000', beatPulse: 0.8, bassScale: 0.6 } },
	nostalgic: { label: 'Nostalgic', presets: ['typewriter', 'vhs', 'rise', 'fade'], style: { grain: 0.35, bgSaturation: 0.8, bgTint: '#d9a441', bgTintAmount: 0.2, vignette: 0.75 } },
	minimal: { label: 'Minimal', presets: ['fade', 'editorial', 'scroll'], style: { vignette: 0.2, bgDim: 0.3, shadow: 0.2, beatPulse: 0.05, bgMotion: 'none' } },
	experimental: { label: 'Experimental', presets: ['glitch', 'vhs', 'outline', 'neon', 'typewriter', 'kinetic'], style: { glow: 0.4, grain: 0.15, bgTint: '#22d3ee', bgTintAmount: 0.2 } }
};

export const COLOURS: Record<ColourDirection, Partial<StyleSettings>> = {
	natural: {},
	warm: { color: '#fff7e8', accent: '#ffb347' },
	cool: { color: '#e8f4ff', accent: '#22d3ee' },
	mono: { color: '#ffffff', accent: '#c9ced8', bgTintAmount: 0, bgSaturation: 0 },
	vivid: { accent: '#ff5c8a', bgTintAmount: 0.3 }
};

/** Rough visual intensity of each preset, 0 = calm, 1 = most energetic. Used to match the request. */
export const PRESET_INTENSITY: Record<string, number> = {
	fade: 0.2,
	cinematic: 0.3,
	blur: 0.3,
	typewriter: 0.35,
	scroll: 0.35,
	rise: 0.45,
	editorial: 0.45,
	outline: 0.5,
	vhs: 0.6,
	ember: 0.65,
	karaoke: 0.5,
	neon: 0.55,
	pop: 0.7,
	bounce: 0.7,
	kinetic: 0.8,
	glitch: 0.9
};
