<script setup lang="ts">
/**
 * 输入框顶边过年的两件小景：一桌刚出锅的饺子、一只舞狮。站在冬天的雪地上，换下温泉和雪人。
 * 怎么响、怎么动由 SeasonInputCap 统一管，这里只画、只报点了哪件。单独成一份，平时不下载。
 */
defineProps<{ nudged: string }>()
const emit = defineEmits<{ dumpling: [e: Event]; lion: [e: Event] }>()
/** 盘里的饺子：横、纵、转角 */
const DUMPLINGS = [[24, 24, -8], [38, 25, 6], [52, 24, -4], [31, 19, 10], [45, 19, -9]] as const
</script>

<template>
  <button type="button" class="prop dumplings" :class="{ heap: nudged === 'dumplings' }" data-silent aria-label="尝一个刚出锅的饺子" title="刚出锅的饺子，小心烫" @click="emit('dumpling', $event)"><svg viewBox="0 0 84 36">
    <path class="steam" d="M31 11q-3-4 0-8M44 9q-3-4 0-8" stroke="#b9ad9b" stroke-width="1.700" fill="none" stroke-linecap="round" />
    <g stroke="#211b16" stroke-width="1.400" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="38" cy="29" rx="29" ry="6" fill="#fffdf7" /><path d="M15 30q23 6 46 0" fill="none" stroke="#d43c22" stroke-width="1.200" />
      <g class="pile"><g v-for="([x, y, a], i) in DUMPLINGS" :key="i" :transform="`translate(${x} ${y}) rotate(${a})`"><path d="M-9 4Q-9-5 0-6 9-5 9 4 0 7-9 4Z" fill="#fff3e0" /><path d="M-6.500-1.500l1.500 2M-3-4l1 2.200M1-4.600v2.300M5-3l-1.200 2" fill="none" stroke="#b98a5a" stroke-width="1.100" /></g></g>
      <path d="M66 24h13q0 9-6.500 9T66 24Z" fill="#6b4e38" /><path d="M66 24.500h13" stroke="#211b16" /><path d="M69 26.500q3.500 1.500 7 0" fill="none" stroke="#d43c22" stroke-width="1.600" /></g>
    <path d="M58 9 74 22M62 7l14 13" stroke="#211b16" stroke-width="3.400" stroke-linecap="round" /><path d="M58 9 74 22M62 7l14 13" stroke="#d43c22" stroke-width="1.700" stroke-linecap="round" /></svg></button>
  <button type="button" class="prop lion" :class="{ roar: nudged === 'lion' }" data-silent aria-label="逗逗舞狮" title="舞狮来啦，摸摸狮头讨个彩头" @click="emit('lion', $event)"><svg viewBox="0 0 54 46">
    <g class="lionhead" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round">
      <path d="M6 34Q2 16 14 9q13-7 26 0 12 7 8 25-3 10-21 10T6 34Z" fill="#d43c22" /><path d="M5 31q-4 3-3 8 4-1 6-3 0 4 3 7 3-2 4-5 2 4 6 6 2-3 2-6h8q0 3 2 6 4-2 6-6 1 3 4 5 3-3 3-7 2 2 6 3 1-5-3-8Z" fill="#fff3e0" />
      <path d="M23 9q-1-7 4-8 5 1 4 8" fill="#f0b942" /><path d="M8 15Q1 13 3 5q7 0 10 6ZM46 15q7-2 5-10-7 0-10 6Z" fill="#f0b942" />
      <path d="M11 20q5-6 12-2M43 20q-5-6-12-2" fill="none" stroke="#fffdf7" stroke-width="4.400" /><path d="M11 20q5-6 12-2M43 20q-5-6-12-2" fill="none" stroke-width="1" opacity=".5" />
      <g class="blink"><circle cx="18" cy="24.500" r="4.600" fill="#fffdf7" /><circle cx="36" cy="24.500" r="4.600" fill="#fffdf7" /><circle cx="19" cy="25" r="2.100" fill="#211b16" stroke="none" /><circle cx="35" cy="25" r="2.100" fill="#211b16" stroke="none" /></g>
      <path d="M22 29q5-4 10 0 1 4-5 4t-5-4Z" fill="#f0b942" /><path d="M13 34q14 7 28 0l-2 4q-12 5-24 0Z" fill="#8f2411" /><path d="M18 36.500v2.400M23 37.600V40M31 37.600V40M36 36.500v2.400" stroke="#fffdf7" stroke-width="2" /></g>
    <circle cx="27" cy="4.500" r="1.600" fill="#d43c22" /></svg></button>
</template>

<style scoped>
/* 位置和按压和 SeasonInputCap 里的几件一致 */
.prop { position: absolute; padding: 0; border: 0; background: none; pointer-events: auto; transform-origin: bottom center; transition: transform .24s var(--ease-spring); }
.prop svg { width: 100%; height: 100%; overflow: visible; }
.prop:active { transform: scale(1.1) translateY(-2px); } @media (hover: hover) { .prop:hover { transform: scale(1.08) translateY(-2px); } }
.dumplings { left: 10px; bottom: 0; width: 84px; height: 36px; } .lion { right: 12px; bottom: 0; width: 50px; height: 43px; }
@media (max-width: 767px) { .dumplings { width: 77px; height: 33px; } .lion { width: 41px; height: 35px; } }
.pile { transform-origin: 38px 30px; } .heap .pile { animation: toss .6s var(--ease-spring); }
.lionhead { transform-origin: 27px 44px; } .roar .lionhead { animation: roar .9s var(--ease-out); } .blink { transform-origin: 27px 24px; } .roar .blink { animation: wink .9s; }
.steam { animation: steam 2.2s ease-in-out infinite; }
@keyframes toss { 35% { transform: translateY(-5px) scale(1.03, .98); } 65% { transform: translateY(0) scale(1.02, .95); } }
@keyframes roar { 15% { transform: rotate(-13deg) translateY(-3px); } 32% { transform: rotate(11deg); } 50% { transform: rotate(-9deg) translateY(-3px); } 70% { transform: rotate(6deg); } 86% { transform: rotate(-2deg); } }
@keyframes wink { 20%, 60% { transform: scaleY(1); } 40%, 75% { transform: scaleY(.12); } }
@keyframes steam { 0%, 100% { opacity: .35; transform: translateY(1px); } 50% { opacity: .9; transform: translateY(-3px); } }
</style>
