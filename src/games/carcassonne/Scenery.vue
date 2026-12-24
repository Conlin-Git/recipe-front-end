<script setup lang="ts">
/**
 * 卡卡颂的桌景：一张摊开的羊皮地图。山、树、河只画在四周，中间留白给地形块；棋盘自己的底色是半透明的，直接看得到这张图。
 */
import TableScene from '../shared/TableScene.vue'

/** 一座山：横、纵、大小 */
const PEAKS = [[150, 170, 1], [196, 190, 0.8], [246, 160, 1.2], [430, 178, 0.7], [470, 192, 0.55], [742, 640, 0.7], [784, 652, 0.9], [120, 560, 0.7], [1010, 250, 1], [1056, 274, 0.8]] as const
/** 一丛树 */
const TREES = [[404, 560, 1], [428, 574, 0.8], [446, 552, 0.9], [160, 400, 0.9], [184, 414, 0.75], [700, 160, 0.9], [724, 172, 0.7], [748, 156, 1], [940, 470, 1], [966, 484, 0.8], [610, 690, 0.8], [634, 700, 0.65]] as const
</script>

<template>
  <TableScene class="parchment">
    <path d="M36 44q70-14 150-4t190-6 230 8 240-10 180 6 130-2q14 60 4 130t6 170-8 180 6 150-6 98q-90 12-190 2t-220 8-240-8-210 8-168-6-98 2q-12-70-2-150t-8-190 8-190-4-190Z" fill="#eedfba" /><path d="M36 44q70-14 150-4t190-6 230 8 240-10 180 6 130-2q14 60 4 130t6 170-8 180 6 150-6 98q-90 12-190 2t-220 8-240-8-210 8-168-6-98 2q-12-70-2-150t-8-190 8-190-4-190Z" fill="none" stroke="#c9ad74" stroke-width="6" opacity=".7" />
    <g fill="none" stroke="#a98d5a" stroke-linejoin="round" stroke-linecap="round" opacity=".55">
      <rect x="66" y="72" width="1068" height="656" rx="6" stroke-width="2" /><rect x="76" y="82" width="1048" height="636" rx="4" stroke-width="5" stroke-dasharray="26 26" />
      <!-- 等高线和一条河 -->
      <path d="M352 340q40-60 120-44t150-22 130 40 40 110-90 100-160 26-150-40-40-170Z" stroke-width="1.800" opacity=".6" /><path d="M392 360q30-40 100-30t120-14 100 34 24 80-70 70-124 18-116-30-34-128Z" stroke-width="1.800" opacity=".45" />
      <path d="M76 300q70 26 110 6t96 40 60 120-20 110 40 144" stroke="#86a9b8" stroke-width="9" opacity=".7" /><path d="M1124 380q-60 10-90 50t-80 40-70 90 10 158" stroke-width="2.500" stroke-dasharray="4 12" />
      <g v-for="([x, y, k], i) in PEAKS" :key="`p${i}`" :transform="`translate(${x} ${y}) scale(${k})`" stroke-width="3"><path d="M-34 22-6-26q6-6 11 1L34 22" fill="#e2cf9f" /><path d="M2-26q-4 14 6 20t0 24M14-6q8 6 8 18" stroke-width="2" /></g>
      <g v-for="([x, y, k], i) in TREES" :key="`t${i}`" :transform="`translate(${x} ${y}) scale(${k})`" stroke-width="3"><path d="M0 16V2" /><path d="M-14 2q-4-16 8-18 6-14 16-2 12 6 4 20Z" fill="#c9cf9d" /></g>
      <!-- 罗盘 -->
      <g transform="translate(452 640)" stroke-width="2.500"><circle r="38" /><circle r="31" stroke-width="1.500" /><path d="M0-52 9-9 52 0 9 9 0 52-9 9-52 0-9-9Z" fill="#eedfba" /><path d="M0-52 9-9 0 0ZM52 0 9 9 0 0ZM0 52-9 9 0 0ZM-52 0-9-9 0 0Z" fill="#b99a62" /></g>
    </g>
  </TableScene>
</template>

<style scoped>
/* 深色的桌布本来就暗，画跟着淡下去 */
[data-theme='dark'] .parchment { opacity: .45; }
/* 画到桌子边上就淡出去，不留硬边：复盘时下面接着播放条，宽屏右边挨着玩家栏、上边挨着顶栏 */
.parchment { mask: linear-gradient(to bottom, #000 95%, transparent); }
@container (min-width: 760px) { .parchment { mask: linear-gradient(to right, #000 88%, transparent) intersect, linear-gradient(to bottom, transparent, #000 6%, #000 95%, transparent); } }
</style>
