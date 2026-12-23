# 游戏模块开发约定

每款游戏一个目录，注册表会自动发现，不需要改任何公共文件：

```
src/games/<id>/
  engine.ts   导出 const engine: GameEngine<State, Action, Options>；只含纯逻辑，会被 AI Worker 单独加载，禁止 import Vue / DOM / 组件
  View.vue    props: { session: GameSession<State, Action>; conn: RoomConnection | null }
  index.ts    default export satisfies GameModule（规则说明、选项、界面懒加载）
tests/unit/<id>.test.ts
```

`<id>` 与 `catalog.ts` 里的 id 一致。参考实现：`gomoku/`。契约全文见 `core/types.ts`。

## 引擎

- 纯函数：不改入参、不读时间、不用 `Math.random`。随机用 `rngFrom(ctx.rand)`（`core/rng.ts`），时间用 `ctx.now`。
- 状态可 JSON 往返：不要 `undefined`、`Map`、`Set`。不存在用 `null`。
- `validate` 返回给玩家看的中文原因，要能挡住任意格式错误的动作（联机时动作来自别人的浏览器）。
- 一次动作 = 一次玩家决定。掷骰单独作为动作，结果由 `ctx.rand` 决定，界面据此播放翻滚动画。
- 有隐藏信息（手牌、牌堆顺序、暗保留）时实现 `view` / `viewEvents`，牌堆只下发剩余数量，绝不下发内容。
- `ai` 只能看到自己座位的 `view`，返回合法动作，easy / normal / hard 有明显强弱差；hard 单步 < 1.5 秒。
- 必须保证能结束：给回合数或卡死局面留兜底（例如无路可走时允许跳过）。
- `reduce` 返回的 `events` 只负责动效与音效，例如 `{ type: 'place', at, seat }`。

## 界面

- 会话：`session.state / players / mySeat / active / isMyTurn / busy / dispatch(action) / onEvents(fn)`。观战时 `mySeat` 为 `null`，复盘时 `mode === 'replay'`，两种情况都要能正常显示、不能操作。
- 外壳（`GameTable.vue`）已经提供：玩家条与分数（实现 `engine.score`）、聊天、规则、托管、结算、复盘、离开、新手引导、提示一步、悔棋、悬停说明。界面里不要重复做。
- 引导：`guide.ts` 写目标、回合三步、图例和引导文案，界面里给对应区域加 `data-tour="step-1"` 等锚点；手机上收进标签页的区域，在标签按钮上再加一个同名锚点。
- 悬停说明：加 `data-tip="标题|正文"` 即可，鼠标悬停、键盘聚焦、手指长按都会显示；点了没反应的地方再加 `data-tip-tap`，轻点就说明原因。
- 解说：`explain.ts` 把动作翻译成一句中文，复盘解说与「提示一步」共用；`summarize` 返回终局得分构成，各项相加应等于总分。
- 组件占满父容器（`height: 100%`），自己处理溢出。用容器查询（`container-type: size` + `cqw / cqh`）适配，手机竖屏 375×640 可用区域、手机横屏、桌面 1000×760 都要完整可用。
- 信息密度高的棋盘用 `components/games/PanZoom.vue` 包住（手机双指缩放、单指平移），操作按钮和手牌放在画布外的固定区域，点击目标 ≥ 40px。
- 颜色用 `style.css` 里的变量（`--surface / --surface-2 / --border / --text-h / --text / --accent …`），明暗主题都要清楚。游戏道具（牌、砖、宝石、棋子）用写死的拟物色。
- 图形用 SVG / CSS 画，不引入新依赖，不用 emoji 当道具图形。图标用 `lucide-vue-next`。需要可替换插画的位置用 `AssetImage`，见下方「素材」。
- 可操作的东西要有可见提示（高亮、描边、可点光标）；不可操作时说明原因。始终有一行提示告诉玩家现在该做什么。
- scoped 样式里不要用 `ghost / primary / secondary / danger / sm / md / lg / block / done` 作类名，会和 `UiButton` 冲突。

## 素材

`components/games/AssetImage.vue` 是可替换素材位：`public/game-assets/` 里有对应图片就用图片，没有就显示 `fallback` 插槽里的矢量图。放一张生效一张，不用改代码；支持 webp / avif / png / jpg / svg，扩展名随意。图片清单在构建时生成（`vite.game-assets.ts`），线上换图后需要重新构建。

| 路径 | 建议尺寸 | 命名 |
|---|---|---|
| `covers/` | 640×400 | 游戏 id，如 `azul` |
| `monopoly/center-emblem` | 800×800 透明底 | 棋盘中央纹章 |
| `monopoly/deeds/` | 480×220 | `g色组-序号`，如 `g0-0` 敦煌、`g7-1` 北京 |
| `monopoly/stations/`、`utilities/` | 480×220 | `st-0`…`st-3`；`util-power`、`util-water` |
| `monopoly/cards/` | 480×680 | `chance-bg`、`fate-bg` |
| `monopoly/corners/` | 256×256 | `go`、`jail`、`parking`、`gotojail` |
| `splendor/tiers/` | 400×560 | `l等级-c颜色`，颜色 0 白 1 蓝 2 绿 3 红 4 黑 |
| `splendor/nobles/` | 360×360 | `noble-0`…`noble-9` |
| `machikoro/buildings/`、`landmarks/` | 400×300 | 建筑 / 地标 id，见 `machikoro/cards.ts` |
| `burgundy/hex-bg/` | 256×256 | `castle ship animal mine building cloister` |
| `burgundy/cloisters/` | 128×128 | `c0`…`c25`，顺序见 `burgundy/data.ts` 的 `CLOISTERS` |
| `catan/terrains/` | 320×320 | `wood brick sheep wheat ore desert` |
| `catan/resources/`、`devs/` | 360×520 | `res-0`…`res-4`（砖木羊麦矿）；`knight vp road plenty monopoly` |
| `codenames/front-paper` | 480×300 | 词卡纸纹，半透明叠加 |
| `codenames/agents/` | 480×300 | `red-1`…`3`、`blue-1`…`3`、`civil`、`assassin` |

## 事事有回响

- 音效：`play(name)`（`design-system/sound.ts`）——`wood ceramic gem coin card dice step stamp pop slide tick combo success error alarm`，在 `session.onEvents` 里触发。
- 飞行动效：`flyTo(source, target)`（`design-system/motion.ts`）让筹码、卡牌、金币从 A 飞到 B。
- 状态变化用弹簧曲线 `var(--ease-spring)`；`prefers-reduced-motion` 已在全局处理。

## 测试

`tests/unit/helpers.ts` 的 `playToEnd(engine, 人数, { seeds, difficulty, check })` 会让 AI 自对弈到结束，并逐步检查：动作合法、不改入参、确定性、JSON 往返、必有结果。每款游戏至少覆盖：每种人数各跑若干种子、三档难度、关键规则的定点用例、隐藏信息不泄露。
