# recipe-front-end

方桌的前端：AI 对话、高考志愿工作台、30 多款联机游戏、聚会房间与生活小玩具。手机和电脑都能用，可添加到主屏幕。

后端仓库：[recipe-back-end](https://github.com/Conlin-Git/recipe-back-end)。

## 功能

| 区域 | 内容 |
|---|---|
| 客厅 `/` | 桌灵方糖（摸头、投喂、升级）、提问入口、手账本速览、抽签与饭铃；`⌘K` / `Ctrl K` 快速跳转 |
| 开桌 `/games` | 扇形选牌、盲抽、房间码加入、排行榜；长按底栏「开桌」掷骰子或抛硬币 |
| 厨房 `/kitchen` | 拉杆摇菜谱、冰箱清道夫、每日猜菜、美食打卡、亲友手账本、亲友手账刊 |
| 书房 `/study` | AI 助手（流式回答、停止与断线续看、会话搜索）和高考志愿工作台 |
| 高考志愿 | 冲稳保推荐、分数位次换算、志愿草稿表（拖拽、体检、导出 Excel 与长图）、院校库与对比 |
| 休闲 | 跳一跳、五子棋、俄罗斯方块、小霸王全能掌机（FC / GBA / SFC） |
| 轻松桌游 | 花砖物语、骰子街、璀璨宝石、UNO、行动代号、拉斯维加斯、骆驼大赛、谁是牛头王、印加宝藏、情书、达芬奇密码、炸弹猫、海盐与纸、多米诺王国、房产拍卖、拉密、斗地主、德州扑克（纯积分）、拼布艺术、失落的城市 |
| 策略大作 | 大富翁、勃艮第城堡、卡坦岛、中国象棋、七大奇迹：对决、卡卡颂、车票之旅、展翅翱翔 |
| 聚会 | 你画我猜、谁是卧底、阿瓦隆、海龟汤、同步放映室、聚餐决断器、打字竞速 |
| 房间互动 | 实时语音（需部署 LiveKit）、互动道具与动态表情、五套方言快捷语音（AI 合成）、亲友战绩榜与海报、单款游戏全站排行榜 |
| 亲友手账本 `/life/wall` | 100 页随便贴：文字、像素画和 5 秒语音便条，配纸材、胶带与手绘贴纸；电脑摊开两页可跨页拖动，手机左右滑着翻；管理员可批量治理 |
| 桌面小物 | 白噪音黑胶唱机（换页不停）、沙漏、像素画板、节拍器、打字竞速 |
| 四季 | 跟月份换物候、粒子和桌灵装束，节日有彩蛋；可在设置里固定或关掉 |

## 开发

```bash
nvm use
npm ci
npm run dev        # http://localhost:5173，接口代理到 127.0.0.1:8000
npm test           # 单元测试 + 登录流程测试
npm run build      # 类型检查 + 构建（峰值约 1.6GB 内存）
```

单测里 `online.test.ts` 会让每款桌游在假房间里打完整局：两个真人加 AI，中途房主掉线换人再重连，三端画面必须一致。新增游戏登记后会自动纳入。

后端不在本机时用 `VITE_BACKEND=http://主机:端口 npm run dev`。

## 技术栈

Vue 3 · TypeScript · Vite · Vue Router · Pinia · Tailwind CSS 4 · motion-v · Lucide 图标。

- 音效由 Web Audio 实时合成，不加载音频文件；方言话术是预先合成好的音频，用到才下载。
- 房内语音用 LiveKit 客户端，降噪用 RNNoise；动态表情用 dotLottie；掌机用 RetroArch 的 WebAssembly 核心。这些都是进房间或点开后才加载。

## 目录

```
src/
├── style.css               设计令牌（明暗两套）与公共小件
├── design-system/          音效、动效、主题、四季与节日、漫画拟声词
├── router/                 路由、登录守卫、发版后旧代码块自愈
├── components/
│   ├── shell/  ui/         应用外壳与基础控件
│   ├── mascot/  season/    桌灵方糖、季节粒子与输入框装饰
│   ├── table/  home/       沙漏、抽签、骰子硬币、黑胶唱机；客厅部件
│   ├── games/              选牌、牌桌外壳、等待室、结算账单、战绩榜；covers/ 是每款的封面
│   ├── gaokao/  chat/  life/  toys/
├── games/                  每款游戏一个目录，自动注册；约定见 games/README.md
│   ├── core/               会话、连接、AI Worker、房内语音、WebRTC 推流、六边形引擎
│   ├── shared/             同步暗选、拼块、扑克手牌、竞价条
│   └── social/             互动道具、动态表情、方言话术、头像锚点
├── views/                  页面
└── stores/  composables/  api/  utils/
public/
├── nes/                    模拟器核心与可再分发的自制卡带（许可见 NOTICE.txt）
└── game-assets/            可替换的桌游插画、方言语音包
scripts/voice_studio/       方言语音包的离线制作工具，不参与构建
```

## 约定

- **联机**：房主浏览器运行确定性引擎，服务端定序并按座位分发脱敏视图。引擎是纯函数，随机数和时间只来自服务端。新增游戏先读 [src/games/README.md](src/games/README.md)。
- **样式**：先读 [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)。颜色、圆角、投影只用 `style.css` 里的变量。冲、稳、保固定为黄铜、松绿、晴空蓝。
- **存储键**：品牌改过名，但 `afu_*` 这些本地存储键和语音房间前缀 `afu-` 不能改，改了老用户的设置会丢。
- **移动端**：顶栏与底栏固定定位并让出安全区，触控热区不小于 40px，高度用 `dvh`。
- **按需加载**：游戏、图表、模拟器和播放器都是动态导入，首屏脚本控制在 150KB（gzip）以内。
- **内容安全**：聊天、弹幕、便条一律纯文本渲染；模型返回的 HTML 经 DOMPurify 清洗。
- **素材**：桌游插画可替换，图片按约定路径放进 `public/game-assets/` 后重新构建即可，没放的位置显示矢量图。路径与尺寸见 [src/games/README.md](src/games/README.md#素材)。
- **方言话术**：台词在 `scripts/voice_studio/phrases.yaml`，试听挑选和重新打包见该目录的 README。界面上要保留「AI 合成语音」的说明，这是合成服务条款的要求。
- **版权**：仓库和服务器不存放商业游戏或影音文件；用户导入的卡带只留在自己的浏览器里。第三方素材与核心的许可写在各目录的 `NOTICE.txt`；SFC 核心（snes9x）仅限非商业使用，动态表情（Noto）需要署名。

## 部署

站点必须走 HTTPS，否则登录加密、语音、剪贴板和手柄都不可用。两种方式任选，前后端一起发：

- **在服务器上构建**：可用内存 2GB 以上时，拉代码后 `npm ci && npm run build`，再把 `dist/` 同步到站点目录，同样按下面分两步。
- **在本机构建后同步**，分两步：先传新的脚本和样式、旧的不删，再换首页。不然发版时还开着的页面点「登录」「快速跳转」会取不到旧文件，原因和清理旧文件的办法见部署文档。

  ```bash
  npm run build
  rsync -az dist/assets/ server:/var/www/recipe/assets/
  rsync -az --delete --exclude=/assets/ dist/ server:/var/www/recipe/
  ```

构建时带上 `VITE_SITE_URL=https://你的域名`，链接发到 QQ、飞书、iMessage 时才有预览图；不带也能构建，只是少这几条标签。产物里的 `.gz` 和 `.br` 是预压缩文件：Nginx 开了 `gzip_static` 就直接发 `.gz`，另外装了 brotli 模块会优先发 `.br`，没开会忽略。

换了 `public/game-assets/` 里的图片也要重新构建。服务器配置见后端仓库的 [docs/DEPLOYMENT.md](https://github.com/Conlin-Git/recipe-back-end/blob/main/docs/DEPLOYMENT.md)。
