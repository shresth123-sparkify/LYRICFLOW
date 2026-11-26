export interface Toast {
	id: number;
	kind: 'info' | 'success' | 'error';
	message: string;
}

let next = 1;

class Toasts {
	items = $state<Toast[]>([]);

	push(message: string, kind: Toast['kind'] = 'info', ms = 3800): void {
		const id = next++;
		this.items.push({ id, kind, message });
		setTimeout(() => this.dismiss(id), kind === 'error' ? ms * 1.8 : ms);
	}
	success = (m: string) => this.push(m, 'success');
	error = (m: string) => this.push(m, 'error');
	dismiss(id: number): void {
		this.items = this.items.filter((t) => t.id !== id);
	}
}

export const toasts = new Toasts();

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));
