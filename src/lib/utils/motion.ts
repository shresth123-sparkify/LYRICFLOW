import { gsap } from 'gsap';

const reduced = (): boolean => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Svelte action: fades and lifts an element in when it mounts. */
export function reveal(node: HTMLElement, opts: { delay?: number; y?: number } = {}) {
	if (reduced()) return;
	const tween = gsap.from(node, { opacity: 0, y: opts.y ?? 10, duration: 0.45, delay: opts.delay ?? 0, ease: 'power2.out', clearProps: 'opacity,transform' });
	return { destroy: () => void tween.kill() };
}
