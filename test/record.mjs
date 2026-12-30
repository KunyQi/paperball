// Records the demo for the README on a fake clock, so every frame is exact however slow the machine is. Needs ffmpeg.
// node test/record.mjs <en-US|zh-CN> <output without extension>
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { serve } from './serve.mjs';

const [, , locale = 'en-US', out = 'docs/paperball'] = process.argv;
const FPS = 60, WIDTH = 1200, HEIGHT = 750;
const server = await serve();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--disable-lcd-text'] });
const page = await (await browser.newContext({ locale, viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 })).newPage();
page.on('pageerror', e => console.log('ERROR', e.message));
await page.goto(`${server.url}/?still&seed=97`); // a desk that shows well, in both languages
await page.waitForFunction(() => window.crumple);
await page.evaluate(() => {
  // The same throws every time.
  let a = 11; Math.random = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
  const hand = document.createElement('div');
  hand.innerHTML = '<svg width="30" height="36" viewBox="0 0 20 24"><path d="M2 1.5v17l4.4-4 2.9 6.8 3.4-1.4-2.9-6.7h6.1z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  hand.style.cssText = 'position:fixed;inset:0 auto auto 0;margin:0;border:0;padding:0;background:none;overflow:visible;pointer-events:none;filter:drop-shadow(0 2px 3px #0006)';
  hand.popover = 'manual';
  document.body.append(hand);
  hand.showPopover();
  let above = null;
  window.point = (x, y, down) => {
    const paper = document.querySelector('html > canvas');
    if (paper !== above) { above = paper; hand.hidePopover(); hand.showPopover(); } // a pointer is always on top
    hand.style.translate = `${x - 3}px ${y - 2}px`; hand.style.scale = down ? .82 : 1; };
  // Animations made by the browser follow the recording too.
  window.nudge = ms => { for (const n of document.getAnimations()) { if (n.at === undefined) { n.pause(); n.at = 0; } n.at += ms; if (n.at >= n.effect.getComputedTiming().endTime) n.finish(); else n.currentTime = n.at; } };
});
await page.waitForTimeout(2500); await page.waitForFunction(() => !document.querySelector('.backstage')); // the page gets ready while it is idle
const first = await page.locator('.cookie').boundingBox();
await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000); // without the pause it runs on by itself

// The camera starts close to the first sheet and follows the ball out. Times in seconds.
const CLOSE = { zoom: 1.75, x: first.x + first.width / 2, y: first.y + first.height / 2 };
const ease = (from, to) => `st(0,clip((t-${from})/${to - from},0,1));ld(0)*ld(0)*(3-2*ld(0))`;
const far = `(st(1,${ease(1.3, 1.95)});ld(1))`; // 0 close, 1 far
const zoom = `(${CLOSE.zoom}+(1-${CLOSE.zoom})*${far})`;
const middle = (at, whole) => `(${at}+(${whole / 2}-${at})*${far})`;
const camera = `scale=w='2*trunc(${WIDTH / 2}*${zoom}+0.5)':h='2*trunc(${HEIGHT / 2}*${zoom}+0.5)':eval=frame:flags=lanczos,`
  + `crop=${WIDTH}:${HEIGHT}:x='clip(${middle(CLOSE.x, WIDTH)}*${zoom}-${WIDTH / 2},0,iw-${WIDTH})':y='clip(${middle(CLOSE.y, HEIGHT)}*${zoom}-${HEIGHT / 2},0,ih-${HEIGHT})',split[c][b];[c]fps=30[a]`; // half the frames keep the animated picture small enough for a README
const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', `${FPS}`, '-c:v', 'mjpeg', '-i', '-', '-filter_complex', `[0]${camera}`,
  '-map', '[a]', '-c:v', 'libwebp_anim', '-quality', '64', '-compression_level', '4', '-loop', '0', `${out}.webp`,
  '-map', '[b]', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });

const start = await page.locator('#clear').boundingBox();
let x = start.x + start.width * .55, y = start.y + start.height * .6, frames = 0;
const shoot = async (down = false) => {
  await page.evaluate(([x, y, down]) => window.point(x, y, down), [x, y, down]);
  const picture = await page.screenshot({ type: 'jpeg', quality: 96 });
  if (!ffmpeg.stdin.write(picture)) await once(ffmpeg.stdin, 'drain');
  frames++;
  await page.evaluate(ms => window.nudge(ms), 1000 / FPS);
  await page.clock.runFor(Math.round(frames * 1000 / FPS) - Math.round((frames - 1) * 1000 / FPS));
};
const wait = async seconds => { for (let i = 0; i < Math.round(seconds * FPS); i++) await shoot(); };
const click = async (selector, seconds, index = 0) => {
  const box = await page.locator(selector).nth(index).boundingBox();
  const [x0, y0, x1, y1] = [x, y, box.x + box.width * .55, box.y + box.height * .6], n = Math.round(seconds * FPS);
  for (let i = 1; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t); x = x0 + (x1 - x0) * e; y = y0 + (y1 - y0) * e - Math.sin(Math.PI * t) * 22; await shoot(); }
  for (let i = 0; i < FPS / 15; i++) await shoot(true);
  await page.locator(selector).nth(index).click({ force: true });
  await new Promise(done => setTimeout(done, 150)); // taking the picture is real work, outside the fake clock
};

const quiet = async seconds => { await wait(.3); while (await page.locator('#clear').isDisabled()) await shoot(); await wait(seconds); };
await wait(.2);
await click('.cookie b', .45); await quiet(.05);
await click('#clear', .5); await quiet(.35);
await click('#clear', .2); await quiet(.4);
if (await page.evaluate(() => [...document.querySelectorAll('.place > .sheet, .inbox .row')].some(e => !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })))) throw new Error('something did not come back');
await click('#deal', .35); await quiet(.6);
await click('#deal', .2); await quiet(1.1);
ffmpeg.stdin.end();
await once(ffmpeg, 'close');
await browser.close(); server.close();
console.log(`${out}: ${frames} frames, ${(frames / FPS).toFixed(1)} s`);
