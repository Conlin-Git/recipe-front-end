<script setup lang="ts">
/** 五种釉面砖与起始标记的图形定义，整页只渲染一次，其余地方用 <use> 引用。每色一种几何花纹，不靠颜色也能分辨。 */
</script>

<template>
  <svg class="defs" width="0" height="0" aria-hidden="true">
    <defs>
      <linearGradient id="az-g0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4583cf" /><stop offset="1" stop-color="#1d4888" /></linearGradient>
      <linearGradient id="az-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6c34c" /><stop offset="1" stop-color="#d08a10" /></linearGradient>
      <linearGradient id="az-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#de5f45" /><stop offset="1" stop-color="#9c2a1a" /></linearGradient>
      <linearGradient id="az-g3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6" /><stop offset="1" stop-color="#ddd6c3" /></linearGradient>
      <linearGradient id="az-g4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#46a08b" /><stop offset="1" stop-color="#1c5547" /></linearGradient>
      <linearGradient id="az-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
      <g id="az-glaze">
        <path d="M4 3h32a2 2 0 0 1 2 2v7C28 8 14 9 2 17V5a2 2 0 0 1 2-2Z" fill="url(#az-shine)" />
        <rect x="1" y="1" width="38" height="38" rx="5" fill="none" stroke="#000" stroke-opacity=".28" />
        <path d="M2.6 35V6.5a4 4 0 0 1 4-4H34" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.3" stroke-linecap="round" />
      </g>
      <symbol id="az-0" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g0)" /><g fill="#eef5ff"><path d="M20 18C14 13 14 7 20 4c6 3 6 9 0 14ZM20 22c-6 5-6 11 0 14 6-3 6-9 0-14ZM18 20C13 14 7 14 4 20c3 6 9 6 14 0ZM22 20c5-6 11-6 14 0-3 6-9 6-14 0Z" /></g><circle cx="20" cy="20" r="2.6" fill="#f6c34c" /><use href="#az-glaze" /></symbol>
      <symbol id="az-1" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g1)" /><path d="M20 4 36 20 20 36 4 20Z" fill="none" stroke="#7d3a0c" stroke-width="3" /><path d="M20 12.5 27.5 20 20 27.5 12.5 20Z" fill="#7d3a0c" /><use href="#az-glaze" /></symbol>
      <symbol id="az-2" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g2)" /><g fill="none" stroke="#ffe9d6" stroke-width="3"><path d="M1 15A14 14 0 0 0 15 1M25 1a14 14 0 0 0 14 14M39 25a14 14 0 0 0-14 14M15 39A14 14 0 0 0 1 25" /></g><circle cx="20" cy="20" r="5" fill="#ffe9d6" /><use href="#az-glaze" /></symbol>
      <symbol id="az-3" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g3)" /><path d="M20 4l3.8 6.9 7.5-2.2-2.2 7.5L36 20l-6.9 3.8 2.2 7.5-7.5-2.2L20 36l-3.8-6.9-7.5 2.2 2.2-7.5L4 20l6.9-3.8-2.2-7.5 7.5 2.2Z" fill="#3568a8" /><circle cx="20" cy="20" r="5.4" fill="#fbf8ee" /><use href="#az-glaze" /></symbol>
      <symbol id="az-4" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="url(#az-g4)" /><g fill="none" stroke="#dff2c9" stroke-width="3" stroke-linecap="round"><path d="M5 12q7.5-7 15 0t15 0M5 21q7.5-7 15 0t15 0M5 30q7.5-7 15 0t15 0" /></g><use href="#az-glaze" /></symbol>
      <symbol id="az-5" viewBox="0 0 40 40"><rect width="40" height="40" rx="6" fill="#fdf6e4" /><rect x="3.5" y="3.5" width="33" height="33" rx="4" fill="none" stroke="#b98a3a" stroke-width="1.6" /><path d="M15.5 14.5 21 10.5V29M15.5 29.5h11" fill="none" stroke="#8a4b12" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" /><rect x=".7" y=".7" width="38.6" height="38.6" rx="5.5" fill="none" stroke="#000" stroke-opacity=".25" /></symbol>
    </defs>
  </svg>
</template>

<style scoped>
.defs { position: absolute; width: 0; height: 0; }
</style>
