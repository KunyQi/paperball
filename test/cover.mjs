// The picture that links to the demo show: docs/cover.png, 1200 x 630, in the middle of clearing the desk.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
const server = await serve();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--disable-lcd-text'] });
const page = await (await browser.newContext({ locale: 'en-US', viewport: { width: 2560, height: 1300 }, deviceScaleFactor: 10 / 9 })).newPage();
await page.goto(`${server.url}/?still&seed=5&hand=weather,photo,receipt,todo,stamp,cookie,fine,meeting,note,code,chart,sock,update`);
await page.waitForFunction(() => window.crumple);
await page.waitForTimeout(2500); await page.waitForFunction(() => !document.querySelector('.backstage')); // the page gets ready while it is idle
// Where things lie in this picture. Whatever is not named here goes into the bin first.
await page.addStyleTag({ content: `.tools, .inbox { display: none !important; } .middle { margin: 0; } .hero { position: absolute; left: 20px; top: 24px; width: 480px; }
  .place { left: 1300px !important; } ${Object.entries({ weather: [560, 26], fine: [590, 236], receipt: [856, 40], cookie: [30, 420], todo: [348, 404] }).map(([kind, [x, y]]) => `.place:has(> .${kind}) { left: ${x}px !important; top: ${y}px !important; }`).join(' ')}
  .bin { right: 26px; bottom: 16px; }` });
await page.setViewportSize({ width: 1080, height: 567 }); await page.waitForTimeout(400); // everything found a place in the large window
await page.evaluate(() => { let a = 5; Math.random = () => { a = (a * 48271) % 2147483647; return a / 2147483647; }; });
await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000); // without the pause it runs on by itself
const go = async ms => { for (let t = 0; t < ms; t += 20) await page.clock.runFor(20); };
const toss = async name => { await page.evaluate(name => document.querySelector(`.${name}`).click(), name); await new Promise(done => setTimeout(done, 200)); };
for (const name of ['note', 'meeting', 'update', 'photo', 'code', 'sock', 'stamp', 'chart']) { await toss(name); await go(120); }
await go(2600);
await toss('fine'); await go(230);
await page.screenshot({ path: 'docs/cover.png' });
await browser.close(); server.close();
