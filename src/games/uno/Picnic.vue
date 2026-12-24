<script setup lang="ts">
/** 桌景：草地上铺开的野餐布，零食散在四角。中间留给牌，格子压得很淡，不和四种牌色抢。 */
import TableScene from '../shared/TableScene.vue'

const COLS = Array.from({ length: 11 }, (_, i) => 70 + i * 104), ROWS = Array.from({ length: 8 }, (_, i) => 24 + i * 104)
/** 草叶：横、纵、转角、大小 */
const GRASS = [[46, 120, -8, 1], [30, 360, 6, 1.2], [52, 640, -4, 1], [1158, 90, 8, 1.1], [1166, 420, -6, 1], [1150, 690, 5, 1.2]] as const
const CHIPS = [[-104, 34, 12, 1], [-70, 84, 74, 0.85], [-128, 92, -28, 0.9], [-24, 108, 40, 0.8]] as const
</script>

<template>
  <TableScene class="picnic" tint="var(--pn-grass)">
    <g v-for="([x, y, a, k], i) in GRASS" :key="i" :transform="`translate(${x} ${y}) rotate(${a}) scale(${k})`" fill="var(--pn-blade)" stroke="#211b16" stroke-opacity=".3" stroke-width="1.6" stroke-linejoin="round"><path d="M-22 22q-6-34-20-46 24 8 30 40 0-42 10-64 8 28 4 64 10-34 30-44-12 20-20 50Z" /></g>
    <g transform="rotate(-2 600 400)">
      <rect x="66" y="26" width="1080" height="760" rx="16" fill="#211b16" opacity=".1" /><rect x="60" y="16" width="1080" height="764" rx="16" fill="var(--pn-cloth)" stroke="#211b16" stroke-width="2.2" stroke-opacity=".4" />
      <g fill="var(--pn-check)"><rect v-for="x in COLS" :key="`c${x}`" :x="x" y="17" width="52" height="762" /><rect v-for="y in ROWS" :key="`r${y}`" x="61" :y="y" width="1078" height="52" /></g>
      <rect x="74" y="30" width="1052" height="736" rx="9" fill="none" stroke="var(--pn-seam)" stroke-width="2.4" stroke-dasharray="11 9" stroke-linecap="round" />
    </g>

    <!-- 橙汁：从上往下看，杯口、吸管和一片橙子 -->
    <g class="pn-juice" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="7" cy="9" r="66" fill="#211b16" opacity=".12" stroke="none" /><circle r="64" fill="var(--pn-glass)" /><circle r="51" fill="var(--pn-orange)" stroke-width="1.8" /><path d="M-34-22Q-20-42 4-43" fill="none" stroke="#fffdf7" stroke-width="5" opacity=".6" />
      <g transform="translate(38 30) rotate(18)"><circle r="33" fill="var(--pn-peel)" /><circle r="26" fill="var(--pn-pulp)" stroke="none" /><path v-for="n in 6" :key="n" d="M0-4 8-21Q0-27-8-21Z" fill="var(--pn-orange)" stroke="none" :transform="`rotate(${n * 60})`" /></g>
      <path d="M-12-8-78-80" stroke-width="13" /><path d="M-12-8-78-80" stroke="var(--pn-red)" stroke-width="8" /><path d="M-22-19-32-30M-44-43-54-54" stroke="#fffdf7" stroke-width="7" stroke-linecap="butt" opacity=".75" />
    </g>

    <!-- 一盘三明治 -->
    <g class="pn-bread" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="6" cy="9" rx="96" ry="90" fill="#211b16" opacity=".12" stroke="none" /><circle r="92" fill="var(--pn-plate)" /><circle r="70" fill="none" stroke="var(--pn-sky)" stroke-width="3" opacity=".6" />
      <g v-for="[x, y, a] in [[-18, -22, -16], [20, 26, 158]]" :key="a" :transform="`translate(${x} ${y}) rotate(${a})`"><path d="M-54 24 0-34 54 24Z" fill="var(--pn-toast)" /><path d="M-54 24H54l-4 8q-7 6-14 0-8 7-16 0-8 7-16 0-8 7-16 0-8 7-16 0-7 5-12 0-8 5-14 0Z" fill="var(--pn-leaf)" stroke-width="1.8" /><path d="M-48 38H48" stroke="var(--pn-red)" stroke-width="6" /><path d="M-54 44H54v9H-54z" fill="var(--pn-toast)" /><path d="M-22 6 0-18" stroke="#fffdf7" stroke-width="4" opacity=".6" /></g>
    </g>

    <!-- 开了口的薯片 -->
    <g class="pn-chips" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <g v-for="([x, y, a, k], i) in CHIPS" :key="i" :transform="`translate(${x} ${y}) rotate(${a}) scale(${k})`"><ellipse rx="25" ry="17" fill="var(--pn-chip)" /><path d="M-14-3q14-9 27 1" fill="none" stroke-width="1.5" opacity=".5" /></g>
      <g transform="rotate(34)"><path d="M-54-70q54-12 108 0l8 122q-60 14-124 0Z" fill="#211b16" opacity=".12" stroke="none" transform="translate(5 9)" /><path d="M-54-70q54-12 108 0l8 122q-60 14-124 0Z" fill="var(--pn-red)" /><path d="M-62 40q62 14 124 0l1 14q-8 8-16 2-8 9-16 3-8 8-16 2-8 8-16 2-8 7-16 1-8 5-16-1-8 4-15-2-8 4-15-4Z" fill="var(--pn-bag)" stroke-width="1.8" /><ellipse cy="-14" rx="35" ry="30" fill="var(--pn-bag)" stroke-width="1.8" /><ellipse cy="-14" rx="21" ry="14" fill="var(--pn-chip)" stroke-width="1.8" transform="rotate(-14 0 -14)" /><path d="M-44-52l3 84" stroke="#fffdf7" stroke-width="5" opacity=".45" /></g>
    </g>

    <!-- 草莓 -->
    <g class="pn-berry" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <g v-for="[x, y, a, k] in [[-40, -14, -24, 1], [30, 14, 16, 1.12], [-18, 58, 62, 0.86]]" :key="a" :transform="`translate(${x} ${y}) rotate(${a}) scale(${k})`"><path d="M0 40C-34 22-38-18-20-26q20-8 40 0C38-18 34 22 0 40Z" fill="var(--pn-red)" /><path d="M0-22-26-34l14-2-4-14 16 10 16-10-4 14 14 2Z" fill="var(--pn-leaf)" stroke-width="1.8" /><path d="M-14-6v3M2-8v3M16-4v3M-8 10v3M9 10v3M0 24v3" stroke="var(--pn-bag)" stroke-width="3" /></g>
    </g>
  </TableScene>
</template>

<style scoped>
.picnic { --pn-grass: #dde3c4; --pn-blade: #c3d2a2; --pn-cloth: #fbf4e6; --pn-check: #d94a2b17; --pn-seam: #d94a2b4d; --pn-glass: #eef0e8; --pn-orange: #f3b758; --pn-peel: #ec9b43; --pn-pulp: #fdeecb; --pn-red: #dd6a50; --pn-plate: #fdf9ee; --pn-sky: #8ab6da; --pn-toast: #efcf97; --pn-leaf: #86b98c; --pn-chip: #f3cf74; --pn-bag: #fbe6b4; }
/* 夜里整张画还要压到四成亮，这里给的是压之前的颜色 */
[data-theme='dark'] .picnic { --pn-grass: #3f4a30; --pn-blade: #56663e; --pn-cloth: #5a4d42; --pn-check: #d94a2b26; --pn-seam: #ef8f6b55; --pn-glass: #8f948c; --pn-orange: #b9803a; --pn-peel: #a9662c; --pn-pulp: #bda678; --pn-red: #b04a34; --pn-plate: #a59c8c; --pn-sky: #6a8cab; --pn-toast: #ab8450; --pn-leaf: #57805b; --pn-chip: #b3903f; --pn-bag: #b79a62; }
.picnic { mask-image: linear-gradient(#0000, #000 30px), linear-gradient(90deg, #000 calc(100% - 30px), #0000); mask-composite: intersect; }
.pn-juice, .pn-bread, .pn-chips, .pn-berry { opacity: .84; }
.pn-juice { transform: translate(236px, 214px); } .pn-bread { transform: translate(206px, 462px) rotate(-8deg); } .pn-chips { transform: translate(994px, 222px); } .pn-berry { transform: translate(986px, 492px); }
@container (max-width: 539.98px) { .pn-juice { transform: translate(402px, 104px) scale(.56); } .pn-bread { transform: translate(400px, 512px) scale(.5); } .pn-chips { transform: translate(808px, 88px) scale(.5); } .pn-berry { transform: translate(802px, 506px) scale(.56); } }
</style>
