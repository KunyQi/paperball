// How close the demo comes to the refresh rate of the screen, and which functions ran in the frames that were missed.
// node test/frames.mjs [runs]   Set WIDTH, HEIGHT and SCALE to measure another window, WHY=1 to list what ran in each missed frame, SLOW=4 for a processor four times slower, DEAL=1 to deal new things twice instead of clearing the desk, PROFILE=<folder> to keep what the browser has compiled, as it does for a visitor who comes back.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';

const { WIDTH = 2560, HEIGHT = 1300, SCALE = 1, PROFILE } = process.env;
const server = await serve();
const setup = { channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11'] }, view = { locale: 'zh-CN', viewport: { width: +WIDTH, height: +HEIGHT }, deviceScaleFactor: +SCALE };
const browser = PROFILE ? await chromium.launchPersistentContext(PROFILE, { ...setup, ...view }) : await chromium.launch(setup);
for (let run = 0; run < (+process.argv[2] || 1); run++) {
  const page = await (PROFILE ? browser : await browser.newContext(view)).newPage();
  page.on('pageerror', e => console.log('ERROR', e.message));
  await page.goto(`${server.url}/?still&seed=${run + 1}`); await page.waitForFunction(() => window.crumple);
  const cdp = await page.context().newCDPSession(page);
  if (process.env.SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW });
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await page.waitForTimeout(2000); // time to read before the first click
  await cdp.send('Profiler.start');
  const zero = await page.evaluate(() => { function lighthouse() { const from = performance.now(); while (performance.now() - from < 6); return from; } return lighthouse(); });
  const card = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'); return c.getParameter(e.UNMASKED_RENDERER_WEBGL).split(',')[1]; });
  const button = await page.locator('#clear').boundingBox();
  await page.mouse.move(button.x + 20, button.y + 20);
  await page.waitForTimeout(300);
  if (process.env.DEAL) { const deal = await page.locator('#deal').boundingBox(); await page.mouse.move(deal.x + 20, deal.y + 20); }
  /** Notes the time of every frame, and whether paper was in motion in it, from a real click until all is quiet again. */
  const film = async done => {
    await page.evaluate(() => {
      const film = window.film = { beats: [], on: true };
      const beat = t => { film.beats.push([t, !!document.querySelector('html > canvas'), performance.now()]); if (film.on) requestAnimationFrame(beat); };
      requestAnimationFrame(beat);
      addEventListener('click', e => { film.click = e.timeStamp; }, { once: true, capture: true });
    });
    await page.waitForTimeout(100); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up();
    await page.waitForFunction(done, null, { polling: 200 }); await page.waitForTimeout(1500);
    return page.evaluate(() => { window.film.on = false; return window.film; });
  };
  const idle = () => !document.querySelector('#clear').disabled;
  const result = process.env.DEAL ? { deal: await film(idle), again: await film(idle) } : {
    clear: await film(() => document.body.classList.contains('empty') && !document.querySelector('#clear').disabled),
    back: await film(() => !window.bin.element.shadowRoot.querySelector('.pile button') && !document.querySelector('#clear').disabled),
  };
  const { profile } = await cdp.send('Profiler.stop');
  const node = new Map(profile.nodes.map(n => [n.id, n])), at = []; let t = profile.startTime;
  profile.samples.forEach((id, i) => { t += profile.timeDeltas[i]; at.push([t / 1000, node.get(id).callFrame.functionName || '(anonymous)']); });
  const offset = at.find(([, name]) => name === 'lighthouse')[0] - zero;
  if (!run) console.log(card.trim(), `${WIDTH}x${HEIGHT} at ${SCALE}x`);
  for (const key of Object.keys(result)) {
    const { beats, click } = result[key], first = beats.findIndex(([t, moving]) => t > click && moving), film = beats.slice(first);
    film[0] = [film[0][2]]; // the browser dates a frame from when it was due, not from when it got round to it
    const gaps = film.slice(1).map(([t], i) => t - film[i][0]), beat = [...gaps].sort((a, b) => a - b)[gaps.length >> 2];
    const lost = g => Math.max(Math.round(g / beat) - 1, 0), missed = gaps.reduce((n, g) => n + lost(g), 0);
    console.log(`${key.padEnd(5)} ${(1000 / beat).toFixed()} Hz, moving ${(film[0][0] - click).toFixed()} ms after the click, ${gaps.length} frames, missed ${missed} (${(missed / (missed + gaps.length) * 100).toFixed(1)} %), longest ${Math.max(...gaps).toFixed(1)} ms`);
    if (process.env.WHY) gaps.forEach((g, i) => {
      if (!lost(g)) return;
      const blame = {}; for (const [when, name] of at) if (when - offset >= film[i][0] && when - offset < film[i + 1][0]) blame[name] = (blame[name] ?? 0) + .2;
      console.log(`   ${(film[i][0] - click).toFixed().padStart(5)} ms: ${g.toFixed(1)} ms  ${Object.entries(blame).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([n, ms]) => `${n} ${ms.toFixed(1)}`).join(', ')}`);
    });
  }
  await page.context().close();
}
await browser.close(); server.close();
