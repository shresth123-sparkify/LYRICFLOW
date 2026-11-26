import { db } from '../db';
import { cleanPreset, cleanPresets } from '../animation/custom';
import type { AnimationPreset } from '../engine/presets';
import { DEFAULT_LOCAL_MODEL, LOCAL_MODELS } from '../lyrics/local-models';
import type { AppSettings } from '../types';
import { errorMessage, toasts } from './toasts.svelte';

export const DEFAULT_SETTINGS: AppSettings = {
	transcription: { localModel: DEFAULT_LOCAL_MODEL, language: '' },
	autosave: true,
	favourites: [],
	library: []
};

class SettingsStore {
	value = $state<AppSettings>(structuredClone(DEFAULT_SETTINGS));
	loaded = $state(false);
	private loading: Promise<void> | null = null;

	load(): Promise<void> {
		this.loading ??= (async () => {
			try {
				const stored = await db.getSettings();
				if (stored) {
					// only the local fields are kept: older saves may still hold an endpoint URL and API key, which are dropped
					const old = stored.transcription;
					const localModel = LOCAL_MODELS.some((m) => m.id === old?.localModel) ? old.localModel : DEFAULT_LOCAL_MODEL;
					this.value = {
						...structuredClone(DEFAULT_SETTINGS),
						autosave: stored.autosave !== false,
						favourites: Array.isArray(stored.favourites) ? stored.favourites.filter((id): id is string => typeof id === 'string').slice(0, 64) : [],
						// library entries are untrusted stored data, like a project's own custom presets
						library: cleanPresets(stored.library),
						transcription: { localModel, language: typeof old?.language === 'string' ? old.language : '' }
					};
				}
			} catch (err) {
				toasts.error(`Settings could not be loaded: ${errorMessage(err)}`);
			}
			this.loaded = true;
		})();
		return this.loading;
	}

	isFavourite(id: string): boolean {
		return this.value.favourites.includes(id);
	}

	toggleFavourite(id: string): void {
		const list = this.value.favourites;
		this.value.favourites = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
		void this.save();
	}

	/** Saves (or replaces) a custom animation in the library shared by every project. Returns false when it is full. */
	saveToLibrary(preset: AnimationPreset): boolean {
		const clean = cleanPreset($state.snapshot(preset));
		if (!clean) return false;
		const others = this.value.library.filter((p) => p.id !== clean.id);
		if (others.length >= 64) return false;
		this.value.library = [...others, clean];
		void this.save();
		return true;
	}

	removeFromLibrary(id: string): void {
		this.value.library = this.value.library.filter((p) => p.id !== id);
		void this.save();
	}

	async save(): Promise<void> {
		try {
			await db.putSettings($state.snapshot(this.value));
		} catch (err) {
			toasts.error(`Settings could not be saved: ${errorMessage(err)}`);
		}
	}
}

export const settings = new SettingsStore();
