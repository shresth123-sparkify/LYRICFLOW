// End-to-end smoke test: drives the real app in a Chromium started with
//   --headless=new --remote-debugging-port=9333
// against the dev server (default http://localhost:5173), walking the whole workflow:
// project -> song -> background -> lyrics -> sync -> presets -> render.
//
//   bun scripts/smoke.ts [outDir]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const APP = process.env.APP_URL ?? 'http://localhost:5173';
const BROWSER = process.env.BROWSER_URL ?? 'http://127.0.0.1:9333';
const OUT = process.argv[2] ?? '.smoke';
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.connect({ browserURL: BROWSER, defaultViewport: { width: 1600, height: 1000 } });
const page = await browser.newPage();
const problems: string[] = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${(e as Error).message}`));
page.on('console', (m) => {
	// failed requests are reported with their URL by the response listener below
	if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`console: ${m.text()}`);
});
page.on('response', (r) => {
	// browsers ask for /favicon.ico by themselves; the app's icon is an SVG linked from the page
	if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) problems.push(`http ${r.status()}: ${r.url()}`);
});
page.on('requestfailed', (r) => {
	// media elements abort range requests on blob: URLs whenever they seek
	if (!r.url().startsWith('blob:')) problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`);
});

const step = (name: string) => console.log(`\n== ${name}`);
const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png` as `${string}.png` });
const clickText = async (selector: string, text: string) => {
	const handle = await page.evaluateHandle(
		(sel, t) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.textContent?.trim().includes(t) && !(el as HTMLButtonElement).disabled) ?? null,
		selector,
		text
	);
	const el = handle.asElement();
	if (!el) throw new Error(`No enabled ${selector} containing "${text}"`);
	await (el as import('puppeteer-core').ElementHandle<HTMLElement>).click();
};
const waitText = (text: string, timeout = 30000) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout }, text);

/** Mean brightness and distinct-colour count of the preview canvas: catches a blank or frozen frame. */
const canvasStats = () =>
	page.evaluate(() => {
		const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Video preview"]')!;
		const copy = document.createElement('canvas');
		copy.width = 160;
		copy.height = 90;
		const ctx = copy.getContext('2d')!;
		ctx.drawImage(canvas, 0, 0, 160, 90);
		const data = ctx.getImageData(0, 0, 160, 90).data;
		let sum = 0;
		let bright = 0;
		for (let i = 0; i < data.length; i += 4) {
			sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
			// text is white or the accent colour; nothing in the test background is this saturated
			// (200 rather than near-white so text under the scanlines of the retro presets still counts)
			if (Math.max(data[i], data[i + 1], data[i + 2]) > 200) bright++;
		}
		return { mean: Math.round(sum / (data.length / 4)), brightPixels: bright, size: `${canvas.width}x${canvas.height}` };
	});

step('home');
await page.goto(APP, { waitUntil: 'networkidle0' });
await waitText('Drop a song to start a new video');
await shot('01-home');

step('new project');
await clickText('button', 'Start without a song');
await page.waitForFunction(() => location.pathname.startsWith('/project/'));
await waitText('Drop your song here');

step('import song (12 s synthetic track, 120 BPM)');
await page.evaluate(() => {
	const sr = 44100;
	const seconds = 12;
	const n = sr * seconds;
	const view = new DataView(new ArrayBuffer(44 + n * 2));
	const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
	ascii(0, 'RIFF');
	view.setUint32(4, 36 + n * 2, true);
	ascii(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sr, true);
	view.setUint32(28, sr * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	ascii(36, 'data');
	view.setUint32(40, n * 2, true);
	for (let i = 0; i < n; i++) {
		const t = i / sr;
		const kick = Math.sin(2 * Math.PI * 70 * t) * Math.exp(-(t % 0.5) * 16) * 0.8;
		const pad = t > 1 ? Math.sin(2 * Math.PI * 330 * t) * 0.18 + Math.sin(2 * Math.PI * 495 * t) * 0.1 : 0;
		view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, kick + pad)) * 32767, true);
	}
	const file = new File([view.buffer], 'Test Band - Smoke Song.wav', { type: 'audio/wav' });
	const input = document.querySelectorAll<HTMLInputElement>('input[type=file]')[0];
	const dt = new DataTransfer();
	dt.items.add(file);
	input.files = dt.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
});
await waitText('Test Band - Smoke Song.wav');
await waitText('BPM');
await new Promise((r) => setTimeout(r, 400));
await shot('02a-default-backdrop');
console.log(await page.evaluate(() => document.querySelector('aside')!.innerText.split('\n').slice(0, 6).join(' | ')));

step('import background image');
await page.evaluate(async () => {
	const c = document.createElement('canvas');
	c.width = 1280;
	c.height = 720;
	const ctx = c.getContext('2d')!;
	const g = ctx.createLinearGradient(0, 0, 1280, 720);
	g.addColorStop(0, '#ff7a18');
	g.addColorStop(0.5, '#af002d');
	g.addColorStop(1, '#319197');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, 1280, 720);
	for (let i = 0; i < 40; i++) {
		ctx.fillStyle = `hsla(${i * 9}, 80%, 60%, 0.5)`;
		ctx.beginPath();
		ctx.arc((i * 137) % 1280, (i * 71) % 720, 30 + (i % 5) * 20, 0, Math.PI * 2);
		ctx.fill();
	}
	const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
	const file = new File([blob], 'backdrop.png', { type: 'image/png' });
	const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');
	const input = inputs[inputs.length - 1];
	const dt = new DataTransfer();
	dt.items.add(file);
	input.files = dt.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
});
await waitText('backdrop.png');
await shot('02-media');

step('lyrics');
await clickText('nav button', 'Lyrics');
await page.waitForSelector('#lyrics-text');
await page.type('#lyrics-text', '[Verse]\nNeon rivers running through the night\nEvery heartbeat chasing after light\nHold the moment, never let it go\nWe are louder than the radio', { delay: 0 });
await clickText('button', 'Use these lyrics');
await waitText('0/4 timed');

step('sync');
await clickText('nav button', 'Sync');
await clickText('button', 'Estimate timing');
await waitText('4/4 lines timed');
console.log(await page.evaluate(() => [...document.querySelectorAll('ol li')].map((li) => (li as HTMLElement).innerText.replace(/\s+/g, ' ').trim() + ' :: ' + (li.querySelector('input') as HTMLInputElement | null)?.value).join('\n')));
await shot('03-sync');
const lineTimes = () => page.evaluate(() => [...document.querySelectorAll('ol li > button')].map((b) => b.textContent!.trim()));
const estimated = await lineTimes();

step('tap sync');
await clickText('button', 'Clear timing');
await waitText('0/4 lines timed');
await clickText('button', 'Tap to sync');
await waitText('Tap when this line starts');
for (let i = 0; i < 4; i++) {
	await new Promise((r) => setTimeout(r, 700));
	await page.keyboard.press('Space');
}
await waitText('4/4 lines timed');
const tapped = await lineTimes();
console.log({ estimated, tapped });
const seconds = tapped.map((t) => Number(t.split(':')[1]));
if (!seconds.every((s, i) => i === 0 || (s - seconds[i - 1] > 0.5 && s - seconds[i - 1] < 1))) problems.push(`tap times are not ~0.7 s apart: ${tapped.join(', ')}`);
await page.keyboard.press('Space'); // stop playback (tapping ended with the last line)
await new Promise((r) => setTimeout(r, 200));

step('timeline drag + undo');
const blockTitle = () => page.evaluate(() => document.querySelector('.group.absolute')!.getAttribute('title')!.slice(0, 17));
const before = await blockTitle();
const box = await page.evaluate(() => {
	const r = document.querySelector('.group.absolute .cursor-grab')!.getBoundingClientRect();
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await page.mouse.move(box.x, box.y);
await page.mouse.down();
await page.mouse.move(box.x - 30, box.y, { steps: 5 });
await page.mouse.up();
const dragged = await blockTitle();
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await new Promise((r) => setTimeout(r, 100));
const undone = await blockTitle();
console.log({ before, dragged, undone });
if (dragged === before) problems.push('dragging a timeline block did not move it');
if (undone !== before) problems.push('undo did not restore the dragged block');

step('playback advances the clock');
await page.keyboard.press('Space');
await new Promise((r) => setTimeout(r, 1500));
const playing = await page.evaluate(() => document.querySelector('[aria-label="Pause"]') !== null);
await page.keyboard.press('Space');
const clock = await page.evaluate(() => document.querySelector<HTMLInputElement>('[aria-label="Playhead"]')!.value);
console.log({ playing, clockAfterPlay: clock });
if (!playing || Number(clock) < 0.8) problems.push(`playback did not advance (playing=${playing}, clock=${clock})`);

step('presets');
await clickText('nav button', 'Style');
await waitText('Animation preset');
const seekTo = async (t: number) => {
	await page.evaluate((time) => {
		const input = document.querySelector<HTMLInputElement>('[aria-label="Playhead"]')!;
		input.value = String(time);
		input.dispatchEvent(new Event('input', { bubbles: true }));
	}, t);
	await new Promise((r) => setTimeout(r, 250));
};
const firstStart = await page.evaluate(() => {
	const title = document.querySelector('.group.absolute')?.getAttribute('title') ?? '';
	const m = title.match(/^(\d+):(\d+\.\d+)/);
	return m ? Number(m[1]) * 60 + Number(m[2]) : 1;
});
console.log({ firstStart });
const presets = await page.evaluate(() => [...document.querySelectorAll('aside button[aria-pressed]')].map((b) => b.querySelector('span')!.textContent!.trim()));
console.log('presets:', presets.join(', '));
for (const name of presets) {
	await clickText('aside button[aria-pressed]', name);
	await seekTo(firstStart + 0.9);
	let stats = await canvasStats();
	if (stats.brightPixels < 5) {
		// one-word presets can be caught mid-swap, with both words half transparent
		await seekTo(firstStart + 1.15);
		stats = await canvasStats();
	}
	console.log(name.padEnd(14), JSON.stringify(stats));
	if (stats.brightPixels < 5) problems.push(`preset "${name}" drew no visible text at t=${firstStart + 0.9}`);
	await shot(`04-preset-${name.toLowerCase().replace(/\s+/g, '-')}`);
}
await clickText('aside button[aria-pressed]', 'Clean Fade');

step('per-line animation');
await page.evaluate(() => document.querySelector<HTMLElement>('.group.absolute .cursor-grab')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 })));
await page.evaluate(() => document.querySelector<HTMLElement>('.group.absolute .cursor-grab')!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 })));
await page.waitForSelector('#line-preset');
await page.select('#line-preset', 'pop');
await new Promise((r) => setTimeout(r, 150));
const marked = await page.evaluate(() => document.querySelectorAll('.group.absolute [title="Has its own animation"]').length);
console.log({ linesWithOwnAnimation: marked });
if (marked !== 1) problems.push(`expected 1 line with its own animation, found ${marked}`);
await seekTo(firstStart + 0.9);
if ((await canvasStats()).brightPixels < 5) problems.push('line with its own animation drew no visible text');

step('director mode');
await clickText('[role=tab]', 'Director');
await waitText('DIRECT MY VIDEO');
await shot('05a-director');
await clickText('[role=radio]', 'Energetic');
await clickText('button', 'DIRECT MY VIDEO');
await waitText('Storyboard');
const directed = await page.evaluate(() => ({
	sections: [...document.querySelectorAll('aside ol li')].map((li) => (li as HTMLElement).innerText.replace(/\s+/g, ' ').trim()),
	badge: [...document.querySelectorAll('aside span')].some((el) => el.textContent?.trim().toLowerCase() === 'local heuristic'),
	notes: [...document.querySelectorAll('aside ul.list-disc li')].map((li) => li.textContent!.trim())
}));
console.log(directed);
if (!directed.sections.length) problems.push('Director produced no storyboard sections');
if (!directed.badge) problems.push('Director result is not labelled as a local heuristic');
await seekTo(firstStart + 0.9);
const directedStats = await canvasStats();
console.log('directed frame', JSON.stringify(directedStats));
if (directedStats.brightPixels < 5) problems.push('directed composition drew no visible text');
await shot('05b-directed');
await clickText('button', 'Revert');
await new Promise((r) => setTimeout(r, 150));
const reverted = await page.evaluate(() => !document.body.innerText.includes('Storyboard'));
if (!reverted) problems.push('Revert did not clear the Director result');
await clickText('button', 'DIRECT MY VIDEO');
await waitText('Storyboard');
await clickText('button', 'Refine in Studio');
await waitText('Animation preset');
const chosen = await page.evaluate(() => document.querySelector('aside button[aria-pressed="true"] span')?.textContent?.trim());
console.log({ presetAfterDirector: chosen });
if (!chosen || chosen === 'Clean Fade') problems.push(`Director did not change the preset (still ${chosen})`);

const count = (selector: string) => page.evaluate((sel) => document.querySelectorAll(sel).length, selector);
const tapOn = (selector: string) =>
	page.evaluate((sel) => {
		const el = document.querySelector<HTMLElement>(sel)!;
		(document.activeElement as HTMLElement | null)?.blur();
		el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 }));
		el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 }));
	}, selector);
const setRange = (selector: string, value: number) =>
	page.evaluate(
		(sel, v) => {
			const input = document.querySelector<HTMLInputElement>(sel)!;
			input.value = String(v);
			input.dispatchEvent(new Event('input', { bubbles: true }));
		},
		selector,
		value
	);
const pause = (ms = 200) => new Promise((r) => setTimeout(r, ms));

step('tracks: visibility');
await page.click('[aria-label="Hide Effects"]');
await seekTo(6);
const withLyrics = (await canvasStats()).brightPixels;
await page.click('[aria-label="Hide Lyrics"]');
await pause();
const withoutLyrics = (await canvasStats()).brightPixels;
await page.click('[aria-label="Show Lyrics"]');
console.log({ withLyrics, withoutLyrics });
if (withLyrics < 5 || withoutLyrics >= 5) problems.push(`hiding T1 did not remove the lyrics (${withLyrics} -> ${withoutLyrics} bright pixels)`);

step('keyframes: opacity 100% at 0:04 -> 0% at 0:08');
await clickText('nav button', 'Motion');
await waitText('Lyrics transform');
await seekTo(4);
await page.click('[data-prop="textOpacity"] button[aria-pressed]');
await seekTo(8);
await setRange('[data-prop="textOpacity"] input[type=range]', 0);
await pause(700); // the slider's undo burst closes after half a second
const keyDots = await count('[data-key="textOpacity"]');
await seekTo(4);
const opaque = (await canvasStats()).brightPixels;
await seekTo(8);
const transparent = (await canvasStats()).brightPixels;
console.log({ keyDots, opaque, transparent });
if (keyDots !== 2) problems.push(`expected 2 opacity keyframes on the timeline, found ${keyDots}`);
if (opaque < 5 || transparent >= 5) problems.push(`opacity keyframes did not fade the lyrics (${opaque} -> ${transparent} bright pixels)`);
await shot('05c-keyframes');

step('keyframes: custom easing curve');
await page.click('[data-key="textOpacity"]');
await pause();
await page.select('#key-ease', 'custom');
await pause();
if ((await count('[data-curve-editor] [data-handle]')) !== 2) problems.push('the curve editor did not appear for a custom ease');
await seekTo(6);
const smoothMid = (await canvasStats()).brightPixels;
await clickText('[data-curve-editor] button', 'Slow start');
await pause();
const curveText = await page.$eval('[data-curve-value]', (el) => el.textContent);
// "slow start" keeps the value near its first key for most of the way, so the lyrics are still bright halfway
const slowMid = (await canvasStats()).brightPixels;
console.log({ curveText, smoothMid, slowMid });
if (!curveText?.includes('0.70, 0.00, 0.84, 0.00')) problems.push(`curve preset was not applied: ${curveText}`);
if (slowMid <= smoothMid) problems.push(`the custom curve did not change the frame halfway (${smoothMid} -> ${slowMid} bright pixels)`);
await shot('05d-curve');
for (let i = 0; i < 2; i++) {
	await page.keyboard.down('Control');
	await page.keyboard.press('z');
	await page.keyboard.up('Control');
	await pause();
}
if ((await count('[data-curve-editor]')) !== 0) problems.push('undo did not remove the custom curve');
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await pause();
const afterUndo = await count('[data-key="textOpacity"]');
if (afterUndo !== 1) problems.push(`undo should leave 1 opacity keyframe, found ${afterUndo}`);
await seekTo(4);
await page.click('[data-prop="textOpacity"] [aria-label^="Remove all"]');
await pause();
if ((await count('[data-key]')) !== 0) problems.push('removing all keyframes left some on the timeline');
await seekTo(8);
if ((await canvasStats()).brightPixels < 5) problems.push('lyrics stayed hidden after the opacity keyframes were removed');

step('text clips on T2');
await clickText('nav button', 'Style');
await seekTo(5);
await page.click('[title^="Add secondary text"]');
await page.waitForSelector('#clip-text');
await page.click('#clip-text', { clickCount: 3 });
await page.type('#clip-text', 'SMOKE CREDIT');
await pause(700);
await page.click('[aria-label="Hide Lyrics"]');
await seekTo(7);
const clipPixels = (await canvasStats()).brightPixels;
await shot('05d-clip');

step('clip keyframes: the selected clip fades out on its own');
await clickText('nav button', 'Motion');
await page.waitForSelector('[data-clip-motion]');
await page.click('[data-prop="textOpacity"] button[aria-pressed]');
await seekTo(8);
await setRange('[data-prop="textOpacity"] input[type=range]', 0);
await pause(700);
const clipFaded = (await canvasStats()).brightPixels;
await seekTo(7);
const clipShown = (await canvasStats()).brightPixels;
const projectKeys = await count('[data-key]');
console.log({ clipShown, clipFaded, projectKeys });
if (clipShown < 5 || clipFaded >= 5) problems.push(`clip opacity keyframes did not fade the clip (${clipShown} -> ${clipFaded} bright pixels)`);
if (projectKeys !== 0) problems.push('clip keyframes were written to the lyrics instead of the clip');
await page.click('[data-prop="textOpacity"] [aria-label^="Remove all"]');
await pause();
await seekTo(8);
if ((await canvasStats()).brightPixels < 5) problems.push('the clip stayed hidden after its keyframes were removed');
await seekTo(7);
await clickText('nav button', 'Style');
await page.waitForSelector('#clip-text');
await page.click('[aria-label="Show Lyrics"]');
console.log({ clips: await count('[data-clip]'), clipPixels });
if (clipPixels < 5) problems.push('the T2 clip drew no visible text');
await tapOn('[data-clip] .cursor-grab');
await page.keyboard.down('Control');
await page.keyboard.press('d');
await page.keyboard.up('Control');
await pause();
const duplicated = await count('[data-clip]');
await page.keyboard.press('Delete');
await pause();
const afterDelete = await count('[data-clip]');
await tapOn('[data-clip] .cursor-grab');
await seekTo(7);
await page.keyboard.press('s');
await pause();
const afterSplit = await count('[data-clip]');
console.log({ duplicated, afterDelete, afterSplit });
if (duplicated !== 2 || afterDelete !== 1 || afterSplit !== 2) problems.push(`clip duplicate/delete/split gave ${duplicated}/${afterDelete}/${afterSplit}, expected 2/1/2`);

step('lyric line split and merge');
const blocksBefore = await count('[data-line]');
const lastLine = await page.evaluate(() => {
	const blocks = [...document.querySelectorAll<HTMLElement>('[data-line]')];
	const m = blocks[blocks.length - 1].getAttribute('title')!.match(/^(\d+):(\d+\.\d+) – (\d+):(\d+\.\d+)/)!;
	return { id: blocks[blocks.length - 1].dataset.line!, start: Number(m[1]) * 60 + Number(m[2]), end: Number(m[3]) * 60 + Number(m[4]) };
});
await tapOn(`[data-line="${lastLine.id}"] .cursor-grab`);
await seekTo((lastLine.start + lastLine.end) / 2);
await page.keyboard.press('s');
await pause();
const blocksSplit = await count('[data-line]');
await tapOn(`[data-line="${lastLine.id}"] .cursor-grab`);
await page.keyboard.press('m');
await pause();
const blocksMerged = await count('[data-line]');
console.log({ blocksBefore, blocksSplit, blocksMerged });
if (blocksSplit !== blocksBefore + 1 || blocksMerged !== blocksBefore) problems.push(`line split/merge gave ${blocksSplit}/${blocksMerged}, expected ${blocksBefore + 1}/${blocksBefore}`);

step('tracks: lock');
await page.click('[aria-label="Lock Lyrics"]');
await tapOn(`[data-line="${lastLine.id}"] .truncate`);
await page.keyboard.press('Delete');
await pause();
if ((await count('[data-line]')) !== blocksBefore) problems.push('a line on a locked track was deleted');
await page.click('[aria-label="Unlock Lyrics"]');
await page.click('[aria-label="Show Effects"]');
await shot('05e-timeline');

step('style changes can be undone');
const presetNow = () => page.evaluate(() => document.querySelector('aside button[aria-pressed="true"] span')?.textContent?.trim());
const presetBefore = await presetNow();
await clickText('aside button[aria-pressed]', 'Neon Pulse');
await pause(700);
const presetChanged = await presetNow();
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await pause();
const presetUndone = await presetNow();
console.log({ presetBefore, presetChanged, presetUndone });
if (presetChanged !== 'Neon Pulse' || presetUndone !== presetBefore) problems.push(`style undo: ${presetBefore} -> ${presetChanged} -> ${presetUndone}`);

step('multi-selection');
await page.evaluate(() => {
	(document.activeElement as HTMLElement | null)?.blur();
	for (const el of document.querySelectorAll<HTMLElement>('[data-clip] .truncate')) {
		el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, shiftKey: true }));
		el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1, shiftKey: true }));
	}
});
await pause();
const pickedLabel = await page.evaluate(() => document.body.innerText.includes('2 selected'));
await page.keyboard.press('Delete');
await pause();
const clipsAfterMultiDelete = await count('[data-clip]');
await page.keyboard.down('Control');
await page.keyboard.press('z');
await page.keyboard.up('Control');
await pause();
const clipsRestored = await count('[data-clip]');
console.log({ pickedLabel, clipsAfterMultiDelete, clipsRestored });
if (!pickedLabel || clipsAfterMultiDelete !== 0 || clipsRestored !== 2) problems.push(`multi-select delete/undo gave ${pickedLabel}/${clipsAfterMultiDelete}/${clipsRestored}, expected true/0/2`);

step('motion builder: custom animation');
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
const probe = await page.evaluate(() => {
	const blocks = [...document.querySelectorAll<HTMLElement>('[data-line]')];
	const m = blocks[blocks.length - 1].getAttribute('title')!.match(/ – (\d+):(\d+\.\d+)/)!;
	return Number(m[1]) * 60 + Number(m[2]) - 0.35;
});
await seekTo(probe);
const plainText = (await canvasStats()).brightPixels;
await clickText('button', 'New from current');
await waitText('Motion builder');
// main motion: scale (3rd slider of the Main group: Move X, Move Y, Scale) up to 250%
await page.evaluate(() => {
	const input = document.querySelectorAll<HTMLInputElement>('[data-phase="main"] input[type=range]')[2];
	input.value = '2.5';
	input.dispatchEvent(new Event('input', { bubbles: true }));
});
await pause(700);
await seekTo(probe);
const grownText = (await canvasStats()).brightPixels;
await shot('05f-motion-builder');
await clickText('button', 'Words');
await pause();
await page.click('[aria-label="Back to style"]');
await waitText('Custom animations');
const customListed = await page.evaluate(() => [...document.querySelectorAll('aside li button[aria-pressed="true"]')].map((b) => b.textContent!.trim()));
await tapOn('[data-line] .truncate');
await page.waitForSelector('#line-preset');
const customInLineMenu = await page.evaluate(() => [...document.querySelectorAll('#clip-preset option, #line-preset option')].some((o) => o.textContent!.startsWith('Custom')));
console.log({ plainText, grownText, customListed, customInLineMenu });
if (!customInLineMenu) problems.push('the custom animation is not offered for single lines');
if (plainText < 5 || grownText < plainText * 1.8) problems.push(`main motion (scale 250%) did not enlarge the text: ${plainText} -> ${grownText} bright pixels`);
if (customListed.length !== 1) problems.push(`expected the custom animation to be listed and active, got ${JSON.stringify(customListed)}`);
await clickText('aside button[aria-pressed]', 'Clean Fade');
await pause(700);

step('audio reactive: bass -> lyric size');
const sliderByLabel = (label: string, value: number) =>
	page.evaluate(
		(text, v) => {
			const holder = [...document.querySelectorAll('aside label')].find((l) => l.textContent!.trim() === text)!.parentElement!.parentElement!;
			const input = holder.querySelector<HTMLInputElement>('input[type=range]')!;
			input.value = String(v);
			input.dispatchEvent(new Event('input', { bubbles: true }));
		},
		label,
		value
	);
await sliderByLabel('Beats → pulse', 0);
await seekTo(6.02);
const still = (await canvasStats()).brightPixels;
await sliderByLabel('Bass → lyric size', 1);
await sliderByLabel('Sensitivity', 3);
await seekTo(6.02);
const onKick = (await canvasStats()).brightPixels;
console.log({ still, onKick });
if (onKick <= still) problems.push(`bass -> lyric size had no effect on a kick (${still} -> ${onKick} bright pixels)`);
await sliderByLabel('Bass → lyric size', 0);
await sliderByLabel('Sensitivity', 1);
await pause(700);

// SMOKE_LIGHT=1 skips rendering, FFmpeg and the video background: the parts that use the most memory and CPU
if (!process.env.SMOKE_LIGHT) {
step('export');
await clickText('nav button', 'Export');
await waitText('Encoding');
await clickText('[role=radio]', '480p');
await clickText('[role=radio]', '24');
await new Promise((r) => setTimeout(r, 800));
console.log(await page.evaluate(() => [...document.querySelectorAll('section')].find((s) => s.innerText.includes('ENCODING'))?.innerText.replace(/\n+/g, ' | ')));
await shot('05-export');
await clickText('button', 'Render video');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Download')), { timeout: 180000 });
const result = await page.evaluate(async () => {
	const video = document.querySelector<HTMLVideoElement>('aside video')!;
	if (video.readyState < 1) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
	// decode a frame from the middle of the file to prove it is a real video
	video.currentTime = Math.min(video.duration - 0.2, 6);
	await new Promise((r) => video.addEventListener('seeked', r, { once: true }));
	const c = document.createElement('canvas');
	c.width = 160;
	c.height = 90;
	const ctx = c.getContext('2d')!;
	ctx.drawImage(video, 0, 0, 160, 90);
	const d = ctx.getImageData(0, 0, 160, 90).data;
	let sum = 0;
	for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
	const info = [...document.querySelectorAll('aside p')].map((p) => p.textContent!.trim()).find((t) => t.includes('rendered in'));
	const blob = await (await fetch(video.src)).blob();
	return { duration: video.duration, width: video.videoWidth, height: video.videoHeight, meanPixel: Math.round(sum / (d.length / 4) / 3), bytes: blob.size, type: blob.type, info };
});
console.log(result);
if (!(result.duration > 11 && result.duration < 13)) problems.push(`rendered video duration is ${result.duration}, expected about 12 s`);
if (result.meanPixel < 5) problems.push('rendered video frame is black');
await shot('06-rendered');

step('convert to MP4 with FFmpeg (WebAssembly)');
if (result.type === 'video/webm') {
	await clickText('button', 'Convert to MP4');
	await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Download MP4')), { timeout: 240000 });
	const mp4 = await page.evaluate(async () => {
		const video = document.querySelector<HTMLVideoElement>('aside video')!;
		const blob = await (await fetch(video.src)).blob();
		const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
		return { bytes: blob.size, type: blob.type, brand: String.fromCharCode(...head.slice(4, 12)) };
	});
	console.log(mp4);
	if (!mp4.brand.startsWith('ftyp')) problems.push(`converted file is not an MP4 (starts with "${mp4.brand}")`);
} else console.log('skipped: the browser encoded MP4 natively');

step('video background');
await clickText('nav button', 'Media');
await page.evaluate(async () => {
	const c = document.createElement('canvas');
	c.width = 640;
	c.height = 360;
	const ctx = c.getContext('2d')!;
	const recorder = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' });
	const chunks: Blob[] = [];
	recorder.ondataavailable = (e) => chunks.push(e.data);
	const done = new Promise((r) => (recorder.onstop = r));
	recorder.start();
	const t0 = performance.now();
	await new Promise<void>((resolve) => {
		const draw = () => {
			const t = (performance.now() - t0) / 1000;
			ctx.fillStyle = `hsl(${t * 120}, 70%, 35%)`;
			ctx.fillRect(0, 0, 640, 360);
			ctx.fillStyle = '#fff';
			ctx.fillRect(40 + t * 250, 150, 60, 60);
			if (t < 2) requestAnimationFrame(draw);
			else resolve();
		};
		draw();
	});
	recorder.stop();
	await done;
	const file = new File(chunks, 'loop.webm', { type: 'video/webm' });
	const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');
	const input = inputs[inputs.length - 1];
	const dt = new DataTransfer();
	dt.items.add(file);
	input.files = dt.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
});
await waitText('loop.webm');
await seekTo(firstStart + 0.9);
await new Promise((r) => setTimeout(r, 500));
console.log('preview with video background', JSON.stringify(await canvasStats()));
await shot('07-video-background');
await clickText('nav button', 'Export');
await clickText('button', 'Render');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Download')), { timeout: 240000 });
const second = await page.evaluate(async () => {
	const video = document.querySelector<HTMLVideoElement>('aside video')!;
	if (video.readyState < 1) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
	const sample = async (t: number) => {
		video.currentTime = t;
		await new Promise((r) => video.addEventListener('seeked', r, { once: true }));
		const c = document.createElement('canvas');
		c.width = 16;
		c.height = 9;
		const ctx = c.getContext('2d')!;
		ctx.drawImage(video, 0, 0, 16, 9);
		return [...ctx.getImageData(2, 2, 1, 1).data.slice(0, 3)].join(',');
	};
	return { duration: video.duration, cornerAt3s: await sample(3), cornerAt3_7s: await sample(3.7), info: [...document.querySelectorAll('aside p')].map((p) => p.textContent!.trim()).find((t) => t.includes('rendered in')) };
});
console.log(second);
if (second.cornerAt3s === second.cornerAt3_7s) problems.push('video background did not change between frames in the export');

}

step('retro effects change the frame and are deterministic');
await clickText('nav button', 'Style');
await waitText('Animation preset');
const frameHash = () =>
	page.evaluate(() => {
		const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Video preview"]')!;
		const c = document.createElement('canvas');
		c.width = 64;
		c.height = 36;
		const ctx = c.getContext('2d')!;
		ctx.drawImage(canvas, 0, 0, 64, 36);
		let h = 0;
		for (const v of ctx.getImageData(0, 0, 64, 36).data) h = (h * 31 + v) >>> 0;
		return h;
	});
await seekTo(firstStart + 0.9);
const plain = await frameHash();
await sliderByLabel('Scanlines', 0.8);
await sliderByLabel('Colour fringing', 0.8);
await sliderByLabel('Tape wear', 0.8);
await sliderByLabel('Beat sparks', 1);
await sliderByLabel('CRT curve', 0.8);
await sliderByLabel('Light trails', 0.8);
await seekTo(firstStart + 0.9);
const retroA = await frameHash();
await seekTo(firstStart + 2);
await seekTo(firstStart + 0.9);
const retroB = await frameHash();
console.log({ plain, retroA, retroB });
if (retroA === plain) problems.push('retro effects did not change the frame');
if (retroA !== retroB) problems.push('retro effects are not a pure function of time (frame differs after seeking away and back)');
await shot('08-retro');
for (const label of ['Scanlines', 'Colour fringing', 'Tape wear', 'Beat sparks', 'CRT curve', 'Light trails']) await sliderByLabel(label, 0);

step('background framing and grade');
const beforeGrade = await frameHash();
await sliderByLabel('Zoom', 2);
await sliderByLabel('Pan X', 1);
await sliderByLabel('Saturation', 0);
await seekTo(firstStart + 0.9);
await pause(400);
const afterGrade = await frameHash();
console.log({ beforeGrade, afterGrade });
if (beforeGrade === afterGrade) problems.push('background zoom/pan/saturation had no effect');
await shot('09-framing');

step('gradient fill and imported font');
await sliderByLabel('Gradient fill', 1);
const fontBytes = [...new Uint8Array(await Bun.file('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2').arrayBuffer())];
await page.evaluate((bytes) => {
	const input = document.querySelector<HTMLInputElement>('aside input[type=file][accept*=".ttf"]')!;
	const dt = new DataTransfer();
	dt.items.add(new File([new Uint8Array(bytes)], 'Smoke Display.woff2', { type: 'font/woff2' }));
	input.files = dt.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}, fontBytes);
await waitText('Font added');
const fontState = await page.evaluate(() => ({
	selected: document.querySelector<HTMLSelectElement>('#style-font')!.value,
	usable: document.fonts.check('400 40px "LF Smoke Display"'),
	chip: [...document.querySelectorAll('aside .chip')].some((c) => c.textContent!.includes('Smoke Display'))
}));
console.log(fontState);
if (fontState.selected !== 'LF Smoke Display' || !fontState.usable || !fontState.chip) problems.push(`imported font was not applied: ${JSON.stringify(fontState)}`);
await seekTo(firstStart + 0.9);
await shot('10-font-gradient');
await page.evaluate(() => document.querySelector<HTMLButtonElement>('aside .chip button')!.click());
await pause(300);
const fontGone = await page.evaluate(() => document.querySelector<HTMLSelectElement>('#style-font')!.value);
if (fontGone !== 'Inter Variable') problems.push(`removing the imported font left the style on ${fontGone}`);

step('snap to beats');
await clickText('nav button', 'Sync');
await clickText('button', 'Snap to beats');
await page.waitForFunction(() => /moved onto the nearest beat|already sits on a beat/.test(document.body.innerText), { timeout: 5000 }).catch(() => problems.push('Snap to beats reported nothing'));

step('storyboard editing');
await clickText('[role=tab]', 'Director');
await clickText('button', 'DIRECT');
await waitText('Storyboard');
const scenesBefore = await count('aside ol > li');
await seekTo(6);
await clickText('button', 'Split at playhead');
await pause();
const scenesSplit = await count('aside ol > li');
await page.evaluate(() => {
	const select = [...document.querySelectorAll<HTMLSelectElement>('aside ol select[aria-label$="animation"]')].find((s) => !s.disabled)!;
	select.value = 'kinetic';
	select.dispatchEvent(new Event('change', { bubbles: true }));
});
await pause();
const sceneAnim = await page.evaluate(() => [...document.querySelectorAll<HTMLSelectElement>('aside ol select[aria-label$="animation"]')].map((s) => s.value));
await page.evaluate(() => document.querySelector<HTMLButtonElement>('aside ol button[aria-label^="Merge scene 1"]')!.click());
await pause();
const scenesMerged = await count('aside ol > li');
console.log({ scenesBefore, scenesSplit, scenesMerged, sceneAnim });
if (scenesSplit !== scenesBefore + 1) problems.push(`splitting a scene gave ${scenesSplit} scenes from ${scenesBefore}`);
if (scenesMerged !== scenesSplit - 1) problems.push('merging scenes did not remove one');
if (!sceneAnim.includes('kinetic')) problems.push('a scene animation could not be set');
await page.evaluate(() => document.querySelector<HTMLButtonElement>('aside ol button[aria-label^="Play scene 1"]')!.click());
await pause(900);
const scenePlaying = await page.evaluate(() => document.querySelector('[aria-label="Pause"]') !== null);
if (!scenePlaying) problems.push('scene preview did not start playback');
await page.keyboard.press('Space');
await shot('11-storyboard');

step('custom frame size and preview quality');
await clickText('[role=tab]', 'Studio');
await clickText('nav button', 'Export');
await clickText('aside button', 'Custom');
await page.evaluate(() => {
	const set = (id: string, v: string) => {
		const input = document.querySelector<HTMLInputElement>(id)!;
		input.value = v;
		input.dispatchEvent(new Event('change', { bubbles: true }));
	};
	set('#out-w', '801');
	set('#out-h', '600');
});
await pause(400);
const customBadge = await page.evaluate(() => document.body.innerText.includes('802×600'));
if (!customBadge) problems.push('custom frame size 801x600 was not applied as 802x600');
const sizeHigh = (await canvasStats()).size;
await page.select('select[aria-label="Preview quality"]', 'draft');
await pause(400);
const sizeDraft = (await canvasStats()).size;
console.log({ sizeHigh, sizeDraft });
if (Number(sizeDraft.split('x')[0]) >= Number(sizeHigh.split('x')[0])) problems.push('draft preview quality did not lower the preview resolution');
await page.select('select[aria-label="Preview quality"]', 'high');

step('home: thumbnail, duplicate, export file');
await page.keyboard.down('Control');
await page.keyboard.press('s');
await page.keyboard.up('Control');
await pause(600);
await page.goto(APP, { waitUntil: 'networkidle0' });
await waitText('Projects');
const rowsBefore = await count('ul.surface > li');
const thumbMean = await page.evaluate(async () => {
	const img = document.querySelector<HTMLImageElement>('ul.surface img');
	if (!img?.src.startsWith('data:image/jpeg')) return -1;
	await img.decode();
	const c = document.createElement('canvas');
	c.width = 32;
	c.height = 18;
	const ctx = c.getContext('2d')!;
	ctx.drawImage(img, 0, 0, 32, 18);
	const data = ctx.getImageData(0, 0, 32, 18).data;
	let sum = 0;
	for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
	return sum / (data.length / 4) / 3;
});
const hasThumb = thumbMean > 3;
if (thumbMean < 0) problems.push('the project list shows no thumbnail for the saved project');
else if (!hasThumb) problems.push(`the project thumbnail is black (mean ${thumbMean.toFixed(1)})`);
await page.evaluate(() => document.querySelector<HTMLButtonElement>('ul.surface button[aria-label^="Duplicate"]')!.click());
await waitText('Duplicated as');
const rowsAfter = await count('ul.surface > li');
console.log({ rowsBefore, rowsAfter, hasThumb });
if (rowsAfter !== rowsBefore + 1) problems.push('duplicating a project did not add a row');
await shot('12-home');
// the copy must open with its own media
await clickText('ul.surface a', 'copy');
await page.waitForFunction(() => location.pathname.startsWith('/project/'));
// the transport only unlocks once the copy's own song blob has been decoded
await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('[aria-label="Play"]')?.disabled === false, { timeout: 60000 }).catch(() => problems.push('the duplicated project did not load its own copy of the song'));
await clickText('nav button', 'Media');
await waitText('Smoke Song.wav', 10000).catch(() => problems.push('the duplicated project does not list its song'));

console.log('\n== problems');
console.log(problems.length ? problems.join('\n') : 'none');
await page.close();
await browser.disconnect();
process.exit(problems.length ? 1 : 0);
