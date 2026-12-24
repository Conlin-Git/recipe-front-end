<script setup lang="ts">
/** 一格地形上半部的小景，以格子中心为原点；下半部留给点数牌。-1 是沙漠。需放在 <svg> 内使用。 */
defineProps<{ land: number; /** 羊低头吃草，见 View 里的 idle */ graze?: boolean }>()
</script>

<template>
  <g stroke="#211b16" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round">
    <g v-if="land === 0"><path d="M-40-8Q-24-40-4-20 0-12 2-8Z" fill="#b95c34" /><path d="M-12-6Q10-46 32-18 38-10 40-6Z" fill="#e29168" /><path d="M-28-18h9M-24-13h9M10-22h10M4-16h10M18-15h10" fill="none" stroke-width="1.500" stroke-opacity=".6" /></g>
    <g v-else-if="land === 1">
      <path d="M-24-4v-6M24-4v-6M0-2v-8" fill="none" stroke-width="3.400" /><path d="M-38-9-24-33-10-9ZM10-9 24-33 38-9Z" fill="#33704b" /><path d="M-16-8 0-42 16-8Z" fill="#5fa377" /><path d="M-4-24-8-16M4-20 7-14M-26-20l-4 6M24-20l4 6" fill="none" stroke-width="1.300" stroke-opacity=".5" />
    </g>
    <g v-else-if="land === 2">
      <path d="M-36-10l-3-7M-34-10l1-8M-32-10l4-6M30-26l-3-7M32-26l1-8M34-26l4-6" fill="none" stroke="#5c8238" stroke-width="2.200" />
      <path d="M-9-12v7M7-12v7" fill="none" stroke-width="2.600" /><path d="M-14-13a6.500 6.500 0 0 1-2-12 7 7 0 0 1 9-7 8 8 0 0 1 13 0 7 7 0 0 1 8 7 6.500 6.500 0 0 1-2 12 7 7 0 0 1-9 2 8 8 0 0 1-9 0 6 6 0 0 1-8-2Z" fill="#fffdf7" /><path class="muzzle" :class="{ graze }" d="M13-26q9-5 12 1 1 7-6 8-6-1-6-9Z" fill="#4a4037" /><path d="M-7-22q3-4 6 0M0-17q3-4 6 0" fill="none" stroke-width="1.300" stroke-opacity=".5" />
    </g>
    <g v-else-if="land === 3">
      <g v-for="[x, y] in [[-26, -5], [26, -5], [-9, -9], [9, -9]]" :key="x" :transform="`translate(${x} ${y})`"><path d="M0 1V-22" fill="none" stroke-width="1.900" /><path d="M0-34q4 4 0 9-4-5 0-9ZM0-22q-8-1-8-8 7 0 8 8ZM0-22q8-1 8-8-7 0-8 8ZM0-13q-8-1-8-8 7 0 8 8ZM0-13q8-1 8-8-7 0-8 8Z" fill="#fbe08a" stroke-width="1.400" /></g>
    </g>
    <g v-else-if="land === 4"><path d="M-42-7-22-34-8-16-2-7ZM6-7 25-31 42-7Z" fill="#7f766f" /><path d="M-19-7 4-43 26-7Z" fill="#b8aea4" /><path d="M4-43-6-27l5-2 4 4 5-5 5 2Z" fill="#fffdf7" /><path d="M-22-34-28-26l5 1 4-3 5 1Z" fill="#fffdf7" stroke-width="1.400" /></g>
    <g v-else><path d="M-40-6Q-22-30-2-12 16-30 40-6Z" fill="#dcc48a" /><path d="M-26-14q8-7 16 1M8-14q9-7 18 3" fill="none" stroke-width="1.300" stroke-opacity=".5" /><path d="M-6-12v-24a4 4 0 0 1 8 0v24ZM-6-20h-6v-8M2-24h6v-8" fill="#6f9a5a" /></g>
  </g>
</template>

<style scoped>
/* 绕着脖根低下去，嚼两口再抬头；只在没轮到自己时挂上，摘掉就回到原位 */
.muzzle { transform-origin: 14px -22px; }
.graze { animation: graze 5.2s ease-in-out infinite; animation-delay: var(--late, 0s); }
@keyframes graze { 0%, 14%, 84%, 100% { transform: none; } 28%, 40%, 52%, 70% { transform: translate(1.5px, 7px) rotate(24deg); } 34%, 46%, 58% { transform: translate(1.5px, 5.5px) rotate(18deg); } }
</style>
