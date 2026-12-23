# recipe-front-end

阿福空间的前端：AI 对话、高考志愿工作台、11 款联机游戏、聚会房间与生活小玩具。手机和电脑都能用，可添加到主屏幕。

后端仓库：[recipe-back-end](https://github.com/Conlin-Git/recipe-back-end)。

## 功能

| 区域 | 内容 |
|---|---|
| 首页 | 提问入口与各模块的实时摘要；`⌘K` / `Ctrl K` 快速跳转 |
| AI 助手 | 流式回答、停止与断线续看、会话搜索，侧栏可收起 |
| 高考志愿 | 冲稳保推荐、分数位次换算、志愿草稿表（拖拽、体检、导出 Excel 与长图）、院校库与对比 |
| 游戏厅 | 跳一跳、五子棋、小霸王 FC、花砖物语、骰子街、璀璨宝石、UNO、行动代号、大富翁、勃艮第城堡、卡坦岛 |
| 聚会 | 你画我猜、谁是卧底、海龟汤、同步放映室、聚餐决断器、打字竞速 |
| 生活 | 冰箱清道夫、今天吃什么、每日猜菜、冰箱贴、白噪音与番茄钟、节拍器、打字、像素画板 |

## 开发

```bash
nvm use
npm ci
npm run dev        # http://localhost:5173，接口代理到 127.0.0.1:8000
npm test           # 单元测试 + 登录流程测试
npm run build      # 类型检查 + 构建
```

后端不在本机时用 `VITE_BACKEND=http://主机:端口 npm run dev`。

## 技术栈

Vue 3 · TypeScript · Vite · Vue Router · Pinia · Tailwind CSS 4 · motion-v · Lucide 图标。音效由 Web Audio 实时合成，不加载音频文件。

## 目录

```
src/
├── style.css               设计令牌（明暗两套）与公共小件
├── design-system/          音效、动效、主题
├── router/                 路由、登录守卫、发版后旧代码块自愈
├── components/
│   ├── shell/  ui/         应用外壳与基础控件
│   ├── games/              牌桌外壳、等待室、聊天、弹幕、缩放画布
│   ├── gaokao/  chat/  life/  toys/
├── games/                  每款游戏一个目录，自动注册；约定见 games/README.md
│   └── core/               会话、连接、AI Worker、WebRTC 推流、六边形引擎
├── views/                  页面
├── stores/  composables/  api/  utils/
└── public/nes/             模拟器核心与可再分发的自制卡带（许可见 NOTICE.txt）
```

## 约定

- **联机**：房主浏览器运行确定性引擎，服务端定序并按座位分发脱敏视图。引擎是纯函数，随机数和时间只来自服务端。新增游戏先读 [src/games/README.md](src/games/README.md)。
- **样式**：颜色、圆角、投影只用 `style.css` 里的变量。冲、稳、保固定为琥珀、翡翠绿、天蓝。
- **移动端**：顶栏与底栏固定定位并让出安全区，触控热区不小于 40px，高度用 `dvh`。
- **按需加载**：游戏、图表、模拟器和播放器都是动态导入，首屏脚本控制在 150KB（gzip）以内。
- **内容安全**：聊天、弹幕、便利贴一律纯文本渲染；模型返回的 HTML 经 DOMPurify 清洗。
- **素材**：桌游插画可替换，图片按约定路径放进 `public/game-assets/` 后重新构建即可，没放的位置显示矢量图。路径与尺寸见 [src/games/README.md](src/games/README.md#素材)。
- **版权**：仓库和服务器不存放商业游戏或影音文件；用户导入的卡带只留在自己的浏览器里。

## 部署

本机构建后同步到服务器，步骤见后端仓库的 `docs/DEPLOYMENT.md`。站点必须走 HTTPS。

```bash
npm run build && rsync -az --delete dist/ server:/var/www/recipe/
```
