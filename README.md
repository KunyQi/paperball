<h1 align="center">paperball</h1>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">Confetti is for finishing something. This is for throwing it away.</p>

<p align="center"><a href="https://kunyqi.github.io/paperball/"><img src="docs/paperball.webp" width="830" alt="A cookie banner is crumpled into a paper ball and thrown into a wire bin, then a whole desk of papers follows. All of them come back and unfold, creases and all, and new things are dealt onto the desk."></a></p>

<p align="center"><b><a href="https://kunyqi.github.io/paperball/">Try it: everything on that page can be thrown away</a></b></p>

```js
import { wastebasket } from 'paperball'

const bin = wastebasket()   // a wire bin in the corner
bin.toss(row)               // your element crumples, flies in, and the list closes up
```

Whatever you delete crumples like real paper and lands in the bin. A click on the ball brings it back, creases and all. It takes the place of the little "Deleted. Undo" message.

- **What the demo shows is what you install.** The bin, the balls that knock and pile up, the list that closes up without a jump: all of it is the library. The demo only lays things on the desk.
- **It is your element.** The real thing is copied pixel for pixel, so you can still read a word or two on the ball.
- **It is folded, not faked.** A sheet that cannot stretch is squeezed until it buckles. No two balls are alike: long ones, squat ones, hard ones, loose ones with a corner sticking out.
- **It undoes.** Deleting is only fun when it is safe. You are told when something is gone for good, and only then need to delete it.
- **It keeps up with fast screens.** The paper has a new shape in every frame, at 60 or at 240 Hz. The sums are done in threads of their own, so clearing a whole desk at once does not hold up your page.
- **No dependencies.** One file, 57 KB gzipped.

It does one thing. It is no animation library, there are no other materials and no particles, and there is no game in it.

## Install

```sh
curl -O https://kunyqi.github.io/paperball/paperball.tgz
npm install ./paperball.tgz
```

It is not in the npm registry yet, so keep that file in your project.

Or without a build step:

```html
<script type="module">
  import { wastebasket } from 'https://kunyqi.github.io/paperball/paperball.js'
</script>
```

## Throw something away

`bin.toss(element)` hides the element and closes the gap. This works in lists, flexbox, grids and tables. In your own list, say how to take it out and how to put it back:

```js
bin.toss(row, {
  remove:  () => { items = items.filter(i => i !== item); render() },
  restore: () => { items = [...items, item].sort(byDate); render() },
  gone:    () => fetch(`/mail/${item.id}`, { method: 'DELETE' }),   // the bin was full, or emptied: now it is final
})
```

React, Vue and Svelte draw such a change a moment later and make a new element for a row that returns. The bin waits for that, and the paper unfolds onto the new one:

```jsx
const bin = wastebasket()   // one for the whole page, outside the component

const discard = (event, mail) => bin.toss(event.currentTarget.closest('li'), {
  remove:  () => setMails(mails => mails.filter(m => m.id !== mail.id)),
  restore: () => setMails(mails => [...mails, mail].sort(byDate)),
  gone:    () => api.delete(mail.id),
})
```

**Instead of an undo toast.** With `linger` the bin only comes up when something is thrown, and goes down again after that time:

```js
const bin = wastebasket({ linger: 6000 })
```

**Place and colour** are plain CSS on `bin.element`:

```css
.my-bin { right: auto; left: 24px; width: 120px; color: #8a939b }
```

### `wastebasket(options)`

| Option | Default | |
|---|---|---|
| `into` | the corner of the window | An element to put the bin in. |
| `room` | `17` | How many balls it holds. When another one falls in, the oldest is gone for good. |
| `linger` | | Milliseconds until the bin goes away again. Without it the bin is always there. |
| `sound` | `false` | The noise of the paper, worked out for every ball: its size, its stiffness, how it is squeezed, how it flies and what it hits. Browsers keep it silent until the visitor has clicked something. |
| `motion` | `false` | Plays even where the visitor's system asks for less motion. Only pass it once they have asked for it on your page. |
| `change` | | Called whenever something is thrown, lands, comes back or is gone. |

| | |
|---|---|
| `toss(element, options?)` | Throws it in. Returns `{ lifted, landed, back() }`: two promises, and the way to bring it back from your own code. |
| `undo()` | Brings back what was thrown last. Good for Ctrl+Z. |
| `empty()` | Everything in it is gone for good. |
| `has(element)`, `thrown`, `busy` | What is in it, and whether anything is on its way. |
| `remove()` | Takes the bin off the page. |

| Option of `toss` | |
|---|---|
| `remove`, `restore`, `gone` | See above. |
| `slot` | What takes up the room in the list, if that is something around the element. `null`: the place stays empty. |
| `keep` | Never the one to go when the bin is full. |
| `label` | What a screen reader calls the ball. |
| `flight`, `pace` | How to throw it, and how fast. See below. |

After a throw with the keyboard the focus goes along to the ball, and Enter brings the paper back.

## Only the paper: `crumple(element, options)`

For a bin of your own, or none.

```js
import { crumple } from 'paperball'

const ball = crumple(card, { to: trashButton })
await ball.lifted   // it has left the page
ball.undo()         // it comes back and smooths itself out
```

| Option | Default | |
|---|---|---|
| `to` | | An element: the ball drops in behind its top edge. A function returning `{ x, y, diameter }`: it stops exactly there. Nothing: it falls off the bottom of the window. |
| `seed` | random | The same number always gives the same creases, and the same flight from the same place. The other balls keep out of its way. |
| `flight` | chance | One of `toss`, `lob`, `drive`, `stall`, `curve`, `windup`, `flick`, `flutter`, `bank`, `ceiling`, `corner`, `skip`, `rim`, `swirl`. Another one is taken if there is no room for it where the paper is, or no free way within a tenth of a second. |
| `pace` | `1` | `2` flies twice as fast, both ways. |
| `sound`, `motion` | `false` | As above. |

| | |
|---|---|
| `lifted`, `finished` | Promises: the ball has left the page; it has landed, or after `undo()`, the element is flat again. |
| `undo(element?, { opening }?)` | Brings it back. The element has to be in its place again. If there is a new element for the same thing, pass that one. `opening` is how it smooths out, by chance unless you say: `spring`, `corners`, `page`, `tugs`, `middle`, `roll`, `relax`, `palm`. |
| `picture()`, `outline(rays?)`, `diameter`, `velocity`, `spin`, `spot` | The landed ball as a canvas, and its shape, size, speed, spin and place in the window, for physics of your own. |
| `state` | `loading`, `crumpling`, `flying`, `landed`, `returning`, `unfolding`, `flat` or `faded`. |

`prepare()` does the one-off work of the first sheet while the page is idle. The bin calls it by itself.

## Crumple any page

On the [demo page](https://kunyqi.github.io/paperball/), drag **Crumple any page** to your bookmarks bar. On any other page, click it there: whatever you click next is thrown away, a click on a ball brings it back, and Esc puts everything as it was. Nothing is sent anywhere. The bookmark holds the whole program, about 165,000 characters, which is more than Firefox allows.

## Good to know

- With **reduced motion** switched on, or without WebGL 2, the element simply fades. Everything else works the same. If you only see a fade, look there first: on Windows it is *Settings → Accessibility → Visual effects → Animation effects*.
- Leaving the tab in mid-air ends the animation at once, so code that waits for a promise never hangs.
- Words without a background of their own are put on paper in the colour of the page behind them.
- Images from another site are left blank on the paper unless that site allows them to be read (CORS). The same goes for the contents of an `<iframe>`.
- If a page's security policy forbids `data:` images, the words and boxes are drawn in a simpler way. If it forbids threads from a `blob:` address (`worker-src blob:` allows them), the page works out the paper itself. That looks the same, but a busy computer may drop frames.
- Every change is tested in Chromium, Firefox and WebKit, the engine of Safari. Nobody has tried it on a real Mac or iPhone yet. The React example has not been run with React itself, only with a list that redraws in the same way. If something looks wrong in your browser or framework, please open an issue.

## How it works

1. The element and its computed styles are copied into an SVG `foreignObject` and drawn to a texture.
2. The texture goes onto a mesh of about 1,500 points. Its edges resist stretching, but it bends freely along a random network of creases. Web Workers move those points a little ahead of time, 120 steps a second, and the page only shows them.
3. A closing hand squeezes the sheet in three grips. Chance decides its shape each time: where palm and fingers press flat, how tight it gets, and which parts of the edge slip out.
4. A shadow map from the light's side, fine crease normals and a little light shining through do the rest.
5. In the air one gravity pulls every ball, drag grows with the square of its speed, and two that meet knock each other off course. Nobody helps them on the way. Before a ball leaves the hand it is worked out whom it is going to hit and where both of them get to from there, and it is only thrown if everybody gets home. Until then it waits, a few hundredths of a second as a rule. On its way back it comes down on the page a little before its place, skids into it, and opens as it slows down. In the bin each ball is a rigid body with its own uneven outline, so it tips, wedges and comes down when the one below it is taken out.

There are 14 ways to throw it, from a flat drive to a run round the rim, and each comes out differently every time. The way back is a new one, and as a rule it looks different from that of the ball before: a high arch, off a wall or the ceiling, or off another ball. There the same sheet is opened in one of 8 ways: it springs open, is tugged at two corners, unrolls, or lies there for a moment and slowly relaxes. Its creases fade last.

## Develop

```sh
npm install
npm start       # the demo on http://127.0.0.1:5178
npm test        # drives Microsoft Edge; BROWSER=chromium, firefox or webkit uses Playwright's own, PART=2/6 does a sixth of it
```

What the tests hold on to: a new shape in every frame at 240 Hz, sharp text on an ordinary screen, no two balls alike, one gravity for all of them, nothing that leads them by the hand or stops them dead, no push without the same push back, and no edge that jumps when a list closes up. `test/frames.mjs` counts missed frames and names what ran in them, `test/film.mjs` lays an animation out frame by frame, `test/desk.mjs` takes pictures of several random desks, and `test/record.mjs` makes the picture at the top.

The 31 kinds of small things on the demo's desk, from parking fines to a lost sock, live in [widgets.js](widgets.js). The jokes are not translated: in English they are Australian, in Chinese they have the dry humour of Hong Kong films, in standard Chinese. `?seed=7` in the address lays the same desk every time.

## See also

[canvas-confetti](https://github.com/catdad/canvas-confetti) for the other occasion. [JuPicker/crumple](https://github.com/JuPicker/crumple) turns a confirm dialog into a ball that the visitor aims and throws by hand.

MIT
