// Some pages forbid pictures that are made on the spot, and so the copy of an element. Here the words are written and the
// boxes filled one by one instead. It is a likeness and no copy, but a ball of it looks the same.

/** Whether the pixels of a picture may be read. One from another site would lock the canvas it is drawn on. */
function open(picture) {
  const one = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  try {
    one.drawImage(picture, 0, 0, 1, 1);
    return !!one.getImageData(0, 0, 1, 1);
  } catch { return false; }
}

const spoken = { uppercase: word => word.toUpperCase(), lowercase: word => word.toLowerCase(), capitalize: word => word[0].toUpperCase() + word.slice(1) };

/** Draws an element of this size with `pen`, the context of a canvas. `level` undoes how it is turned and scaled on the page. */
export function sketch(element, pen, [width, height], level) {
  const root = element.getBoundingClientRect(), scale = Math.hypot(level.a, level.b), range = document.createRange();
  const place = ({ left, top, width: w, height: h }) => {
    const x = left + w / 2 - root.left - root.width / 2, y = top + h / 2 - root.top - root.height / 2;
    return [level.a * x + level.c * y + (width - w * scale) / 2, level.b * x + level.d * y + (height - h * scale) / 2, w * scale, h * scale];
  };

  function write(text, style, underlined) {
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    pen.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    pen.fillStyle = style.color;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('x'), size = parseFloat(style.fontSize), say = spoken[style.textTransform] ?? (word => word);
    const put = (from, word, space) => {
      range.setStart(text, from);
      range.setEnd(text, from + word.length);
      const rects = range.getClientRects();
      if (rects.length > 1 && word.length > 1) return [...word].reduce((at, letter) => { put(at, letter, ''); return at + letter.length; }, from); // broken over two lines
      if (!rects.length) return;
      const [x, y, w, h] = place(rects[0]), line = y + (h - up - down) / 2 + up;
      pen.fillText(say(word), x, line);
      if (underlined) pen.fillRect(x, line + size * .12, w + (space && pen.measureText(' ').width), Math.max(size / 16, 1));
    };
    for (const { index, 1: word, 2: space } of text.data.matchAll(/(\S+)(\s*)/g)) put(index, word, space);
  }

  function visit(node, seen, underlined) {
    const style = getComputedStyle(node);
    if (style.display === 'none') return;
    pen.globalAlpha = seen *= node === element ? 1 : Number(style.opacity);
    underlined ||= style.textDecorationLine.includes('underline');
    if (style.visibility === 'visible' && !(node instanceof SVGElement)) {
      const [x, y, w, h] = place(node.getBoundingClientRect()), edge = side => parseFloat(style[`border${side}Width`]) || 0;
      pen.beginPath();
      pen.roundRect(x, y, w, h, ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(corner => { const r = style[`border${corner}Radius`]; return parseFloat(r) * (r.includes('%') ? w / 100 : 1); }));
      pen.fillStyle = style.backgroundColor;
      if (style.display !== 'contents') pen.fill();
      for (const [side, ...box] of [['Top', x, y, w, edge('Top')], ['Bottom', x, y + h - edge('Bottom'), w, edge('Bottom')], ['Left', x, y, edge('Left'), h], ['Right', x + w - edge('Right'), y, edge('Right'), h]]) {
        pen.fillStyle = style[`border${side}Color`];
        if (box[2] && box[3]) pen.fillRect(...box);
      }
      if (/^(img|canvas|video)$/.test(node.localName) && w && h && open(node)) pen.drawImage(node, x, y, w, h);
      if (/^(input|textarea)$/.test(node.localName) && !/^(checkbox|radio|hidden|password)$/.test(node.type)) {
        pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        pen.fillStyle = style.color;
        pen.fillText(node.value || node.placeholder, x + edge('Left') + parseFloat(style.paddingLeft), y + h / 2 + parseFloat(style.fontSize) * .35, w);
      }
    } else if (node.localName === 'path' && style.visibility === 'visible') {
      const { a, b, c, d, e, f } = node.getScreenCTM(), shape = new Path2D(node.getAttribute('d')), [x, y] = place({ left: e, top: f, width: 0, height: 0 });
      pen.save();
      pen.transform(a * scale, b * scale, c * scale, d * scale, x, y);
      if (style.fill !== 'none') { pen.fillStyle = style.fill; pen.fill(shape, style.fillRule); }
      if (style.stroke !== 'none') { pen.strokeStyle = style.stroke; pen.lineWidth = parseFloat(style.strokeWidth); pen.stroke(shape); }
      pen.restore();
    }
    for (const child of node.shadowRoot?.childNodes ?? node.childNodes) {
      pen.globalAlpha = seen;
      if (child.nodeType === 1) visit(child, seen, underlined);
      else if (child.nodeType === 3 && style.visibility === 'visible' && child.data.trim()) write(child, style, underlined);
    }
  }
  visit(element, 1, false);
  pen.globalAlpha = 1;
}
