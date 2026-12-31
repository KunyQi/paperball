// Turns a live DOM element into a picture: copy it with its computed styles, wrap the copy in an SVG, draw the SVG.

import { sketch } from './sketch.js';

const XHTML = 'http://www.w3.org/1999/xhtml';
const SLICE = 1;          // milliseconds of copying at a time while other sheets are in motion
const BAND = 120;         // rows of the picture drawn at a time
const defaults = new Map();
const dataUrls = new Map();
let bench = null, readable = null, names = null, told = false;

/** The values of all properties, in the order of `names`. That list is the same for every element, so it is made once. */
function read(style) {
  names ??= [...style].filter(name => !/^(--|animation|transition)/.test(name));
  return names.map(name => style.getPropertyValue(name));
}

/** What a bare element of this tag looks like, so that only real differences need to be written down. */
function defaultStyle(tag) {
  if (!defaults.has(tag)) {
    if (!bench) {
      bench = document.createElement('iframe');
      bench.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
      bench.setAttribute('aria-hidden', 'true');
      bench.tabIndex = -1;
    }
    if (!bench.isConnected) document.documentElement.append(bench);
    const doc = bench.contentDocument;
    const probe = doc.documentElement.appendChild(doc.createElement(tag)); // in <body> Firefox takes the margin off whatever comes first
    defaults.set(tag, read(bench.contentWindow.getComputedStyle(probe)));
    probe.remove();
  }
  return defaults.get(tag);
}

/** Lets the page draw a frame, unless there is nothing to draw and somebody is waiting. */
export const breathe = hurry => (hurry() ? null : new Promise(done => setTimeout(done, 3)));

/** Writes down the style of one node after the other, a slice at a time, so that nothing else on the page has to wait. */
class Scribe {
  #queue = []; #known = new Map(); #jobs = [];

  /** `parent` is the style around this node: what the node merely inherits need not be repeated. */
  add(target, style, tag, parent) { this.#queue.push({ target, style, tag, parent }); }
  also(job) { this.#jobs.push(job); }

  #read(style) {
    if (!this.#known.has(style)) this.#known.set(style, read(style));
    return this.#known.get(style);
  }

  async write(hurry) {
    let since = performance.now();
    for (const { target, style, tag, parent } of this.#queue) {
      if (performance.now() - since > SLICE) {
        await breathe(hurry);
        since = performance.now();
      }
      // Inside a picture Safari has other defaults for form fields, so those are written out in full.
      const own = this.#read(style), base = /^(input|textarea|select)$/.test(tag) ? [] : defaultStyle(tag), around = parent && this.#read(parent);
      let css = '';
      for (let i = 0; i < names.length; i++) if (own[i] !== base[i] || (around && own[i] !== around[i])) css += `${names[i]}:${own[i]};`;
      this.#jobs.push(inlineUrls(css).then(text => target.setAttribute('style', text)));
    }
    await Promise.all(this.#jobs);
  }
}

async function toDataUrl(url) {
  if (url.startsWith('data:')) return url;
  if (!dataUrls.has(url)) {
    dataUrls.set(url, (async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    })());
  }
  return dataUrls.get(url).catch(() => null); // a picture that may not be read is left out, never fatal
}

async function inlineUrls(css, baseUrl = document.baseURI) {
  if (!css.includes('url(')) return css;
  const found = [...css.matchAll(/url\((['"]?)(.*?)\1\)/g)].filter(m => !m[2].startsWith('data:') && !m[2].startsWith('#'));
  for (const [whole, , url] of found) {
    const data = await toDataUrl(new URL(url, baseUrl).href);
    css = css.replaceAll(whole, data ? `url("${data}")` : 'none');
  }
  return css;
}

function pseudo(element, which, parent, scribe) {
  const style = getComputedStyle(element, which);
  const content = style.content;
  if (!content || content === 'none' || content === 'normal') return null;
  const span = document.createElementNS(XHTML, 'span');
  if (/^["']/.test(content)) span.textContent = content.slice(1, -1).replace(/\\(.)/g, '$1');
  scribe.add(span, style, 'span', parent);
  return span;
}

function copy(node, parentStyle, scribe) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
  if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script, style, link, noscript, template')) return null;

  const style = getComputedStyle(node);
  if (style.display === 'none') return null;
  const tag = node.localName;
  let twin;

  if (tag === 'canvas' || tag === 'video' || tag === 'img') {
    twin = document.createElementNS(XHTML, 'img');
    if (tag === 'img') {
      scribe.also(toDataUrl(node.currentSrc || node.src || 'data:,').then(url => { if (url) twin.setAttribute('src', url); }));
    } else {
      try {
        const still = document.createElement('canvas');
        still.width = node.videoWidth || node.width;
        still.height = node.videoHeight || node.height;
        still.getContext('2d').drawImage(node, 0, 0);
        twin.setAttribute('src', still.toDataURL());
      } catch { /* cross-origin pixels: keep the box, leave it blank */ }
    }
  } else {
    twin = node.cloneNode(false);
    for (const { name } of [...twin.attributes]) if (name.startsWith('on')) twin.removeAttribute(name);
  }
  if (node instanceof SVGElement && tag !== 'svg') {
    // Shapes keep their own attributes; only paint can come from the page's style sheet.
    const paint = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'color', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'transform', 'transform-origin', 'transform-box'];
    twin.setAttribute('style', paint.map(name => `${name}:${style.getPropertyValue(name)}`).join(';'));
  } else {
    scribe.add(twin, style, tag, parentStyle);
  }

  if (tag === 'input') {
    twin.setAttribute('value', node.value);
    twin.toggleAttribute('checked', node.checked);
  } else if (tag === 'textarea') {
    twin.textContent = node.value;
  } else if (twin.localName !== 'img') {
    if (!(node instanceof SVGElement)) {
      const before = pseudo(node, '::before', style, scribe);
      if (before) twin.append(before);
    }
    for (const child of node.childNodes) {
      const kid = copy(child, style, scribe);
      if (kid) twin.append(kid);
    }
    if (!(node instanceof SVGElement)) {
      const after = pseudo(node, '::after', style, scribe);
      if (after) twin.append(after);
    }
  }
  return twin;
}

const fontKey = (family, range) => `${family.replace(/["']/g, '')}|${range || 'U+0-10FFFF'}`.toLowerCase().replace(/\s/g, '');

/** Web fonts do not load inside an SVG picture, so the ones the page is using travel with it. */
async function fontFaces() {
  const rules = [];
  const loaded = new Set([...document.fonts].filter(face => face.status === 'loaded').map(face => fontKey(face.family, face.unicodeRange)));
  if (!loaded.size) return '';
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSFontFaceRule && loaded.has(fontKey(rule.style.getPropertyValue('font-family'), rule.style.getPropertyValue('unicode-range')))) rules.push(inlineUrls(rule.cssText, sheet.href || document.baseURI));
      }
    } catch { /* style sheet from another origin: its fonts fall back */ }
  }
  return (await Promise.all(rules)).join('\n');
}

/** The border box before any transform. offsetWidth would round it, and text that just fits would then wrap. */
export function measure(element) {
  const style = getComputedStyle(element);
  const side = (length, rounded, ...edges) => {
    if (!length.endsWith('px')) return rounded; // inline elements have no width of their own
    return parseFloat(length) + (style.boxSizing === 'border-box' ? 0 : edges.reduce((sum, edge) => sum + parseFloat(style[edge]), 0));
  };
  return [
    side(style.width, element.offsetWidth, 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'),
    side(style.height, element.offsetHeight, 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'),
  ];
}

/** How the page has turned and scaled an element, by itself and with everything around it. */
export function tilt(element) {
  let total = new DOMMatrix();
  for (let node = element; node; node = node.parentElement ?? node.getRootNode().host) {
    const { rotate, scale, transform } = getComputedStyle(node);
    const own = new DOMMatrix();
    if (/^[-\d.e]+deg$/.test(rotate)) own.rotateSelf(parseFloat(rotate));
    if (scale && scale !== 'none') own.scaleSelf(...scale.split(' ').map(Number));
    if (transform !== 'none') own.multiplySelf(new DOMMatrix(transform));
    total = own.multiply(total);
  }
  return total;
}

function draw(svg) {
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return picture.decode().then(() => picture);
}

/** Whether the browser shares the pixels of such a picture. Asked once: looking at pixels holds up the graphics card. */
function shares() {
  return (readable ??= (async () => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    context.drawImage(await draw(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><foreignObject width="1" height="1"><p xmlns="${XHTML}">.</p></foreignObject></svg>`), 0, 0);
    context.getImageData(0, 0, 1, 1); // throws if it does not
  })());
}

/** Gets the one-off work out of the way: what every kind of element on this page looks like without any style of its own. */
export async function study(idle) {
  shares().catch(() => {});
  for (const tag of new Set([...document.querySelectorAll('body, body *:not(script, style, link, noscript, template)')].map(node => node.localName))) {
    await idle();
    if (tag !== 'body') defaultStyle(tag);
  }
  bench?.remove();
}

const colours = new Map();
/** Red, green, blue and opacity from 0 to 1, of any colour CSS can write. */
function colour(text) {
  if (!colours.has(text)) {
    const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    dot.fillStyle = text;
    dot.fillRect(0, 0, 1, 1);
    colours.set(text, [...dot.getImageData(0, 0, 1, 1).data].map(n => n / 255));
  }
  return colours.get(text);
}

/** The colour an element is seen on: its own background, and through that whatever lies behind it. */
export function ground(element) {
  const sum = [0, 0, 0];
  let clear = 1;
  const add = ([r, g, b, a]) => { [r, g, b].forEach((n, i) => { sum[i] += n * a * clear; }); clear *= 1 - a; };
  for (let node = element; node && clear > .01; node = node.parentElement ?? node.getRootNode().host) add(colour(getComputedStyle(node).backgroundColor));
  const dark = /dark/.test(getComputedStyle(document.documentElement).colorScheme) && matchMedia('(prefers-color-scheme: dark)').matches;
  add(dark ? [.07, .07, .07, 1] : [1, 1, 1, 1]);
  return sum;
}

/**
 * Much on a page is only words, with the page itself as their background. Those are given a sheet of paper in that colour.
 * What has a shape of its own keeps it. Resolves to the colour of the back of the sheet.
 */
export async function lay(canvas, element, hurry = () => true) {
  const own = colour(getComputedStyle(element).backgroundColor);
  if (own[3] >= .5) return own.slice(0, 3);
  const small = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }).getContext('2d', { willReadFrequently: true });
  small.imageSmoothingQuality = 'medium';
  small.drawImage(canvas, 0, 0, 24, 24);
  const { data } = small.getImageData(0, 0, 24, 24);
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) solid += data[i] / 255 / 576;
  if (solid >= .5) return [.94, .94, .94];
  const paper = ground(element), context = canvas.getContext('2d');
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = `rgb(${paper.map(n => Math.round(n * 255)).join(' ')})`;
  for (let y = 0; y < canvas.height; y += BAND) {
    if (y) await breathe(hurry);
    context.fillRect(0, y, canvas.width, BAND);
  }
  return paper;
}

/** Resolves to a canvas showing the element at `scale` device pixels per CSS pixel. It takes its time unless `hurry()`. */
export async function capture(element, scale, hurry = () => true) {
  const [width, height] = measure(element);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  // Drawn by the processor: a graphics card may have to build a new program for a drawing it has not met, and stops everything for that long.
  const context = canvas.getContext('2d', { willReadFrequently: true });

  try {
    await shares();
    const scribe = new Scribe(), twin = copy(element, null, scribe);
    const [fonts] = await Promise.all([fontFaces(), scribe.write(hurry)]);
    twin.style.cssText += `;margin:0;position:relative;inset:auto;transform:none;translate:none;rotate:none;scale:none;float:none;visibility:visible;opacity:1;box-sizing:border-box;width:${width}px;height:${height}px;max-width:none;max-height:none;min-width:0;min-height:0`;
    const markup = new XMLSerializer().serializeToString(twin);
    // It has its natural size, in whole pixels, and is enlarged when it is drawn: Safari does not apply a viewBox to what is positioned.
    const [across, down] = [canvas.width, canvas.height].map(n => Math.ceil(n / scale));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${across}" height="${down}">`
      + `<foreignObject width="${width}" height="${height}">${fonts ? `<style xmlns="${XHTML}">${fonts.replace(/</g, '&lt;')}</style>` : ''}${markup}</foreignObject></svg>`;
    await breathe(hurry);
    const picture = await draw(svg);
    if (fonts && /^Apple/.test(navigator.vendor)) await new Promise(done => setTimeout(done, 50)); // Safari calls it ready before it has read the fonts
    for (let y = 0; y < canvas.height; y += BAND) {
      if (y) await breathe(hurry);
      context.save();
      context.beginPath();
      context.rect(0, y, canvas.width, BAND);
      context.clip();
      context.drawImage(picture, 0, 0, across * scale, down * scale);
      context.restore();
    }
    picture.removeAttribute('src'); // such a picture is a whole document inside: let go of it now, not of dozens at once later
  } catch (error) {
    if (!told) console.warn('crumple: this page or browser does not allow copies of its elements, so they are drawn in a simpler way.', error);
    told = true;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    try { sketch(element, context, [width, height], tilt(element).inverse()); } catch { /* it is still a sheet of paper of the right size and colour */ }
    context.resetTransform();
  } finally {
    bench?.remove();
  }
  return canvas;
}
