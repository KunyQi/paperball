// The bin in the corner. It takes whatever is thrown at it, holds the balls, and gives each one back when it is clicked.

import { crumple, prepare } from './ball.js';
import { BULGE, flat } from './dent.js';
import { GRAVITY } from './flight.js';
import { GIVE, Heap, RAYS, TICK, WALL, weigh } from './heap.js';
import { gliding, rearrange, settled } from './gap.js';
import { hide } from './hide.js';
import { TAU, clamp, smooth } from './maths.js';
import { wires } from './sound.js';
import { moment } from './stage.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 168, HEIGHT = 184; // of the drawing
const TOP = HEIGHT * .1;          // where a ball comes in and goes out, a little below the rim
const RISE = 420, SINK = 320;    // milliseconds in which a bin that is not always there comes and goes

const LOOK = `
:host { all: initial; position: fixed; right: 32px; bottom: 18px; z-index: 1000; width: ${WIDTH}px; aspect-ratio: ${WIDTH} / ${HEIGHT}; color: #7d8883; pointer-events: none; }
:host([data-in]) { position: relative; right: auto; bottom: auto; display: block; width: 100%; }
:host([hidden]) { display: none; }
.bin, .pile, svg, .paper { position: absolute; inset: 0; }
.bin { transform-origin: 50% 100%; }
svg { width: 100%; height: 100%; overflow: visible; fill: none; stroke: currentColor; }
button { all: unset; position: absolute; left: 50%; top: 50%; aspect-ratio: 1; will-change: translate, rotate, transform; border-radius: 50%; cursor: pointer; pointer-events: none; }
button:focus-visible { outline: 3px solid Highlight; outline-offset: 3px; }
button > * { display: block; width: 100%; height: 100%; }
.paper { pointer-events: auto; }
.plain { border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff, #c9cdca); }
@media (hover: hover) { button:not(.leaving):hover { filter: brightness(1.12); } }`; // a filter on something in motion costs the browser a pause the first time

/** Shapes given as [tag, attributes], drawn one over the other. */
function drawing(...shapes) {
  const make = ([tag, attributes, ...inside]) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...inside.map(make));
    return node;
  };
  return make(['svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': 'true' }, ...shapes]);
}

/** The wires, which lean both ways between the rim and the foot. */
function mesh() {
  const whole = n => n.toFixed(2), rim = x => [8 + 152 * x, 24 + 17 * Math.sqrt(1 - (2 * x - 1) ** 2)], foot = x => [26 + 116 * x, 180];
  return Array.from({ length: 13 }, (_, i) => i / 12).flatMap(at => [at + .25, at - .25].filter(x => x >= 0 && x <= 1).map(x => `M${rim(at).map(whole)}L${foot(x).map(whole)}`)).join('');
}

/** The CSS translation that centres a ball of radius r on a point of the drawing, whatever size the bin has on screen. */
const at = (x, y, r) => `${(x - WIDTH / 2 - r) / r * 50}% ${(y - HEIGHT / 2 - r) / r * 50}%`;
/**
 * A way out of the bin, from p to where it is open, that ends in the direction `on`. A ball that reaches so far runs up to that along
 * a straight line, from as deep as the walls let it. at() tells the place after a share of the way, and `long` is its whole length.
 */
function bend(p, [x, y], on, reach) {
  const fast = Math.hypot(...on) || 1, [u, v] = on.map(n => n / fast), lean = (WALL.left[1] - WALL.left[0]) / (WALL.bottom - WALL.top), side = u > 0 ? x - WALL.left[0] : WALL.right[0] - x;
  const back = clamp((side - reach) / (Math.abs(u) + lean * Math.abs(v) + 1e-3), 6, Math.max((p[1] - y) / Math.max(-v, 0.1), 6)), turn = [x - u * back, y - v * back], dots = [p], gone = [0];
  for (let i = 1; i <= 32; i++) {
    const s = i / 32, r = 1 - s, spot = [x, y].map((q, k) => r * r * (r + 1.5 * s) * p[k] + r * s * (1.5 * r + 3 * s) * turn[k] + s * s * s * q);
    gone.push(gone.at(-1) + Math.hypot(spot[0] - dots.at(-1)[0], spot[1] - dots.at(-1)[1]));
    dots.push(spot);
  }
  const long = gone.at(-1);
  return { long, at: share => {
    const i = Math.max(gone.findIndex(far => far >= share * long), 1), s = (share * long - gone[i - 1]) / (gone[i] - gone[i - 1] || 1);
    return dots[i].map((to, k) => dots[i - 1][k] + (to - dots[i - 1][k]) * s);
  } };
}

/** How loud a knock is, from 0 to 1. */
const loud = speed => (speed / 2500) ** 1.2;
const frames = () => new Promise(requestAnimationFrame);
/** Calls something that belongs to the page. If that goes wrong the page hears of it, and the paper flies on. */
const ask = async what => { try { return await what(); } catch (error) { reportError(error); } };

/** Frameworks draw a change a moment after they have been told of it. Waits for that, and is there before anybody sees it. */
const until = check => new Promise(done => {
  const found = check();
  if (found) return done(found);
  const stop = result => { eye.disconnect(); clearTimeout(late); done(result); };
  const eye = new MutationObserver(() => { const result = check(); if (result) stop(result); }), late = setTimeout(stop, 250);
  eye.observe(document.body, { childList: true, subtree: true, attributeFilter: ['hidden', 'class', 'style'] });
});
const shown = node => node.isConnected && node.getClientRects().length > 0;

/** One thing that was thrown. */
class Throw {
  #label; #back;
  constructor(element, options, back) {
    this.element = element;
    this.options = options;
    this.#back = back;
    this.#label = options.label;
    /** Resolves when it has left its place, and the rest has begun to close up. */
    this.lifted = new Promise(done => { this.leave = done; });
    /** Resolves when the ball lies in the bin. */
    this.landed = new Promise(done => { this.land = done; });
  }

  /** What a screen reader calls the ball. */
  get label() { return this.#label; }
  set label(text) { this.#label = text; this.button?.setAttribute('aria-label', text); }

  /** Brings it back, the same as a click on the ball. Resolves when it lies flat in its place. */
  back() { return (this.leaving ??= this.landed.then(() => { if (!this.gone) return this.#back(this); })); }
}

class Basket {
  #wires = wires(Math.floor(Math.random() * 1e6));
  #host; #bin; #pile; #heap = new Heap(); #thrown = []; #returning = new Map(); #busy = 0; #clock = 0; #change; #linger; #timer; #sinking; #still;

  constructor({ into, room = 17, sound = false, motion = false, linger = 0, change, ready = true } = {}) {
    /** How many balls it holds. When another one falls in, the oldest is gone for good. */
    this.room = room;
    this.sound = sound;
    /** Plays even where the visitor's system asks for less motion. */
    this.motion = motion;
    this.#linger = linger;
    this.#change = change;
    this.#still = matchMedia('(prefers-reduced-motion: reduce)');

    const host = this.#host = document.createElement('div'), shadow = host.attachShadow({ mode: 'open' }), look = new CSSStyleSheet();
    look.replaceSync(LOOK); // not a <style>, which a strict page would refuse
    shadow.adoptedStyleSheets = [look];
    const part = name => Object.assign(document.createElement('div'), { className: name });
    this.#bin = part('bin');
    this.#pile = part('pile');
    this.#bin.append(
      drawing(['path', { d: 'M8 24 24 172Q26 181 40 181H128Q142 181 144 172L160 24A76 17 0 0 1 8 24Z', fill: 'rgb(0 0 0 / .3)', stroke: 'none' }], ['ellipse', { cx: 84, cy: 24, rx: 76, ry: 17, fill: 'rgb(0 0 0 / .45)', stroke: 'none' }], ['path', { d: 'M8 24A76 17 0 0 1 160 24', 'stroke-width': 5, opacity: .66 }]),
      this.#pile,
      drawing(['path', { d: mesh(), 'stroke-width': 1.6, opacity: .78 }], ['path', { d: 'M8 24A76 17 0 0 0 160 24', 'stroke-width': 6 }], ['path', { d: 'M24 171Q26 181 40 181H128Q142 181 144 171', 'stroke-width': 5 }]),
    );
    shadow.append(this.#bin);
    host.toggleAttribute('data-in', !!into);
    host.hidden = linger > 0;
    (into ?? document.body).append(host);
    if (ready) (globalThis.requestIdleCallback ?? setTimeout)(() => this.prepare());
  }

  /** The bin itself, to place it and to give it a size and a colour with CSS. */
  get element() { return this.#host; }
  /** Everything that can still be taken back, oldest first. */
  get thrown() { return [...this.#thrown]; }
  /** Whether anything is on its way, in or out. */
  get busy() { return this.#busy > 0; }

  get #calm() { return this.#still.matches && !this.motion; }

  /** Whether this element has been thrown away, by itself or with something it lies in. */
  has(element) { return !!this.#holder(element); }
  #holder(element) { return this.#thrown.find(entry => !entry.leaving && entry.element.contains(element)); }

  /**
   * Crumples an element, throws it in here and closes the gap it leaves.
   *
   * @param {HTMLElement} element
   * @param {object} [options]
   * @param {HTMLElement | null} [options.slot] What takes up the room in the list, if that is not the element itself but
   *   something around it. With null the place stays empty and nothing closes up.
   * @param {() => any} [options.remove] Takes it out of your own list. Without this the slot is only hidden.
   * @param {() => any} [options.restore] Puts it back into your list. If that makes a new element which looks different from
   *   the old one, return it.
   * @param {(element: HTMLElement) => void} [options.gone] It can no longer be taken back: the time to really delete it.
   * @param {boolean} [options.keep] It is never the one to go when the bin is full.
   * @param {string} [options.label] What a screen reader calls the ball.
   * @param {string} [options.flight] How to throw it. Chance decides otherwise.
   * @param {number} [options.pace] 2 flies twice as fast.
   */
  toss(element, options = {}) {
    const holder = this.#holder(element);
    if (holder) return holder; // two clicks are one throw
    const name = (element.getAttribute('aria-label') || element.textContent).trim().replace(/\s+/g, ' ').slice(0, 60);
    const entry = new Throw(element, { label: `Take back: ${name}`, ...options }, entry => this.#bring(entry));
    this.#thrown.push(entry);
    this.#throw(entry);
    return entry;
  }

  /** Brings back what was thrown last. Resolves when it lies in its place again, or at once if there is nothing. */
  async undo() { await this.#thrown.findLast(entry => !entry.leaving)?.back(); }

  /** Everything in it is gone for good. */
  async empty() {
    while (this.#thrown.length) {
      await Promise.all(this.#thrown.map(entry => entry.leaving ?? entry.landed));
      for (const entry of [...this.#thrown]) if (!entry.leaving) this.#forget(entry);
    }
  }

  /** Takes the bin off the page, with everything in it. */
  async remove() {
    await this.empty();
    clearTimeout(this.#timer);
    this.#host.remove();
  }

  #count(by) { this.#busy += by; this.#change?.(this); }

  /** Waits until nothing in an element is on its way any more, nor the element itself, or its picture would have a hole in it. */
  async #quiet(entry) {
    const { element } = entry;
    const near = other => element.contains(other) || other.contains(element);
    for (;;) {
      // Only for what was thrown before, or two might wait for each other.
      const earlier = this.#thrown.slice(0, this.#thrown.indexOf(entry)).filter(other => near(other.element)), moving = [
        ...earlier.filter(other => !other.away || other.leaving).map(other => other.leaving ?? other.lifted),
        ...[...this.#returning].filter(([other]) => near(other)).map(([, back]) => back),
      ];
      if (!moving.length && !gliding(element)) return void (entry.going = true);
      await Promise.all([...moving, settled(element)]);
    }
  }

  async #throw(entry) {
    const { element, options } = entry, held = document.activeElement, focus = held && element.contains(held) && held.matches(':focus-visible') ? held : null;
    this.#count(1);
    this.#rise();
    await this.#quiet(entry);
    entry.size = entry.off = undefined; // every throw makes another ball
    const ball = entry.ball = crumple(element, { to: ball => this.#mouth(entry, ball), sound: this.sound, motion: this.motion, soft: true, flight: options.flight, pace: options.pace });
    await ball.lifted;
    const slot = entry.slot = options.slot === undefined ? element : options.slot;
    if (slot) {
      entry.box = slot.parentElement;
      entry.rank = [...entry.box?.children ?? []].indexOf(slot);
      await rearrange(entry.box, async () => {
        if (!options.remove) { entry.display = slot.style.display; slot.style.display = 'none'; return; }
        await ask(options.remove);
        await until(() => !shown(slot));
      }, this.#calm);
    } else if (options.remove) await ask(options.remove);
    entry.away = true;
    entry.leave(entry);
    await ball.finished;
    if (!entry.size) this.#mouth(entry, ball); // a sheet that only faded was never thrown
    const { left, width } = this.#host.getBoundingClientRect(), deep = .44 - entry.size / 4;
    if (ball.spot && width) entry.off = clamp((ball.spot.x - left) / width - .5, -deep, deep); // another ball may have knocked it off its way
    const wide = this.#host.offsetWidth || WIDTH, unit = WIDTH / wide, { x, y } = ball.velocity, [sx, sy, su, sv] = ball.sunk.map(n => n * unit), r = (ball.diameter || wide * entry.size * .6) * unit / 2; // without its loose corners, which a picture has and a plain ball has not
    const button = entry.button = document.createElement('button');
    entry.body = { x: WIDTH / 2 + entry.off * WIDTH, y: TOP, vx: x * unit, vy: y * unit, most: (ball.most ?? 3000) * unit, sx, sy, su, sv, r, angle: 0, spin: ball.spin, outline: ball.outline(RAYS)?.map(reach => reach * unit * GIVE) ?? Array(RAYS).fill(r * GIVE), button, ball };
    // Only the paper itself takes clicks. The round picture around it would cover the neighbours.
    const paper = Object.assign(document.createElement('span'), { className: 'paper' });
    paper.style.clipPath = `polygon(${entry.body.outline.map((v, i) => { const a = i / RAYS * TAU, out = v / GIVE / r * 50; return `${(50 + Math.cos(a) * out).toFixed(1)}% ${(50 + Math.sin(a) * out).toFixed(1)}%`; })})`;
    button.type = 'button';
    button.append(ball.picture() ?? Object.assign(document.createElement('span'), { className: 'plain' }), paper);
    button.style.width = `${r * 2 / WIDTH * 100}%`;
    button.addEventListener('click', event => { event.stopPropagation(); entry.back(); });
    entry.label = entry.label;
    if (this.#heap.bodies.size >= this.room) this.#discard();
    this.#heap.pull = GRAVITY * unit; // the same as outside, however large the bin is
    this.#heap.add(entry.body);
    this.#show();
    this.#pile.append(button);
    this.#wake();
    const now = document.activeElement;
    if (focus && (!now || now === document.body || element.contains(now))) { entry.focus = focus; button.focus({ preventScroll: true }); }
    entry.land(entry);
    this.#count(-1);
    this.#wait();
  }

  async #bring(entry) {
    const { body, button, options, slot } = entry;
    this.#count(1);
    this.#rise(); // it may be on its way down already
    // If what it lay in has been thrown away since, that has to come back first.
    for (let outer; (outer = this.#thrown.find(other => other !== entry && other.going && other.element.contains(entry.element))?.back() ?? [...this.#returning].find(([other]) => other !== entry.element && other.contains(entry.element))?.[1]);) await outer;
    const known = new Set(entry.box?.children), put = async () => {
      if (slot && !options.remove) slot.style.display = entry.display;
      const made = options.restore && await ask(options.restore), element = made instanceof Element ? made : slot && options.restore ? await until(() => this.#found(entry, known)) : null;
      if (!element || element === entry.element) return entry.element;
      hide(element); // until the paper gets there
      return element;
    };
    const element = await (slot ? rearrange(entry.box, put, this.#calm) : put());
    // It comes out on the side of its home: then there is room on the other side for the run-up.
    const box = this.#host.getBoundingClientRect(), place = element.getBoundingClientRect();
    entry.off = Math.sign(place.left + place.width / 2 - box.left - box.width / 2) * (0.02 + Math.random() * 0.12);
    let lay = null, out = false, focused = false;
    const pull = {
      time: () => (this.#calm ? 0 : Math.max((body.y - TOP) * 1.15, 60) / 1000),
      // Where a list is still making room, it flies to where its place is going to be.
      ahead: () => {
        let item = element;
        while (item && item.parentElement !== entry.box) item = item.parentElement;
        return item && gliding(item) ? getComputedStyle(item).translate.split(' ').map(n => parseFloat(n) || 0) : [];
      },
      // One pull takes it out: it is at its fastest at the rim, and flies on from there as fast as that, the same way, and turning alike.
      move: (share, { x, y, spin } = { x: 0, y: -1, spin: 0 }) => {
        if (!lay) { // until now it was one of the heap
          const unit = WIDTH / (this.#host.offsetWidth || WIDTH), long = pull.time(), way = bend([body.x, body.y], [WIDTH / 2 + entry.off * WIDTH, TOP], [x, y], body.far);
          lay = { ...body, way, hard: clamp(Math.hypot(x, y) * unit * long / way.long, 1.5, 8), more: spin * long };
          button.classList.add('leaving');
          this.#heap.remove(body);
          this.#wake(); // whatever lay on top of it comes down
        }
        if (share < 1) {
          const left = 1 - smooth(share);
          this.#put(lay, ...lay.way.at(share ** lay.hard), lay.angle + (Math.round(lay.angle / TAU) * TAU - lay.angle) * (1 - left) - lay.more * share * share * (1 - share), lay.sx * left, lay.sy * left);
        } else if (!out) {
          out = true;
          focused = this.#host.shadowRoot.activeElement === button;
          button.remove();
          this.#thrown.splice(this.#thrown.indexOf(entry), 1);
          this.#change?.(this);
        }
      },
    };
    const back = entry.ball.undo(element, { pull }); // it goes on lying there until its way home is free
    this.#returning.set(element, back);
    await back;
    pull.move(1); // unless it is out already: the page may have been left before it came to that
    this.#returning.delete(element);
    if (focused && (this.#host.shadowRoot.activeElement ?? document.activeElement) === document.body) (entry.focus?.isConnected ? entry.focus : element).focus({ preventScroll: true });
    this.#count(-1);
    this.#wait();
  }

  /** What a framework has put in the place of something that was thrown. Most make a new element for it. */
  #found({ element, slot, box, rank }, known) {
    if (shown(slot)) return element;
    const fresh = [...box?.children ?? []].filter(node => !known.has(node) && node.localName === slot.localName);
    let node = fresh.find(node => node === box.children[rank] || fresh.length === 1) ?? fresh.find(node => node.textContent === slot.textContent), inner = element;
    const steps = [];
    for (; inner !== slot && inner; inner = inner.parentElement) steps.unshift([...inner.parentElement?.children ?? []].indexOf(inner));
    for (const step of steps) node = node?.children[step];
    return node;
  }

  /** Where this ball goes in, and how big it looks there: a large sheet makes a large ball, squeezed a little to fit the bin. */
  #mouth(entry, ball) {
    const box = this.#host.getBoundingClientRect(), crowd = clamp(Math.sqrt(14 / this.room), .7, 1); // the more it holds, the smaller they are
    entry.size ??= clamp(.45 * Math.sqrt((ball.diameter || 100) / 150), .26, .56) * crowd;
    entry.off ??= (Math.random() - .5) * .34;
    const side = at => box.left + box.width * at / WIDTH, unit = WIDTH / box.width;
    /** A ball in the air hits the rim: the bin rocks, and its wires ring. */
    const struck = (ball, { x, y, nx, ny, hard, radius }) => {
      const push = weigh((radius * unit / 2) ** 2) * hard * unit * 1.4; // but for its loose corners it is half as large; it is stopped, and thrown back a little slower
      this.#heap.strike((x - box.left) * unit, (y - box.top) * unit, nx * push, ny * push);
      this.#wake();
      if (this.sound) ball.knock(loud(hard * unit), x, this.#wires, false);
    };
    return { x: box.left + box.width * (.5 + entry.off), y: box.top + box.height * TOP / HEIGHT, diameter: box.width * entry.size, mouth: { left: side(8), right: side(160), y: box.top + box.height * WALL.top / HEIGHT, struck } };
  }

  /** The bin is full: the oldest ball goes for good, and the rest come down on its place. */
  #discard() {
    const oldest = this.#thrown.find(entry => entry.button && this.#heap.bodies.has(entry.body) && !entry.leaving && !entry.options.keep);
    if (oldest) this.#forget(oldest);
  }

  #forget(entry) {
    const { button, element, options, slot } = entry;
    entry.gone = true;
    this.#thrown.splice(this.#thrown.indexOf(entry), 1);
    if (entry.body) this.#heap.remove(entry.body);
    if (button) {
      button.inert = true;
      if (this.#calm || this.#host.hidden) button.remove();
      else button.animate({ scale: [1, 0] }, { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.then(() => button.remove());
      this.#wake();
    }
    if (!options.remove) slot?.remove();
    if (options.gone) ask(() => options.gone(element));
    this.#change?.(this);
  }

  #put({ button, r, mean }, x, y, angle, sx, sy) {
    // Where it has been hit it is pressed flat, and its middle has gone on a little that way.
    const far = Math.hypot(sx, sy), less = flat(far, mean), on = less * mean / (far || 1), more = 1 + BULGE * less, both = less + BULGE * less, turn = Math.atan2(sy, sx) - angle, c = Math.cos(turn), s = Math.sin(turn);
    button.style.translate = at(x + sx * on, y + sy * on, r);
    button.style.rotate = `${angle}rad`;
    button.style.transform = less > .003 ? `matrix(${more - both * c * c},${-both * c * s},${-both * c * s},${more - both * s * s},0,0)` : '';
  }

  #show() {
    this.#heap.show(this.#put, lean => { this.#bin.style.rotate = Math.abs(lean) > .02 ? `${lean}deg` : ''; });
  }

  #wake() {
    if (this.#calm) { this.#heap.rest(); this.#show(); return; }
    if (this.#clock) return;
    this.#clock = moment();
    this.#heap.pass(TICK); // what is shown is one step old, and nothing should stand still at first
    const beat = now => {
      const moving = this.#heap.pass(clamp((now - this.#clock) / 1000, 0, 1 / 30));
      this.#clock = moving ? now : 0;
      this.#rattle(now);
      this.#show();
      if (moving) requestAnimationFrame(beat);
    };
    requestAnimationFrame(beat);
  }

  /** What falls about in here makes a noise, each ball its own: soft on other paper, ringing on the wire. */
  #rattle(now) {
    const { knocks } = this.#heap;
    if (!knocks.size) return;
    if (this.sound) {
      const box = this.#host.getBoundingClientRect();
      let few = 2; // in one frame
      for (const [body, { speed, wall, floor }] of [...knocks].sort((a, b) => b[1].speed - a[1].speed)) {
        if (now - (body.heard ?? -1e3) < 55) continue;
        if (!few--) break;
        body.heard = now;
        body.ball?.knock(loud(speed), box.left + body.x / WIDTH * box.width, wall ? this.#wires : null, floor);
      }
    }
    knocks.clear();
  }

  /** A bin that is not always there comes up when something is thrown. */
  #rise() {
    if (!this.#linger) return;
    clearTimeout(this.#timer);
    if (this.#sinking) { this.#sinking.cancel(); this.#sinking = null; return; }
    if (!this.#host.hidden && !this.#host.style.opacity) return;
    this.#host.hidden = false;
    this.#host.style.opacity = '';
    if (!this.#calm) this.#host.animate({ translate: ['0 calc(100% + 40px)', '0 0'] }, { duration: RISE, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }

  /** And goes down again, with everything in it, when nobody has wanted anything back for a while. */
  #wait() {
    if (!this.#linger) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(async () => {
      if (this.busy || this.#host.shadowRoot.querySelector('button:is(:hover, :focus-visible)')) return this.#wait();
      if (!this.#calm) {
        const sinking = this.#sinking = this.#host.animate({ translate: ['0 0', '0 calc(100% + 40px)'] }, { duration: SINK, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' });
        try { await sinking.finished; } catch { return; } // something else has been thrown, or is wanted back
        this.#sinking = null;
        sinking.cancel();
      }
      this.#host.hidden = true;
      for (const entry of [...this.#thrown]) this.#forget(entry);
    }, this.#thrown.length ? this.#linger : 600);
  }

  /**
   * Gets the one-off work done while the page is idle, so that the first throw is as quick as the others. It happens by
   * itself unless `ready` is false.
   */
  async prepare() {
    await prepare({ sound: this.sound });
    if (this.#calm) return;
    // A browser builds the programs that show a tilted picture or a rocking bin when it meets the first one, and holds up
    // every frame meanwhile. So it meets one now, too faint to see, while nothing moves.
    if (this.#host.hidden) { this.#host.hidden = false; this.#host.style.opacity = '.004'; }
    for (const side of [96, 200]) { // it draws small canvases another way than large ones
      const ball = this.#pile.appendChild(document.createElement('button')), picture = Object.assign(ball.appendChild(document.createElement('canvas')), { width: side, height: side }).getContext('2d');
      ball.inert = true;
      ball.style.width = '40%';
      picture.fillStyle = 'rgb(0 0 0 / .005)';
      picture.fillRect(0, 0, side, side);
      for (let i = 0; i < 9; i++) {
        ball.style.translate = at(84, 100 + i, 34);
        ball.style.rotate = `${i / 9}rad`;
        if (!this.#clock) this.#bin.style.rotate = i < 8 ? '.02deg' : '';
        await frames();
      }
      await ball.animate({ scale: [1, 0] }, { duration: 160, easing: 'ease-in' }).finished; // as when the bin is full
      ball.remove();
    }
    if (this.#host.style.opacity) { this.#host.hidden = true; this.#host.style.opacity = ''; }
  }
}

/** Puts a wire bin in the corner of the window. Whatever you throw in can be taken out again with a click. */
export const wastebasket = options => new Basket(options);
