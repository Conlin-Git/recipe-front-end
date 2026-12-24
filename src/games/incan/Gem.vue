<script setup lang="ts">
/** 小颗宝石：残留、钱包和飞行动效都用它，尺寸由外面的 --gem 决定 */
</script>

<template>
  <svg class="gem-bit" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.5 3h11L22 9 12 22 2 9Z" fill="#2f8a6c" />
    <path d="M6.5 3h11l-2.2 6H8.7Z" fill="#bfe3d0" />
    <path d="M6.5 3 2 9h6.7Z" fill="#7cc4a5" /><path d="M17.5 3 22 9h-6.7Z" fill="#5fb08f" />
    <path d="M8.7 9h6.6L12 22Z" fill="#4fa584" /><path d="M8.7 9 12 22 2 9Z" fill="#3b8d6e" />
    <path d="M8 4.4h4.4L11 7.6H7.6Z" fill="#fffdf7" opacity=".65" />
    <path d="M6.5 3h11L22 9 12 22 2 9Z" fill="none" stroke="#211b16" stroke-width="1.7" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
.gem-bit { flex: none; width: var(--gem, 14px); height: var(--gem, 14px); }
</style>
