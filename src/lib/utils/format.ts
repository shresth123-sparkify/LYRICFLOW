export const uid = (): string =>
	typeof crypto !== 'undefined' && crypto.randomUUID
		? crypto.randomUUID()
		: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** 83.456 -> "1:23.4" (or "1:23" when `fraction` is 0). */
export function formatTime(seconds: number, fraction = 1): string {
	const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
	const scale = 10 ** fraction;
	const total = Math.round(s * scale) / scale;
	const m = Math.floor(total / 60);
	const rest = total - m * 60;
	return `${m}:${rest.toFixed(fraction).padStart(fraction ? 3 + fraction : 2, '0')}`;
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	const units = ['KB', 'MB', 'GB'];
	let v = bytes / 1024;
	let i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function timeAgo(ts: number): string {
	const s = Math.max(0, (Date.now() - ts) / 1000);
	if (s < 45) return 'just now';
	if (s < 3600) return `${Math.round(s / 60)}m ago`;
	if (s < 86400) return `${Math.round(s / 3600)}h ago`;
	if (s < 86400 * 7) return `${Math.round(s / 86400)}d ago`;
	return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const slug = (s: string): string =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 60) || 'lyric-video';

export function downloadBlob(filename: string, blob: Blob): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const downloadText = (filename: string, content: string): void =>
	downloadBlob(filename, new Blob([content], { type: 'text/plain;charset=utf-8' }));

/** "Artist - Title.mp3" -> { artist, title }; otherwise the cleaned file name as the title. */
export function guessSongMeta(filename: string): { title: string; artist: string } {
	const base = filename
		.replace(/\.[a-z0-9]{2,5}$/i, '')
		.replace(/[_]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	const m = base.match(/^(.+?)\s+[-–—]\s+(.+)$/);
	return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: base };
}
