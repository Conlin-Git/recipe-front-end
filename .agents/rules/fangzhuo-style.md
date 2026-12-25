---
trigger: always_on
description: 方桌（recipe-front-end）的界面与插画风格约束，任何样式、组件、插画改动前先读
---

# 方桌风格速查

完整规范见仓库根目录的 `DESIGN_SYSTEM.md`，冲突时以它为准。

- **颜色只用变量**：`--canvas / --surface / --edge-3d / --accent / --sakura / --pine / --brass / --sky / --danger` 及其 `-soft`、`-dark`。禁止新增蓝紫渐变（`#4f46e5`、`#6366f1`、`#06b6d4` 一类），禁止纯白纯黑大面积铺底。游戏配件和插画用 `--ink / --ivory / --wood / --gold / --paint-*`。
- **能点就有厚度**：1.5px 暖描边 + 2–3px 实体底座，按下时下沉并收平底座。先用 `.card.pressable`、`UiButton`、`.play-cta`、`.side-cta`、`.mini-btn`。
- **事事有回响**：至少两层反馈（形变 + 音效 / 拟声词 / 星芒 / 震动），用 `play()` 和 `comicPop.ts`；尊重减弱动效与音效开关。
- **空状态**用 `EmptyState`，由桌灵方糖出面；加载回答用「沙沙写字」，不用三个圆点。
- **四大空间一屏放完**：客厅、开桌、厨房、书房不出现整页滚动；宽屏重排结构而不是拉伸。
- **手机上每页尽量一屏放完**：次级页面用 `.fit-page`，长列表只在自己的区域里滚。
- **下拉用 `UiSelect`**，不写原生 `<select>`；公共组件的边用 `border-image: var(--nib-*)`，跟着四季换笔。
- **图标用 `HandIcon`**，不用系统 Emoji；对局头像用 `PlayerFace`。
- **自己会动的先问 `ambient()`**（`design-system/lively.ts`），安静档不放。
- **插画**：`#211b16` 墨线 1.8–2.4px、六色水彩、暖白斜高光、角落网点；封面、棋盘、卡面不用系统 Emoji。牌背统一 `CardBack.vue`。
- **不改名**：`afu_*` 存储键、`afu_chunk_reload`、LiveKit 前缀 `afu-`。
- **品牌**：站名「方桌」，AI 助手「方糖」，不再出现「阿福」。
