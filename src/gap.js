// When something leaves a list or comes back to it, the rest closes up or makes room. Whatever the change has moved glides
// to its new place, and the box around it grows or shrinks along with that, so whatever comes after the box moves as well.

import { measure, tilt } from './capture.js';

const RATE = 16;    // how firmly things are drawn to their place: half the way takes a tenth of a second
const BEATS = 60;   // moments of a glide that are worked out beforehand
const TIME = 500;   // milliseconds
const SIGHT = 200;  // what is this many pixels outside the window may jump

const places = new Map(), heights = new Map(); // element -> { motion, ways: [[distance left, speed], ...] } while it glides

/** Distance and speed of something on a spring, `t` seconds after it was let go. It never swings past its place. */
function spring([from, speed], t) {
  const k = speed + RATE * from, fade = Math.exp(-RATE * t);
  return [(from + k * t) * fade, (speed - RATE * k * t) * fade];
}

/** How far something is from the end of its glide, and how fast. */
const left = ({ ways, motion }) => ways.map(way => spring(way, (motion.currentTime ?? TIME) / 1000));

/** Stops a glide. Returns what was left of it. */
function halt(glides, element) {
  const glide = glides.get(element);
  if (!glide) return null;
  const rest = left(glide);
  glides.delete(element);
  glide.motion.cancel();
  return rest;
}

/**
 * Makes the browser work out the style of an element from scratch. Chromium (seen in 159) keeps an old one for whatever is
 * animated, and when the box around it became visible in the meantime, the element could stay hidden for good.
 */
function renew(element) {
  const bare = !element.hasAttribute('style');
  element.style.setProperty('--paperball-moved', '1'); // not the property of hide.js, which may be in use on this very element
  element.style.removeProperty('--paperball-moved');
  if (bare && !element.getAttribute('style')) element.removeAttribute('style'); // without the look at it an empty one would stay
}

function start(glides, element, ways, frames, going) {
  const beats = Array.from({ length: BEATS + 1 }, (_, i) => ways.map(way => (i < BEATS ? spring(way, i / BEATS * TIME / 1000)[0] : 0)));
  const glide = { ways, motion: element.animate(frames(beats), TIME) };
  if (going) glide.motion.startTime = document.timeline.currentTime; // or it would stand still for a frame or two before it goes on
  glides.set(element, glide);
  renew(element);
  glide.motion.finished.then(() => { if (glides.get(element) === glide) glides.delete(element); renew(element); }, () => { /* halted */ });
}

const within = element => [...places, ...heights].filter(([node]) => element.contains(node)).map(([, { motion }]) => motion);
export const gliding = element => within(element).length > 0;
/** Resolves when nothing in this element glides any more. */
export async function settled(element) {
  while (gliding(element)) await Promise.all(within(element).map(motion => motion.finished.catch(() => { /* halted */ })));
}

const height = box => parseFloat(getComputedStyle(box).height);
/** Where something lies in the box around it, however the two are turned on the page. Null while it has no place at all. */
function place(item, box, level) {
  if (!item.isConnected || !item.getClientRects().length) return null;
  const own = item.getBoundingClientRect(), around = box.getBoundingClientRect();
  if (level.isIdentity) return [own.left - around.left, own.top - around.top];
  const [w, h] = measure(item), [W, H] = measure(box), x = own.left - around.left + (own.width - around.width) / 2, y = own.top - around.top + (own.height - around.height) / 2;
  return [level.a * x + level.c * y + (W - w) / 2, level.b * x + level.d * y + (H - h) / 2];
}

/** What a box of this height needs besides, so that nothing else about it changes while the height is given and not found. */
function frame(box) {
  const { display, paddingBottom, borderBottomWidth, marginBottom } = getComputedStyle(box), last = box.lastElementChild;
  if (/grid|flex/.test(display)) return { alignContent: ['start', 'start'] }; // or the rows would share the spare room
  // The margin below the last thing in a box reaches out of it, but only as long as the box is as high as what it holds.
  const below = last && display === 'block' && !parseFloat(paddingBottom) && !parseFloat(borderBottomWidth) ? parseFloat(getComputedStyle(last).marginBottom) || 0 : 0;
  return below > parseFloat(marginBottom) ? { marginBottom: [`${below}px`, `${below}px`] } : {};
}

/** A table is always as high as its rows. What can grow and shrink instead is the space below it. */
function below(table) {
  const own = parseFloat(getComputedStyle(table).marginBottom) || 0, next = table.nextElementSibling, { display } = getComputedStyle(table.parentElement);
  // In plain flow only the larger one of two margins counts, and a negative one is taken off the other.
  const other = next && /block|list-item|flow-root/.test(display) ? Math.max(parseFloat(getComputedStyle(next).marginTop) || 0, 0) : 0, whole = Math.max(own, other);
  return y => (!other ? own + y : whole + y >= other ? whole + y : whole + y - other);
}

/**
 * Makes a change to what lies in `box`, and lets the rest glide to where that puts it. The change may take a moment.
 * Resolves, before the next frame is drawn, to what `change` returned.
 */
export async function rearrange(box, change, still) {
  if (!box?.isConnected || still) return change();
  const table = /table/.test(getComputedStyle(box).display) && box.closest('table'), sized = table || box, level = tilt(box).inverse(), kids = [...box.children];
  // Where everything would lie by now if nothing were gliding.
  const before = kids.map(kid => {
    const here = place(kid, box, level), glide = places.get(kid);
    if (!here || !glide) return here;
    const [[x], [y]] = left(glide);
    return [here[0] - x, here[1] - y];
  });
  const high = height(sized) - (!table && heights.has(sized) ? left(heights.get(sized))[0][0] : 0), scrolled = [];
  for (let node = box.parentElement; node; node = node.parentElement) if (node.scrollTop) scrolled.push([node, node.scrollTop]);

  const made = await change();

  const going = kids.map(kid => halt(places, kid)), grown = halt(heights, sized);
  if (!box.isConnected) return made;
  const now = height(sized), { display } = getComputedStyle(box), taller = high - now + (grown?.[0][0] ?? 0), speed = grown?.[0][1] ?? 0;
  const after = kids.map((kid, i) => before[i] && place(kid, box, level)); // all of them, before anything is set in motion
  kids.forEach((kid, i) => {
    const here = after[i], was = going[i];
    if (!here) return;
    const ways = [0, 1].map(k => [before[i][k] - here[k] + (was?.[k][0] ?? 0), was?.[k][1] ?? 0]);
    if (ways.every(([far, fast]) => Math.abs(far) < .5 && Math.abs(fast) < 1)) return;
    const { top, bottom } = kid.getBoundingClientRect(), way = ways[1][0];
    if (Math.max(bottom, bottom + way) < -SIGHT || Math.min(top, top + way) > innerHeight + SIGHT) return;
    if (getComputedStyle(kid).translate !== 'none') return; // the page moves it by itself
    start(places, kid, ways, beats => ({ translate: beats.map(([x, y]) => `${x.toFixed(3)}px ${y.toFixed(3)}px`) }), was);
  });
  if (now >= 0 && (table || !/inline|table|contents/.test(display)) && (Math.abs(taller) >= .5 || Math.abs(speed) >= 1)) {
    const more = !table && frame(box), space = table && below(table);
    start(heights, sized, [[taller, speed]], beats => (table ? { marginBottom: beats.map(([y]) => `${space(y).toFixed(3)}px`) } : { height: beats.map(([y]) => `${Math.max(now + y, 0).toFixed(3)}px`), ...more }), grown);
    // A page that was scrolled to its end has just been cut short, and jumped. It is as long as before again, for now.
    for (const [node, top] of scrolled) if (node.scrollTop !== top) node.scrollTop = top;
  }
  return made;
}
