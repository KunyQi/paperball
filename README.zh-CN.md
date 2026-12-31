<h1 align="center">paperball</h1>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center">庆祝完成，撒彩纸；扔掉东西，用纸团。</p>

<p align="center"><a href="https://kunyqi.github.io/paperball/"><img src="docs/paperball.zh.webp" width="830" alt="一个隐私弹窗被揉成纸团扔进铁丝纸篓，接着整张桌面的纸都飞了进去。随后它们全部飞回来，带着折痕重新铺平，桌上又换了两批新东西。"></a></p>

<p align="center"><b><a href="https://kunyqi.github.io/paperball/">打开试试：那个页面上的纸都能扔</a></b></p>

```js
import { wastebasket } from 'paperball'

const bin = wastebasket()   // 角落里多了一个铁丝纸篓
bin.toss(row)               // 你的元素被揉成团扔进去，列表自动收拢
```

删掉的东西会像真纸一样揉成团，落进纸篓。点一下纸团，它就飞回来，带着折痕重新铺平。原来那条小小的“已删除，撤销”提示，可以用它来代替。

- **演示里看到的，装上就有。** 纸篓、互相碰撞堆叠的纸团、平滑收拢的列表，全都在库里。演示页只负责往桌上摆东西。
- **揉的是你自己的元素。** 画面逐像素复制，揉成团后还能认出一两个字。
- **真的在折，不是贴图。** 一张不能拉伸的纸被捏到起皱。没有两个纸团一样：有长的，有扁的，有捏实的，也有松松垮垮翘着一角的。
- **可以撤销。** 删得放心，才删得痛快。东西真正没了的时候会通知你，到那时再去删数据。
- **高刷屏也跟得上。** 不管是 60 Hz 还是 240 Hz，每一帧纸的形状都是新的。受力计算都在单独的线程里，一口气清空整张桌子，也不会拖住你的页面。
- **没有依赖。** 只有一个文件，压缩后 57 KB。

它只做这一件事：不是动画库，没有别的材质，没有粒子，也不是投篮游戏。

## 安装

```sh
curl -O https://kunyqi.github.io/paperball/paperball.tgz
npm install ./paperball.tgz
```

它还没有上架 npm，所以请把这个文件留在你的项目里。

不用打包工具也行：

```html
<script type="module">
  import { wastebasket } from 'https://kunyqi.github.io/paperball/paperball.js'
</script>
```

## 扔掉一样东西

`bin.toss(element)` 会隐藏元素并收起空位，普通列表、flex、网格、表格都可以。如果列表由你自己的数据生成，就告诉它怎么拿掉、怎么放回：

```js
bin.toss(row, {
  remove:  () => { items = items.filter(i => i !== item); render() },
  restore: () => { items = [...items, item].sort(byDate); render() },
  gone:    () => fetch(`/mail/${item.id}`, { method: 'DELETE' }),   // 纸篓满了或被清空，这时才是真的删除
})
```

React、Vue、Svelte 会晚一点才更新页面，而且取回时会生成一个新元素。纸篓会等它画好，再把纸铺在新元素上：

```jsx
const bin = wastebasket()   // 整个页面一个，写在组件外面

const discard = (event, mail) => bin.toss(event.currentTarget.closest('li'), {
  remove:  () => setMails(mails => mails.filter(m => m.id !== mail.id)),
  restore: () => setMails(mails => [...mails, mail].sort(byDate)),
  gone:    () => api.delete(mail.id),
})
```

**代替撤销提示条。** 设置 `linger` 后，纸篓只在扔东西时升起来，过了这段时间自己收走：

```js
const bin = wastebasket({ linger: 6000 })
```

**位置和颜色**直接用 CSS 写在 `bin.element` 上：

```css
.my-bin { right: auto; left: 24px; width: 120px; color: #8a939b }
```

### `wastebasket(options)`

| 选项 | 默认值 | |
|---|---|---|
| `into` | 窗口右下角 | 把纸篓放进哪个元素。 |
| `room` | `17` | 能装几个纸团。再多一个时，最早的那个就彻底没了。 |
| `linger` | | 多少毫秒后纸篓自己收走。不设置就一直在。 |
| `sound` | `false` | 揉纸的声音。每个纸团现算现放：跟着纸的大小、软硬、怎么捏、怎么飞、撞到什么而变。访客点过页面之后，浏览器才允许出声。 |
| `motion` | `false` | 即使访客的系统要求减少动画，也照样播放。只在访客自己在你的页面上要求播放之后才传。 |
| `change` | | 有东西扔出、落下、取回或彻底消失时调用。 |

| | |
|---|---|
| `toss(element, options?)` | 扔进去。返回 `{ lifted, landed, back() }`：两个 Promise，以及用代码取回它的方法。 |
| `undo()` | 取回最后扔的那个，适合接到 Ctrl+Z。 |
| `empty()` | 里面的东西全部彻底消失。 |
| `has(element)`、`thrown`、`busy` | 里面有什么，以及有没有东西还在飞。 |
| `remove()` | 把纸篓从页面上拿走。 |

| `toss` 的选项 | |
|---|---|
| `remove`、`restore`、`gone` | 见上文。 |
| `slot` | 列表里真正占位置的元素，如果它是外面的一层。传 `null` 则保留空位。 |
| `keep` | 纸篓满了也不会轮到它消失。 |
| `label` | 读屏软件怎么念这个纸团。 |
| `flight`、`pace` | 怎么扔、扔多快，见下文。 |

用键盘扔掉之后，焦点会跟着到纸团上，按回车就能取回。

## 只要纸团：`crumple(element, options)`

适合用你自己的纸篓，或者干脆不要纸篓。

```js
import { crumple } from 'paperball'

const ball = crumple(card, { to: trashButton })
await ball.lifted   // 它离开了页面
ball.undo()         // 飞回来，重新铺平
```

| 选项 | 默认值 | |
|---|---|---|
| `to` | | 传元素：纸团落到它的上沿后面。传函数并返回 `{ x, y, diameter }`：正好停在那一点。不传：从窗口底部掉出去。 |
| `seed` | 随机 | 同一个数字，折痕永远一样；从同一个位置扔，路线也一样，别的纸团会给它让路。 |
| `flight` | 随机 | 怎么扔：`toss`、`lob`、`drive`、`stall`、`curve`、`windup`、`flick`、`flutter`、`bank`、`ceiling`、`corner`、`skip`、`rim`、`swirl`。纸所在的位置施展不开，或者十分之一秒内等不到空档，就换成别的扔法。 |
| `pace` | `1` | 传 `2`，去和回都快一倍。 |
| `sound`、`motion` | `false` | 同上。 |

| | |
|---|---|
| `lifted`、`finished` | Promise：纸团离开了页面；纸团落地，或者在 `undo()` 之后，元素重新铺平。 |
| `undo(element?, { opening }?)` | 让它回来。元素要先回到原来的位置；如果同一样东西换了新元素，就把新的传进去。`opening` 决定怎么展开，不传就随机：`spring`、`corners`、`page`、`tugs`、`middle`、`roll`、`relax`、`palm`。 |
| `picture()`、`outline(rays?)`、`diameter`、`velocity`、`spin`、`spot` | 落地后的纸团画布，以及它的轮廓、大小、速度、转速和在窗口里的落点，方便接上你自己的物理效果。 |
| `state` | `loading`、`crumpling`、`flying`、`landed`、`returning`、`unfolding`、`flat` 或 `faded`。 |

`prepare()` 会趁页面空闲，提前做完第一张纸需要的准备。纸篓会自己调用它。

## 揉任何网页

在[演示页](https://kunyqi.github.io/paperball/)上，把“**揉任何网页**”拖到书签栏。到别的网页上点一下这个书签，之后点哪里就揉哪里，点纸团取回，按 Esc 全部还原。不会向任何地方发送数据。书签里装着整个程序，约 16.5 万个字符，超过了 Firefox 允许的长度。

## 需要知道的

- 访客开启了**减少动态效果**，或浏览器不支持 WebGL 2 时，元素只会淡出，其他功能照常。如果你只看到淡出，先查这里：Windows 在“设置 → 辅助功能 → 视觉效果 → 动画效果”。
- 动画途中切走标签页会立即结束，等待 Promise 的代码不会卡住。
- 没有背景色的文字，会放在和页面背景同色的纸上。
- 其他网站的图片，如果对方不允许读取（CORS），纸上那一块会是空白；`<iframe>` 里的内容也一样。
- 如果页面的安全策略禁止 `data:` 图片，文字和色块会用一种较简单的方式画出来。如果禁止从 `blob:` 地址启动线程（加上 `worker-src blob:` 就能放行），就由页面自己来算：样子不变，但电脑忙的时候可能掉帧。
- 每次改动都在 Chromium、Firefox 和 WebKit（Safari 的内核）上测试过。还没有人在真正的 Mac 或 iPhone 上试过。React 的例子还没有在真正的 React 里跑过，只用一个更新方式相同的列表测过。如果在你的浏览器或框架里不对，欢迎提 issue。

## 原理

1. 把元素连同计算后的样式复制进 SVG 的 `foreignObject`，画成一张贴图。
2. 贴图铺在约 1,500 个点的网格上。网格的边几乎不能拉伸，但可以沿着随机分布的折痕自由弯折。这些点由 Web Worker 提前一点算好，每秒 120 步，页面只负责显示。
3. 一只“手”分三次收紧，把纸捏成团。每次的形状都随机：手掌和手指压平哪里、捏得多紧、哪几处纸边从指缝里漏出来。
4. 再加上从光源方向算出的阴影、细密的折痕，以及一点透过纸的光。
5. 在空中，所有纸团归同一个重力管，飞得越快，空气拖得越狠；两个半路撞上，谁也别想装没事，都得被弹偏，半路上也没人伸手扶一把。所以出手前先算清楚：会撞上谁，撞完两边各飞到哪儿，大家都能到家才扔；没算出来就先攥着，通常也就百分之几秒。回来的时候，先落在离原位不远的地方，贴着页面滑过去，边减速边展开。落进纸篓后，每个纸团都是一个轮廓不规则的刚体，会翻倒、会卡住，抽走下面的，上面的就掉下来。

扔法有 14 种，从平着猛甩到绕着筐口转一圈，同一种每次也不一样。回来另走一条路，而且一般不跟前一个走得差不多：高高抛过来，在墙上或天花板上弹一下，或者先撞上别的纸团。展开有 8 种：一下弹开、捏着两个角拉、滚开，或者先皱着躺一会儿再慢慢松开。折痕最后才消失。

## 开发

```sh
npm install
npm start       # 演示页：http://127.0.0.1:5178
npm test        # 默认用 Microsoft Edge；设置 BROWSER=chromium、firefox 或 webkit 可换成 Playwright 自带的浏览器，PART=2/6 只跑其中六分之一
```

测试守住这几条：240 Hz 下每一帧形状都是新的，普通屏幕上文字清晰，没有两个一样的纸团，重力对谁都一样，半空中没有看不见的手，落地也不会一下子钉住，撞了别人自己也得挨一下，列表收拢时没有哪条边会跳。`test/frames.mjs` 统计漏掉的帧并列出当时在运行什么，`test/film.mjs` 可以把动画逐帧排开，`test/desk.mjs` 给几张随机桌面拍照，`test/record.mjs` 用来录制最上面的动图。

演示桌上的 31 种小东西，从违停罚单到寻袜启事，都写在 [widgets.js](widgets.js) 里。笑话不是互相翻译的：中文版是港式冷幽默，用普通话写；英文版是澳洲人的调侃。在网址后面加 `?seed=7`，每次都会摆出同一张桌面。

## 相关项目

庆祝的场合请用 [canvas-confetti](https://github.com/catdad/canvas-confetti)。[JuPicker/crumple](https://github.com/JuPicker/crumple) 把确认弹窗变成纸团，由访客自己瞄准投出去。

MIT
