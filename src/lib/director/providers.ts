import type { DirectorPlan } from '../types';
import { planLocal, type LocalInput } from './local';
import { validatePlan } from './schema';

// Director providers. A provider turns the analysed song, lyrics and background into a plan; it
// never touches rendering code. Whatever it returns goes through `validatePlan`, and the plan's
// `source` is set from the provider's declared kind, so a provider cannot pass a heuristic result
// off as AI or the other way round.
//
// Only the local rule-based planner is registered. An AI provider (for example a language model
// running on this computer) is added with `registerDirector`; nothing in the editor needs to change.

export type DirectorInput = LocalInput;

export interface DirectorProvider {
	id: string;
	name: string;
	/** What the result is labelled as in the interface. */
	kind: DirectorPlan['source'];
	/** One sentence for the picker: what this provider is and what it reads. */
	description: string;
	availability(): { available: boolean; detail: string };
	plan(input: DirectorInput, signal?: AbortSignal): DirectorPlan | Promise<DirectorPlan>;
}

const registry = new Map<string, DirectorProvider>();

export function registerDirector(provider: DirectorProvider): void {
	registry.set(provider.id, provider);
}

export const listDirectors = (): DirectorProvider[] => [...registry.values()];

export const LOCAL_DIRECTOR = 'local';

registerDirector({
	id: LOCAL_DIRECTOR,
	name: 'Local rule-based director',
	kind: 'local-heuristic',
	description: "Reads the song's loudness, tempo and voice-range activity, repeated lyric lines and the background's brightness and detail, then picks from the built-in presets. Not AI.",
	availability: () => ({ available: true, detail: 'Runs in this browser.' }),
	plan: (input) => planLocal(input)
});

/** Runs a provider and returns its plan, validated and labelled with the provider's kind. */
export async function runDirector(id: string, input: DirectorInput, signal?: AbortSignal): Promise<DirectorPlan> {
	const provider = registry.get(id);
	if (!provider) throw new Error('That director is not available.');
	const status = provider.availability();
	if (!status.available) throw new Error(status.detail);
	const raw = await provider.plan(input, signal);
	signal?.throwIfAborted();
	return validatePlan({ ...raw, source: provider.kind }, input.duration);
}
