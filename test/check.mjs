// Drives the library and the demo in a real browser. node test/check.mjs [part of a job's name]
import * as playwright from 'playwright-core';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serve } from './serve.mjs';
import { pour } from './heap.mjs';
import { apart, describe, noises } from './sound.mjs';
import { BENT, HELD, bump, crowd, dent, drop, forces, judge, knocks, missed, nearest, rebounds, throws, tip } from './physics.mjs';
import { DESKS, afresh, ajar, alike, beat, detour, differ, faults, litter, offbeat, outline, pairs, queue, rich, table, template, trace, unfolding, unlike, volley } from './variety.mjs';
import { STYLES, plan } from '../src/flight.js';
import { random } from '../src/maths.js';
import { OPENINGS, opening } from '../src/sheet.js';
import { ACTS, BACKS, back, stage } from '../clear.js';
import { dice } from '../widgets.js';

mkdirSync('test/out', { recursive: true });
const server = await serve(), elsewhere = await serve(); // a second origin that sends no CORS headers
// BROWSER: msedge (installed on every Windows machine), or chromium, firefox, webkit from `npx playwright-core install`.
const engine = process.env.BROWSER ?? 'msedge', blink = engine === 'msedge' || engine === 'chromium';
const CI = !!process.env.CI, patience = CI ? 10 : 1; // machines for rent draw without a graphics card and take their time
const browser = await playwright[blink ? 'chromium' : engine].launch({
  channel: engine === 'msedge' ? 'msedge' : undefined,
  args: !blink ? [] : ['--disable-lcd-text', ...(process.platform === 'win32' ? ['--enable-gpu', '--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'])],
  headless: !(CI && engine === 'firefox'), // it has no WebGL 2 on such a machine unless there is a screen, if only a pretended one
  firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.forbid-software': false },
});
let failed = 0;
{ // which machine this is, for whoever reads the log
  const page = await browser.newPage();
  console.log(engine, browser.version(), await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'); return gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'no WebGL 2'; }));
  await page.close();
}
const ok = (name, pass, detail = '') => { if (!pass) failed++; console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };

const opened = new AsyncLocalStorage(); // what a job opens is closed when it ends, or its pages go on drawing
async function open(url, options = {}, before) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, ...options }), page = await context.newPage();
  opened.getStore().push(context);
  page.setDefaultTimeout(9000 * patience);
  page.problems = [];
  page.on('pageerror', e => page.problems.push(e.message));
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall due to ReadPixels|Depth texture comparison/.test(m.text())) page.problems.push(m.text()); }); // Chromium without a graphics card, and what Firefox says about every soft shadow
  if (CI) await page.addInitScript(() => { // smooth edges cost four times the work where the processor has to draw them
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, options) { return get.call(this, kind, kind === 'webgl2' ? { ...options, antialias: false } : options); };
  });
  if (before) await page.addInitScript(before);
  await page.goto(url);
  await page.waitForFunction(() => window.crumple);
  return page;
}
/** The same with every one of them: at once, or one after the other where one page is all that the machine can draw. */
async function each(list, what) {
  if (!CI) return Promise.all(list.map(what));
  const all = []; for (const one of list) all.push(await what(one));
  return all;
}
/** Runs in the page before anything else. It gets its frames, its clock and its chances from here, and no other threads, so that a slow machine shows exactly what a fast one does, only later. */
const fed = () => {
  let waiting = [], now = 1000, a = 5; window.requestAnimationFrame = f => waiting.push(f); performance.now = () => now;
  window.beat = step => { const due = waiting; waiting = []; now += step; for (const f of due) f(now); return now; };
  Math.random = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
  window.Worker = class { constructor() { throw new Error('forbidden'); } };
};
/** From the next page on nothing leaves a dent in a ball that flies. */
const undented = page => page.route('**/src/dent.js', async route => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: (await answer.text()).replace(/export const sunk = .*/, 'export const sunk = () => 0;') }); });
/** Mean and share of clearly different pixels between two PNG screenshots. */
const compare = (page, a, b) => page.evaluate(async ([a, b]) => {
  const pixels = async data => { const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode(); return i; };
  const [m, n] = [await pixels(a), await pixels(b)], w = Math.min(m.width, n.width), h = Math.min(m.height, n.height);
  const [p, q] = [m, n].map(i => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, w, h).data; });
  let far = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 40) far++;
  return far / (p.length / 4);
}, [a.toString('base64'), b.toString('base64')]);

// The desk is different every time. HAND always holds the same few things, DESK is one of the full ones.
const DESK = '/?still&seed=1', HAND = `${DESK}&hand=cookie,fine,meeting,note,code`;
const idle = page => page.waitForFunction(() => !document.querySelector('#clear').disabled, null, { timeout: 15000 * patience });

/** Runs in the page. What lies on the desk, and what is wrong with where it lies. Tilted sheets may touch by a corner. */
function layout() {
  const box = e => { const q = e.getBoundingClientRect(), w = e.offsetWidth, h = e.offsetHeight; return { x: q.left + q.width / 2 - w / 2, y: q.top + q.height / 2 - h / 2, w, h, name: e.dataset.name ?? e.className }; };
  const small = [...document.querySelectorAll('.place > .sheet')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(box), wide = innerWidth > 1020;
  const fixed = [document.querySelector('.hero'), document.querySelector('.inbox'), ...(wide ? [document.querySelector('.bin'), ...document.querySelectorAll('.tools > :not([hidden])')] : [])].map(box);
  const wrong = [], hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > .5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > .5; // side by side is not on top
  small.forEach((a, i) => {
    for (const b of [...fixed, ...small.slice(i + 1)]) if (hit(a, b)) wrong.push(`${a.name} on ${b.name}`);
    if (a.x < 8 || a.x + a.w > innerWidth - 8 || a.y + scrollY < 8 || (wide && a.y + a.h > innerHeight)) wrong.push(`${a.name} outside`);
  });
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page scrolls sideways');
  return { names: small.map(a => a.name), wrong };
}

const only = process.argv[2] ?? '';
const jobs = { // the balls the bin practises with while the page is idle are inert
  async 'demo: throw, take back, keyboard'() {
    const page = await open(server.url + HAND);
    await page.mouse.move(640, 790); await page.waitForTimeout(300);
    const before = await page.screenshot();
    for (const name of ['hero', 'fine', 'mail2']) {
      const piece = page.locator(`[data-name=${name}]`);
      await piece.dblclick({ timeout: 3000 }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('#clear').disabled);
    }
    ok('three sheets give three balls, double clicks included', await page.locator('.pile button:not([inert])').count() === 3);
    ok('thrown sheets are hidden and the mail list closed up', await page.evaluate(() => getComputedStyle(document.querySelector('[data-name=hero]')).visibility === 'hidden' && document.querySelector('[data-name=mail2]').closest('li').hidden));
    ok('nothing is left over the page', await page.evaluate(() => !document.querySelector('html > canvas, html > iframe')));
    await page.locator('.pile button:not([inert])').nth(1).click();
    await page.locator('.pile button:not([inert])').first().focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])').length === 1);
    await page.locator('.pile button:not([inert])').click();
    await page.waitForFunction(() => !document.querySelector('#clear').disabled);
    await page.mouse.move(640, 790); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(300);
    const change = await compare(page, before, await page.screenshot());
    ok('after taking everything back the page looks as before', change < 0.0005, `${(change * 100).toFixed(3)}% of pixels differ`);
    ok('no inline styles left behind', await page.evaluate(() => [...document.querySelectorAll('[data-name]')].every(p => !p.style.visibility)));
    await page.locator('[data-name=note]').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])').length === 1);
    ok('Enter throws the focused sheet', true);
    ok('demo ran without errors', !page.problems.length, page.problems.join(' | '));
  },
  async 'demo: the inbox is a sheet too'() {
    const page = await open(server.url + HAND), row = n => page.locator(`[data-name=mail${n}]`), title = page.locator('.middle .inbox h2');
    const state = () => page.evaluate(() => ({ balls: window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])').length, inbox: getComputedStyle(document.querySelector('.inbox')).visibility, mail: [...document.querySelectorAll('.middle .row')].map(e => +e.checkVisibility({ visibilityProperty: true })).join('') }));
    const is = async (name, balls, inbox, mail) => { const s = await state(), pass = s.balls === balls && s.inbox === inbox && s.mail === mail;
      if (!pass) s.thrown = await page.evaluate(() => [...window.bin.thrown.map(e => `${e.element.dataset.name} ${e.ball?.state}`), ...[...document.querySelectorAll('.row')].map(e => `${e.dataset.name} ${e.closest('li').hidden ? 'out' : 'in'} ${e.style.visibility}`)]);
      if (!pass) { await page.waitForTimeout(1000); s.later = (await state()).mail; } // for good, or only for a moment?
      ok(`inbox: ${name}`, pass, JSON.stringify(s)); };
    await page.mouse.move(640, 790); await page.waitForTimeout(300);
    const before = await page.screenshot();
    await title.click(); await page.waitForTimeout(50); await idle(page);
    await is('one click on its heading throws it away, mail and all', 1, 'hidden', '000');
    await page.locator('.pile button:not([inert])').click(); await page.waitForTimeout(50); await idle(page);
    await is('and the ball brings everything back', 0, 'visible', '111');
    await page.mouse.move(640, 790); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(300);
    ok('inbox: which then looks as before', await compare(page, before, await page.screenshot()) < .0005);
    await row(2).dblclick({ timeout: 3000 }).catch(() => {}); await idle(page);
    await is('two clicks on a mail throw only that mail', 1, 'visible', '101');
    // Pressed on a mail that has gone before the button is let go: a browser then calls it a click on what holds the mails.
    const press = await row(1).boundingBox();
    await page.mouse.move(press.x + 60, press.y + press.height / 2); await page.mouse.down();
    await page.evaluate(() => { document.querySelector('[data-name=mail1]').closest('li').hidden = true; });
    await page.mouse.up(); await page.waitForTimeout(100); await idle(page);
    await is('a press that outlives its mail throws nothing', 1, 'visible', '001');
    await page.evaluate(() => { document.querySelector('[data-name=mail1]').closest('li').hidden = false; });
    // While a mail is still leaving, the inbox waits for it, or the picture would have a hole.
    await page.evaluate(() => { document.querySelector('[data-name=mail1]').click(); document.querySelector('.inbox h2').click(); }); await page.waitForTimeout(50);
    const held = await state(); await idle(page);
    ok('inbox: waits for the mail that is just leaving', held.inbox === 'visible', JSON.stringify(held));
    await is('then three balls lie in the bin', 3, 'hidden', '000');
    // The mail thrown first is asked back while the inbox is in the bin: the inbox has to come first.
    const order = await page.evaluate(async () => {
      const seen = [], sees = e => e.checkVisibility({ visibilityProperty: true }), inbox = document.querySelector('.inbox'), mail = document.querySelector('[data-name=mail2]');
      [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].find(b => !/Inbox/.test(b.ariaLabel)).click();
      while (!sees(mail)) { if (sees(inbox) && !seen.length) seen.push('inbox'); await new Promise(requestAnimationFrame); }
      return [...seen, 'mail'].join();
    });
    await idle(page);
    ok('inbox: a mail called back brings the inbox first', order === 'inbox,mail', order);
    await is('and only what was asked for', 1, 'visible', '011');
    // Back and away again at the same moment.
    await page.evaluate(() => { window.bin.element.shadowRoot.querySelector('.pile button:not([inert])').click(); document.querySelector('.inbox h2').click(); }); await page.waitForTimeout(50); await idle(page);
    await is('a mail on its way back is in it when it goes', 1, 'hidden', '000');
    await page.click('#language'); await page.locator('.pile button:not([inert])').click(); await page.waitForTimeout(50); await idle(page);
    await is('comes back in another language', 0, 'visible', '111');
    await page.locator('.middle .inbox h2 button').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(50); await idle(page);
    await is('Enter throws it as well', 1, 'hidden', '000');
    await page.click('#clear'); await page.waitForTimeout(50); await idle(page);
    ok('inbox: clearing the rest leaves nothing at all', await page.evaluate(() => document.body.classList.contains('empty') && ![...document.querySelectorAll('.desk .sheet, .row')].some(e => e.checkVisibility({ visibilityProperty: true }))));
    await page.click('#clear'); await page.waitForTimeout(50); await idle(page);
    await is('and all comes back', 0, 'visible', '111');
    ok('inbox: no errors', !page.problems.length, page.problems.join(' | '));
  },
  async 'demo: the list closes up without a jump'() {
    const page = await open(server.url + HAND);
    /** Follows the lower edge of the inbox, as it is drawn, and the rows in it, in every frame until all is quiet. */
    const film = (name, act, most, gap = 0) => page.evaluate(`(async () => {
      const box = document.querySelector('.inbox'), seen = [], from = performance.now(); let quiet = 0;
      const beat = async () => { const now = await new Promise(requestAnimationFrame), rows = [...box.querySelectorAll('li:has(> .row):not([hidden])')], edge = box.querySelector('.edge').getBoundingClientRect().bottom; seen.push([now, edge, rows.length ? rows.at(-1).getBoundingClientRect().bottom : edge]); return edge; };
      await beat(); (${act})();
      for (let was; quiet < 20 && performance.now() - from < ${12000 * patience};) {
        const edge = await beat();
        quiet = document.querySelector('#clear').disabled || edge !== was ? 0 : quiet + 1; was = edge;
      }
      const speed = seen.slice(1).map(([t, y], i) => (y - seen[i][1]) / (t - seen[i][0]));
      return { fastest: Math.max(...speed.map(Math.abs)), jerk: Math.max(...speed.slice(1).map((v, i) => Math.abs(v - speed[i]) / (seen[i + 2][0] - seen[i][0]) * 2)), way: Math.max(...seen.map(s => s[1])) - Math.min(...seen.map(s => s[1])), apart: Math.max(...seen.filter((_, i) => ${most} < 2 || i > seen.length - 10).map(s => Math.abs(s[1] - s[2]))) };
    })()`).then(r => ok(`list: ${name}`, Math.abs(r.way - 61 * most) < 4 && r.fastest < .45 * most && r.jerk < .035 * most && (CI && gap ? r.apart > 5 && r.apart < gap + .6 : Math.abs(r.apart - gap) < .6), `${r.way.toFixed(0)} px, at most ${r.fastest.toFixed(2)} px a ms, speed changes by at most ${r.jerk.toFixed(3)} a ms, edge and last row ${r.apart.toFixed(1)} px apart`));
    await film('three mails become two', `() => document.querySelector('[data-name=mail2]').click()`, 1);
    await film('two become three', `() => window.bin.element.shadowRoot.querySelector('.pile button:not([inert])').click()`, 1);
    await film('the last one goes', `() => document.querySelector('[data-name=mail3]').click()`, 1, 61); // blank paper, which then closes up
    await film('and comes back', `() => window.bin.element.shadowRoot.querySelector('.pile button:not([inert])').click()`, 1, 61);
    await film('two thrown at once', `() => { document.querySelector('[data-name=mail2]').click(); setTimeout(() => document.querySelector('[data-name=mail1]').click(), 60); }`, 2);
    await film('two taken back at once', `() => { const [a, b] = window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])'); a.click(); setTimeout(() => b.click(), 120); }`, 2);
    ok('list: nothing of it is left behind', await page.evaluate(() => !document.querySelector('.inbox').getAnimations({ subtree: true }).length) && !page.problems.length, page.problems.join(' | '));
  },
  async 'demo: clear the desk, speed'() {
    const page = await open(server.url + DESK, {}, () => {
      const raf = window.requestAnimationFrame.bind(window);
      window.work = []; window.gaps = []; let last = 0;
      window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); if (f.name !== 'tick') return; window.work.push(performance.now() - a); if (last && t - last < 200) window.gaps.push(t - last); last = t; });
    });
    await page.waitForTimeout(2500); // the page gets ready while it is idle
    const sheets = await page.locator('[data-name]').count();
    await page.click('#clear');
    await page.waitForFunction(() => document.body.classList.contains('empty') && !document.querySelector('#clear').disabled);
    const stats = await page.evaluate(() => { const s = [...window.work].sort((a, b) => a - b), g = [...window.gaps].sort((a, b) => a - b); return { frames: s.length, median: s[s.length >> 1], p95: s[Math.floor(s.length * .95)], max: s.at(-1), gap: g[g.length >> 1], gap95: g[Math.floor(g.length * .95)], missed: g.reduce((n, v) => n + Math.max(Math.round(v / g[g.length >> 1]) - 1, 0), 0) / g.length }; });
    const budget = CI ? 1000 : 1000 / 240; // shared runners draw without a graphics card, which says nothing about speed
    ok(`clearing ${sheets} sheets takes under ${budget.toFixed(1)} ms per frame, enough for 240 a second`, stats.p95 < budget, `${stats.frames} frames, work per frame: median ${stats.median.toFixed(1)} ms, p95 ${stats.p95.toFixed(1)} ms, worst ${stats.max.toFixed(1)} ms; frame gap median ${stats.gap.toFixed(1)}, p95 ${stats.gap95.toFixed(1)} ms`);
    if (!CI) ok('hardly a frame is missed at the rate of this screen', stats.missed < .02, `${(1000 / stats.gap).toFixed()} Hz, ${(stats.missed * 100).toFixed(1)} % missed`);
    await page.click('#clear');
    await page.waitForFunction(() => !window.bin.element.shadowRoot.querySelector('.pile button:not([inert])') && !document.querySelector('#clear').disabled);
    ok('put it all back returns every sheet', await page.evaluate(() => [...document.querySelectorAll('[data-name]')].every(p => p.checkVisibility({ visibilityProperty: true }))));
    ok('clearing ran without errors', !page.problems.length, page.problems.join(' | '));
  },
  // Twenty sheets at once are far more sums than fit between two frames, so the page must not do them itself.
  async 'demo: clear a large desk while the computer is busy, speed'() {
    if (!blink || CI) return; // only this one can be slowed down, and without a graphics card everything is slow
    const page = await open(server.url + DESK, { viewport: { width: 2560, height: 1300 } }, () => {
      const raf = window.requestAnimationFrame.bind(window); window.work = []; window.gaps = []; let last = 0;
      window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); if (f.name === 'tick') window.work.push(performance.now() - a); });
      raf(function look(t) { if (last) window.gaps.push(t - last); last = t; raf(look); });
    });
    await page.waitForTimeout(3000);
    const sheets = await page.locator('[data-name]').count(), slow = 3;
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.evaluate(() => { window.work = []; window.gaps = []; });
    await page.click('#clear', { delay: 90 });
    await page.waitForFunction(() => document.body.classList.contains('empty') && !document.querySelector('#clear').disabled);
    const { work, gaps } = await page.evaluate(() => ({ work: window.work.sort((a, b) => a - b), gaps: window.gaps.sort((a, b) => a - b) })), usual = gaps[gaps.length >> 1];
    const p95 = work[Math.floor(work.length * .95)], lost = gaps.reduce((sum, gap) => sum + (gap > usual * 1.7 ? gap - usual : 0), 0) / gaps.reduce((sum, gap) => sum + gap, 0);
    ok(`clearing ${sheets} sheets on a processor ${slow} times slower hardly holds up the page`, p95 < 1000 / 240 && lost < .6, `work per frame: p95 ${p95.toFixed(1)} ms, worst ${work.at(-1).toFixed(1)} ms; ${(1000 / usual).toFixed()} Hz, worst gap ${gaps.at(-1).toFixed()} ms, ${(lost * 100).toFixed()} % of the time lost`);
    ok('a large desk is cleared without errors', !page.problems.length, page.problems.join(' | '));
  },
  async 'the same ball with other threads, without them, and when they break off'() {
    const ways = {
      with: () => {},
      without: () => { window.Worker = class { constructor() { throw new Error('forbidden'); } }; },
      refused: () => { window.Worker = class extends EventTarget { constructor() { super(); setTimeout(() => this.onerror(new Event('error')), 20); } postMessage() {} terminate() {} }; },
      broken: () => { const { Worker } = window; window.all = []; window.Worker = class extends Worker { constructor(...a) { super(...a); window.all.push(this); } }; },
    };
    const found = await each(Object.entries(ways), async ([way, change]) => {
      const page = await open(`${server.url}/test/bench.html`, {}, change);
      const result = await page.evaluate(async way => {
        await (await import('/src/index.js')).prepare(); // so that the threads are there
        const card = document.querySelector('#a'), ball = window.crumple(card, { seed: 11, sound: true, flight: 'lob', to: () => ({ x: 900, y: 600, diameter: 90 }) }), wait = ms => new Promise(done => setTimeout(done, ms));
        const fail = async phase => { while (ball.state !== phase) await wait(4); await wait(150); for (const worker of window.all) worker.onerror(new Event('error', { cancelable: true })); };
        if (way === 'broken') await fail('crumpling');
        await ball.finished;
        const outline = ball.outline().map(n => n.toFixed(2)).join();
        await ball.undo(card, { opening: 'middle' });
        return { outline, state: ball.state, there: card.checkVisibility({ visibilityProperty: true }) };
      }, way);
      return { way, ...result, problems: page.problems.filter(p => !p.includes('404')) };
    });
    ok('threads: the ball looks the same whoever does the sums', found.every(r => r.outline === found[0].outline), found.map(r => `${r.way} ${r.outline.slice(0, 24)}`).join(' | '));
    ok('threads: it comes back every time, without errors', found.every(r => r.state === 'flat' && r.there && !r.problems.length), found.map(r => `${r.way} ${r.state} ${r.there} ${r.problems.join()}`).join(' | '));
  },
  // The paper keeps its own time, 120 steps a second. On a faster screen every other frame would show the old shape again.
  async 'the shape moves in every frame of a 240 Hz screen'() {
    const page = await open(`${server.url}/test/bench.html`, {}, () => {
      let waiting = []; window.requestAnimationFrame = f => { waiting.push(f); return waiting.length; };
      window.beat = t => { const now = waiting; waiting = []; for (const f of now) f(t); return now.length; };
    });
    const uneven = await page.evaluate(async () => {
      const card = document.querySelector('#a'), result = {}, small = new OffscreenCanvas(320, 200).getContext('2d', { willReadFrequently: true });
      const ball = window.crumple(card, { seed: 4, to: () => ({ x: 900, y: 600, diameter: 90 }) });
      while (ball.state === 'loading') await new Promise(r => setTimeout(r, 5));
      let t = performance.now();
      const film = async phase => {
        const change = []; let last = null;
        while (ball.state === phase) {
          t += 1000 / 240; window.beat(t);
          const canvas = document.querySelector('html > canvas'); if (!canvas) break;
          small.clearRect(0, 0, 320, 200); small.drawImage(canvas, 0, 0, 640, 400, 0, 0, 320, 200);
          const now = small.getImageData(0, 0, 320, 200).data; let sum = 0;
          if (last) { for (let i = 0; i < now.length; i++) sum += Math.abs(now[i] - last[i]); change.push(sum / now.length); }
          last = now; await null;
        }
        // Even motion changes about as much from one frame to the next as from that to the one after.
        const steps = change.slice(4, -4).map((v, i, all) => i ? Math.abs(v - all[i - 1]) / (v + all[i - 1] || 1) : 0).sort((a, b) => a - b);
        return { frames: change.length, still: change.slice(0, -2).filter(v => !v).length, // in the last two it lies flat already, but for less than a shade of grey
          jerk: steps[steps.length >> 1] };
      };
      result.crumple = await film('crumpling'); while (ball.state === 'flying') { t += 1000 / 240; window.beat(t); await null; }
      await ball.finished; const back = ball.undo(); await null; while (ball.state !== 'unfolding') { t += 1000 / 240; window.beat(t); await new Promise(r => setTimeout(r)); }
      result.unfold = await film('unfolding'); await back; return result;
    });
    for (const [name, { frames, still, jerk }] of Object.entries(uneven)) ok(`${name}: every frame moves on evenly`, frames > 150 && !still && jerk < .15, `${frames} frames, ${still} without change, unevenness ${jerk.toFixed(2)}`);
  },
  async 'pictures match the page'() {
    const page = await open(server.url + HAND, { deviceScaleFactor: 2 });
    const worst = [], names = await page.evaluate(async () => Object.keys((await import('/widgets.js')).kinds));
    await page.addStyleTag({ content: '.inbox { clip-path: none !important; } .sheet, .inbox { rotate: none !important; } .sheet, .inbox, .torn::before { box-shadow: none !important; } .bin, .tools, .place { display: none !important; }' });
    for (const name of ['hero', 'mail1', 'inbox', ...names]) {
      const box = await page.evaluate(async name => {
        const { dice, kinds } = await import('/widgets.js'), kind = kinds[name];
        window.shown?.remove();
        let e = document.querySelector(`.middle [data-name=${name}]`);
        if (kind) {
          e = document.querySelector('.desk').appendChild(document.createElement('section'));
          e.className = `sheet small ${name}${kind.cut ? ' cut' : ''}${kind.torn ? ' torn' : ''}`;
          e.innerHTML = kind.make(dice(name.length), en => en);
        }
        window.shown = e;
        const { width, height } = getComputedStyle(e);
        e.style.cssText = `position:fixed;z-index:999;left:20px;top:20px;width:${width};height:${height}`;
        return { width: Math.floor(parseFloat(width)), height: Math.floor(parseFloat(height)) };
      }, name);
      const real = await page.screenshot({ clip: { x: 20, y: 20, ...box } });
      const copy = await page.evaluate(async () => {
        const { capture } = await import('/src/capture.js'), mat = getComputedStyle(document.body).backgroundColor;
        const c = await capture(window.shown, 2), out = document.createElement('canvas'); out.width = c.width; out.height = c.height;
        const g = out.getContext('2d'); g.fillStyle = mat; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0);
        return out.toDataURL().split(',')[1];
      });
      if (process.env.KEEP) { writeFileSync(`test/out/${name}-page.png`, real); writeFileSync(`test/out/${name}-copy.png`, Buffer.from(copy, 'base64')); }
      worst.push([name, await compare(page, real, Buffer.from(copy, 'base64'))]);
    }
    const wrapped = await page.evaluate(async () => {
      const { capture } = await import('/src/capture.js');
      const bad = [];
      for (let i = 0; i < 12; i++) {
        const tag = document.createElement('div');
        tag.style.cssText = 'position:absolute;left:0;top:0;background:#fff;color:#000;font:16px/20px serif;padding:0 3px;border:1px solid #fff' + (i % 2 ? ';box-sizing:border-box' : '');
        tag.textContent = 'one two ' + 'i'.repeat(i + 1);
        document.body.append(tag);
        const c = await capture(tag, 1), p = c.getContext('2d').getImageData(c.width - 14, 0, 11, c.height).data;
        if (!p.some((v, k) => k % 4 === 0 && v < 128)) bad.push(tag.getBoundingClientRect().width); // the last word is missing from the end of the line
        tag.remove();
      }
      return bad;
    });
    ok('text that just fits does not wrap in the picture', !wrapped.length, `wrapped at widths ${wrapped.map(w => w.toFixed(2)).join(', ') || 'none'}`);
    worst.sort((a, b) => b[1] - a[1]);
    ok(`the pictures of all ${worst.length} kinds of sheet look like the real ones`, worst.every(([, d]) => d < (process.platform === 'win32' ? .005 : .05)), // on Linux a page at twice the size sets its lines half a pixel higher or lower than the same page at its own size
      worst.slice(0, 5).map(([n, d]) => `${n} ${(d * 100).toFixed(2)}%`).join(', '));
  },
  async 'web fonts, images, form fields'() {
    const page = await open(`${server.url}/test/bench.html`);
    const font = readFileSync(['C:/Windows/Fonts/impact.ttf', '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'].find(existsSync)).toString('base64');
    const r = await page.evaluate(async ([font, other]) => {
      const { capture } = await import('/src/capture.js');
      const style = document.createElement('style');
      style.textContent = `@font-face{font-family:"Test Face";src:url(data:font/ttf;base64,${font})}`;
      document.head.append(style); await document.fonts.load('40px "Test Face"');
      const make = html => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:20px;top:400px;width:300px;height:80px;background:#fff'; d.innerHTML = html; document.body.append(d); return d; };
      const ink = async d => { const c = await capture(d, 1), p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, red = 0; for (let i = 0; i < p.length; i += 4) { if (p[i] + p[i + 1] + p[i + 2] < 200) n++; if (p[i] > 180 && p[i + 1] < 80) red++; } return { n, red }; };
      const face = await ink(make('<span style="font:40px \'Test Face\',serif">Hamburg</span>')), plain = await ink(make('<span style="font:40px serif">Hamburg</span>'));
      const box = document.createElement('canvas'); box.width = 60; box.height = 60; const g = box.getContext('2d'); g.fillStyle = 'red'; g.fillRect(0, 0, 60, 60);
      const same = make('<img width=60 height=60>'); same.firstChild.src = box.toDataURL(); await same.firstChild.decode();
      const live = make(''); live.append(box);
      const foreign = make(`<img width=60 height=60 src="${other}/test/pixel.svg"><b>still here</b>`);
      return { face: face.n, plain: plain.n, image: (await ink(same)).red, canvas: (await ink(live)).red, foreign: (await ink(foreign)).n };
    }, [font, elsewhere.url]);
    ok('web fonts are drawn', r.face > r.plain * 1.2, `${r.face} dark pixels against ${r.plain} in the fallback font`);
    ok('images and canvases are drawn', r.image === 3600 && r.canvas === 3600, `${r.image}, ${r.canvas}`);
    ok('an image from another site is left out and the rest survives', r.foreign > 50, `${r.foreign} text pixels`);
  },
  async 'rotated and scaled elements start in place'() {
    const page = await open(`${server.url}/test/bench.html`);
    await page.evaluate(() => { const a = document.querySelector('#a'); a.style.cssText = 'rotate:14deg;scale:1.15;box-shadow:none;border-radius:0'; a.parentElement.style.transform = 'translate(30px,20px)'; });
    const before = await page.screenshot();
    await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000); // without the pause it runs on by itself
    await page.evaluate(() => { window.ball = window.crumple(document.querySelector('#a'), { seed: 3 }); });
    await page.waitForFunction(() => window.ball.state === 'crumpling');
    await page.clock.runFor(17);
    const change = await compare(page, before, await page.screenshot());
    ok('first frame lies on top of the tilted element', change < 0.01, `${(change * 100).toFixed(2)}% of pixels differ`);
  },
  async 'a place that moves while the ball is on its way back'() {
    const page = await open(`${server.url}/test/bench.html`);
    const r = await page.evaluate(async () => {
      const card = document.createElement('div'); card.style.cssText = 'position:fixed;left:120px;top:160px;width:180px;height:110px;background:#c33'; document.body.append(card);
      const ball = window.crumple(card, { seed: 3, to: () => ({ x: 900, y: 600, diameter: 50 }) }); await ball.finished;
      const eye = Object.assign(document.createElement('canvas'), { width: 320, height: 200 }).getContext('2d', { willReadFrequently: true }), path = [];
      // A size is reported after the paper has been drawn and before the frame is over, which is when it can be read.
      const probe = document.body.appendChild(document.createElement('i')); probe.style.cssText = 'position:fixed;height:1px'; let wide = 1, drawn;
      new ResizeObserver(() => drawn?.()).observe(probe);
      const frame = () => new Promise(done => requestAnimationFrame(t => { drawn = () => done(t); probe.style.width = `${wide = 3 - wide}px`; }));
      await frame();
      const back = ball.undo(); let done = false; back.then(() => { done = true; });
      setTimeout(() => card.animate({ translate: ['0 0', '0 120px'] }, { duration: 300, fill: 'forwards' }), 120);
      while (!done) {
        const t = await frame(), paper = document.querySelector('html > canvas'); if (!paper) continue;
        eye.clearRect(0, 0, 320, 200); eye.drawImage(paper, 0, 0, 320, 200);
        const { data } = eye.getImageData(0, 0, 320, 200); let x = 0, y = 0, n = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 240) { n++; x += (i >> 2) % 320; y += Math.floor((i >> 2) / 320); }
        if (n) path.push([t, x / n * innerWidth / 320, y / n * innerHeight / 200, ball.state, ...ball.pose().center]);
      }
      const steps = path.slice(1).map((p, i) => Math.hypot(p[1] - path[i][1], p[2] - path[i][2]) / Math.max(p[0] - path[i][0], 4)), turn = path.findIndex(p => p[3] === 'unfolding');
      return { frames: path.length, fastest: Math.max(...steps), landing: Math.max(...steps.slice(Math.max(turn - 3, 0), turn + 3)), y: path.at(-1)[2], past: Math.min(...path.slice(turn).map(([, , , , x, y]) => Math.hypot(x - 210, y - 215))) };
    });
    ok('nothing leads the ball there: it skids to where the place was', r.past < 12, `${r.past.toFixed(1)} px past that at the nearest, and it is 120 px farther down by then`);
    ok('and the sheet unfolds where the element is by then, without a jump', r.frames > 30 && r.fastest < 7 && r.landing < 3.5 && Math.abs(r.y - 335) < 8, `${r.frames} frames, at most ${r.fastest.toFixed(1)} px a ms, ${r.landing.toFixed(1)} on arrival, comes to rest at ${r.y.toFixed(0)} px`);
  },
  async 'open dialogs, default target, scrolling'() {
    const page = await open(`${server.url}/test/bench.html`);
    const r = await page.evaluate(async () => {
      const dialog = document.createElement('dialog'); dialog.innerHTML = '<p>Delete this?</p>'; document.body.append(dialog); dialog.showModal();
      const ball = window.crumple(dialog);
      while (ball.state === 'loading') await new Promise(requestAnimationFrame);
      const above = document.querySelector('html > canvas').matches(':popover-open');
      document.body.style.height = '3000px';
      await ball.lifted; dialog.close(); await ball.finished;
      const second = window.crumple(document.querySelector('#a')); scrollTo(0, 60); await second.finished; await second.undo();
      return { above, state: ball.state, back: second.state, seen: document.querySelector('#a').checkVisibility({ visibilityProperty: true }) };
    });
    ok('is drawn above an open dialog', r.above && r.state === 'landed', r.state);
    ok('without a target it falls away and can still be undone after scrolling', r.back === 'flat' && r.seen, r.back);
    ok('no errors', !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  async 'undo onto a new element, hidden tab, huge element'() {
    const page = await open(`${server.url}/test/bench.html`);
    const r = await page.evaluate(async () => {
      const seen = e => e.checkVisibility({ visibilityProperty: true });
      const old = document.querySelector('#a'), ball = window.crumple(old, { to: document.querySelector('#bin') });
      await ball.lifted; const fresh = old.cloneNode(true); old.remove(); await ball.finished;
      document.body.append(fresh); const back = ball.undo(fresh), hidden = !seen(fresh); await back;
      const swap = { hidden, seen: seen(fresh), same: ball.element === fresh, state: ball.state };

      const again = window.crumple(fresh); await new Promise(r => setTimeout(r, 300));
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
      const left = await Promise.race([again.finished.then(() => again.state), new Promise(r => setTimeout(r, 500, 'stuck'))]);
      const quiet = document.createElement('p'); quiet.textContent = 'x'; document.body.append(quiet);
      const asleep = await Promise.race([window.crumple(quiet).finished.then(b => b.state), new Promise(r => setTimeout(r, 500, 'stuck'))]);
      delete document.hidden; await again.undo();

      const tall = document.createElement('div'); tall.style.cssText = 'position:absolute;top:0;left:0;width:900px;height:12000px;background:#fff'; document.body.append(tall);
      const big = window.crumple(tall); await big.finished;
      return { swap, left, asleep, after: again.state, big: big.state };
    });
    ok('unfolds onto the element a framework made anew', r.swap.hidden && r.swap.seen && r.swap.same && r.swap.state === 'flat', JSON.stringify(r.swap));
    ok('leaving the tab finishes at once, and it still unfolds', r.left === 'landed' && r.after === 'flat', `${r.left}, ${r.after}`);
    ok('in a hidden tab nothing waits for frames', r.asleep === 'faded', r.asleep);
    ok('an element 12000 px tall works', r.big === 'landed' && !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  async 'the page introduces itself, quietly'() {
    const page = await open(server.url);
    await page.waitForSelector('.pile button:not([inert])');
    ok('one sheet throws itself, without a sound warning', !page.problems.length, page.problems.join(' | '));
    const other = await open(server.url);
    await other.keyboard.press('Shift'); await other.waitForTimeout(3600); // a click may hit a sheet that is just coming in
    ok('but not once the visitor has started', await other.locator('.pile button:not([inert])').count() === 0);
  },
  async 'graphics card lost in mid-air'() {
    const page = await open(`${server.url}/test/bench.html`, {}, () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { const c = get.call(this, kind, ...rest); if (kind === 'webgl2') window.gl = c; return c; };
    });
    const r = await page.evaluate(async patience => {
      const ball = window.crumple(document.querySelector('#a'), { to: document.querySelector('#bin') });
      while (ball.state === 'loading') await new Promise(requestAnimationFrame);
      window.gl.getExtension('WEBGL_lose_context').loseContext();
      const first = await Promise.race([ball.finished.then(() => ball.state), new Promise(r => setTimeout(r, 2500 * patience, 'stuck'))]);
      const back = await Promise.race([ball.undo().then(() => ball.state), new Promise(r => setTimeout(r, 8000 * patience, 'stuck'))]);
      return { first, back, seen: document.querySelector('#a').checkVisibility({ visibilityProperty: true }) };
    }, patience);
    ok('losing the graphics context still finishes and can be undone', r.first === 'landed' && r.back === 'flat' && r.seen, JSON.stringify(r));
  },
  async 'reduced motion and no WebGL'() {
    const run = page => page.evaluate(async () => {
      const a = document.querySelector('#a'), ball = window.crumple(a, { to: document.querySelector('#bin') }); await ball.finished;
      const gone = getComputedStyle(a).visibility, state = ball.state, picture = ball.picture(); await ball.undo();
      return [state, gone, picture, ball.state, getComputedStyle(a).visibility].join();
    });
    const calm = await open(`${server.url}/test/bench.html`, { reducedMotion: 'reduce' });
    const bare = await open(`${server.url}/test/bench.html`, {}, () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === 'webgl2' ? null : get.call(this, kind, ...rest); }; });
    const [a, b] = await Promise.all([run(calm), run(bare)]);
    ok('reduced motion fades instead', a === 'faded,hidden,,flat,visible', a);
    ok('without WebGL it fades instead', b === 'faded,hidden,,flat,visible', b);
    const demo = await open(server.url + HAND, { reducedMotion: 'reduce' });
    await demo.click('[data-name=hero]'); await demo.click('.pile button:not([inert])');
    await demo.waitForFunction(() => document.querySelector('[data-name=hero]').checkVisibility({ visibilityProperty: true }));
    ok('the demo works with reduced motion', !demo.problems.length, demo.problems.join(' | '));
    // Someone who only sees a fade has to be told why, and be able to see the real thing.
    ok('it says why the paper only fades', await demo.locator('.why').isVisible() && /animation effects/.test(await demo.locator('.why').innerText()) && !await demo.locator('#motion').isVisible());
    const watch = page => page.evaluate(() => { window.drawn = 0; const seen = new MutationObserver(() => { if (document.querySelector('html > canvas')) window.drawn++; }); seen.observe(document.documentElement, { childList: true }); });
    await watch(demo);
    await demo.click('#play'); await demo.waitForSelector('.pile button:not([inert]) canvas');
    ok('one click there plays the real thing', await demo.evaluate(() => window.drawn > 0) && !await demo.locator('.why').isVisible() && await demo.locator('#motion').isVisible());
    await demo.reload(); await demo.waitForFunction(() => window.crumple);
    ok('the choice is remembered', !await demo.locator('.why').isVisible());
    await demo.click('#motion'); await watch(demo); await demo.click('[data-name=fine]'); await demo.waitForSelector('.pile .plain');
    ok('and can be taken back', await demo.locator('.why').isVisible() && await demo.evaluate(() => window.drawn === 0));
    const old = await open(server.url + HAND, {}, () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === 'webgl2' ? null : get.call(this, kind, ...rest); }; });
    await old.click('[data-name=fine]'); await old.waitForSelector('.pile .plain');
    ok('without WebGL it says so too', await old.locator('.why').isVisible() && !await old.locator('#play').isVisible());
  },
  // A heap of real paper balls holds no spheres and no two alike: long ones, squat ones, some hard and some loose.
  async 'no two balls are alike, and none is a sphere'() {
    const page = await open(`${server.url}/test/bench.html`);
    const shapes = await page.evaluate(async () => {
      const card = document.querySelector('#a'), cards = Array.from({ length: 36 }, () => { const c = card.cloneNode(true); c.removeAttribute('id'); card.after(c); return c; });
      const balls = cards.map((c, i) => window.crumple(c, { seed: i + 1, to: () => ({ x: 800, y: 500, diameter: 999 }) }));
      await Promise.all(balls.map(ball => ball.finished));
      return balls.map(ball => {
        const picture = ball.picture(), w = picture.width, d = picture.getContext('2d').getImageData(0, 0, w, w).data;
        const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < w && d[(y * w + x) * 4 + 3] > 128;
        let sx = 0, sy = 0, n = 0, cut = 0;
        for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (inside(x, y)) { sx += x; sy += y; n++; if (!x || !y || x === w - 1 || y === w - 1) cut++; }
        const off = ball.outline(24).reduce((sum, reach, k) => { let q = w / 2 - 1; while (q > 0 && !inside(Math.round(w / 2 + Math.cos(k * Math.PI / 12) * q), Math.round(w / 2 + Math.sin(k * Math.PI / 12) * q))) q--; return sum + Math.abs(reach / (ball.diameter / 2) - q / (w / 2)); }, 0) / 24;
        const radii = Array.from({ length: 180 }, (_, a) => { let far = 0; for (let q = 0; q < w; q++) if (inside(Math.round(sx / n + Math.cos(a * Math.PI / 90) * q), Math.round(sy / n + Math.sin(a * Math.PI / 90) * q))) far = q; return far; });
        const widths = radii.slice(0, 90).map((v, i) => v + radii[i + 90]), mean = radii.reduce((a, b) => a + b) / 180;
        return { ratio: Math.min(...widths) / Math.max(...widths), vary: Math.sqrt(radii.reduce((a, v) => a + (v - mean) ** 2, 0) / 180) / mean, size: Math.sqrt(n), cut, off };
      });
    });
    const all = key => shapes.map(shape => shape[key]).sort((a, b) => a - b), ratio = all('ratio'), vary = all('vary'), size = all('size');
    const spread = `width ratio ${ratio[0].toFixed(2)} to ${ratio.at(-1).toFixed(2)}, radius varies by ${(vary[0] * 100).toFixed()} to ${(vary.at(-1) * 100).toFixed()} %, size by a factor of ${(size.at(-1) / size[0]).toFixed(2)}`;
    ok('of 36 balls none is round, and one at most looks so from the side on which it comes to lie', ratio.at(-1) < .92 && vary[1] > .04 && ratio[18] < .8, `${spread}; the second roundest by ${(vary[1] * 100).toFixed()} %`);
    ok('they differ in shape and in size, though the sheet was the same', ratio.at(-1) - ratio[0] > .12 && vary.at(-1) > vary[0] * 1.6 && size.at(-1) / size[0] > 1.25, spread);
    ok('the outline handed to physics is the outline of the picture', Math.max(...shapes.map(shape => shape.off)) < .06, `off by at most ${(Math.max(...shapes.map(shape => shape.off)) * 100).toFixed(1)} % of the radius on average`);
    ok('no loose corner is cut off in the picture of a ball', shapes.every(shape => !shape.cut));
  },
  // On an ordinary screen a pixel is large, and every needless resampling of the text shows.
  async 'text stays sharp on an ordinary screen'() {
    const page = await open(server.url + HAND, { deviceScaleFactor: 1, viewport: { width: 1578, height: 1309 } });
    /** Mean steepness of the brightness: falls when text is blurred. */
    const edge = shot => page.evaluate(async data => {
      const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode();
      const w = i.width, h = i.height, c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(i, 0, 0);
      const d = c.getImageData(0, 0, w, h).data; let sum = 0;
      for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const o = (y * w + x) * 4 + 1; sum += (d[o] - d[o + 4]) ** 2 + (d[o] - d[o + w * 4]) ** 2; }
      return sum / (w * h);
    }, shot.toString('base64'));
    await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000);
    for (const name of ['cookie', 'meeting']) {
      const piece = page.locator(`[data-name=${name}]`), text = await piece.locator('h2').boundingBox();
      const clip = { x: Math.round(text.x) + 2, y: Math.round(text.y) - 2, width: Math.round(text.width) - 4, height: Math.round(text.height) + 26 };
      await page.mouse.move(5, 5); await page.waitForTimeout(250);
      const rest = await page.screenshot({ clip });
      await page.mouse.move(clip.x + 20, clip.y + 10); await page.waitForTimeout(60);
      const during = await page.screenshot({ clip }); await page.waitForTimeout(250);
      const hover = await page.screenshot({ clip });
      ok(`${name}: the pointer does not blur the text`, await compare(page, rest, during) === 0 && await compare(page, rest, hover) === 0 && await edge(hover) > await edge(rest) * .99, `sharpness ${(await edge(during) / await edge(rest) * 100).toFixed()} % and ${(await edge(hover) / await edge(rest) * 100).toFixed()} % of resting`);
      await page.mouse.move(5, 5); await page.waitForTimeout(250);
      await piece.evaluate(e => e.click()); await page.waitForTimeout(400);
      await page.clock.runFor(32); await page.waitForTimeout(80); await page.clock.runFor(16); await page.waitForTimeout(40);
      const held = await edge(await page.screenshot({ clip })) / await edge(rest);
      // Between 82 % and 105 % is normal, depending on the words and on the frame. Text that is off by half a pixel scores 34 % to 67 %.
      ok(`${name}: the text stays sharp when the sheet is picked up`, held > .75, `${(held * 100).toFixed()} % of resting`);
    }
    await page.clock.resume();
    await page.waitForFunction(() => window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert]) canvas').length === 2);
    ok('a ball in the bin is drawn at twice its size', await page.evaluate(() => [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert]) canvas')].every(c => c.width >= c.offsetWidth * 1.9)), await page.evaluate(() => [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert]) canvas')].map(c => `${c.width} for ${c.offsetWidth}`).join(', ')));
  },
  async 'the canvas comes up empty'() {
    const page = await open(`${server.url}/test/bench.html`);
    const left = await page.evaluate(async () => {
      const seen = [], show = HTMLElement.prototype.showPopover;
      HTMLElement.prototype.showPopover = function () {
        const copy = new OffscreenCanvas(64, 64).getContext('2d'); copy.drawImage(this, 0, 0, 64, 64);
        seen.push(copy.getImageData(0, 0, 64, 64).data.reduce((sum, v) => sum + v, 0));
        return show.call(this);
      };
      const ball = window.crumple(document.querySelector('#a')); await ball.finished;
      ball.picture(); await ball.undo();
      return seen;
    });
    ok('the picture of a ball never flashes over the page', left.length === 2 && left.every(sum => sum === 0), left.join(', '));
  },
  async 'desk: something else every time, and nothing in the way'() {
    const bad = [], hands = new Set(), counts = {}, kinds = new Set();
    await each([[1280, 800], [1578, 1309], [2560, 1300], [1024, 720], [820, 1180], [390, 844]], async ([width, height]) => {
      const page = await open(`${server.url}${DESK}`, { viewport: { width, height }, locale: width % 4 ? 'en-US' : 'zh-CN' });
      for (let seed = 1; seed <= 8; seed++) {
        await page.goto(`${server.url}/?still&seed=${seed}`); await page.waitForFunction(() => window.crumple);
        const { names, wrong } = await page.evaluate(layout);
        hands.add(width + [...names].sort().join()); names.forEach(name => kinds.add(name)); (counts[width] ??= new Set()).add(names.length);
        if (wrong.length) bad.push(`${width}x${height} seed ${seed}: ${wrong.join(', ')}`);
      }
      const twice = []; for (let i = 0; i < 2; i++) { await page.goto(`${server.url}/?still&seed=3`); await page.waitForFunction(() => window.crumple); twice.push(await page.evaluate(() => [...document.querySelectorAll('.place')].map(p => p.style.cssText + p.innerHTML).join())); }
      if (twice[0] !== twice[1]) bad.push(`${width}: seed 3 did not lay the same desk again`);
      if (page.problems.length) bad.push(page.problems.join(' | '));
    });
    ok('no sheet covers another, the bin or a button, or leaves the window', !bad.length, bad.slice(0, 4).join(' | ') || 'six sizes of window, eight desks each');
    ok('no two desks hold the same things', hands.size === 48, `${hands.size} of 48 differ, ${kinds.size} kinds, sheets by width: ${Object.entries(counts).map(([w, n]) => `${w}: ${Math.min(...n)} to ${Math.max(...n)}`).join(', ')}`);
  },
  async 'desk: deal new ones again and again'() {
    const page = await open(server.url + DESK), seen = new Set(), bad = []; page.setDefaultTimeout(15000);
    const look = () => page.evaluate(() => ({ balls: window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])').length, down: [...document.querySelectorAll('.place > .sheet')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => e.dataset.name) }));
    (await look()).down.forEach(name => seen.add(name));
    for (let i = 0; i < 6; i++) {
      await page.click('#deal'); await page.waitForTimeout(100); await idle(page);
      const { balls, down } = await look();
      down.forEach(name => seen.add(name));
      if (balls > 17 || down.length < 5 || new Set(down).size < down.length) bad.push(`deal ${i + 1}: ${balls} balls, ${down.length} sheets, ${down}`);
    }
    ok('dealing leaves a full desk without doubles, and never more balls than the bin holds', !bad.length, bad.join(' | '));
    ok('every kind turns up within six deals, even on a small screen', seen.size === 31, `${seen.size} of 31`);
    await page.waitForTimeout(1500);
    const lost = await page.evaluate(() => { const bin = document.querySelector('.bin').getBoundingClientRect(); return [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].filter(b => { const q = b.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; return x < bin.left || x > bin.right || y > bin.bottom || y < bin.top - 60; }).length; });
    ok('all balls are in the bin', !lost, `${lost} outside`);
    await page.click('#clear'); await page.waitForTimeout(100); await idle(page);
    ok('dealing ran without errors', !page.problems.length, page.problems.join(' | '));
  },
  async 'desk: another language and another window, with things in the bin'() {
    const page = await open(server.url + DESK);
    for (const i of [0, 2, 4]) await page.locator('.place > .sheet').nth(i).evaluate(e => e.click());
    await page.waitForTimeout(100); await idle(page);
    await page.click('#language');
    ok('everything speaks the other language', await page.evaluate(() => document.documentElement.lang === 'zh' && [...document.querySelectorAll('[data-name]:not([data-name=code])')].every(e => /[\u4e00-\u9fff]/.test((e.matches('[aria-label]') ? e : e.querySelector('[aria-label]')).getAttribute('aria-label').slice(3))) && [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].every(b => b.ariaLabel.startsWith('取回：'))));
    const first = await page.evaluate(layout);
    ok('and still fits', !first.wrong.length, first.wrong.join(', '));
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400);
    const second = await page.evaluate(layout);
    ok('a larger window is laid out anew', !second.wrong.length, second.wrong.join(', '));
    for (let i = 0; i < 3; i++) { await page.locator('.pile button:not([inert])').first().evaluate(b => b.click()); await page.waitForTimeout(100); await idle(page); }
    ok('and what comes back finds a place', await page.evaluate(() => !window.bin.element.shadowRoot.querySelector('.pile button:not([inert])') && [...document.querySelectorAll('.desk .sheet')].every(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().right <= innerWidth + 20)));
    ok('no errors on the way', !page.problems.length, page.problems.join(' | '));
  },
  async 'desk: cleared before the last sheet has come'() {
    const page = await open(`${server.url}/?seed=3&act=rush,burst`, { viewport: CI ? { width: 1600, height: 900 } : { width: 2560, height: 1300 } }); // many sheets, so the last is long in coming
    await page.waitForFunction(() => { const button = document.querySelector('#clear'), ready = !button.disabled; button.click(); return ready; }, null, { timeout: 15000 * patience }); // at the very first moment it works
    await page.waitForTimeout(100); await idle(page);
    await page.click('#clear'); await page.waitForTimeout(100); await idle(page);
    const lost = await page.evaluate(() => [...document.querySelectorAll('.place > .sheet')].filter(e => !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(e => e.dataset.name));
    ok('a desk cleared at once comes back whole', !lost.length && !page.problems.length, [...lost, ...page.problems].join());
  },
  async 'desk: full, and then everything changes'() {
    // Where there is no room for all, one sheet may lie on another. But none may leave the window, or cover a button or the bin.
    const bad = (page, name) => page.evaluate(layout).then(({ names, wrong }) => wrong.filter(what => / outside$|the page| on (?!code$)/.test(what) && !names.includes(what.split(' on ')[1])).map(what => `${name}: ${what}`)), found = [];
    const twice = async page => { for (let i = 0; i < 2; i++) { await page.click('#clear'); await page.waitForTimeout(100); await idle(page); if (!i) await page.between(); } };
    await each([
      ...[1, 2, 3, 4, 5, 6].map(seed => async () => {
        const page = await open(`${server.url}/?still&seed=${seed}`);
        for (let i = 0; i < 4; i++) { await page.click('#language'); found.push(...await bad(page, `language, desk ${seed}`)); }
      }),
      ...[1, 2].map(seed => async () => {
        const page = await open(`${server.url}/?still&seed=${seed}&act=rush,burst`, { viewport: { width: 1600, height: 900 } });
        page.between = async () => { await page.setViewportSize({ width: 1100, height: 720 }); await page.waitForTimeout(400); };
        await twice(page); found.push(...await bad(page, `smaller window, desk ${seed}`));
      }),
      async () => {
        const page = await open(`${server.url}/?still&seed=1&act=rush,burst`, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        page.between = () => page.click('#language');
        await twice(page);
        found.push(...await page.evaluate(() => { const end = document.querySelector('.tools').getBoundingClientRect().top; return [...document.querySelectorAll('.place > .sheet')].filter(e => e.getBoundingClientRect().bottom > end + 8).map(e => `phone: ${e.dataset.name} on the buttons`); }));
      },
    ], go => go());
    ok('another language or a smaller window leaves every sheet in reach', !found.length, `${found.length} ${found.slice(0, 5).join(' | ')}`);
  },
  async 'desk: another language while things are on their way'() {
    // Whatever moves is laid out when it has arrived. Sheets that are still leaving take no room from those that come. These desks have room for all in both languages, at least with the fonts of Windows. Wider ones may leave none for a sheet or two.
    const piled = () => { const all = [...document.querySelectorAll('.place > .sheet')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => ({ name: e.dataset.name, x: e.parentNode.offsetLeft, y: e.parentNode.offsetTop, w: e.offsetWidth, h: e.offsetHeight })); return all.flatMap((a, i) => all.slice(i + 1).filter(b => (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) > 0 && (Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) > 0).map(b => `${a.name} on ${b.name}`)); };
    const told = await each([2, 3, 4].flatMap(seed => [['deal', seed], ['back', seed]]), async ([what, seed]) => {
      const page = await open(`${server.url}/?still&seed=${seed}&act=rush,burst`);
      if (what === 'back') { await page.click('#clear'); await page.waitForTimeout(100); await idle(page); }
      const early = await page.evaluate(async button => { // pressed from in here, for on a busy computer it may all be over before the press comes through
        document.querySelector(button).click(); await new Promise(done => setTimeout(done, 150));
        const busy = document.querySelector('#clear').disabled; document.querySelector('#language').click(); return busy;
      }, what === 'deal' ? '#deal' : '#clear');
      await page.waitForTimeout(100); await idle(page);
      return { early, zh: await page.evaluate(() => document.documentElement.lang === 'zh'), bad: [...await page.evaluate(piled), ...page.problems].map(text => `${what} ${seed}: ${text}`) };
    });
    const bad = told.flatMap(t => t.bad);
    ok('another language in the middle of it piles nothing up', told.every(t => t.early && t.zh) && bad.length <= (process.platform === 'win32' ? 0 : 3), `${bad.length} ${bad.slice(0, 5).join(' | ')}`);
  },
  async 'build: files with the line ends of Windows'() {
    const from = new URL('../', import.meta.url), to = new URL('out/windows/', import.meta.url), files = ['build.mjs', 'package.json', 'index.html', 'any-page.js', 'widgets.js', 'clear.js', ...readdirSync(new URL('src/', from)).map(name => `src/${name}`)];
    mkdirSync(new URL('src/', to), { recursive: true });
    for (const file of files) writeFileSync(new URL(file, to), readFileSync(new URL(file, from), 'utf8').replace(/\r?\n/g, '\r\n'));
    const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('build.mjs', to))], { encoding: 'utf8' });
    const same = ['paperball.js', 'any-page.js', 'demo.html'].filter(name => !status && readFileSync(new URL(`dist/${name}`, to), 'utf8') === readFileSync(new URL(`dist/${name}`, from), 'utf8'));
    ok('the build makes the same files from them', same.length === 3, stderr.split('\n').find(line => line.startsWith('Error')) ?? same.join());
  },
  async 'desk: dealing with reduced motion'() {
    const page = await open(server.url + DESK, { reducedMotion: 'reduce' }), before = await page.evaluate(() => document.querySelector('.place > :not(.code)').outerHTML);
    await page.click('#deal'); await page.waitForTimeout(100); await idle(page);
    const r = await page.evaluate(layout);
    await page.click('#clear'); await page.waitForTimeout(100); await idle(page);
    const piled = await page.evaluate(() => { const box = window.bin.element.getBoundingClientRect(); return [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].map(b => { const q = b.getBoundingClientRect(); return (q.top + q.height / 2 - box.top) / box.height * 184; }); });
    ok('and thrown away without any motion they all fit into the bin', piled.length > 8 && piled.every(y => y > 24), `${piled.length} balls, the highest ${(Math.min(...piled) - 24).toFixed()} below the rim`);
    ok('new things lie there without any motion', !r.wrong.length && r.names.length > 4 && !page.problems.length && !await page.evaluate(html => [...document.querySelectorAll('.place')].some(p => p.innerHTML.replace(/ aria-label.*?>/, '') === html.replace(/ aria-label.*?>/, '') && p.firstChild.checkVisibility({ visibilityProperty: true })), before), [...r.wrong, ...page.problems].join(' | '));
  },
  async 'nothing hangs in the air in the bin'() {
    const page = await open(`${server.url}${DESK}&act=marksman`), sheets = await page.locator('[data-name]').count();
    await page.click('#clear');
    await page.waitForFunction(n => window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])').length === n && !document.querySelector('#clear').disabled, sheets, { timeout: 25000 * patience });
    /** Waits until all lie still, then lowers each ball a little: whatever then touches nothing was hanging in the air. */
    const hanging = () => page.evaluate(async () => {
      const buttons = () => [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')];
      const where = () => buttons().map(b => { const box = b.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; });
      let last = where(), since = performance.now(); const start = since;
      while (performance.now() - since < 500 && performance.now() - start < 6000) { await new Promise(requestAnimationFrame); const now = where(); if (now.some(([x, y], i) => Math.hypot(x - last[i]?.[0], y - last[i]?.[1]) > .05)) since = performance.now(); last = now; }
      const bin = document.querySelector('.bin').getBoundingClientRect(), unit = 168 / bin.width, scale = 2;
      const stamp = (b, i, drop) => {
        const c = new OffscreenCanvas(168 * scale, 260 * scale).getContext('2d'), r = b.offsetWidth / 2 * unit, picture = b.querySelector('canvas');
        c.scale(scale, scale); c.translate((last[i][0] - bin.left) * unit, (last[i][1] - bin.top) * unit + 60 + drop); c.rotate(parseFloat(b.style.rotate)); c.drawImage(picture, -r, -r, r * 2, r * 2);
        return c.getImageData(0, 0, 168 * scale, 260 * scale).data;
      };
      const list = buttons(), rest = list.map((b, i) => stamp(b, i, 0));
      const names = [], mixed = [];
      list.forEach((b, i) => {
        const lowered = stamp(b, i, 4); let touch = 0, own = 0, inside = 0;
        for (let p = 3; p < lowered.length; p += 4) {
          if (rest[i][p] > 128) { own++; if (rest.some((other, j) => j !== i && other[p] > 128)) inside++; }
          if (lowered[p] <= 128) continue;
          const x = ((p >> 2) % (168 * scale)) / scale, y = Math.floor((p >> 2) / (168 * scale)) / scale - 60, down = Math.min(Math.max((y - 24) / 152, 0), 1) * 15;
          if (y > 176 || x < 10 + down || x > 158 - down || rest.some((other, j) => j !== i && other[p] > 128)) touch++;
        }
        if (touch < 6) names.push(b.ariaLabel);
        mixed.push(inside / own);
      });
      return { took: Math.round(since - start), names, mixed: Math.max(...mixed) };
    });
    let r = await hanging();
    ok('every ball in the bin rests on something', !r.names.length && r.took < 3000, r.names.join(' | ') || `still after ${r.took} ms`);
    ok('a click on any ball reaches that ball', await page.evaluate(() => [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].filter(b => { const q = b.getBoundingClientRect(); return window.bin.element.shadowRoot.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest('button') !== b; }).length) === 0);
    ok('and none has sunk into another', r.mixed < .35, `at most ${(r.mixed * 100).toFixed()} % of a ball is behind others`);
    await page.evaluate(() => [...window.bin.element.shadowRoot.querySelectorAll('.pile button:not([inert])')].sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0].click());
    await page.waitForTimeout(50); await idle(page); // a mail brings the inbox along
    r = await hanging();
    const left = await page.locator('.pile button:not([inert])').count();
    ok('the pile comes down when the lowest ball is taken out', !r.names.length && (left === sheets - 1 || left === sheets - 2), r.names.join(' | '));
  },
  async 'a hundred heaps, without a browser'() {
    const r = pour(100);
    ok('no ball swallows another, falls out or keeps trembling', !r.swallowed && !r.escaped && !r.moving, JSON.stringify(r, (_, v) => typeof v === 'number' ? +v.toFixed(2) : v));
    for (const [count, small, large] of [[17, 18, 34], [23, 17, 32]]) { const full = pour(40, count, small, large); ok(`a full bin of ${count} holds them all`, !full.swallowed && !full.escaped && !full.moving, `${full.swallowed} swallowed, ${full.escaped} fell out, ${full.moving} kept trembling in 40 heaps`); }
    ok('a heap comes to rest soon', r.rest < 1.2 && r.restMost < 3 && r.restLast < 4, `half within ${r.rest.toFixed(2)} s, nearly all within ${r.restMost.toFixed(2)} s, the last after ${r.restLast.toFixed(2)} s`);
  },

  async 'bin: every kind of list closes up without a jump'() {
    const page = await open(`${server.url}/test/list.html`, { viewport: { width: 1640, height: 760 } });
    await page.evaluate(() => { window.bin = window.wastebasket({ ready: false }); });
    /** Follows everything in the four lists and what comes after them. Nothing may move faster than its way takes on a spring. */
    const film = (which, act) => page.evaluate(async ([which, act]) => {
      const lists = ['#plain', '#flex', '#cards', '#rows'].map(id => document.querySelector(id)), all = lists.flatMap(list => [...list.children, list.closest('section').querySelector('.after')]), seen = [];
      const done = Promise.all(act === 'toss' ? lists.map(list => window.bin.toss(list.children[which < 0 ? list.children.length + which : which]).landed) : window.bin.thrown.map(entry => entry.back()));
      let over = false, quiet = 0; done.then(() => { over = true; });
      while (quiet < 5) {
        const now = await new Promise(requestAnimationFrame);
        seen.push([now, all.map(e => { const q = e.getBoundingClientRect(); return e.getClientRects().length ? [q.left, q.top] : null; })]);
        quiet = over && !document.getAnimations().length ? quiet + 1 : 0;
      }
      let worst = 0, moved = 0, culprit = '';
      all.forEach((e, k) => {
        const path = seen.map(([t, at]) => [t, at[k]]).filter(([, at]) => at); if (path.length < 2) return;
        const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), way = far(path[0][1], path.at(-1)[1]); if (way > 1) moved++;
        path.slice(1).forEach(([t, at], i) => { const speed = far(at, path[i][1]) / Math.max(t - path[i][0], 4) / Math.max(way, 10); if (speed > worst) { worst = speed; culprit = `${e.textContent} in ${e.parentElement.id}`; } });
      });
      return { worst, moved, culprit };
    }, [which, act]);
    for (const [name, which, least] of [['one from the middle', 1, 11], ['the last one', -1, 3]]) for (const act of ['toss', 'back']) {
      const r = await film(which, act);
      ok(`lists: ${name}, ${act === 'toss' ? 'thrown away' : 'taken back'}`, r.worst < .0085 && r.moved >= least, `${r.moved} things moved, at most ${(r.worst * 100).toFixed(2)} % of the way in a ms${r.worst < .0085 ? '' : `: ${r.culprit}`}`);
    }
    ok('lists: they are as they were', await page.evaluate(() => !document.querySelector('[style]:not(div)')) && !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  async 'bin: a list that a framework draws'() {
    const page = await open(`${server.url}/test/list.html`);
    const r = await page.evaluate(async () => {
      // Like most of them: told of a change, it draws a moment later, and makes new elements for what is new.
      const list = document.querySelector('#plain'), made = new Map([...list.children].map(e => [e.textContent, e]));
      let rows = [...made.keys()];
      const draw = () => setTimeout(() => {
        for (const [name, e] of made) if (!rows.includes(name)) { e.remove(); made.delete(name); }
        rows.forEach((name, i) => { if (!made.has(name)) made.set(name, Object.assign(document.createElement('li'), { textContent: name })); if (list.children[i] !== made.get(name)) list.insertBefore(made.get(name), list.children[i] ?? null); });
      }, 20);
      const bin = window.bin = window.wastebasket({ ready: false }), toss = name => { const before = rows; return bin.toss(made.get(name), { remove: () => { rows = rows.filter(row => row !== name); draw(); }, restore: () => { rows = before; draw(); } }); };
      const old = made.get('two'), entry = toss('two'); await entry.lifted;
      const left = [...list.children].map(e => e.textContent).join(), glides = document.getAnimations().length; await entry.landed;
      let flash = 0, busy = true; const back = entry.back().then(() => { busy = false; });
      while (busy) { await new Promise(requestAnimationFrame); if (busy && made.get('two') && entry.ball.state !== 'flat' && made.get('two').checkVisibility({ visibilityProperty: true, opacityProperty: true })) flash++; }
      await back;
      return { left, glides, now: [...list.children].map(e => e.textContent).join(), fresh: made.get('two') !== old && entry.ball.element === made.get('two'), flash, seen: made.get('two').checkVisibility({ visibilityProperty: true, opacityProperty: true }) };
    });
    ok('framework: the gap closes when the change is drawn', r.left === 'one,three,four' && r.glides >= 3, `${r.left}, ${r.glides} glides`);
    ok('framework: the paper unfolds onto the new element, which does not show before', r.now === 'one,two,three,four' && r.fresh && !r.flash && r.seen, JSON.stringify(r));
  },
  async 'bin: full, emptied, or only there for a while'() {
    const page = await open(`${server.url}/test/list.html`);
    const r = await page.evaluate(async () => {
      const lost = [], cards = [...document.querySelectorAll('#cards li')], gone = e => lost.push(e.textContent), bin = window.bin = window.wastebasket({ room: 2, ready: false });
      for (const [i, card] of cards.slice(0, 4).entries()) await bin.toss(card, { gone, keep: !i }).landed;
      const full = lost.join(), kept = bin.thrown.map(entry => entry.element.textContent).join(), out = cards[1].isConnected;
      await bin.undo(); const back = cards[3].checkVisibility({ visibilityProperty: true }), has = [bin.has(cards[0]), bin.has(cards[3])].join();
      await bin.empty(); const empty = lost.join(); await bin.remove();
      return { full, kept, out, back, has, empty, away: !bin.element.isConnected };
    });
    ok('bin: the oldest goes when it is full, but not what is to be kept', r.full === '2,3' && r.kept === '1,4' && !r.out, JSON.stringify(r));
    ok('bin: undo brings the last one back, and emptying it is final', r.back && r.has === 'true,false' && r.empty === '2,3,1' && r.away, JSON.stringify(r));
    await page.evaluate(() => { window.lost = []; const row = document.querySelector('#plain li'); window.bin = window.wastebasket({ linger: 3000, ready: false }); window.first = window.bin.element.hidden; window.entry = window.bin.toss(row, { gone: e => window.lost.push(e.textContent) }); });
    await page.evaluate(() => window.entry.landed);
    await page.locator('.pile button:not([inert])').hover(); await page.waitForTimeout(3600);
    const held = await page.evaluate(() => [window.first, window.bin.element.hidden, window.lost.length].join());
    await page.mouse.move(5, 5); await page.waitForFunction(() => window.bin.element.hidden, null, { timeout: 5000 * patience });
    ok('bin: with a time to linger it comes, waits while pointed at, and goes', held === 'true,false,0' && await page.evaluate(() => window.lost.join() === 'one' && document.querySelectorAll('#plain li').length === 3), held);
    ok('bin: no errors', !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  async 'bin: wanted back while the bin goes down'() {
    const found = await each([20, 150, 280], async late => {
      const page = await open(`${server.url}/test/list.html`);
      return page.evaluate(async late => {
        const lost = [], items = [...document.querySelectorAll('#plain li')], bin = window.wastebasket({ linger: 300, ready: false }), wait = ms => new Promise(done => setTimeout(done, ms));
        await Promise.all(items.slice(0, 2).map(item => bin.toss(item, { gone: e => lost.push(e.textContent) }).landed));
        while (!bin.element.getAnimations().length) await wait(4);
        await wait(late);
        await bin.undo();
        const there = items[1].isConnected && items[1].checkVisibility({ visibilityProperty: true, opacityProperty: true }), early = lost.join();
        while (!bin.element.hidden) await wait(20);
        return `${there} [${early}] [${lost}]`;
      }, late);
    });
    ok('bin: what is taken back while the bin goes down is not lost', found.every(r => r === 'true [] [one]'), found.join(' | '));
  },
  async 'bin: a list moves around something hidden'() {
    const page = await open(`${server.url}/test/list.html`);
    const r = await page.evaluate(async () => {
      const { hide, show } = await import('/src/hide.js'), { rearrange, settled } = await import('/src/gap.js'), list = document.querySelector('#plain'), [first, , third] = list.children, mark = () => ['--paperball', 'visibility'].map(name => third.style.getPropertyValue(name) + third.style.getPropertyPriority(name)).join();
      hide(third); const before = mark();
      await rearrange(list, () => { first.style.display = 'none'; }); const during = mark();
      await settled(list); const after = mark(); show(third);
      return { before, during, after, clean: !third.hasAttribute('style') };
    });
    ok('bin: what is hidden keeps its marks while the list glides', r.before.startsWith('awayimportant') && r.during === r.before && r.after === r.before && r.clean, JSON.stringify(r));
  },
  async 'bin: without a mouse, without motion'() {
    let calm;
    const start = async options => { const p = await open(`${server.url}/test/list.html`, options); if (options.reducedMotion) calm = p; await p.evaluate(() => { window.bin = window.wastebasket(); for (const li of document.querySelectorAll('#flex li')) { li.tabIndex = 0; li.addEventListener('keydown', e => { if (e.key === 'Delete') window.entry = window.bin.toss(li, { label: `Get ${li.textContent} back` }); }); } }); return p; };
    const go = async options => {
      const p = await start(options);
      await p.locator('#flex li').nth(1).focus(); await p.keyboard.press('Delete'); await p.waitForFunction(() => window.entry); await p.evaluate(() => window.entry.landed);
      const on = await p.evaluate(() => window.bin.element.shadowRoot.activeElement?.ariaLabel); await p.keyboard.press('Enter'); await p.waitForFunction(() => !window.bin.busy && !window.bin.thrown.length);
      return [on, await p.evaluate(() => document.activeElement.textContent), await p.locator('#flex li').nth(1).isVisible()].join();
    };
    const [a, b] = await each([{}, { reducedMotion: 'reduce' }], go); // on CI one after the other, for Firefox draws nothing in a window that another one covers
    ok('keys: the focus goes with the ball and comes back with the paper', a === 'Get two back,two,true', a);
    ok('keys: and just so where motion is unwelcome', b === 'Get two back,two,true', b);
    ok('keys: where nothing glides either', await calm.evaluate(async () => { const entry = window.bin.toss(document.querySelector('#flex li')); await entry.lifted; const n = document.getAnimations().length; await entry.landed; return n; }) === 0);
  },
  async 'what is hidden stays hidden, and bare words get paper'() {
    const page = await open(`${server.url}/test/strict.html`);
    const r = await page.evaluate(async () => {
      const { crumple } = await import('/src/index.js'), { capture, lay } = await import('/src/capture.js'), story = document.querySelector('#first'), all = [story, ...story.querySelectorAll('*')], before = story.outerHTML;
      const print = await capture(story, 1), back = await lay(print, story), { data } = print.getContext('2d').getImageData(0, 0, print.width, print.height), paper = [...data.slice(0, 4)].join(); let ink = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 120) ink++;
      const ball = crumple(story); while (ball.state === 'loading') await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      const left = all.filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length; await ball.finished; await ball.undo();
      return { paper, back: back.map(n => Math.round(n * 255)).join(), ink, left, same: story.outerHTML === before, there: all.every(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) && getComputedStyle(story).opacity === '1' };
    });
    ok('nothing of it shows below the paper, though the page fades every change', r.left === 0 && r.same && r.there, JSON.stringify(r));
    ok('words without a background are on paper in the colour of the page', r.paper === '246,246,239,255' && r.back === '246,246,239', `${r.paper} and ${r.back}`);
    ok('a page that forbids pictures still gets its words on the paper', r.ink > 250, `${r.ink} dark pixels`);
  },
  async 'what comes back with everything in it is all there'() {
    // One exact order of events, on a clock of its own. Chromium once left the mail hidden here, and hardly ever on the real clock.
    const page = await open(`${server.url}/?still&seed=97`, { viewport: { width: 1200, height: 750 } });
    await page.evaluate(() => { let a = 11; Math.random = () => { a = (a * 48271) % 2147483647; return a / 2147483647; }; });
    await page.waitForTimeout(2500); await page.waitForFunction(() => !document.querySelector('.backstage'));
    await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000);
    let frames = 0; const step = async n => { while (n--) { frames++; await page.evaluate(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); })); await page.clock.runFor(Math.round(frames * 1000 / 60) - Math.round((frames - 1) * 1000 / 60)); } };
    const click = async (selector, rest) => { await page.locator(selector).first().click({ force: true }); await page.waitForTimeout(150); await step(18); while (await page.locator('#clear').isDisabled()) await step(1); await step(rest); };
    const gone = () => page.evaluate(() => [...document.querySelectorAll('.desk .sheet, .desk .sheet *')].filter(e => !e.closest('.zero, .edge, svg, [hidden]') && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(e => `${e.localName}.${e.className}`));
    await step(12); const before = await gone();
    await click('.cookie b', 30); await click('#clear', 33); const away = await gone(); await click('#clear', 24);
    const after = await gone();
    ok('everything in it is visible again', !before.length && away.length > 20 && !after.length && !page.problems.length, `${before.length}, ${away.length}, then ${after.length} hidden ${after.slice(0, 4)} ${page.problems}`);
  },
  async 'any page'() {
    const code = readFileSync('dist/any-page.js', 'utf8'), size = JSON.parse(await (await open(`${server.url}/test/bench.html`)).evaluate(() => JSON.stringify([innerWidth, innerHeight])));
    const [strict, lists] = await Promise.all([open(`${server.url}/test/strict.html`), open(`${server.url}/test/list.html`)]);
    for (const [name, page, first, second] of [['strict', strict, '#first a', 'nav a'], ['lists', lists, '#flex li', '#rows td']]) {
      await page.mouse.move(size[0] - 5, 5);
      const html = await page.evaluate(() => document.body.outerHTML), before = await page.screenshot(), href = page.url();
      await page.evaluate(code);
      const act = async selector => { const { x, y, width, height } = await page.locator(selector).first().boundingBox(); await page.mouse.move(x + width / 2, y + height / 2); await page.mouse.down(); await page.mouse.up(); };
      const quiet = () => page.waitForFunction(() => !window.paperball?.bin.busy);
      await act(first); await act(second); await quiet();
      const two = await page.evaluate(() => window.paperball.bin.thrown.map(entry => entry.ball.state).join());
      await page.locator('.pile button:not([inert])').first().click(); await page.waitForTimeout(50); await quiet();
      const one = await page.evaluate(() => window.paperball.bin.thrown.length);
      ok(`any page, ${name}: clicks throw and bring back, and do nothing else`, two === 'landed,landed' && one === 1 && page.url() === href && !await page.evaluate(() => window.clicked), `${two}, then ${one}`);
      await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.paperball); await page.mouse.move(size[0] - 5, 5); await page.waitForTimeout(700);
      const same = await page.evaluate(() => document.body.outerHTML) === html, change = await compare(name === 'strict' ? lists : page, before, await page.screenshot());
      ok(`any page, ${name}: Esc leaves it as it was`, same && change < .0005, `${same ? 'the same' : 'another'} document, ${(change * 100).toFixed(2)} % of pixels differ`);
    }
  },
  async 'any page: more than the bin holds'() {
    const page = await open(`${server.url}/test/list.html`);
    await page.evaluate(() => { document.body.innerHTML = Array.from({ length: 43 }, (_, i) => `<div class="x" style="display: inline-block; width: 60px; height: 40px; margin: 14px; background: rgb(255, 255, 255);">n${i}</div>`).join(''); });
    const html = await page.evaluate(() => document.body.innerHTML);
    await page.evaluate(readFileSync('dist/any-page.js', 'utf8'));
    const dropped = await page.evaluate(async () => {
      const { bin, leave } = window.paperball, pause = ms => new Promise(done => setTimeout(done, ms));
      for (const e of document.querySelectorAll('.x')) { e.click(); await pause(40); }
      while (bin.busy) await pause(50);
      const dropped = 43 - bin.thrown.length;
      await leave();
      return dropped;
    });
    await page.waitForTimeout(300);
    const left = await page.evaluate(() => [...document.querySelectorAll('.x')].filter(e => !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(e => e.textContent));
    ok('any page: Esc brings back even what no longer fitted in the bin', dropped === 3 && !left.length && await page.evaluate(() => document.body.innerHTML) === html, `${dropped} had left the bin, ${left.length} missing ${left}`);
  },
  async 'sound'() {
    const all = noises(), told = Object.fromEntries(['crumpling', 'smoothing', 'landing'].map(kind => [kind, all[kind].map(describe)]));
    for (const [kind, colour, course] of [['crumpling', 3.5, 7.5], ['smoothing', 4, 10], ['landing', 5, 4]]) { // the first version had 1.9 and 5.6 for crumpling, 2.7 and 1.1 for landing
      const a = apart(told[kind], 'colour').mean, b = apart(told[kind], 'course').mean;
      ok(`no two noises of ${kind} are alike`, a > colour && b > course, `${a.toFixed(1)} dB apart in colour, ${b.toFixed(1)} dB in course`);
    }
    const loud = Object.values(told).flat();
    ok('all of them can be heard and none is distorted', loud.every(t => t.peak < 0.5 && t.rms > 0.003), `peak ${Math.max(...loud.map(t => t.peak)).toFixed(2)}, quietest ${Math.min(...loud.map(t => t.rms)).toFixed(3)}`);
    const page = await open(server.url + HAND, {}, () => {
      window.heard = []; // everything the page plays, and when
      const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.heard.push([performance.now(), this.loop ? 'air' : this.buffer.duration.toFixed(2)]); return start.apply(this, a); };
    });
    await page.locator('.place > .cookie').click(); await page.waitForTimeout(300); await idle(page);
    await page.waitForFunction(() => window.heard.length > 2).catch(() => {}); await page.waitForTimeout(900); // on a slow computer it takes the ball longer to come to rest
    const out = await page.evaluate(() => window.heard.splice(0).map(([, what]) => what));
    await page.locator('.pile button:not([inert])').first().click(); await page.waitForTimeout(300); await idle(page);
    const back = await page.evaluate(() => window.heard.splice(0).map(([, what]) => what));
    await page.click('#sound'); await page.locator('.place > .cookie').click(); await page.waitForTimeout(300); await idle(page); await page.waitForTimeout(500);
    const mute = await page.evaluate(() => window.heard.length);
    ok('a throw is heard being crumpled, flying and knocking about, and the way back too', +out[0] > 0.6 && out[1] === 'air' && out.length > 2 && out.length < 25 && back.includes('air') && back.some(n => +n > 0.4), `${out.join(' ')} | ${back.join(' ')}`);
    ok('and nothing with the sound off', mute === 0 && !page.problems.length, `${mute} ${page.problems}`);
  },
  // Sameness has crept in more than once. These hold what a person sees against what every throw and every clearing was at first.
  async 'variety: throws'() {
    const percent = n => `${(n * 100).toFixed(0)} %`;
    for (const desk of DESKS) {
      const all = desk.from.map(from => [differ(volley(template, desk, from, 200)), differ(volley(plan, desk, from, 200, afresh))]);
      const least = what => Math.min(...all.map(([, now]) => what(now))), most = what => Math.max(...all.map(([old]) => what(old)));
      ok(`throws from one place take different routes, ${desk.name}`, all.every(([old, now]) => now.route.mean > old.route.mean * 1.6 && now.route.mean > .1), all.map(([old, now]) => `${percent(now.route.mean)} for ${percent(old.route.mean)}`).join(', '));
      ok(`at different speeds, ${desk.name}`, least(d => d.course.mean) > .4, `${percent(least(d => d.course.mean))} apart, once ${percent(most(d => d.course.mean))}`);
      ok(`and take different times, ${desk.name}`, least(d => d.uneven) > .18 && all.every(([, now]) => now.slowest > now.quickest * 2.5), `spread ${percent(least(d => d.uneven))}, once ${percent(most(d => d.uneven))}`);
      ok(`two in a row hardly ever look alike, ${desk.name}`, most(d => d.again) > .4 && all.every(([, now]) => now.again < .06), `${all.map(([, now]) => percent(now.again)).join(', ')}, once up to ${percent(most(d => d.again))}`);
      // Every style by its own name, at every place; and those that chance picks, none twice in a row.
      const wrong = new Set(), forced = new Set(), seen = new Map();
      let flights = 0, twice = 0;
      for (const [k, from] of desk.from.entries()) {
        for (const [i, style] of STYLES.entries()) for (const f of volley(plan, desk, from, 14, () => ({ style }), k * 50 + i + 1)) { flights++; if (f.style === style) forced.add(style); faults(f, desk).forEach(text => wrong.add(text)); }
        volley(plan, desk, from, 200, afresh, k + 900).forEach((f, i, list) => { flights++; seen.set(f.style, (seen.get(f.style) ?? 0) + 1); if (i && f.style === list[i - 1].style) twice++; faults(f, desk).forEach(text => wrong.add(text)); });
      }
      ok(`every style can be asked for and also comes by itself, ${desk.name}`, STYLES.length >= 8 && STYLES.every(s => forced.has(s) && seen.get(s) > desk.from.length * 200 * .01), STYLES.map(s => `${s} ${forced.has(s) ? '' : 'NEVER '}${seen.get(s) ?? 0}`).join(', '));
      ok(`no style twice in a row, ${desk.name}`, twice === 0, `${twice} times`);
      ok(`all of ${flights} throws start and end where they should, without a jump, and drop in from above, ${desk.name}`, !wrong.size, [...wrong].slice(0, 5).join('; '));
      // The way back is planned as a throw of its own and played backwards. All of these end high up in a low window, and one gravity for all leaves
      // little room for different arches there. So what counts is that they take different times, and that no two in a row look the same.
      const mirrored = desk.from.map(from => { const far = Math.hypot(desk.bin.x - from[0], desk.bin.y - from[1]), out = volley(plan, desk, from, 60, afresh, 31), home = volley(plan, desk, from, 60, list => ({ avoid: [out[list.length].style, ...list.slice(-1).map(f => f.style)], back: true }), 32); return { wrong: home.flatMap(f => faults(f, desk)), again: out.filter((f, i) => detour(trace(f, far), trace(home[i], far)) < .03).length / 60, same: out.filter((f, i) => f.style === home[i].style).length, back: differ(home) }; });
      ok(`the way back is another one than the way there, ${desk.name}`, mirrored.every(m => m.again < .12 && !m.same), `${mirrored.map(m => percent(m.again)).join(', ')} go back the way they came`);
      ok(`and no two ways back are alike, ${desk.name}`, mirrored.every(({ back }) => back.route.mean > .09 && back.course.mean > .22 && back.uneven > .22 && back.again < .04), mirrored.map(({ back }) => `${percent(back.route.mean)}, ${percent(back.course.mean)} and ${percent(back.uneven)}, same again ${percent(back.again)}`).join('; '));
      ok(`nor is anything wrong with one, ${desk.name}`, mirrored.every(m => !m.wrong.length), [...new Set(mirrored.flatMap(m => m.wrong))].slice(0, 5).join('; '));
    }
  },
  async 'variety: ways to unfold'() {
    const ways = OPENINGS.flatMap((name, i) => [1, 2].map(k => unfolding(opening({ name, rand: random(i * 10 + k) })))), points = pairs(ways, unlike), open = pairs(ways, ajar), times = ways.map(w => w.time);
    // Different sheets opened in the one old way were 4 % and 2 % apart, and all took 0.8 s.
    ok('the same sheet opens in ways that look different', OPENINGS.length >= 5 && points.mean > .09 && open.mean > .08, `points ${(points.mean * 100).toFixed(1)} % of half the diagonal apart, open ${(open.mean * 100).toFixed(1)} % differently far`);
    ok('some quickly and some slowly', Math.max(...times) > Math.min(...times) * 1.7, `${Math.min(...times).toFixed(2)} to ${Math.max(...times).toFixed(2)} s`);
    const far = OPENINGS.flatMap((a, i) => OPENINGS.slice(0, i).map(b => [Math.min(...ways.filter(w => w.name === a).flatMap(p => ways.filter(w => w.name === b).map(q => unlike(p, q)))), `${a} and ${b}`])).sort((a, b) => a[0] - b[0]);
    ok('no two of them are the same thing under two names', far[0][0] > .02, `${(far[0][0] * 100).toFixed(1)} % between ${far[0][1]}`);
    const more = [[160, 190], [480, 320], [600, 60]].flatMap((size, k) => OPENINGS.map((name, i) => Object.assign(unfolding(opening({ name, rand: random(i * 10 + k) }), k + 1, size), { size })));
    const wrong = [...ways, ...more].filter(w => !(w.first < .06 && w.off < .05 && w.far < 1.4 && w.leap < .45)).map(w => `${w.name} ${w.size ?? ''}: first step ${w.first.toFixed(3)}, longest ${w.leap.toFixed(2)}, farthest ${w.far.toFixed(2)}, ${w.off.toFixed(2)} px from flat`);
    ok('each begins at the ball, never bursts, and ends quite flat', !wrong.length, wrong.slice(0, 4).join('; ') || `at most ${Math.max(...[...ways, ...more].map(w => w.far)).toFixed(2)} of half the diagonal out`);
    const rand = random(3), seen = new Map(); let last, twice = 0;
    for (let i = 0; i < 600; i++) { const { name } = opening({ rand, avoid: last }); if (name === last) twice++; seen.set(last = name, (seen.get(name) ?? 0) + 1); }
    ok('all of them turn up, and never one twice in a row', !twice && OPENINGS.every(name => seen.get(name) > 20), [...seen].join(' '));
  },
  async 'variety: acts'() {
    const wrong = [];
    for (const desk of DESKS) for (const count of [1, 2, 5, 14, 24]) for (const [make, names, longest] of [[stage, ACTS, 3700], [back, BACKS, 3700]]) for (const act of names) for (let seed = 1; seed <= 8; seed++) {
      const pieces = litter(desk, count, seed).map((p, i) => (count > 4 && i > 0 && i < 4 ? { ...p, inside: 0 } : p));
      const told = make({ act, pieces, bin: desk.bin, window: desk.window, roll: dice(seed) }), at = told.cues.map(c => c.at), name = `${act} with ${count}`;
      if (told.act !== act) wrong.push(`${name} became ${told.act}`);
      if ([...told.cues.map(c => c.piece)].sort((a, b) => a - b).join() !== pieces.map((_, i) => i).join()) wrong.push(`${name} does not take every piece once`);
      if (at.some((t, i) => !(t >= 0) || (i && t < at[i - 1])) || at[0] > 400 || at.at(-1) > longest) wrong.push(`${name} at ${at.map(Math.round)}`);
      if (told.cues.some(c => (c.flight && !STYLES.includes(c.flight)) || (c.pace && !(c.pace > .5 && c.pace < 2.2)))) wrong.push(`${name} asks for ${JSON.stringify(told.cues.find(c => c.flight || c.pace))}`);
    }
    ok('every act takes every piece once, in good time, and asks only for flights there are', !wrong.length, [...new Set(wrong)].slice(0, 4).join('; '));
    const desk = DESKS[0], pieces = litter(desk), [old] = [table([1, 2].map(() => beat(queue({ pieces }))))];
    for (const [what, make, names, many] of [['ways to clear the desk', stage, ACTS, 8], ['ways to put it all back', back, BACKS, 5]]) {
      const told = names.map((act, i) => beat(make({ act, pieces, bin: desk.bin, window: desk.window, roll: dice(i + 1) }))), t = table(told), near = pairs(told, (a, b) => (1 - Math.abs(alike(a, b))) / 2 + offbeat(a, b) * 2);
      ok(`${what} differ in order, rhythm and length`, names.length >= many && t.order < .6 && t.rhythm > .07 && t.longest > t.shortest * 1.8 && near.least > .05, `order alike by ${t.order.toFixed(2)}, once ${old.order.toFixed(2)}; rhythm ${(t.rhythm * 100).toFixed(0)} % apart, once ${(old.rhythm * 100).toFixed(0)} %; ${t.shortest} to ${t.longest} ms`);
    }
    // The same act again is not a recording either.
    const again = ACTS.map(act => table([1, 2, 3, 4].map(seed => beat(stage({ act, pieces, bin: desk.bin, window: desk.window, roll: dice(seed) })))));
    ok('and none is the same the second time', again.every(t => t.longest > t.shortest && (t.order < .999 || t.rhythm > .005)), again.map((t, i) => `${ACTS[i]} ${t.order.toFixed(2)}`).join(', '));
  },
  // Different names are not different ways: on a full desk most of them had become the same short arch or line once. So this holds what they look like, one after the other.
  async 'variety: ways of a whole desk'() {
    const seen = back => rich(Array.from({ length: 36 }, (_, i) => crowd(back ? 'back' : 'bin', i + 201)).map(({ window, balls }) => ({ high: window[1], ways: balls.map(b => outline(b.body, back)).sort((a, b) => a.start - b.start) })));
    const [there, back] = [seen(false), seen(true)], percent = n => `${(n * 100).toFixed(0)} %`, told = r => `${percent(r.plain)} plain, ${percent(r.pairs)} two of them in a row, ${percent(r.sharp)} with a sharp turn, ${percent(r.line)} a line, ${percent(r.low)} flat, ${percent(r.short)} too quick, ${percent(r.apart)} apart in ${r.count}`;
    ok('few ways back are plain arches, and hardly ever two of them follow each other', back.plain < .58 && back.pairs < .3 && back.sharp > .28, `${told(back)}; once 62 %, 37 % and 24 %`);
    ok('they are more than a line and long enough to be seen', back.line < .1 && back.low < .13 && back.short < .13, 'once 16 %, 18 % and 17 %');
    ok('and each looks different from the one before it', back.apart > .175, `${percent(back.apart)} of the height of the window between them, once 16 %`);
    ok('and so it is on the way there', there.pairs < .41 && there.line < .1 && there.short < .1 && there.apart > .16, told(there));
  },
  // Everything that flies, knocks and falls is one world with one set of laws. What moves by rules of its own looks wrong next to the rest.
  async 'physics: the laws, without a browser'() {
    const most = list => Math.max(...list), least = list => Math.min(...list), near = list => `${least(list).toFixed(2)} to ${most(list).toFixed(2)}`;
    const flights = [...throws(false), ...throws(true)], told = flights.map(forces), bent = told.filter(f => BENT.includes(f.style)), plain = told.filter(f => !BENT.includes(f.style)), powers = told.map(f => f.power).filter(Boolean);
    ok('one gravity pulls every throw, there and back', new Set(told.map(f => f.style)).size === STYLES.length && plain.every(f => Math.abs(f.g / 4600 - 1) < .01), `${near(plain.map(f => f.g / 46))} % of it in ${plain.length} throws`);
    ok('the air holds each back with the square of its speed', powers.length > 200 && powers.every(n => Math.abs(n - 2) < .1) && told.every(f => f.c > 0), `with the power ${near(powers)} in ${powers.length} throws`);
    /** What is left when gravity, the air and the spin have had their share. A flutter and a curve go by their own law, but by one for the whole flight. */
    const pulled = list => list.filter(f => f.odd > f.most || f.left > .02 || f.across > 1.001 || f.strange > .03).map(f => `${f.style}: ${f.odd.toFixed(3)} s, ${f.left.toFixed(3)} along, ${f.across.toFixed(3)} across, ${f.strange.toFixed(3)} off its law`);
    const wrong = pulled(told);
    ok('and nothing else moves them but spin with no more than their weight, and at first a hand, or the rim, but only on the way there', !wrong.length && told.every((f, i) => !f.most || !flights[i].scene.back), wrong.slice(0, 3).join('; ') || `at most ${most(told.map(f => f.left)).toFixed(4)} weights left, across by ${near(bent.map(f => f.across))}, ${most(bent.map(f => f.strange)).toFixed(3)} off the law of that`);
    const hits = flights.flatMap(rebounds);
    ok('paper bounces badly: it keeps less than .55 of its speed', hits.length > 200 && hits.every(h => h.away > .1 && h.away < .55 && h.all < 1), `${near(hits.map(h => h.away))} in ${hits.length} hits`);
    // Desks full of balls that all fly at once, planned as in a page. What they did is worked out from where they were.
    const kinds = { bin: 30, back: 30, drop: 6, place: 6 }, crowds = Object.entries(kinds).flatMap(([kind, many]) => Array.from({ length: many }, (_, i) => crowd(kind, i + 1))), balls = crowds.flatMap(c => c.balls), met = crowds.map(knocks), knocked = met.flat(), both = knocked.filter(k => !k.alone);
    const middle = (list, share = .5) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * share)], bad = list => list.slice(0, 3).map(k => JSON.stringify(k, (_, v) => (typeof v === 'number' ? +v.toPrecision(3) : v))).join('; ');
    const uneven = knocked.filter(k => k.alone || !(k.lost < 1e-6 && k.twist < 1e-6 && Math.abs(k.touch - 1) < 1e-6));
    ok('two balls that knock in the air touch, and push each other alike, spin included', both.length > 300 && !uneven.length, bad(uneven) || `at most ${most(both.map(k => k.lost)).toExponential(1)} of the momentum and ${most(both.map(k => k.twist)).toExponential(1)} of the turning is lost in ${both.length} knocks`);
    const odd = both.filter(k => !(k.energy < 1 + 1e-9 && k.give > .03 && k.give < .55 && k.skin > .03 && k.skin < .55 && k.slant < .9 && k.fast < 6501 && k.spin < 40.1));
    ok('no energy comes out of nothing, and paper is no rubber there either', !odd.length && both.filter(k => k.energy < .95).length > 150, bad(odd) || `${near(both.map(k => k.energy))} of the energy is left, ${near(both.map(k => k.give))} of the speed comes back, up to ${most(both.map(k => k.slant)).toFixed(2)} of a push goes sideways`);
    const after = balls.map(b => forces(b.body.flight)), off = pulled(after), hit = balls.filter(b => b.body.flight.bounces.some(({ on }) => on === 'ball'));
    ok('after that nothing moves them either but gravity, the air and their own spin', hit.length > 300 && !off.length, off.slice(0, 3).join('; ') || `at most ${most(after.map(f => f.left)).toFixed(4)} weights left in ${hit.length} balls that were hit`);
    const close = crowds.map(nearest);
    ok('no two of them are ever in the same place', close.every(n => n > .98), `at least ${least(close).toFixed(4)} of their two radii apart`);
    ok('everybody gets home from there', balls.every(b => missed(b) < .05), `at most ${most(balls.map(missed)).toExponential(1)} px off`);
    ok('and one that is going to be hit flies as it was going to until then', balls.filter(b => b.anew).length > 100 && balls.every(b => b.changed < 1e-6), `off by at most ${most(balls.map(b => b.changed)).toExponential(1)} px in ${balls.reduce((sum, b) => sum + b.anew, 0)} new flights`);
    const waits = kind => crowds.filter(c => c.kind === kind).flatMap(c => c.balls.map(b => b.wait)), busy = kind => met.filter((_, i) => crowds[i].kind === kind && crowds[i].balls.length >= 12).map(list => list.length);
    ok('they hardly wait for that', ['bin', 'back'].every(kind => middle(waits(kind), .95) < .1 && middle(waits(kind), .99) < .4 && most(waits(kind)) < 1), Object.keys(kinds).map(kind => `${kind} ${[.5, .95, 1].map(share => middle(waits(kind), share).toFixed(3)).join(', ')} s`).join('; '));
    ok('and there is something to see', middle(busy('bin')) >= 3 && middle(busy('back')) >= 2, `${middle(busy('bin'))} knocks on half of the full desks, ${middle(busy('back'))} on the way back`);
    // One with a seed has promised its flight. It is never hit, and the others keep out of its way.
    const some = Array.from({ length: 48 }, (_, i) => crowd(i % 2 ? 'back' : 'bin', i + 101, { fixed: k => k % 4 === 1 })), kept = some.flatMap(c => c.balls).filter(b => b.body.fixed), apart = (a, b) => most(Array.from({ length: 21 }, (_, i) => { const [p, q] = [a, b].map(f => f.where(f.time * i / 20)); return Math.hypot(p.x - q.x, p.y - q.y, p.angle - q.angle); }));
    ok('a promised flight is always the same, whoever else is in the air', kept.length > 30 && kept.every(b => !b.body.flight.bounces.some(({ on }) => on === 'ball') && apart(b.body.flight, plan({ ...b.scene(), sense: b.body.sense })) < 1e-9), `${kept.length} of them`);
    const pressed = some.filter(c => c.balls.some(b => b.body.fixed && b.wait > .49));
    ok('the others keep out of its way, and it leaves after half a second at the latest', kept.every(b => b.wait < .51) && some.every(c => pressed.includes(c) || nearest(c) > .98) && pressed.length < some.length / 3, `after ${near(kept.map(b => b.wait))} s, on ${pressed.length} of ${some.length} desks one of them had to wait as long as that, ${least(some.filter(c => !pressed.includes(c)).map(nearest)).toFixed(4)} of the two radii apart`);
    const bumps = Array.from({ length: 400 }, (_, i) => bump(i + 1)).filter(Boolean);
    ok('two balls of the heap push each other alike, spin included', bumps.length > 350 && bumps.every(b => b.lost < .005 && b.twist < .06 && b.energy < 1 && b.given > .1), `at most ${(most(bumps.map(b => b.lost)) * 100).toFixed(2)} % of the momentum and ${(most(bumps.map(b => b.twist)) * 100).toFixed(1)} % of the turning is lost, ${near(bumps.map(b => b.energy))} of the energy is left`);
    ok('inside the bin gravity is the same', Math.abs(drop(3000) - .99) < .01, `${(drop(3000) * 100).toFixed(1)} % after a tenth of a second, with air`);
    const steady = [900, 1500, 3000].map(most => drop(most, most) * (most + 460) / most);
    ok('and so is the air: what falls no faster outside does not in there', steady.every(n => Math.abs(n - 1) < .02), `${near(steady)} of its speed after a tenth of a second`);
    const tips = [false, true].flatMap(without => Array.from({ length: 12 }, (_, i) => [tip(-1, i + 1, without), tip(1, i + 1, without)]));
    ok('a hit on the left tips the bin to the left, and the same on the right as far to the right', tips.every(([left, right]) => left < -.1 && right > .1 && Math.abs(left + right) < right * .05), `${near(tips.map(([, right]) => right))} degrees`);
    const dents = [150, 1500, 5000].map(dent);
    ok('a dent begins at nothing, springs back and is gone after 0.3 s', dents.every(d => d.first === 0 && d.when > .01 && d.when < .05 && d.back > d.when && d.back < .1 && d.left < .01 && d.after === 0), dents.map(d => `${d.deep.toFixed(1)} px after ${(d.when * 1000).toFixed()} ms, back after ${(d.back * 1000).toFixed()}`).join('; '));
    ok('and it is the same one in the air and in the bin', dents.every(d => d.off < .05), `at most ${(most(dents.map(d => d.off)) * 100).toFixed(1)} % of it apart`);
  },
  async 'physics: into the bin, against its rim, and against each other'() {
    const page = await open(`${server.url}/test/list.html`, { viewport: { width: 1000, height: 700 } }, fed);
    const { inside, rim, met } = await page.evaluate(async () => {
      /** Throws all of these and tells about each one in every frame, from when it flies until a moment after it has dropped in. */
      const film = async (things, start, over) => {
        const all = things.map(start), seen = all.map(() => []);
        for (let i = 0; i < 20000 && !seen.every(over); i++) {
          const balls = all.map(e => e.ball ?? e), idle = balls.some(ball => !ball.state || ball.state === 'loading'), now = window.beat(idle ? 0 : 1000 / 120); // time stands still until all are ready
          await new Promise(done => { if (idle) return setTimeout(done, 4); const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
          all.forEach(({ body, button }, k) => {
            if (balls[k].state === 'flying') { const { center: [x, y], turn } = balls[k].pose(); seen[k].push({ now, x, y, turn }); }
            else if (body) { const q = button.getBoundingClientRect(); seen[k].push({ now, x: q.left + q.width / 2, y: q.top + q.height / 2, angle: parseFloat(button.style.rotate) }); }
            else if (balls[k].state === 'landed') seen[k].push({ now });
            const leans = all[k].bin?.style.rotate; if (leans && seen[k].length) seen[k].at(-1).lean = parseFloat(leans);
          });
        }
        return all.map((e, k) => ({ style: (e.ball ?? e).flight, most: (e.ball ?? e).most, seen: seen[k] }));
      };
      const lay = (many, left, top, width = 170, height = 100) => { document.body.innerHTML = Array.from({ length: many }, (_, i) => `<div class="paper" style="position:absolute;left:${left(i)}px;top:${top(i)}px;width:${width}px;height:${height}px;background:#fff">Sheet ${i}</div><div class="place" style="position:absolute;left:${35 + i * 195}px;top:530px;width:140px"></div>`).join(''); return [...document.querySelectorAll('.paper')]; };
      const toss = styles => film(lay(5, i => 20 + i * 195, () => 150), (paper, i) => {
        const bin = window.wastebasket({ into: document.querySelectorAll('.place')[i], ready: false });
        return Object.assign(bin.toss(paper, { slot: null, flight: styles[i] }), { bin: bin.element.shadowRoot.querySelector('.bin') });
      }, list => list.filter(s => s.angle !== undefined).length > 4);
      const inside = await toss(['toss', 'lob', 'flick', 'stall', 'lob']), rim = await toss(['rim', 'rim', 'rim', 'rim', 'rim']);
      const met = await film(lay(16, i => (i % 2 ? 660 : 20), i => 230 + i * 14, 320, 220), (paper, i) => window.crumple(paper, { to: () => ({ x: i % 2 ? 180 : 820, y: 600, diameter: 120, mouth: { left: 0, right: 1000, y: 594 } }), flight: 'toss' }), list => list.length > 0 && !list.at(-1).turn);
      return { inside, rim, met };
    });
    const speed = (a, b) => Math.hypot(b.x - a.x, b.y - a.y) / (b.now - a.now) * 1000;
    const drops = inside.map(({ style, most, seen }) => { // what a fall adds to the square of the speed, and what the air takes of it, depends only on how deep it is
      const i = seen.findIndex(s => s.angle !== undefined), [a, b, , c, d] = seen.slice(i - 2), [m, n] = [a.turn, b.turn], deep = (c.y + d.y - a.y - b.y) / 2, landed = seen[i], left = Math.exp(-2 * 4600 * deep / most ** 2);
      return { style, stops: Math.hypot(c.x - landed.x, c.y - landed.y) / Math.hypot(b.x - a.x, b.y - a.y), before: speed(a, b), kept: speed(c, d) / Math.sqrt(speed(a, b) ** 2 * left + most ** 2 * (1 - left)), turned: [0, 3, 6].reduce((sum, k) => sum + n[k + 1] * m[k] - n[k] * m[k + 1], 0) / 2, turns: d.angle - c.angle };
    });
    ok('a ball drops into the bin as fast as it came', drops.every(d => d.before > 800 && Math.abs(d.kept - 1) < .1), drops.map(d => `${d.style} ${d.before.toFixed()} px/s, keeps ${(d.kept * 100).toFixed()} %`).join(', '));
    ok('and goes on turning the same way round', drops.filter(d => Math.abs(d.turned) > .003).length > 2 && drops.every(d => Math.abs(d.turned) < .003 || d.turned * d.turns > 0), drops.map(d => `${(d.turned * 120).toFixed(1)} then ${(d.turns * 120).toFixed(1)} rad/s`).join(', '));
    ok('without standing still at the mouth', drops.every(d => d.stops > .4), `the first step in there is ${drops.map(d => d.stops.toFixed(2)).join(', ')} of the last one outside`);
    const rims = rim.map(({ style, seen }, i) => { const s = seen.find(s => s.lean && s.turn); return { style, side: s && s.x - i * 195 - 105, lean: s?.lean }; }).filter(h => h.style === 'rim' && h.lean); // one that another ball has hit before may never get there
    ok('a ball that hits the rim tips the bin to that side before it falls in', rims.length > 2 && rims.every(h => h.side * h.lean > 0), rims.map(h => `${h.side?.toFixed()} px from the middle, ${h.lean?.toFixed(2)} degrees`).join('; '));
    // How much each ball changes its speed from one frame to the next, apart from gravity: the air alone never makes that 60 px/s. Two or three that knock
    // against each other do so in the same frame, and what they get adds up to nothing. That holds exactly in the sums above. Here it shows that both get it.
    // One that finds no way to be tossed is thrown in another style, and there a hand may push it at first.
    const frames = new Map(), hits = [], long = ([x, y]) => Math.hypot(x, y), add = list => list.reduce(([x, y], more) => [x + more[0], y + more[1]], [0, 0]);
    for (const { style, seen } of met) seen.slice(2).forEach((c, k) => { const [a, b] = seen.slice(k, k + 2), change = c.turn && a.now > seen[0].now + (HELD[style] ?? 0) * 1000 && [(c.x - 2 * b.x + a.x) * 120, (c.y - 2 * b.y + a.y) * 120 - 4600 / 120]; if (change && long(change) > 60) frames.set(c.now, [...frames.get(c.now) ?? [], change]); });
    for (const all of frames.values()) if (all.some(change => long(change) > 200)) hits.push(all);
    const given = hits.flat().reduce((sum, change) => sum + long(change), 0), left = hits.reduce((sum, all) => sum + long(add(all)), 0);
    ok('equal sheets that meet in the air throw each other back, one as hard as the other', hits.length > 4 && left < given * .15, `${given.toFixed()} px/s given in ${hits.length} frames, ${(left / given * 100).toFixed()} % of it to one side only`);
    ok('physics: no errors', !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  // What is seen of a landing: where the paper is drawn in each picture of a fast screen, and how far it reaches. Dents have a check of their own.
  async 'physics: down on the page, and home'() {
    const page = await open(`${server.url}/test/bench.html`, { viewport: { width: 1200, height: 800 } }, fed);
    await undented(page);
    await page.goto(`${server.url}/test/list.html`); await page.waitForFunction(() => window.crumple);
    const { film, back } = await page.evaluate(async () => {
      const sizes = [[320, 220], [100, 44], [180, 110], [260, 180], [60, 60], [160, 190], [420, 150], [120, 90]], rest = slow => new Promise(done => { if (slow) return setTimeout(done, 2); const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
      document.body.innerHTML = [...sizes, ...sizes].map(([w, h], i) => `<div class="paper" style="position:absolute;left:${20 + i * 211 % 640}px;top:${20 + i * 137 % 460}px;width:${w}px;height:${h}px;background:#fff">Sheet ${i}</div>`).join('');
      const papers = [...document.querySelectorAll('.paper')], look = () => papers.map(p => { const { left, top, width, height } = p.getBoundingClientRect(); return [left, top, width, height, p.style.cssText, p.checkVisibility({ visibilityProperty: true })].join(); }), before = look();
      const balls = papers.map(paper => window.crumple(paper, { to: () => ({ x: 1080, y: 700, diameter: 60 }) })), film = balls.map(() => []);
      /** How far the paper stands out beyond its place and the ball that it was, turned like this. */
      const out = ({ sheet: { now: { vertices } } }, [a, b, , c, d, , e, f], [x, y], [w, h], span) => { let most = 0; for (let i = 0; i < vertices.length; i += 7) { const [p, q, r] = vertices.subarray(i, i + 3), u = a * p + c * q + e * r, v = b * p + d * q + f * r; most = Math.max(most, Math.min(Math.hypot(Math.max(Math.abs(x + u) - w / 2, 0), Math.max(Math.abs(y + v) - h / 2, 0)), Math.hypot(u, v) - span)); } return most; };
      const run = async over => {
        for (let i = 0; i < 20000 && !over(); i++) {
          const idle = balls.some(ball => ball.state === 'loading'); window.beat(idle ? 0 : 1000 / 240); await rest(idle);
          balls.forEach((ball, k) => {
            const { state } = ball; if (state !== 'returning' && state !== 'unfolding') return;
            const pose = ball.pose(), box = papers[k].getBoundingClientRect(), [x, y, z] = pose.center, near = 1500 / (1500 - z), at = [600 + (x - 600) * near, 400 + (y - 400) * near], off = [at[0] - box.left - box.width / 2, at[1] - box.top - box.height / 2], list = film[k];
            const last = list.at(-1), t = pose.turn, now = { state, off, turn: t, size: pose.size * near, radius: pose.sheet.now.radius, span: last?.state === 'unfolding' ? last.span : pose.sheet.span };
            now.turned = last ? Math.acos(Math.min((t.reduce((sum, n, i) => sum + n * last.turn[i], 0) - 1) / 2, 1)) * 240 : 0;
            if (state === 'unfolding') now.out = out(pose, t, off, [box.width, box.height], now.span) - out(pose, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0], [box.width, box.height], now.span);
            list.push(now);
          });
        }
      };
      await run(() => balls.every(ball => ball.state === 'landed'));
      let home = 0; for (const ball of balls) ball.undo().then(() => home++);
      await run(() => home === balls.length);
      const after = look(); return { film, back: before.every((b, i) => b === after[i]) };
    });
    const middle = list => list.slice().sort((a, b) => a - b)[list.length >> 1], far = ([x, y]) => Math.hypot(x, y), most = key => Math.max(...downs.map(d => d[key])), least = key => Math.min(...downs.map(d => d[key]));
    const downs = film.map(list => {
      const k = list.findIndex(p => p.state === 'unfolding'), speed = list.map((p, i) => (i ? [(p.off[0] - list[i - 1].off[0]) * 240, (p.off[1] - list[i - 1].off[1]) * 240] : [0, 0])), end = list.findIndex((p, i) => i > k && far(speed[i]) < 1), way = speed[k - 1], skid = list.slice(k, end);
      const change = (values, from, to) => Math.max(...values.slice(from, to).map((v, i) => Math.abs(v - values[from + i - 1])));
      return {
        fast: far(way), beside: far(list[k].off), time: (end - k) / 240,
        brake: Math.max(...speed.slice(k, end + 2).map(([x, y], i) => Math.hypot(x - speed[k + i - 1][0], y - speed[k + i - 1][1]) * 240 / 4600)),
        bent: Math.max(...skid.map((_, i) => speed[k + i]).filter(v => far(v) > 100).map(([x, y]) => Math.acos(Math.min((x * way[0] + y * way[1]) / far([x, y]) / far(way), 1)) * 57.3)),
        away: Math.max(...skid.map((p, i) => far(p.off) - far(list[k + i - 1].off))), left: Math.max(...list.slice(end).map(p => far(p.off))),
        spun: change(list.map(p => p.turned), k, list.length), swells: change(list.map(p => p.size), k, k + 2), open: (list.findIndex((p, i) => i > k && p.radius > list[k - 1].radius * 1.05) - k) / 240, out: Math.max(...list.slice(k).map(p => p.out)),
      };
    });
    ok('a ball that comes home comes down on the page before its place, and the page slows it down', downs.length === 16 && least('fast') > 500 && least('beside') > 2 && most('beside') < 165 && most('brake') < 14, `at ${least('fast').toFixed()} to ${most('fast').toFixed()} px/s, ${least('beside').toFixed()} to ${most('beside').toFixed()} px before it, and with at most ${most('brake').toFixed(1)} times its weight`);
    ok('it skids on the way it came, and lies still just there', most('bent') < 32 && most('away') < .1 && most('left') < .5, `at most ${most('bent').toFixed()} degrees off its way, and ${most('left').toFixed(2)} px off its place after ${middle(downs.map(d => d.time)).toFixed(3)} s`);
    ok('neither its turning nor its size jumps as it touches down', most('spun') < 9 && most('swells') < .01, `at most by ${most('spun').toFixed(1)} rad/s and ${(most('swells') * 100).toFixed(1)} % from one picture to the next`);
    ok('it opens while it skids, and its corners do not stand out', middle(downs.map(d => d.open)) < .12 && most('out') < 25, `half of them have grown by a twentieth after ${middle(downs.map(d => d.open)).toFixed(3)} s; ${most('out').toFixed()} px farther out than unturned at most`);
    ok('and every element is as it was', back);
    ok('landing: no errors', !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  // Twice the same throws, once without the dents. What is different is what a hit does to the picture of a ball.
  async 'physics: the dent where a ball was hit, as it is drawn'() {
    const [plain, dented] = await each([true, false], async without => {
      const page = await open(`${server.url}/test/bench.html`, { viewport: { width: 1000, height: 700 } }, fed);
      if (without) await undented(page);
      await page.goto(`${server.url}/test/list.html`); await page.waitForFunction(() => window.crumple);
      return page.evaluate(async () => {
        document.body.innerHTML = Array.from({ length: 16 }, (_, i) => `<div class="paper" style="position:absolute;left:${i % 2 ? 660 : 20}px;top:${20 + i * 29}px;width:320px;height:220px;background:#fff">Sheet ${i}</div>`).join('');
        const balls = [], film = [];
        for (const [i, paper] of document.querySelectorAll('.paper').entries()) { // one after the other: they are asked for a throw in the order in which their pictures are ready, and both pages have to get the same throws
          balls.push(window.crumple(paper, { to: () => ({ x: i % 2 ? 180 : 820, y: 600, diameter: 120, mouth: { left: 0, right: 1000, y: 594 } }), flight: 'toss' }));
          while (balls[i].state === 'loading') { window.beat(0); await new Promise(done => setTimeout(done, 2)); }
        }
        for (let i = 0; i < 20000 && !balls.every(ball => ball.state === 'landed'); i++) {
          const idle = balls.some(ball => ball.state === 'loading'); window.beat(idle ? 0 : 1000 / 240);
          await new Promise(done => { if (idle) return setTimeout(done, 2); const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
          if (!idle) film.push(balls.map(ball => { if (ball.state !== 'flying') return null; const { center: [x, y, z], size, turn, sheet } = ball.pose(), near = 1500 / (1500 - z); return { x: 500 + (x - 500) * near, y: 350 + (y - 350) * near, round: sheet.ball * .72 * size * near, turn, style: ball.flight }; }));
        }
        return film;
      });
    });
    const dents = [], over = 75; // pictures in 0.31 s
    let late = 0;
    for (let k = 0; k < 16; k++) {
      let last = null; // the last ball it has touched, and when
      for (let i = 0; i < plain.length; i++) {
        const a = plain[i][k], b = dented[i]?.[k]; if (!a || !b || a.style !== 'toss') continue;
        const deep = Math.hypot(b.x - a.x, b.y - a.y) / a.round;
        for (const [j, o] of plain[i].entries()) {
          const p = plain[i - 1]?.[j], q = plain[i - 1]?.[k]; if (!p || !q || !o || j === k) continue;
          const x = o.x - a.x, y = o.y - a.y, long = Math.hypot(x, y); if (long - Math.abs(long - Math.hypot(p.x - q.x, p.y - q.y)) > (a.round + o.round) * 1.02) continue; // it may touch between two pictures
          if (!last || last.i < i - 40) dents.push(last = { dent: { deep: 0, from: i, nx: x / long, ny: y / long, until: i + 14 } });
          else if (last.j !== j) last.dent.until = Math.min(last.dent.until, i - 1); // from here on it has two
          Object.assign(last, { i, j });
        }
        if (!last || last.i < i - over) late = Math.max(late, deep);
        const dent = last?.dent; if (!dent || deep < dent.deep || i > dent.until) continue;
        // The picture is turned first and pressed then: what is left without the turn is the dent.
        const x = (b.x - a.x) / a.round, y = (b.y - a.y) / a.round, pressed = (u, v) => [0, 1].map(r => [0, 1, 2].reduce((sum, c) => sum + b.turn[c * 3 + r] * (a.turn[c * 3] * u + a.turn[c * 3 + 1] * v), 0)), [u, v] = pressed(x / deep, y / deep), [p, q] = pressed(-y / deep, x / deep);
        Object.assign(dent, { deep, at: i, way: (x * dent.nx + y * dent.ny) / deep, along: (u * x + v * y) / deep, across: (q * x - p * y) / deep });
      }
    }
    const hits = dents.map(d => d.dent).filter(d => d.deep > .02), most = key => Math.max(...hits.map(h => h[key])), least = key => Math.min(...hits.map(h => h[key]));
    ok('a ball that is hit is pressed flat where the other one touches it', hits.length > 5 && least('way') > .8 && hits.every(h => h.along < 1 - h.deep * .9 && h.across > 1), `${hits.length} dents, at most ${(Math.acos(least('way')) * 57.3).toFixed()} degrees beside the other ball; ${least('along').toFixed(2)} of its width is left along the hit, ${most('across').toFixed(2)} across`);
    ok('by no more than three tenths of its radius, at once, and not for long', most('deep') < .301 && most('deep') > .05 && late < 1e-4, `${(most('deep') * 100).toFixed(1)} % at most, after ${(Math.max(...hits.map(h => h.at - h.from)) / 240).toFixed(3)} s, and nothing after 0.31 s`);
  },
  // A real page from outside: where every ball is seen in each frame, and nothing that the code says about itself. Only the dents are left out: they
  // move the middle of a ball a little for a moment, and have a check of their own.
  async 'physics: a full page, judged by where things are seen'() {
    const page = await open(`${server.url}/test/bench.html`, { viewport: { width: 1000, height: 700 } }, fed);
    await undented(page);
    await page.goto(`${server.url}/test/list.html`); await page.waitForFunction(() => window.crumple);
    const shoot = ([count, dense]) => page.evaluate(async ([count, dense]) => {
      const rest = slow => new Promise(done => { if (slow) return setTimeout(done, 2); const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
      const spot = i => (dense ? [90 + i * 5 % 6 * 95, 60 + i * 7 % 5 * 85, 130, 90] : [20 + i * 397 % 620, 20 + i * 211 % 370, 150 + i * 37 % 190, 90 + i * 53 % 130]);
      document.body.innerHTML = Array.from({ length: count }, (_, i) => { const [x, y, w, h] = spot(i); return `<div class="paper" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fff">Sheet ${i}</div>`; }).join('');
      const papers = [...document.querySelectorAll('.paper')], bin = window.wastebasket({ ready: false, room: count }), all = [], frames = [];
      const look = ({ ball, button }) => {
        const state = ball?.state, waits = ball?.waits !== undefined, air = state === 'flying' || state === 'returning', pose = air || state === 'crumpling' || state === 'unfolding' || (state === 'landed' && (waits || button?.classList.contains('leaving'))) ? ball.pose() : null;
        const box = button?.isConnected ? button.getBoundingClientRect() : null, [x, y, z] = pose?.center ?? [], near = 1500 / (1500 - z);
        return {
          state, waits, style: air ? ball.flight : undefined, lies: box && [box.left + box.width / 2, box.top + box.height / 2],
          drawn: pose && [innerWidth / 2 + (x - innerWidth / 2) * near, innerHeight / 2 + (y - innerHeight / 2) * near, pose.sheet.ball * .72 * pose.size * near, pose.sheet.span * pose.size * near], // as seen, and how far it reaches, on average and with its farthest corner
          down: state === 'unfolding' ? { x, y, round: pose.sheet.ball * .72 } : undefined, // on the page
        };
      };
      const run = async (start, over) => {
        for (let i = 0, k = 0; i < 20000 && !(k === count && over()); i++) {
          const idle = all.some(({ ball }) => !ball || ball.state === 'loading'); // time stands still until all are ready
          if (!idle && k < count && frames.length % (dense ? 4 : 8) === 0) start(k++);
          window.beat(idle ? 0 : 1000 / 120);
          await rest(idle || all.some(({ ball }) => ball?.state === 'unfolding'));
          if (!idle) frames.push({ balls: all.map(look) });
        }
      };
      let calm = 0, home = 0, leap = 0;
      const { prototype } = (await import('/src/traffic.js')).Traffic, { still } = prototype, told = new Map();
      prototype.still = function (body, at, from, to) { if (told.has(body)) leap = Math.max(leap, Math.abs(from - told.get(body))); told.set(body, from); still.call(this, body, at, from, to); };
      await run(k => { all.push(bin.toss(papers[k], { slot: null })); }, () => all.every(e => e.button) && ++calm > 60);
      await run(k => { all[k].back().then(() => home++); }, () => home === count);
      prototype.still = still;
      const { left, width, top, height } = bin.element.getBoundingClientRect();
      return {
        frames, home, leap, told: told.size, view: [innerWidth, innerHeight], rim: [left + width * 8 / 168, left + width * 160 / 168, top + height * 24 / 184],
        papers: papers.map(p => { const box = p.getBoundingClientRect(); return { w: box.width, h: box.height, x: box.left + box.width / 2, y: box.top + box.height / 2, seen: p.checkVisibility({ visibilityProperty: true }) }; }),
      };
    }, [count, dense]);
    const film = await shoot([12, false]);
    const down = film.papers.map(({ x, y }, k) => { const far = ball => Math.hypot(ball.drawn[0] - x, ball.drawn[1] - y), opens = film.frames.map(f => f.balls[k]).filter(ball => ball?.state === 'unfolding'); return [far(opens[0]), far(opens.at(-1))]; });
    const { free, led, pushes, nearest: near, twice, knocks: { flying, returning }, steady, waits } = judge(film), lost = pushes.map(p => p.lost).sort((a, b) => a - b); // from one frame to the next the air takes a little as well
    ok('on a page as well nothing leads a ball: it only turns off its way where it touches something', !led.length, led.slice(0, 3).join('; ') || `at most ${free.toFixed(3)} weights left between two hits`);
    ok('they hit each other there, one as hard as the other, and heavy ones are harder to move', flying && returning && flying + returning > 3 && lost[lost.length >> 1] < .05 && lost.filter(n => n > .2).length < lost.length / 4, `${flying} times on the way there and ${returning} times on the way back, half of them with less than ${(lost[lost.length >> 1] * 100).toFixed(1)} % of it to one side only`);
    ok('and are never in the same place', near > .98, `at least ${near.toFixed(4)} of their two radii apart`);
    // Those that hang in the hand as a ball already, for a tenth of a second at least, and those that have just come down, until a tenth of a second after they lie still.
    const crowded = await shoot([24, true]), resting = crowded.papers.flatMap((_, k) => {
      const mine = crowded.frames.map(f => f.balls[k]), off = mine.findIndex(ball => ball?.state === 'flying'), on = mine.findIndex(ball => ball?.state === 'unfolding'), still = mine.findIndex((ball, i) => i > on && Math.hypot(ball.drawn[0] - mine[i - 1].drawn[0], ball.drawn[1] - mine[i - 1].drawn[1]) < .01);
      return [[off - 12, off], [on, still + 11]].flatMap(([from, to]) => mine.slice(from, to).flatMap((ball, i) => crowded.frames[from + i].balls.flatMap((other, j) => (j !== k && (other?.state === 'flying' || other?.state === 'returning') && other.drawn ? [Math.hypot(ball.drawn[0] - other.drawn[0], ball.drawn[1] - other.drawn[1]) / (ball.drawn[2] + other.drawn[2])] : []))));
    });
    ok('none flies through one that still hangs in the hand, or has just come down', resting.length > 300 && Math.min(...resting) > .97, `at least ${Math.min(...resting).toFixed(3)} of their two radii apart`);
    ok('and the others know in time when it is going to hang there', crowded.told === 24 && crowded.leap < 1 / 100, `what is told about ${crowded.told} of them changes by at most ${(crowded.leap * 1000).toFixed(1)} ms from one frame to the next`);
    ok('each is seen once in every frame, in the air or in the bin', !twice.length, twice.slice(0, 4).join('; '));
    ok('and goes out over the rim without a stop', steady.every(n => n > .4), `the slowest at ${Math.min(...steady).toFixed(2)} of its speed`);
    const bends = crowded.papers.map((_, k) => { const mine = crowded.frames.map(f => f.balls[k]), out = mine.findIndex(ball => ball?.state === 'returning'), [[a, b], [c, d]] = [[mine[out - 2].lies, mine[out - 1].lies], [mine[out].drawn, mine[out + 1].drawn]], [u, v] = [Math.atan2(b[1] - a[1], b[0] - a[0]), Math.atan2(d[1] - c[1], d[0] - c[0])]; return Math.abs((v - u + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * 57.3; }).sort((a, b) => a - b);
    ok('in the direction in which it was pulled', bends[12] < 12, `half of them within ${bends[12].toFixed()} degrees of it, the worst within ${bends.at(-1).toFixed()}`);
    ok('none waits for long', waits.filter(t => t < .1).length >= waits.length * .9 && Math.max(...waits) < 1, `at most ${Math.max(...waits).toFixed(3)} s`);
    ok('all come down a little before their own place, and lie in it again', film.home === 12 && film.papers.every(p => p.seen) && down.every(([first, last]) => first < 165 && last < .5), `at most ${Math.max(...down.map(d => d[0])).toFixed()} px before it`);
    ok('a full page: no errors', !page.problems.filter(p => !p.includes('404')).length, page.problems.join(' | '));
  },
  async 'variety: the real desk, cleared five times'() {
    const page = await open(`${server.url}${DESK}`);
    await page.evaluate(() => { // follows every ball, there and back
      const tracks = window.tracks = [], now = new Map();
      window.styles = []; window.openings = [];
      (function look() {
        for (const { ball } of new Set([...window.bin.thrown, ...now.values()].map(e => ({ ball: e.ball })))) {
          if (!ball) continue;
          const key = now.get(ball), state = ball.state, moving = state === 'flying' || state === 'returning';
          if (key?.state !== state) { now.set(ball, { ball, state, track: null }); if (moving) { const track = { state, style: ball.flight, dots: [] }; now.get(ball).track = track; tracks.push(track); } if (state === 'unfolding') window.openings.push(ball.opening); }
          if (moving) { const { center: [x, y] } = ball.pose(); now.get(ball).track.dots.push([performance.now(), x, y]); }
          if (state === 'flat') now.delete(ball);
        }
        requestAnimationFrame(look);
      })();
    });
    const places = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-name]')].filter(e => !e.closest('.backstage') && e.checkVisibility({ visibilityProperty: true })).map(e => { const { left, top } = e.getBoundingClientRect(); return [e.dataset.name, [left, top]]; })));
    const before = await places(), acts = [], backs = [], left = [], moved = [], act = () => page.evaluate(() => window.lastAct);
    for (let i = 0; i < 5; i++) {
      await page.click('#clear'); await page.waitForTimeout(100); acts.push(await act()); await idle(page);
      left.push(...Object.keys(await places()));
      await page.click('#clear'); await page.waitForTimeout(100); backs.push(await act()); await idle(page);
      const after = await places();
      for (const [name, [x, y]] of Object.entries(before)) if (!after[name] || Math.hypot(after[name][0] - x, after[name][1] - y) > .5) moved.push(`${name} ${after[name] ? `by ${Math.hypot(after[name][0] - x, after[name][1] - y).toFixed(0)} px` : 'missing'} after ${acts.at(-1)}/${backs.at(-1)}`);
    }
    ok('clearing the desk again and again is another show each time', new Set(acts).size >= 4 && acts.every((a, i) => a && a !== acts[i - 1]), acts.join(', '));
    ok('and so is putting it all back', new Set(backs).size >= 3 && backs.every((a, i) => a && a !== backs[i - 1]), backs.join(', '));
    ok('the desk is empty each time', !left.length, left.slice(0, 5).join());
    ok('and everything comes back to its place', !moved.length, moved.slice(0, 4).join('; '));
    const { tracks, openings } = await page.evaluate(() => ({ tracks: window.tracks, openings: window.openings })), kinds = state => new Set(tracks.filter(t => t.state === state).map(t => t.style));
    ok('with throws of many styles, ways back and ways to unfold', kinds('flying').size >= 8 && kinds('returning').size >= 4 && new Set(openings).size >= 5, `${kinds('flying').size}, ${kinds('returning').size} and ${new Set(openings).size}, from ${tracks.length} flights`);
    ok('variety: no errors', !page.problems.length, page.problems.join(' | '));
  },
  async 'single file'() {
    const page = await open(`${pathToFileURL('dist/demo.html').href}${HAND.slice(1)}`);
    await page.click('[data-name=cookie]'); await page.waitForSelector('.pile button:not([inert]) canvas');
    await page.click('.pile button:not([inert])'); await page.waitForFunction(() => !window.bin.element.shadowRoot.querySelector('.pile button:not([inert])') && !document.querySelector('#clear').disabled);
    ok('dist/demo.html works from a double click', !page.problems.length, page.problems.join(' | '));
  },
};
// Speed is measured on its own, before the other pages compete for the machine. Those take turns, a few at a time. What is
// all sums has a process to itself, or nobody could look after the pages meanwhile. PART=2/4 does the second quarter of it.
const sums = name => /^(a hundred heaps|sound|physics: the laws|variety: (throws|ways|acts)|build)/.test(name), [part, parts] = (process.env.PART ?? '').split('/');
const wanted = Object.keys(jobs).filter(name => name.includes(only)).filter((name, i) => (parts ? i % parts === part - 1 : !!part === sums(name)));
const alone = wanted.filter(name => name.includes('speed')), queued = wanted.filter(name => !name.includes('speed'));
const run = name => opened.run([], async () => {
  const long = CI ? 720 : 150; let late; // nothing else puts an end to a page that never answers
  try { await Promise.race([jobs[name](), new Promise((_, stop) => { late = setTimeout(() => stop(Error(`not done after ${long} s`)), long * 1000); })]); } catch (error) { ok(name, false, error.message.split('\n')[0]); }
  clearTimeout(late);
  for (const context of opened.getStore()) await context.close();
});
for (const name of alone) await run(name);
const other = !part && Object.keys(jobs).some(name => sums(name) && name.includes(only)) ? spawn(process.execPath, process.argv.slice(1), { env: { ...process.env, PART: 'sums' }, stdio: 'inherit' }) : null, end = other && once(other, 'exit');
await Promise.all(Array.from({ length: part ? 1 : 5 }, async () => { while (queued.length) await run(queued.shift()); }));
await browser.close(); server.close(); elsewhere.close();
if (other && (await end)[0]) failed++;
console.log(failed ? `${failed} failed` : `all passed${part ? `, part ${process.env.PART}` : ''}`);
process.exitCode = failed ? 1 : 0;
