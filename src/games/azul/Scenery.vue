<script setup lang="ts">
/** 花砖物语的桌景：葡式窗台。阳光从右上角的窗格斜照进来，窗沿贴一条蓝白花砖，角上摆着天竺葵和一只巴塞罗斯公鸡。 */
import TableScene from '../shared/TableScene.vue'

/** 花砖一片一片排开，两种花样交替 */
const TILES = Array.from({ length: 24 }, (_, i) => i * 50)
/** 天竺葵的花球：横、纵、大小 */
const BLOOMS = [[-34, -96, 1], [2, -122, 1.15], [38, -92, 0.95], [-8, -84, 0.8]] as const
</script>

<template>
  <TableScene class="sill">
    <!-- 窗格投下来的四块光 -->
    <g class="sun" fill="#fff8e0"><path d="M610 60h190L640 330H450ZM822 60h190L852 330H662ZM436 354h190L466 624H276ZM648 354h190L678 624H488Z" /><path d="M1034 60h166v90L1064 330H874ZM860 354h190L890 624H700Z" opacity=".6" /></g>
    <!-- 窗沿的花砖 -->
    <g opacity=".5"><rect width="1200" height="50" fill="#fbf6ea" /><g v-for="(x, i) in TILES" :key="x" :transform="`translate(${x} 0)`" fill="none" stroke="#6f97b8" stroke-width="2.500"><rect x="1" y="1" width="48" height="48" stroke="#c9b896" stroke-width="1.500" /><template v-if="i % 2"><path d="M25 5 45 25 25 45 5 25Z" /><circle cx="25" cy="25" r="6" fill="#f0d38c" /></template><path v-else d="M25 25q-14-8 0-19 14 11 0 19-8 14-19 0 11-14 19 0 14 8 0 19-14-11 0-19 8-14 19 0-11 14-19 0" /></g><path d="M0 53h1200" stroke="#b8a37d" stroke-width="5" /></g>
    <g stroke="#6b5640" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity=".5">
      <!-- 天竺葵 -->
      <g transform="translate(1010 742)"><path d="M-30-60q-16-26-2-50M0-60v-62M28-60q14-20 8-40" fill="none" /><g fill="#9dbb8e"><path d="M-22-62q-30 6-34-16 22-12 34 16ZM18-64q30 2 32-20-24-8-32 20ZM-4-66q-22-12-14-30 22 4 14 30Z" /></g><g v-for="[x, y, k] in BLOOMS" :key="x" :transform="`translate(${x} ${y}) scale(${k})`" fill="#e39a86"><circle cx="-8" cy="2" r="9" /><circle cx="8" cy="2" r="9" /><circle cy="-8" r="9" /><circle r="4" fill="#f6dfa0" stroke="none" /></g><path d="M-46-60h92l-13 62h-66Z" fill="#d79b7c" /><path d="M-52-74h104v17H-52Z" fill="#e2ad90" /><path d="M-30-32h60M-26-18h52" fill="none" stroke="#fbf0dc" stroke-width="4" /></g>
      <!-- 公鸡 -->
      <g transform="translate(872 744)"><path d="M-46-84q-22 26-8 50 14 22 48 22t44-30q6-22-6-40-8 22-28 22-34 0-50-24Z" fill="#75675a" /><path d="M10-62q-2-38 20-42 22 0 20 26l-4 30Z" fill="#75675a" /><path d="M20-102q0-14 9-12 4-10 11 0 10-2 8 14Z" fill="#dc8a76" /><path d="m50-88 14 5-14 6Z" fill="#e8c47c" /><circle cx="37" cy="-86" r="3" fill="#fbf0dc" stroke="none" /><path d="M-52-86q-22-6-26 18 12-8 24 0-6-10 2-18Z" fill="#dc8a76" /><path d="M-10-44q0-10 8-8 8-2 8 8-2 8-8 12-6-4-8-12Z" fill="#dc8a76" stroke-width="2" /><path d="M-8-12V0M10-12V0M-18 0h38" fill="none" /></g>
      <!-- 台面上散着的两块砖和一颗柠檬 -->
      <g transform="translate(410 690) rotate(-14)"><rect x="-24" y="-24" width="48" height="48" rx="6" fill="#e9dcc0" /><path d="M-24 0a24 24 0 0 0 24-24M24 0A24 24 0 0 0 0 24" fill="none" stroke="#8fb0c8" /></g>
      <g transform="translate(196 716)"><path d="M-30 0q2-22 26-22 18 0 24 12l12 6-10 8q-6 16-26 16-26 0-26-20Z" fill="#f0d88e" /><path d="M-14-10q8-6 18-4" fill="none" stroke="#fffaf0" /><path d="M-6-22q-4-20 20-24 4 18-20 24Z" fill="#9dbb8e" /></g>
    </g>
  </TableScene>
</template>

<style scoped>
.sun { opacity: .62; }
/* 深色下是月光，只留一点痕迹；桌布本来就暗，画跟着淡下去 */
[data-theme='dark'] .sun { opacity: .3; }
[data-theme='dark'] .sill { opacity: .6; }
/* 宽屏右边挨着玩家栏，那里没有画：边上淡出去，不留一道硬边 */
@container (min-width: 820px) { .sill { mask: linear-gradient(to right, #000 90%, transparent); } }
</style>
