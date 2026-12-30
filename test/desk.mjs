// Pictures of the desk with other things on it each time. node test/desk.mjs [width] [height] [language] [seeds...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
mkdirSync('test/out', { recursive: true });
const [, , width = 1280, height = 800, locale = 'zh-CN', ...seeds] = process.argv;
const server = await serve();
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] });
await Promise.all((seeds.length ? seeds : ['1', '2', '3', '4']).map(async seed => {
  const page = await (await browser.newContext({ locale, viewport: { width: +width, height: +height } })).newPage();
  page.on('console', m => console.log(seed, m.type(), m.text())); page.on('pageerror', e => console.log(seed, 'ERROR', e.stack));
  await page.goto(`${server.url}/?still&seed=${seed}`);
  await page.waitForFunction(() => window.crumple);
  await page.screenshot({ path: `test/out/desk-${width}-${seed}.png`, fullPage: +width < 1021 });
}));
await browser.close(); server.close();
