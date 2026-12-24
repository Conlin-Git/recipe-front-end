<script setup lang="ts">
/** 五种釉面砖与起始标记的图形定义，整页只渲染一次，其余地方用 <use> 引用。每色一种几何花纹，不靠颜色也能分辨。 */
</script>

<template>
  <svg class="defs" width="0" height="0" aria-hidden="true">
    <defs>
      <linearGradient id="az-g0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4080b4" /><stop offset="1" stop-color="#27598a" /></linearGradient>
      <linearGradient id="az-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0c05c" /><stop offset="1" stop-color="#dc9c31" /></linearGradient>
      <linearGradient id="az-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2603f" /><stop offset="1" stop-color="#c03c20" /></linearGradient>
      <linearGradient id="az-g3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf7" /><stop offset="1" stop-color="#eee3cd" /></linearGradient>
      <linearGradient id="az-g4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#479570" /><stop offset="1" stop-color="#28684b" /></linearGradient>
      <!-- 釉面：一道柔和的暖白斜线加一圈墨线，不做塑料高光 -->
      <g id="az-glaze">
        <path d="M3 17 17 3h8L3 25Z" fill="#fffdf7" opacity=".26" />
        <rect x=".9" y=".9" width="38.2" height="38.2" rx="5.4" fill="none" stroke="#211b16" stroke-width="1.8" />
      </g>
      <symbol id="az-0" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g0)" /><g fill="#fffdf7"><path d="M20 18C14 13 14 7 20 4c6 3 6 9 0 14ZM20 22c-6 5-6 11 0 14 6-3 6-9 0-14ZM18 20C13 14 7 14 4 20c3 6 9 6 14 0ZM22 20c5-6 11-6 14 0-3 6-9 6-14 0Z" /></g><path d="M20 15V7.500M20 25v7.500M15 20H7.500M25 20h7.500" stroke="#2d6699" stroke-width="1.300" stroke-linecap="round" /><circle cx="20" cy="20" r="2.8" fill="#f6d365" /><g fill="none" stroke="#fffdf7" stroke-width="1.600" stroke-linecap="round" opacity=".8"><path d="M4 11a7 7 0 0 0 7-7M29 4a7 7 0 0 0 7 7M36 29a7 7 0 0 0-7 7M11 36a7 7 0 0 0-7-7" /></g><use href="#az-glaze" /></symbol>
      <symbol id="az-1" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g1)" /><path d="M20 4.500 35.500 20 20 35.500 4.500 20Z" fill="none" stroke="#7a4513" stroke-width="3" stroke-linejoin="round" /><path d="M20 12.500 27.500 20 20 27.500 12.500 20Z" fill="#7a4513" /><use href="#az-glaze" /></symbol>
      <symbol id="az-2" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g2)" /><g fill="none" stroke="#fff3e2" stroke-width="3"><path d="M1 15A14 14 0 0 0 15 1M25 1a14 14 0 0 0 14 14M39 25a14 14 0 0 0-14 14M15 39A14 14 0 0 0 1 25" /></g><circle cx="20" cy="20" r="5.2" fill="#fff3e2" /><use href="#az-glaze" /></symbol>
      <symbol id="az-3" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g3)" /><path d="M20 4l3.8 6.9 7.5-2.2-2.2 7.5L36 20l-6.9 3.8 2.2 7.5-7.500-2.200L20 36l-3.800-6.900-7.500 2.200 2.200-7.500L4 20l6.900-3.800-2.200-7.500 7.500 2.200Z" fill="#332a22" /><circle cx="20" cy="20" r="5.4" fill="#fffdf7" /><circle cx="20" cy="20" r="2" fill="#332a22" /><use href="#az-glaze" /></symbol>
      <symbol id="az-4" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g4)" /><g fill="none" stroke="#e9f3d8" stroke-width="3" stroke-linecap="round"><path d="M5.500 12q7.250-7 14.500 0t14.500 0M5.500 21q7.250-7 14.500 0t14.500 0M5.500 30q7.250-7 14.500 0t14.500 0" /></g><use href="#az-glaze" /></symbol>
      <symbol id="az-5" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="#fffaf0" /><rect x="4.500" y="4.500" width="31" height="31" rx="3.500" fill="none" stroke="#c4821a" stroke-width="1.600" /><path d="M15.500 14.500 21 10.500V29M15.500 29.500h11" fill="none" stroke="#a63218" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round" /><rect x=".9" y=".9" width="38.2" height="38.2" rx="5.4" fill="none" stroke="#211b16" stroke-width="1.800" /></symbol>
    </defs>
  </svg>
</template>

<style scoped>
.defs { position: absolute; width: 0; height: 0; }
</style>
