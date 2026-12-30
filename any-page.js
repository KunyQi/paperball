/**
 * Crumples anything on any page. Run it on a page: whatever is under the pointer gets an outline, a click throws it into
 * the bin, a click on a ball brings it back, Esc puts everything back and tidies up. Nothing is changed for good.
 */
import { wastebasket } from './src/index.js';
import { show } from './src/hide.js';

const LEAST = 14, MOST = .7; // the smallest thing worth throwing, in pixels; the largest, as a share of the window

const host = document.createElement('div'), shadow = host.attachShadow({ mode: 'closed' }), look = new CSSStyleSheet();
look.replaceSync(`
:host { all: initial; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; }
i { position: absolute; left: 0; top: 0; border-radius: 4px; box-shadow: 0 0 0 2px #ffc52e, 0 0 0 4px rgb(0 0 0 / .45); }
p { position: absolute; left: 16px; bottom: 16px; margin: 0; padding: 9px 14px; border-radius: 6px; background: #154f40; color: #eefaf5; font: 600 14px/20px "Segoe UI", system-ui, sans-serif; }`);
shadow.adoptedStyleSheets = [look];
const frame = document.createElement('i'), note = document.createElement('p');
frame.hidden = true;
note.textContent = navigator.language.startsWith('zh') ? '点哪揉哪，再点纸团取回，按 Esc 全部还原' : 'Click anything to crumple it, click a ball to get it back. Esc puts everything back';
shadow.append(frame, note);

const bin = wastebasket({ room: 40, sound: true }), lost = []; // what had to leave the bin because it was full
Object.assign(bin.element.style, { zIndex: 2147483645, color: '#7d8883' });
document.body.append(host);

/** What a click here would throw: the outermost block that is still a thing of its own and not half the page. */
function thing(target) {
  if (!(target instanceof Element) || host === target || bin.element.contains(target)) return null;
  const fits = node => { const { width, height } = node.getBoundingClientRect(); return node.offsetWidth > 0 && width >= LEAST && height >= LEAST && width * height <= innerWidth * innerHeight * MOST; };
  let node = target;
  while (node && !(node instanceof HTMLElement && fits(node))) node = node.parentElement; // an icon alone is too small, or no box at all
  if (!node || node === document.body || node === document.documentElement) return null;
  for (; getComputedStyle(node).display.startsWith('inline') && node.parentElement !== document.body && fits(node.parentElement); node = node.parentElement) if (!/none|rgba\(0, 0, 0, 0\)/.test(getComputedStyle(node).backgroundColor)) break; // words belong to their line, a button is a thing
  // Whatever fills the box around it almost to the edge is only its lining.
  for (let outer = node.parentElement; outer && outer !== document.body && fits(outer); outer = outer.parentElement) {
    const a = node.getBoundingClientRect(), b = outer.getBoundingClientRect();
    if (a.width * a.height < b.width * b.height * .8) break;
    node = outer;
  }
  return node;
}

let over = null;
function point(target) {
  over = target && thing(target);
  frame.hidden = !over;
  if (!over) return;
  const { left, top, width, height } = over.getBoundingClientRect();
  frame.style.cssText = `width:${width}px;height:${height}px;transform:translate(${left}px,${top}px)`;
}

const mine = event => event.composedPath().includes(bin.element);
const stop = event => { event.preventDefault(); event.stopImmediatePropagation(); };
const on = {
  pointermove: event => point(mine(event) ? null : event.target),
  scroll: () => point(null),
  click(event) {
    if (mine(event)) return;
    stop(event);
    const what = thing(event.target);
    if (what) bin.toss(what, { slot: null, gone: element => lost.push(element) }); // the page keeps its shape, with a hole in it
    point(null);
  },
  keydown(event) {
    if (event.key !== 'Escape') return;
    stop(event);
    leave();
  },
};
// The page itself does not get to see any of it, or a link would open and a menu would close.
for (const kind of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'auxclick']) on[kind] = event => { if (!mine(event)) kind.startsWith('touch') ? event.stopImmediatePropagation() : stop(event); };
const how = { capture: true, passive: false };
for (const [kind, listener] of Object.entries(on)) addEventListener(kind, listener, how);

async function leave() {
  for (const [kind, listener] of Object.entries(on)) removeEventListener(kind, listener, how);
  host.remove();
  await Promise.all(bin.thrown.reverse().map((entry, i) => new Promise(done => setTimeout(done, i * 60)).then(() => entry.back())));
  lost.forEach(show);
  bin.remove();
  delete window.paperball;
}
window.paperball = { bin, leave }; // run a second time it leaves again
