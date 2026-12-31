

https://github.com/user-attachments/assets/d85cec4a-ccb2-46ce-b18c-c2c13e69154e

<h1 align="center">paperball</h1>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">Crumples a deleted element into a paper ball, drops it in a bin, and brings it back on click.</p>

<p align="center"><a href="https://kunyqi.github.io/paperball/"><img src="docs/paperball.webp" width="830" alt="A cookie banner is crumpled into a paper ball and thrown into a wire bin. A whole desk of papers follows, comes back and unfolds."></a></p>

<p align="center"><a href="https://kunyqi.github.io/paperball/">Demo</a></p>

```js
import { wastebasket } from 'paperball'

const bin = wastebasket()   // a wire bin in the corner of the window
bin.toss(element)           // crumple it, throw it in, close the gap
```

One file, no dependencies, 57 KB gzipped.

## Install

Not on npm yet. Download the package and keep it in your project:

```sh
curl -O https://kunyqi.github.io/paperball/paperball.tgz
npm install ./paperball.tgz
```

Or import it without a build step from `https://kunyqi.github.io/paperball/paperball.js`.

## Usage

By default `toss` hides the element. If your list is drawn from data, change the data instead:

```js
bin.toss(row, {
  remove:  () => { items = items.filter(i => i !== item); render() },
  restore: () => { items = [...items, item].sort(byDate); render() },
  gone:    () => fetch(`/mail/${item.id}`, { method: 'DELETE' }),   // can no longer be undone
})
```

With React, Vue or Svelte, set your state in `remove` and `restore`. The bin waits for the new element.

| `wastebasket` option | Default | |
|---|---|---|
| `into` | bottom right of the window | Element that holds the bin. |
| `room` | `17` | Number of balls it holds. Beyond that, the oldest is gone for good. |
| `linger` | | Show the bin only after a throw, for this many milliseconds. Then its contents are gone for good. |
| `sound` | `false` | Paper sounds. |
| `motion` | `false` | Play even if the system asks for reduced motion. |
| `change` | | Called when something is thrown, lands, returns or is gone. |

`bin.undo()` brings back the last throw, and `bin.empty()` discards everything. Style `bin.element` with CSS.

To use the paper without the bin:

```js
import { crumple } from 'paperball'

const ball = crumple(card, { to: trashButton })
await ball.finished
ball.undo()
```

Everything else is documented in the [type definitions](src/index.d.ts).

## Any page

The [demo](https://kunyqi.github.io/paperball/) has a bookmark, **Crumple any page**, that works on other websites. Click to throw, click a ball to undo, Esc to restore everything. It sends no data. It is too long for Firefox.

## Limitations

- With reduced motion, or without WebGL 2, elements fade out instead. On Windows, check *Accessibility → Visual effects → Animation effects*.
- Images from other sites stay blank unless they allow CORS. So do `<iframe>` contents.
- A strict content security policy should allow `img-src data:` and `worker-src blob:`. Without them it still runs, with simpler drawing or more work for the page.
- Tested in Chromium, Firefox and WebKit, but not on a real Mac or iPhone, nor with React itself.

## How it works

The element is drawn to a texture through an SVG `foreignObject` and laid on a mesh of about 1,500 points. Web Workers fold the mesh, and WebGL 2 draws it. In the air, balls share one gravity and quadratic drag, and collide with equal and opposite impulses. In the bin, each is a rigid body with its own outline. There are 14 ways to throw and 8 ways to unfold, picked at random.

## Development

```sh
npm install
npm start   # demo on http://127.0.0.1:5178
npm test    # uses Microsoft Edge, or BROWSER=chromium, firefox, webkit
```

## License

[MIT + No Capture License (MITNC-1.1)](LICENSE). Source-available. Section 2 excludes certain AI companies.
