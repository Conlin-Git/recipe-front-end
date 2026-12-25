# 方桌设计宪法

「方桌」是一张暖灯下的木桌：温润器物 × 日系手账 × 二次元 TCG 桌游咖啡馆。桌灵叫「方糖」。
任何新页面、新功能、新游戏都按这份规范来。AI 助手的速查版在 `.agents/rules/fangzhuo-style.md`。

## 一、四条铁律

1. **色彩**：禁止蓝紫渐变（`#4f46e5` / `#6366f1` / `#06b6d4` 及近似色），禁止纯白 `#ffffff`、纯黑 `#000000` 大面积铺底。颜色一律引用 `src/style.css` 的语义变量。
2. **器物厚度**：能点的卡片和按钮都有 `1.5px` 暖描边 + `2–3px` 实体底座（`--edge-3d` 或同色系的 `--*-dark`），`:active` 时下沉同样的距离、底座收平。
3. **事事有回响**：点击、切换、成功、解锁至少两层反馈：物理形变 + 音效 / 拟声词气泡 / 星芒 / 震动。必须尊重 `prefers-reduced-motion` 和音效开关。
4. **空状态**：统一用 `EmptyState.vue`，由方糖配对应表情出面（疑惑、打盹、加油、找东西、补毛线），不用灰图标。

## 二、色板

| 变量 | 浅色（暖宣纸） | 深色（暖灯书房） | 用在哪 |
|---|---|---|---|
| `--canvas` | `#f5efe4` | `#171412` | 页面底，叠 3.2% 纸纹和 14px 网点 |
| `--surface` / `-2` / `-3` | `#fffdf7` / `#f3ecde` / `#e7decb` | `#231f1b` / `#2c2722` / `#38312a` | 纸卡、内嵌底、凹槽 |
| `--edge-3d` | `#d6cab4` | `#0d0b09` | 实体底座 |
| `--accent` / `--accent-dark` | `#d94a2b` / `#a63218` | `#ef6a46` / `#b84222` | 朱砂：主操作、方印、激活刻度 |
| `--sakura` | `#e66487` | `#f582a2` | 樱粉：桌灵、点赞、头像 |
| `--pine` | `#2d7353` | `#52b386` | 抹茶：厨房、在线、成功、「稳」 |
| `--brass` | `#c4821a` | `#e6ae47` | 黄铜：稀有度、冠军、警示、「冲」 |
| `--sky` | `#2d6699` | `#6ea5d8` | 晴空：书房、高考、「保」 |
| `--danger` | `#b92f2a` | `#f0776c` | 删除、断线 |

每个主题色都有 `-soft`（低透明底）和 `-dark`（底座）两档。`--emerald`、`--cyan` 等是旧名字，指向上面的颜色，新代码不要再用。

**器物材质色**不随主题变，给插画、棋盘、卡牌、配件用：`--ink #211b16`（松烟墨描边）、`--ivory #fffdf7`、`--ivory-2 #f3ecde`、`--ivory-edge #d6cab4`、`--wood #e2b574`、`--wood-mid #c98f4c`、`--wood-dark #8c6239`、`--clay #c97f5a`、`--felt #2d7353`、`--gold #f6d365`，以及颜料 `--paint-red / -green / -gold / -blue / -pink / -teal / -plum / -brown`。

**写字和状态的用色**

- 小字不要直接用 `--brass`、`--sakura`，浅纸上对比度只有 3.1。用 `--amber`（警示）和 `--rose`，它们在浅色下会自动加深一档。
- 朱砂底上写白字用 `--accent-solid`，晴空底用 `--sky-solid`，深色下会压暗到够看清。
- 朱砂同时像「选中」和「出错」。游戏里能放的位置用黄铜或松绿，不合法才用 `--danger`。
- 全局类名别取太短：`style.css` 里新增的类会作用到每个游戏，先搜一遍有没有同名的。`.hub-page`、`.wax-1`、`.fz-spark` 就是撞过名后改的。

## 三、排版与尺寸

- 4px 网格。页面标题 15–19px / 1.25 / 800；卡片标题 15–15.5px / 1.25 / 800；正文 11.5–13.5px / 1.4–1.6；角标与数字 10–11.5px，数字加 `.num`。
- 模块间距手机 11px、宽屏 14px；卡片内边距手机 `12px 13px`、宽屏 `16–18px`。宁可宽松，不要挤。
- 手机输入框字号不小于 16px，否则 iPhone 会放大页面；悬停效果写在 `@media (hover: hover)` 里。
- 可点区域不小于 40px，图形小就用 `::after` 扩出去。

## 四、断点与四大空间

| | `≤767px` | `768–1023px` | `≥1024px` |
|---|---|---|---|
| 顶栏 | 52px | 56px，胶囊导航 | 56px，胶囊导航 + ⌘K |
| 底栏 | 62px 四格 | 无 | 无 |
| 内容 | 边距 15px（≤375 为 12px） | 20px | 居中 1020px |

客厅 `/`、开桌 `/games`、厨房 `/kitchen`、书房 `/study` 用 `.hub-page` 容器，**一屏放完、整页不滚动**；宽屏要重排结构，不能只拉伸手机布局。次级页面用 `.page`。

**手机上每一页都尽量一屏放完**：次级页面加 `.fit-page` 定高，指定一块去吃剩下的高度；内容多就分标签、收进抽屉，长列表只在自己的区域里滚。改完在 390×780 和 375×667 上量 `#main` 的 `scrollHeight` 是否等于 `clientHeight`。屏幕矮于 600px 或横屏时退回普通滚动。子页面归哪个空间高亮，在 `src/components/shell/spaces.ts` 里定。

## 五、现成的件，先用再造

| 要做什么 | 用这个 |
|---|---|
| 纸卡 / 可按下的纸卡 | `.card` / `.card.pressable` |
| 主按钮、次按钮、小按钮 | `UiButton`，或 `.play-cta` / `.side-cta` / `.mini-btn` |
| 分段切换、开关、弹窗、提示 | `SegmentedControl` / `UiSwitch` / `BaseDialog` / `toast` |
| 下拉 | `UiSelect`，不要再写原生 `<select>`；只有两个选项的直接用 `SegmentedControl` 平铺 |
| 桌灵 | `MascotFigure`（`mood` 表情、`wear` 游戏配件） |
| 拟声词、星芒、撒花 | `design-system/comicPop.ts` 的 `echoAt` / `burstSparks` / `confettiRain` |
| 音效 | `design-system/sound.ts` 的 `play`；自带音效的按钮加 `data-silent` |
| 排行榜奖章、破纪录印章 | `.medal-wax.m-1/2/3`、`.cinnabar-stamp` |
| 游戏封面 | `GameArt`，图在 `components/games/covers/*.svg` |
| 界面里当图标用的小图 | `HandIcon`，墨线水彩手绘；不要再用系统 Emoji |
| 对局里的那一条栏 | `TableEdge`，见下方「对局的三种摆法」 |
| 对局里的头像 | `PlayerFace`，AI 牌友有自己的脸和表情，名单在 `games/pals.ts` |
| 对局桌面的背景画 | `games/shared/TableScene.vue`，静态、低对比、不接收点击 |
| 赢下那一刻、等别人走棋时的小动静 | `games/shared/moments.ts` 的 `useWin` / `useAlive` |
| 牌背 | `games/shared/CardBack.vue`，所有需要牌背的游戏共用 |

### 对局的三种摆法

对局中不画站点顶栏和底栏，高度全给棋盘。判断在 `components/games/tableForm.ts`：

| | 什么时候 | 长什么样 |
|---|---|---|
| `bar` | 手机竖屏、平板 | 上方一条 44px 的桌沿：离开、头像和分数、右边三个按钮 |
| `rail` | 手机横屏 | 左侧 52px 的竖条，上方不占高度 |
| `side` | 宽 1080px 以上 | 并进右侧 300px 的玩家与聊天栏，可以收成 60px 的窄条 |

- 右边永远只有三个按钮：单机是悔棋、提示、更多，联机是语音、聊天、更多。再要加东西放进「更多」（`TableMore`），不要往桌沿上挤。
- 收薄成一条细边只有用户自己点才会发生，不自动收。
- 离开对局一律先走 `LeaveSheet`。暂时离开时房间、语音、对局由 `games/core/keeper.ts` 保管，屏幕边上由 `ReturnToken` 带回去；新加的悬浮件要和它、唱机、桌角摆件错开。
- 自带界面的游戏（掌机、放映室、跳一跳）自己画顶栏，要放一个打开 `TableMore` 的按钮，并用 `defineExpose({ busy })` 告诉外壳现在走会不会丢东西。

## 六、四季物候

- `design-system/season.ts` 决定当季，写到 `<html data-season>`；偏好存在 `fz_season`。
- 三层克制：焦点层（首页和对话输入框）用 `SeasonInputCap` 放满小景；内容层只有卡片内角的纹理；导航和桌灵点睛。不要给普通卡片加积雪、花瓣一类的装饰。
- 粒子只有一块画布、最多 24 颗、永远 `pointer-events: none`；进对局、切后台、减弱动效时停掉循环。
- 自己会动的东西都听「热闹程度」的（`design-system/lively.ts`）：放之前问一句 `ambient()`，安静档和减弱动效时都不放。点了才有的反馈、对局里表示状态的动画不归它管。
- 首页同屏循环的动画不超过四处；新特效一律页面闲下来再下载，首屏脚本加样式不超过 95KB（gzip）。
- 节日彩蛋在 `design-system/festival.ts`：中秋、冬至、除夕到初七。深夜 23:00–04:00 桌灵戴睡帽。

### 笔触：换季就换一支笔

公共组件的边都由当季的笔来画：春水彩、夏玻璃笔、秋蜡笔、冬毛线平针，过年洒金，四季关掉和对局里是素墨线（过年那几天对局里也用洒金）。

- 笔在 `design-system/pen.ts`，每季用哪支、什么颜色、什么箭头和胶带在 `design-system/skins.ts`。组件里不写季节判断，加一套新的只改这两处和 `season.ts` 里的 `skin`。
- 组件只引用 `style.css` 里的 `--nib-*`，写在 `border` 后面：`border-image: var(--nib-ctl)`。`--nib-ctl` 给输入框和按钮，`-sm` 给小键，`-pill` 给胶囊，`-sheet` 给弹窗，带 `-on` 的画在深底上。原来的 `border` 要留着，笔触没下载到时显示它。
- 改了公共组件的圆角，要一起改 `border-image-width`，不然线和底色对不上。
- 笔触会盖住 `border-color`。靠边框颜色表示状态的，加一句 `border-image-source: none`；危险按钮另有一支红笔 `--pen-ctl-bad`。
- 不要边时写 `border-image-source: none`。写成 `border-image: none` 的话，正式构建会把它压成空值，等于没写。
- 重笔只给能点的大件，弹窗和小图标键用淡一档的，卡片不用。主按钮的朱砂、成功的松绿、出错的红、冲稳保三色和棋盘卡牌都不跟着变。

### 过年

- 档期在 `festival.ts` 的 `SPRING_DAYS`，每年由站长定，到了下一年加一行；同时换掉写着羊年的三处：`MascotFigure` 的羊角、`SpringCouplets` 的春联、`DeskMascot` 里的拜年话。
- 档期里全站强制穿，谁都换不了季，关掉四季的也一样；各人原来选的留着，过完年自动换回去。安静档和减弱动效照样管用。
- 平时只有管理员能在设置里选「过年」试穿，看到的和档期里一模一样，只影响自己这个标签页。
- 季节固定是冬天：雪照下，三分之二是雪，灯笼和春联顶上有积雪。
- 摆设都在 `design-system/feast.ts` 和 `components/season/Spring*.vue`，不在档期里一份也不下载；都不占版面、不挡点击。

## 七、插画与游戏内素材

1. 描边统一 `#211b16`、1.8–2.4px、圆头；不用死黑线，也不要无描边的塑料 3D。
2. 填色只用六色板衍生的中低饱和水彩：暖宣纸、朱砂、抹茶、黄铜、晴空、樱粉。深色模式整体压暗约 15%，保留暖度。
3. 封面是「桌游实体的微缩场景」，16:10，右下角 12% 网点，高光是一道柔和的暖白斜线。
4. 不拿系统 Emoji 当封面、棋盘、卡面、配件和界面图标，各种手机上长得不一样。便条、聊天、表情互动里大家自己打的不管。
5. 卡牌：象牙卡纸 `--ivory`、`1.5px` 墨线、`2.5px` 卡厚；牌背统一朱砂方印。
6. 骰子、筹码、棋子、米宝做成木作 / 陶瓷 / 黄铜质感，选中时抬起并带暖光晕。
7. 桌面用 `--table-felt`；棋盘按游戏的性格选木、羊皮、陶土、绒布，不用冷灰和冷蓝打底。

### 生图母版

放进 `public/game-assets/` 就会自动替换矢量版，路径不变。

- 封面 `covers/{id}.webp`，640×400：
  `Japanese cozy anime gouache & watercolor illustration, warm cream paper texture (#F5EFE4), clean warm dark ink lineart (#211B16), vermilion (#D94A2B), matcha green (#2D7353), brass gold (#C4821A), soft sakura pink (#E66487) accents, tactile miniature tabletop board game objects, subtle manga halftone shading, handcrafted warmth, no text, no watermark, 16:10 composition -- [具体场景]`
- 游戏内贴图：
  `Hand-drawn cozy anime tabletop game token/tile illustration, clean warm dark ink outline (#211B16), watercolor gouache fill using warm cream/vermilion/matcha/brass/sky palette, flat top-down or isometric game piece, crisp edges on pure solid background for clean cutout, no text, no drop shadow`

## 八、不能动的东西

- `localStorage` 里的 `afu_*` 键、`sessionStorage` 的 `afu_chunk_reload`、LiveKit 房间前缀 `afu-` 保持原名，老用户才能无感迁移。
- 语音开关、iOS 静音出声（`audioSession.ts`）、防双击放大（`touchGuard.ts`）、房间自动关闭、排行榜口径，改样式时一律不碰。
- 首页底部的备案号必须保留。
