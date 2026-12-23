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
- 外壳（`GameTable.vue`）已经提供：玩家条与分数（实现 `engine.score`）、聊天、规则、托管、结算、复盘、离开。界面里不要重复做。
- 组件占满父容器（`height: 100%`），自己处理溢出。用容器查询（`container-type: size` + `cqw / cqh`）适配，手机竖屏 375×640 可用区域、手机横屏、桌面 1000×760 都要完整可用。
- 信息密度高的棋盘用 `components/games/PanZoom.vue` 包住（手机双指缩放、单指平移），操作按钮和手牌放在画布外的固定区域，点击目标 ≥ 40px。
- 颜色用 `style.css` 里的变量（`--surface / --surface-2 / --border / --text-h / --text / --accent …`），明暗主题都要清楚。游戏道具（牌、砖、宝石、棋子）用写死的拟物色。
- 图形用 SVG / CSS 画，不引入图片和新依赖，不用 emoji 当道具图形。图标用 `lucide-vue-next`。
- 可操作的东西要有可见提示（高亮、描边、可点光标）；不可操作时说明原因。始终有一行提示告诉玩家现在该做什么。
- scoped 样式里不要用 `ghost / primary / secondary / danger / sm / md / lg / block / done` 作类名，会和 `UiButton` 冲突。

## 事事有回响

- 音效：`play(name)`（`design-system/sound.ts`）——`wood ceramic gem coin card dice step stamp pop slide tick combo success error alarm`，在 `session.onEvents` 里触发。
- 飞行动效：`flyTo(source, target)`（`design-system/motion.ts`）让筹码、卡牌、金币从 A 飞到 B。
- 状态变化用弹簧曲线 `var(--ease-spring)`；`prefers-reduced-motion` 已在全局处理。

## 测试

`tests/unit/helpers.ts` 的 `playToEnd(engine, 人数, { seeds, difficulty, check })` 会让 AI 自对弈到结束，并逐步检查：动作合法、不改入参、确定性、JSON 往返、必有结果。每款游戏至少覆盖：每种人数各跑若干种子、三档难度、关键规则的定点用例、隐藏信息不泄露。
