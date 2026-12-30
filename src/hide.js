// While the paper is away its element stays on the page, unseen. `visibility` alone is not enough for that: things inside
// may say that they are visible, and where a page fades every change, the element would stay for a moment below the paper.
//
// The property of our own is for Chromium (seen in 159): when nothing but `visibility` changes on an element, a child that starts
// to glide in the same frame can stay hidden for good. A second inherited property makes it work out the whole element again.
const NONE = { visibility: 'hidden', '--paperball': 'away', opacity: '0', transition: 'none' };
const was = new WeakMap(); // hidden element -> what its style attribute said before

export function hide(element) {
  if (was.has(element)) return;
  const { style } = element, before = Object.keys(NONE).map(name => [name, style.getPropertyValue(name), style.getPropertyPriority(name)]);
  const copied = before.every(([name, value, priority]) => priority && value.startsWith(NONE[name])); // from one that was hidden here
  was.set(element, copied ? before.map(([name]) => [name, '', '']) : before);
  for (const [name, value] of Object.entries(NONE)) style.setProperty(name, value, 'important');
}

/** A moment before it is shown. What fades every change takes one frame to notice that it is visible again, and would blink. */
export function wake(element) {
  for (const [name, value, priority] of was.get(element)?.slice(0, 2) ?? []) element.style.setProperty(name, value, priority);
}

export function show(element) {
  const before = was.get(element);
  if (!before) return;
  was.delete(element);
  for (const [name, value, priority] of before) {
    if (name === 'transition') getComputedStyle(element).opacity; // it is there at once, and only then may things fade again
    element.style.setProperty(name, value, priority);
  }
  if (!element.getAttribute('style')) element.removeAttribute('style');
}
