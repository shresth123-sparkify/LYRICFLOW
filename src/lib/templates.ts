import { findPreset } from './engine/presets';
import type { OutputSettings, Project, StyleSettings } from './types';

// Project templates: a preset's look plus a frame and a few style choices that suit one kind of
// video. Everything a template sets is an ordinary project value and stays editable.

export interface Template {
	id: string;
	name: string;
	description: string;
	presetId: string;
	style?: Partial<StyleSettings>;
	output?: Partial<OutputSettings>;
}

export const TEMPLATES: Template[] = [
	{ id: 'clean', name: 'Clean lyric video', description: 'Centred lines that rise in softly. A safe start for any song.', presetId: 'fade' },
	{ id: 'karaoke', name: 'Karaoke', description: 'Words fill with colour along the lower third, with a progress line.', presetId: 'karaoke', style: { progressBar: true, bgDim: 0.55 } },
	{ id: 'reel', name: 'Vertical kinetic reel', description: 'One huge word at a time for a 9:16 short, pulsing on the bass.', presetId: 'kinetic', style: { bassScale: 0.5, beatPulse: 0.6, fontSize: 18, titleCard: false }, output: { aspect: '9:16' } },
	{ id: 'film', name: 'Cinematic', description: 'Wide capitals on the lower third, film grain, drifting camera.', presetId: 'cinematic', style: { grain: 0.18, vignette: 0.75, bgMotion: 'drift', bgSaturation: 0.85 } },
	{ id: 'magazine', name: 'Editorial square', description: 'Large serif type set flush left on a 1:1 frame.', presetId: 'editorial', style: { fontSize: 12.5, bgDim: 0.55 }, output: { aspect: '1:1' } },
	{ id: 'neon', name: 'Neon sign', description: 'Glowing outlines that fill as each word is sung, on a dark tinted backdrop.', presetId: 'outline', style: { bgDim: 0.65, bgTint: '#8b5cf6', bgTintAmount: 0.25, accent: '#22d3ee', volumeGlow: 0.4 } },
	{ id: 'tape', name: 'VHS memories', description: 'Scanlines, colour fringing and tape wear with a warm faded grade.', presetId: 'vhs', style: { grain: 0.3, bgSaturation: 0.75, bgTint: '#d9a441', bgTintAmount: 0.15, titleCard: true } },
	{ id: 'anthem', name: 'Embers anthem', description: 'Gradient capitals throwing sparks on every beat, with spectrum bars.', presetId: 'ember', style: { spectrum: true, energyZoom: 0.3, gradientColor: '#ffb347', accent: '#ffb347' } }
];

export const findTemplate = (id: string): Template => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Writes a template into a (new) project. */
export function applyTemplate(project: Project, template: Template): void {
	const preset = findPreset(template.presetId);
	Object.assign(project.style, preset.style, template.style, { presetId: preset.id });
	Object.assign(project.output, template.output);
}
