import { expect, test } from 'bun:test';
import { cleanPreset, cleanPresets, customFrom, resolvePreset } from '../src/lib/animation/custom';
import { findPreset, PRESETS } from '../src/lib/engine/presets';
import { createProject, normaliseProject } from '../src/lib/project';
import type { Project } from '../src/lib/types';

test('custom presets: a copy of every built-in preset is valid', () => {
	for (const preset of PRESETS) {
		const copy = customFrom(preset, 'x', 'Mine');
		expect(copy.id).toBe('custom-x');
		expect(copy.name).toBe('Mine');
		expect(copy.layout).not.toBe('scroll');
		expect(copy.style).toEqual({});
		expect(copy.enter.duration).toBeGreaterThan(0);
		// cleaning is stable
		expect(cleanPreset(copy)).toEqual(copy);
	}
	const kinetic = customFrom(findPreset('kinetic'), 'k', 'K');
	expect(kinetic).toMatchObject({ layout: 'single', unit: 'word', timing: 'sync' });
	expect(kinetic.enter.s).toBe(1.7);
});

test('custom presets: stored data is clamped and stripped', () => {
	const cleaned = cleanPreset({
		id: 'custom-a',
		name: '  ',
		layout: 'scroll',
		unit: 'syllable',
		timing: 'whenever',
		highlight: 'rainbow',
		enter: { o: -4, s: 99, r: 'spin', duration: 500, ease: 'alert(1)', stagger: 9, delay: -1, evil: true },
		exit: null,
		main: { o: 0, s: 1.2, ease: 'none' },
		mask: 'yes',
		glitch: true,
		style: { fontSize: 400 }
	})!;
	expect(cleaned.name).toBe('Custom');
	expect(cleaned).toMatchObject({ layout: 'block', unit: 'word', timing: 'line', highlight: 'color', glitch: true, style: {} });
	expect(cleaned.mask).toBeUndefined();
	expect(cleaned.enter).toEqual({ duration: 3, ease: 'power2.out', o: 0, s: 3, stagger: 0.5 });
	expect(cleaned.exit.duration).toBeGreaterThan(0);
	// the main motion never fades the text out
	expect(cleaned.main).toEqual({ s: 1.2, duration: 1, ease: 'none' });

	expect(cleanPreset({ id: 'fade', name: 'Fake built-in' })).toBeNull();
	expect(cleanPreset('nope')).toBeNull();
	expect(cleanPreset({ id: 'custom-b', main: { s: 1 } })!.main).toBeUndefined();
	expect(cleanPreset({ id: 'custom-c', layout: 'single', unit: 'char' })!.unit).toBe('word');
	expect(cleanPresets([{ id: 'custom-a' }, { id: 'custom-a' }, null, { id: 'x' }]).map((p) => p.id)).toEqual(['custom-a']);
});

test('custom presets: lookup prefers the project, and old projects load without any', () => {
	const mine = customFrom(findPreset('fade'), 'm', 'Mine');
	expect(resolvePreset('custom-m', [mine])).toBe(mine);
	expect(resolvePreset('pop', [mine])?.name).toBe('Word Pop');
	expect(resolvePreset('custom-gone', [mine])).toBeNull();
	expect(resolvePreset(null, [mine])).toBeNull();

	const old = createProject('Old') as unknown as Record<string, unknown>;
	delete old.customPresets;
	delete (old.style as Record<string, unknown>).bassScale;
	const p = normaliseProject(old as unknown as Project);
	expect(p.customPresets).toEqual([]);
	expect(p.style.bassScale).toBe(0);
	expect(p.style.reactSensitivity).toBe(1);
});
