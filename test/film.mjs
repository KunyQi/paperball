// Films an effect frame by frame on a fake clock and lays the frames out on one sheet, so motion can be judged from a still.
// CLIP=x,y,w,h films only that part.
// node test/film.mjs <page> <selector> <out.png> [step ms] [frames] [undo]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from './serve.mjs';
const [, , path = 'test/bench.html', selector = '#a', out = 'test/out/film.png', step = 60, count = 24, undo] = process.argv;
mkdirSync(dirname(out), { recursive: true });
const server = await serve();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: Number(process.env.DENSITY ?? 1) })).newPage();
page.on('console', m => console.log('page:', m.text())); page.on('pageerror', e => console.log('error:', e.message));
await page.goto(`${server.url}/${path}`);
await page.waitForFunction(() => window.crumple);
await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000); // without the pause it runs on by itself
await page.evaluate(([s]) => { window.ball = window.crumple(document.querySelector(s), { to: document.querySelector('#bin'), seed: Number(new URLSearchParams(location.search).get('seed') ?? 7) }); }, [selector]);
await page.waitForFunction(() => window.ball.state !== 'loading');
if (undo) { await page.clock.runFor(2500); await page.evaluate(() => { window.ball.undo(); }); }
const clip = process.env.CLIP?.split(',').map(Number);
const area = clip && { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } };
const shots = [];
for (let i = 0; i < Number(count); i++) { shots.push([i * step, (await page.screenshot({ type: 'jpeg', quality: 85, ...area })).toString('base64')]); await page.clock.runFor(Number(step)); }
console.log('state', await page.evaluate(() => window.ball.state), '| visibility', await page.evaluate(s => getComputedStyle(document.querySelector(s)).visibility, selector));
const sheet = await browser.newPage({ viewport: { width: 1800, height: 400 } });
await sheet.setContent(`<body style="margin:0;background:#222;font:12px sans-serif;color:#eee"><div style="display:grid;grid-template-columns:repeat(${process.env.COLS ?? 6},1fr);gap:4px;padding:4px">${shots.map(([t, d]) => `<figure style="margin:0"><img style="width:100%;display:block" src="data:image/jpeg;base64,${d}"><figcaption>${t} ms</figcaption></figure>`).join('')}</div>`);
await sheet.screenshot({ path: out, fullPage: true });
await browser.close(); server.close();
