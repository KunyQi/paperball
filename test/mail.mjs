// The mail that stayed hidden: the same few steps again and again, in seven browsers at once, on a page that stutters. Takes 50 seconds.
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import { readFileSync } from 'node:fs';
const server = await serve(), old = process.argv[2] === 'v8';
let tries = 0, bad = 0;
await Promise.all([1,2,3,4,5,6,7].map(async n => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto(`${server.url}/?still&seed=1&hand=cookie,code`); await page.waitForFunction(() => window.crumple); await page.waitForTimeout(500);
  const r = await page.evaluate(async n => {
    const frame = () => new Promise(requestAnimationFrame), q = s => document.querySelector(s), out = []; let tries = 0; const until = performance.now() + 48000;
    let load = 0; (function burn() { const e = performance.now() + Math.random() * load; while (performance.now() < e); requestAnimationFrame(burn); })();
    const quiet = async () => { await frame(); await frame(); while (window.bin.busy) await frame(); };
    const see = e => getComputedStyle(e).visibility[0];
    while (performance.now() < until) {
      load = [60, 40, 60, 80][tries % 4]; tries++;
      const [a, b, c] = [1, 2, 3].map(i => q(`.middle [data-name=mail${i}]`)), box = q('.middle .inbox');
      b.click(); await quiet(); a.click(); box.querySelector('h2').click(); await quiet();
      window.bin.thrown.find(e => e.element === b).back(); await quiet();
      const s = see(a.parentNode) + see(b) + see(c);
      if (see(b) + see(c) !== 'vv') { const chain = []; for (let e = c; e !== document.body; e = e.parentElement) chain.push(`${e.localName}.${e.className} ${see(e)} [${e.getAttribute('style') ?? ''}] ${e.getAnimations().length}`); await new Promise(r => setTimeout(r, 1500)); out.push(`load ${load} ${s} later ${see(b)}${see(c)}\n  ` + chain.join('\n  ')); }
      for (const e of [...window.bin.thrown]) await e.back(); await quiet();
      const all = [a, b, c].map(see).join(''); if (all !== 'vvv') out.push(`all back: ${all}`);
    }
    return { tries, out };
  }, n);
  tries += r.tries; bad += r.out.length; if (r.out.length) console.log(r.out.slice(0, 2).join('\n')); await browser.close();
}));
console.log(tries, 'tries', bad, 'bad'); server.close();
