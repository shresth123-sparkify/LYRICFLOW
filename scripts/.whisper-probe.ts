// WARNING: this loads a real Whisper model in a browser. On an 8 GB computer use only the "base" model
// and close other apps first: Whisper Small on the CPU ran this machine out of memory on 2026-11-12.
import puppeteer from 'puppeteer-core';
const [app, wavPath, model, lang = ''] = process.argv.slice(2);
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', protocolTimeout: 1_800_000 });
const page = await browser.newPage();
page.on('console', (m) => console.log('[page]', m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await page.goto(app, { waitUntil: 'networkidle0' });
const b64 = Buffer.from(await Bun.file(wavPath).arrayBuffer()).toString('base64');
const out = await page.evaluate(
	async (b64: string, model: string, lang: string) => {
		const { probeGpu } = await import('/src/lib/lyrics/local-models.ts');
		const { LocalWhisperTranscriber } = await import('/src/lib/lyrics/local.ts');
		const { encodeSpeechWav } = await import('/src/lib/audio/decode.ts');
		const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
		const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer);
		const wav = await encodeSpeechWav(buffer);
		const t = new LocalWhisperTranscriber({ localModel: model, language: lang });
		const t0 = performance.now();
		let last = '';
		try {
			const r = await t.transcribe(wav, undefined, (p: { text: string; fraction: number | null }) => {
				const line = `${p.text} ${p.fraction === null ? '' : Math.round(p.fraction * 10) * 10 + '%'}`;
				if (line !== last) console.log((last = line));
			});
			return { caps: await probeGpu(), availability: t.availability(), seconds: (performance.now() - t0) / 1000, duration: buffer.duration, language: r.language, note: r.note, wordLevel: r.wordLevel, lines: r.lines.map((l: any) => `${l.start?.toFixed(2)}-${l.end?.toFixed(2)} ${l.text} [${l.words?.length ?? '-'}]`) };
		} catch (err) {
			return { caps: await probeGpu(), error: String(err) };
		}
	},
	b64,
	model,
	lang
);
console.log(JSON.stringify(out, null, 1));
await page.close();
await browser.disconnect();
