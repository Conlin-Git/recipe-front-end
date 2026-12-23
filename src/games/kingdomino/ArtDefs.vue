<script setup lang="ts">
/** 六种地形、皇冠的图形定义，整页只渲染一次，其余地方用 <use> 引用。每种地形一种纹理，不靠颜色也能分辨。 */
import { PALETTE } from './theme'
const EARS = [[16, 40], [50, 36], [84, 40], [33, 70], [67, 68], [16, 100], [50, 98], [84, 100]] as const
const TREES = [[22, 34, 'pine'], [54, 30, 'oak'], [82, 40, 'pine'], [36, 66, 'oak'], [68, 68, 'pine'], [16, 90, 'oak'], [48, 97, 'pine'], [86, 95, 'oak']] as const
const TUFTS = [[18, 34], [52, 26], [82, 42], [34, 62], [68, 70], [14, 88], [48, 92], [86, 94]] as const
const REEDS = [[20, 44, 1], [30, 48, .8], [74, 38, .9], [84, 44, 1.05], [52, 78, 1], [62, 82, .78], [16, 94, .85], [90, 96, .9]] as const
</script>

<template>
  <svg class="defs" width="0" height="0" aria-hidden="true">
    <defs>
      <linearGradient id="kd-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0" /><stop offset=".5" stop-color="#f7c640" /><stop offset="1" stop-color="#d28c12" /></linearGradient>
      <symbol id="kd-crown" viewBox="0 0 30 26"><path d="M4 22 2 8l7 5 6-10 6 10 7-5-2 14Z" fill="url(#kd-gold)" stroke="#6b3f05" stroke-width="1.8" stroke-linejoin="round" /><path d="M5.500 18.500h19" stroke="#8a5408" stroke-width="1.600" /><g fill="#fff3c4" stroke="#6b3f05" stroke-width="1"><circle cx="2.500" cy="7" r="2" /><circle cx="15" cy="2.800" r="2.200" /><circle cx="27.500" cy="7" r="2" /></g></symbol>

      <g id="kd-ear"><path d="M0 0q1.500-11 0-22" fill="none" stroke="#a9700f" stroke-width="2.400" stroke-linecap="round" /><path d="M0-6q6-1 9-7" fill="none" stroke="#c08a1f" stroke-width="2" stroke-linecap="round" /><g fill="#fde9a2" stroke="#b27a14" stroke-width="1.100"><ellipse cx="-3.800" cy="-19" rx="2.700" ry="5" transform="rotate(-26 -3.800 -19)" /><ellipse cx="3.800" cy="-19" rx="2.700" ry="5" transform="rotate(26 3.800 -19)" /><ellipse cx="-3.400" cy="-26" rx="2.600" ry="4.800" transform="rotate(-20 -3.400 -26)" /><ellipse cx="3.400" cy="-26" rx="2.600" ry="4.800" transform="rotate(20 3.400 -26)" /><ellipse cx="0" cy="-32" rx="2.500" ry="4.800" /></g></g>
      <g id="kd-pine"><rect x="-2.500" y="0" width="5" height="7" fill="#5b3a1e" /><path d="M0-31 11-13H6l9 15h-30l9-15h-5Z" fill="#1b5233" /><path d="M0-31-11-13h5l-9 15H-3Z" fill="#2e7a4c" /></g>
      <g id="kd-oak"><rect x="-2.500" y="-3" width="5" height="10" fill="#6b4524" /><path d="M-13-10a8 8 0 0 1 4-11 9 9 0 0 1 17-1 8 8 0 0 1 5 12 7 7 0 0 1-9 7h-9a7 7 0 0 1-8-7Z" fill="#469a5f" /><path d="M-9-14a6 6 0 0 1 4-7 7 7 0 0 1 7-3" fill="none" stroke="#8fd19a" stroke-width="2.600" stroke-linecap="round" /></g>
      <g id="kd-tuft" fill="none" stroke-linecap="round" stroke-width="3"><path d="M0 0q-2-9-9-13M0 0q2-9 9-13" stroke="#6aa63b" /><path d="M0 0q-.500-9 .500-18" stroke="#4d8a28" /></g>
      <g id="kd-reed"><path d="M0 0q-2-16-1-30" fill="none" stroke="#3f4426" stroke-width="2.600" stroke-linecap="round" /><path d="M0 0q7-9 8-22M0-1q-7-6-10-17" fill="none" stroke="#a9ad5f" stroke-width="2.600" stroke-linecap="round" /><rect x="-4" y="-33" width="6.400" height="14" rx="3.200" fill="#53301a" /><path d="M-2.300-30v7" stroke="#8d5a35" stroke-width="1.400" stroke-linecap="round" /></g>
      <g id="kd-rock"><path d="M-22 11-15-9 1-18l15 9 7 20Z" fill="#46424f" /><path d="M-15-9 1-18l-2 15-13 7Z" fill="#a09bb0" /><path d="M1-18 16-9 9 5-1-3Z" fill="#7f7a90" /><path d="m-14 4 13-7L9 5l-5 6h-22Z" fill="#676275" /></g>
      <g id="kd-ore"><path d="M0-8 5-1 0 7-5-1Z" fill="#ffb648" stroke="#8a4b06" stroke-width="1" /><path d="M0-8-5-1h5Z" fill="#ffe0a0" /></g>

      <symbol id="kd-0" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[0]" /><g fill="none" stroke="#d6a02c" stroke-width="5" opacity=".6"><path d="M0 14q25-8 50 0t50 0M0 46q25-8 50 0t50 0M0 78q25-8 50 0t50 0" /></g><use v-for="([x, y], i) in EARS" :key="i" href="#kd-ear" :x="x" :y="y" /></symbol>
      <symbol id="kd-1" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[1]" /><g fill="#255c3a"><ellipse cx="24" cy="44" rx="24" ry="8" /><ellipse cx="72" cy="78" rx="28" ry="9" /></g><use v-for="([x, y, kind], i) in TREES" :key="i" :href="`#kd-${kind}`" :x="x" :y="y" /></symbol>
      <symbol id="kd-2" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[2]" /><g fill="#2f78b6" opacity=".7"><ellipse cx="68" cy="32" rx="30" ry="11" /><ellipse cx="26" cy="74" rx="26" ry="10" /></g><g fill="none" stroke="#d3ecff" stroke-width="3.400" stroke-linecap="round"><path d="M8 20q7-7 14 0t14 0 14 0" /><path d="M58 40q7-7 14 0t14 0" /><path d="M14 58q7-7 14 0t14 0" /><path d="M46 76q7-7 14 0t14 0 14 0" /><path d="M10 92q7-7 14 0" /></g><g fill="#fff"><circle cx="80" cy="18" r="2.400" /><circle cx="50" cy="56" r="2" /><circle cx="36" cy="82" r="2.200" /></g></symbol>
      <symbol id="kd-3" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[3]" /><g fill="#b4dc7c"><ellipse cx="30" cy="30" rx="26" ry="12" /><ellipse cx="76" cy="66" rx="24" ry="11" /></g><use v-for="([x, y], i) in TUFTS" :key="i" href="#kd-tuft" :x="x" :y="y" /><g v-for="([x, y, c], i) in [[34, 40, '#fff'], [68, 24, '#ffe066'], [54, 54, '#fff'], [84, 72, '#ff9fb8'], [30, 82, '#ffe066']] as const" :key="`f${i}`" :transform="`translate(${x} ${y})`"><g :fill="c"><circle cx="-2.800" r="2.700" /><circle cx="2.800" r="2.700" /><circle cy="-2.800" r="2.700" /><circle cy="2.800" r="2.700" /></g><circle r="1.900" fill="#c9790b" /></g></symbol>
      <symbol id="kd-4" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[4]" /><g fill="#968a66"><ellipse cx="50" cy="18" rx="34" ry="9" /><ellipse cx="78" cy="68" rx="24" ry="8" /></g><g fill="#4f6b5c"><ellipse cx="28" cy="50" rx="26" ry="9" /><ellipse cx="78" cy="48" rx="19" ry="7" /><ellipse cx="54" cy="86" rx="32" ry="9" /></g><g fill="none" stroke="#a9c9b0" stroke-width="2.400" stroke-linecap="round"><path d="M34 51h12M40 86h14M70 87h6M66 49h6" /></g><use v-for="([x, y, k], i) in REEDS" :key="i" href="#kd-reed" :transform="`translate(${x} ${y}) scale(${k})`" /></symbol>
      <symbol id="kd-5" viewBox="0 0 100 100"><rect width="100" height="100" :fill="PALETTE[5]" /><path d="M0 34 22 24l30 12 24-14 24 10M0 74l28-10 26 12 46-14" fill="none" stroke="#484454" stroke-width="4" /><use href="#kd-rock" x="28" y="34" /><use href="#kd-rock" transform="translate(74 52) scale(1.050)" /><use href="#kd-rock" transform="translate(32 82) scale(.95)" /><use href="#kd-rock" transform="translate(82 94) scale(.6)" /><use href="#kd-ore" x="58" y="24" /><use href="#kd-ore" x="10" y="58" /><use href="#kd-ore" transform="translate(58 80) scale(1.200)" /><g fill="#74dbe0" stroke="#1d5f66" stroke-width="1"><path d="m86 14 4 6-4 6-4-6Z" /><path d="m50 56 3.500 5-3.500 5-3.500-5Z" /></g></symbol>
    </defs>
  </svg>
</template>

<style scoped>
.defs { position: absolute; width: 0; height: 0; }
</style>
