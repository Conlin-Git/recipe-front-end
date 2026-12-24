<script setup lang="ts">
/** 璀璨宝石的桌景：珠宝匠的绒布台。绗着菱格的绒布镶一圈金线，边上搁着放大镜、镊子、小天平和几颗没镶的石头。 */
import TableScene from '../shared/TableScene.vue'

/** 散在绒布上的碎石：横、纵、大小、转角、颜色 */
const STONES = [[262, 548, 1, -12, '#d8a08e'], [304, 582, 0.8, 24, '#a9bfd0'], [226, 590, 0.7, 40, '#a6c0a8'], [884, 660, 0.8, 16, '#ece0c4'], [408, 96, 0.7, -20, '#a9bfd0'], [792, 88, 0.7, 14, '#d8a08e']] as const
</script>

<template>
  <TableScene class="velvet">
    <defs><pattern id="sp-quilt" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M32 0 64 32 32 64 0 32Z" fill="#e6d7b8" /><path d="M32 0 64 32 32 64 0 32Z" fill="none" stroke="#cdb88f" stroke-width="1.500" /><circle cx="32" r="3" fill="#c8b083" /><circle cx="32" cy="64" r="3" fill="#c8b083" /></pattern></defs>
    <rect x="24" y="22" width="1152" height="756" rx="34" fill="#dfceaa" opacity=".6" /><rect x="24" y="22" width="1152" height="756" rx="34" fill="url(#sp-quilt)" opacity=".5" />
    <rect x="40" y="38" width="1120" height="724" rx="24" fill="none" stroke="#c9a45a" stroke-width="3" stroke-dasharray="14 9" opacity=".6" />
    <g stroke="#6b5640" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round" opacity=".5">
      <!-- 放大镜 -->
      <g transform="translate(236 158) rotate(-28)"><circle r="46" fill="#f4ead0" /><circle r="46" fill="none" stroke="#6b5640" stroke-width="13" /><circle r="46" fill="none" stroke="#d8b36a" stroke-width="6" /><path d="M-24-14q8-16 26-18" fill="none" stroke="#fffdf7" stroke-width="5" /><path d="M-8 53h16v16H-8Z" fill="#d8b36a" /><path d="M-10 69h20l4 74q-14 10-28 0Z" fill="#a8835a" /></g>
      <!-- 镊子 -->
      <g transform="translate(142 440) rotate(14)"><path d="M0 6 118-6q6 0 6 5L4 16ZM0 26 118 38q6 0 6-5L4 16Z" fill="#cbbfa8" /><path d="M0 4q-24 0-24 12t24 12Z" fill="#cbbfa8" /></g>
      <!-- 小天平 -->
      <g transform="translate(1030 640)"><path d="M0-128V-8M-70-112H70" stroke-width="7" /><path d="M0-128V-8M-70-112H70" stroke="#d8b36a" stroke-width="3" /><circle cy="-130" r="8" fill="#d8b36a" /><path d="M-70-112-94-54h48ZM70-112 46-44h48Z" fill="none" stroke-width="2.200" /><path d="M-98-54h56q-4 20-28 20t-28-20ZM42-44h56q-4 20-28 20T42-44Z" fill="#e2c78a" /><path d="M-36 0q2-16 36-16T36 0Z" fill="#d8b36a" /></g>
      <g v-for="([x, y, k, a, c], i) in STONES" :key="i" :transform="`translate(${x} ${y}) rotate(${a}) scale(${k})`"><path d="M-20-6-11-18h22L20-6 0 20Z" :fill="c" /><path d="M-20-6H20M-7-6 0 20 7-6" fill="none" stroke="#fffaf0" stroke-width="2.500" /></g>
    </g>
  </TableScene>
</template>

<style scoped>
/* 深色的桌布本来就暗，画跟着淡下去 */
[data-theme='dark'] .velvet { opacity: .42; }
/* 画到桌子边上就淡出去，不留硬边：复盘时下面接着播放条，宽屏右边挨着玩家栏、上边挨着顶栏 */
.velvet { mask: linear-gradient(to bottom, #000 95%, transparent); }
@container (min-width: 820px) { .velvet { mask: linear-gradient(to right, #000 90%, transparent) intersect, linear-gradient(to bottom, transparent, #000 7%, #000 95%, transparent); } }
</style>
