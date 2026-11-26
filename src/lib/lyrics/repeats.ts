// Finds lyric lines that are sung more than once. A run of repeated lines is almost always a
// chorus or a hook, which is a far better clue than loudness alone. This compares the text the
// user supplied with itself; nothing is looked up anywhere.

const normalise = (text: string): string =>
	text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\p{L}\p{N}\s]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();

export interface RepeatInfo {
	/** Ids of lines that belong to a repeated passage. */
	ids: Set<string>;
	/** Number of separate passages found (two choruses = 2). */
	passages: number;
}

/**
 * A line counts when its text occurs at least twice in the song and it sits in a run of at least
 * `minRun` such lines; a single repeated line ("yeah") is not a chorus.
 */
export function findRepeats(lines: { id: string; text: string }[], minRun = 2): RepeatInfo {
	const keys = lines.map((l) => normalise(l.text));
	const counts = new Map<string, number>();
	for (const k of keys) if (k.length >= 4) counts.set(k, (counts.get(k) ?? 0) + 1);
	const repeated = keys.map((k) => (counts.get(k) ?? 0) >= 2);
	const ids = new Set<string>();
	let passages = 0;
	for (let i = 0; i < lines.length; ) {
		if (!repeated[i]) {
			i++;
			continue;
		}
		let j = i;
		while (j < lines.length && repeated[j]) j++;
		// a run of one distinct line sung over and over is a hook, which still counts once it fills the run
		if (j - i >= minRun) {
			for (let k = i; k < j; k++) ids.add(lines[k].id);
			passages++;
		}
		i = j;
	}
	return { ids, passages };
}
