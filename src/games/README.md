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
- 完全公开（没有 `view`）、结果又不靠随机数的动作，可以在 `index.ts` 用 `foresee` 声明：联机时先在本机走给自己看，确认后落实，被拒就退回。预览期间没有事件，界面要靠局面本身画得对；目前只有五子棋和象棋开了。

## 界面

- 会话：`session.state / players / mySeat / active / isMyTurn / busy / dispatch(action) / onEvents(fn)`。观战时 `mySeat` 为 `null`，复盘时 `mode === 'replay'`，两种情况都要能正常显示、不能操作。
- 外壳（`GameTable.vue`）已经提供：桌沿（头像与分数，实现 `engine.score`；离开、悔棋、提示、语音、聊天、更多）、聊天、规则、托管、结算、复盘、离开、新手引导、提示一步、悔棋、悬停说明。界面里不要重复做。
- 引导：`guide.ts` 写目标、回合三步、图例和引导文案，界面里给对应区域加 `data-tour="step-1"` 等锚点；手机上收进标签页的区域，在标签按钮上再加一个同名锚点。
- 看得见对面的手：全公开的区域加 `data-open-zone="区域名"`，再到 `social/handZones.ts` 登记，两边都有才会发。手牌、个人板块和有同时暗选的游戏一律不加；棋盘会翻转或边框会变时，配 `data-open-turn` / `data-open-frame`。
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
| `lasvegas/casinos/` | 480×200 | `c1`…`c6` |
| `camelup/` | 256×256 透明底 | `camel-red`、`-yellow`、`-green`、`-blue`、`-white`、`-black`、`-crazy-white`；`oasis`、`desert` |
| `incan/` | 320×320 | `hazards/snake spider mummy rock fire`、`gem`、`relic-1`…`relic-5` |
| `loveletter/roles/` | 360×520 | `r1`…`r8`，按点数 |
| `kittens/` | 360×520 | `bomb defuse attack favor nope shuffle skip future`、`cat-1`…`cat-5` |
| `seasalt/cards/` | 320×440 | `crab boat fish swimmer shark shell octopus penguin sailor lighthouse shoal colony captain mermaid` |
| `ticket/` | 400×260 | `red blue green yellow black loco` |
| `avalon/` | 360×520 | `merlin percival loyal assassin morgana mordred oberon minion` |
| `lostcities/` | 360×480，主体放中间偏下 | `desert sea forest volcano snow` |
| `wingspan/birds/`、`habitats/` | 400×300 | `b1`…`b48`，名字见 `wingspan/data.ts`；`forest grassland wetland` |
| `duel/wonders/`、`age-backs/` | 480×220 | `w1`…`w12`，顺序见 `duel/data.ts`；`a1`…`a3` |
| `forsale/houses/` | 360×480 | `h1`…`h30`，名字见 `forsale/data.ts` |

## 事事有回响

- 音效：`play(name)`（`design-system/sound.ts`）——`wood ceramic gem coin card dice step stamp pop slide tick combo success error alarm`，在 `session.onEvents` 里触发。
- 飞行动效：`flyTo(source, target)`（`design-system/motion.ts`）让筹码、卡牌、金币从 A 飞到 B，落地时目标轻弹一下；落点只是个小图标时用 `catcher` 指定由外面的钱包来弹。
- 数字：分数、现金用 `components/ui/RollingNumber.vue` 滚动，增减用 `FloatingDelta.vue` 飘字。换了统计对象（切换座位）时给它们加 `:key`，否则会从别人的数字滚过来。
- 卡牌：根节点加 `card-lift`（`style.css`）得到悬停抬起、扫光和触屏按压；组件自己的 `box-shadow` 末尾接上 `var(--lift-shadow)`。
- 列表切换：容器加 `stagger`，子项带 `--i`，前 8 项递进淡入。
- 状态变化用弹簧曲线 `var(--ease-spring)`；`prefers-reduced-motion` 已在全局处理，但带延迟的动画要自己放进 `@media (prefers-reduced-motion: no-preference)`。

## 桌景与时刻

- 桌景：`shared/TableScene.vue` 放在 View 根元素最前面，根元素要有 `position: relative` 和 `isolation: isolate`。画布 1200 × 800，只当底：对比度压低、不放循环动画、不接点击。
- 赢下那一刻：`useWin(() => props.session)`（`shared/moments.ts`）变成 `true` 时放演出，要在结算弹窗（`module.outro`，默认 900 毫秒）之前放完。复盘、观战、平局、安静档不会触发。
- 活棋盘：`useAlive(() => props.session)` 只在等别人走时为 `true`，同屏最多两处动，只动 `transform` 和 `opacity`。
- 慢慢搓牌：`usePeel(allow)` 配 `shared/PeelCard.vue`。只影响本机显示；`closed` 为 `true` 时，牌型、提示、读屏名字都不能提前说出这张牌。
- 牌友：AI 的脸和插话由 `pals.ts / palTalk.ts` 和外壳负责，界面里不要重复画。

## 测试

`tests/unit/helpers.ts` 的 `playToEnd(engine, 人数, { seeds, difficulty, check })` 会让 AI 自对弈到结束，并逐步检查：动作合法、不改入参、确定性、JSON 往返、必有结果。每款游戏至少覆盖：每种人数各跑若干种子、三档难度、关键规则的定点用例、隐藏信息不泄露。
