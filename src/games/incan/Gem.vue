<script setup lang="ts">
/** 小颗宝石：残留、钱包和飞行动效都用它，尺寸由外面的 --gem 决定 */
</script>

<template>
  <svg class="gem-bit" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.5 3h11L22 9 12 22 2 9Z" fill="#17907a" />
    <path d="M6.5 3h11l-2.2 6H8.7Z" fill="#7fe3cb" />
    <path d="M6.5 3 2 9h6.7Z" fill="#46c7ab" /><path d="M17.5 3 22 9h-6.7Z" fill="#35b498" />
    <path d="M8.7 9h6.6L12 22Z" fill="#26a68c" /><path d="M8.7 9 12 22 2 9Z" fill="#1d9880" />
    <path d="M8 4.4h4.4L11 7.6H7.6Z" fill="#fff" opacity=".65" />
    <path d="M6.5 3h11L22 9 12 22 2 9Z" fill="none" stroke="#0b5c4e" stroke-width="1.3" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
.gem-bit { flex: none; width: var(--gem, 14px); height: var(--gem, 14px); }
</style>
