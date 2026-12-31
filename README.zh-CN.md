<h1 align="center">paperball</h1>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center">把删除的网页元素揉成纸团，扔进纸篓，点一下就能取回。</p>

<p align="center"><a href="https://kunyqi.github.io/paperball/"><img src="docs/paperball.zh.webp" width="830" alt="一个隐私弹窗被揉成纸团扔进铁丝纸篓，接着整张桌面的纸都被扔进去，再飞回来重新铺平。"></a></p>

<p align="center"><a href="https://kunyqi.github.io/paperball/">演示</a></p>

https://github.com/user-attachments/assets/d85cec4a-ccb2-46ce-b18c-c2c13e69154e

```js
import { wastebasket } from 'paperball'

const bin = wastebasket()   // 窗口角落的铁丝纸篓
bin.toss(element)           // 揉成团，扔进去，收起空位
```

单个文件，没有依赖，压缩后 57 KB。

## 安装

尚未发布到 npm。请下载安装包，并留在项目里：

```sh
curl -O https://kunyqi.github.io/paperball/paperball.tgz
npm install ./paperball.tgz
```

不用打包工具时，可以直接从 `https://kunyqi.github.io/paperball/paperball.js` 引入。

## 用法

`toss` 默认只是隐藏元素。如果列表由数据生成，就改数据：

```js
bin.toss(row, {
  remove:  () => { items = items.filter(i => i !== item); render() },
  restore: () => { items = [...items, item].sort(byDate); render() },
  gone:    () => fetch(`/mail/${item.id}`, { method: 'DELETE' }),   // 已经无法撤销
})
```

在 React、Vue、Svelte 里，于 `remove` 和 `restore` 中更新状态即可，纸篓会等新元素出现。

| `wastebasket` 选项 | 默认值 | |
|---|---|---|
| `into` | 窗口右下角 | 放纸篓的元素。 |
| `room` | `17` | 能装几个纸团。超出后，最早的一个彻底删除。 |
| `linger` | | 只在扔东西后显示纸篓，单位毫秒。时间一到，里面的东西彻底删除。 |
| `sound` | `false` | 纸的声音。 |
| `motion` | `false` | 系统要求减少动画时也照常播放。 |
| `change` | | 扔出、落下、取回或彻底删除时调用。 |

`bin.undo()` 取回最后一个，`bin.empty()` 全部彻底删除。样式用 CSS 写在 `bin.element` 上。

只用纸团，不用纸篓：

```js
import { crumple } from 'paperball'

const ball = crumple(card, { to: trashButton })
await ball.finished
ball.undo()
```

其余选项见[类型定义](src/index.d.ts)。

## 用在任何网页

[演示页](https://kunyqi.github.io/paperball/)上有一个书签“**揉任何网页**”，可以在别的网站上使用：点击元素扔掉，点击纸团取回，按 Esc 全部还原。它不发送任何数据。书签太长，Firefox 不支持。

## 限制

- 系统开启了减少动画，或浏览器不支持 WebGL 2 时，元素只会淡出。Windows 请查看“辅助功能 → 视觉效果 → 动画效果”。
- 其他网站的图片如果不允许跨域读取（CORS），会显示为空白；`<iframe>` 的内容也一样。
- 内容安全策略较严时，建议允许 `img-src data:` 和 `worker-src blob:`。不允许也能运行，只是画面较简单，或页面负担较重。
- 在 Chromium、Firefox 和 WebKit 上测试过，但没有在真正的 Mac、iPhone 上试过，也没有在 React 本身里试过。

## 原理

元素通过 SVG `foreignObject` 画成贴图，铺在约 1,500 个点的网格上。Web Worker 负责折叠网格，WebGL 2 负责绘制。飞行中的纸团受同样的重力和平方阻力，碰撞时冲量大小相等、方向相反。落进纸篓后，每个纸团都是轮廓各异的刚体。扔法有 14 种，展开有 8 种，随机选取。

## 开发

```sh
npm install
npm start   # 演示页：http://127.0.0.1:5178
npm test    # 默认用 Microsoft Edge，可设 BROWSER=chromium、firefox 或 webkit
```

## 许可证

[MIT + No Capture License (MITNC-1.1)](LICENSE)。源码可用，第 2 节排除了某些 AI 公司。
