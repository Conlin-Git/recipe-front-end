<script setup lang="ts">
// 24 格手绘图章。保留按钮本身的文字和热区，窄桌可单独收起图案。
defineProps<{ kind: 'sort' | 'flush' | 'hint' | 'play' | 'count' | 'hu' | 'kong' | 'pong' | 'chi' | 'swap' | 'discard' | 'bid' }>()
</script>

<template>
  <svg class="action-mark" viewBox="0 0 24 24" aria-hidden="true" stroke="#38251a" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
    <template v-if="kind === 'sort' || kind === 'swap'">
      <path fill="#e35631" d="M2 5Q5 3 12 3L15 17L6 20Q3 14 2 5Z" />
      <path fill="#fff7d9" d="M10 3Q17 3 22 6L18 21L7 18Z" />
      <path fill="#cf4026" stroke="none" d="M15 8L18 12L14 16L12 11Z" />
    </template>
    <template v-else-if="kind === 'hint'">
      <path fill="#ffc846" d="M12 1Q5 9 11 13Q20 12 12 1Z" />
      <path fill="#b76b3c" d="M2 13Q12 16 22 13Q20 21 12 21Q4 21 2 13Z" />
      <path stroke="#ffd26b" d="M7 16L10 17" />
    </template>
    <template v-else-if="kind === 'flush'">
      <path fill="#df492b" d="M11 21C9 18 1 13 2 8Q4 2 11 6Q18 1 21 8Q22 13 11 21Z" />
      <path fill="#ffd65b" stroke-width="1.3" d="M18 1L20 5L23 6L20 8L19 11L17 8L14 6L17 5Z" />
    </template>
    <template v-else-if="kind === 'count'">
      <path fill="#ffda72" d="M3 21L5 14L17 2Q21 2 22 7L10 19Z" />
      <path fill="#fff5d7" d="M3 21L5 14L10 19Z" />
      <path d="M14 5L19 10M4 19L5 20" />
    </template>
    <template v-else-if="kind === 'hu'">
      <path fill="#ffec9b" stroke="none" d="M5 17Q12 4 19 17Q22 25 12 21Q1 24 5 17Z" />
      <g fill="#ffec9b" stroke="none">
        <ellipse cx="3" cy="10" rx="2.3" ry="3.3" /><ellipse cx="9" cy="6" rx="2.6" ry="3.6" />
        <ellipse cx="16" cy="5" rx="2.5" ry="3.5" /><ellipse cx="21" cy="10" rx="2.2" ry="3.1" />
      </g>
    </template>
    <template v-else-if="kind === 'play' || kind === 'discard'">
      <path fill="#fff8e5" d="M3 5Q7 3 16 2L21 19Q12 21 7 22Z" />
      <path fill="#cf4528" stroke="none" d="M11 6L17 11L13 17L7 13Z" />
    </template>
    <template v-else-if="kind === 'bid'">
      <path fill="#ffca54" d="M2 6L8 10L12 3L16 10L22 6L20 19Q13 20 4 19Z" />
      <path d="M5 16L19 16" /><circle cx="12" cy="12" r="2" fill="#dc4628" stroke="none" />
    </template>
    <template v-else>
      <path fill="#58977d" d="M2 5L10 4L12 19L3 20ZM15 4L23 5L22 20L14 19Z" />
      <path fill="#fff9e7" d="M7 3Q12 2 17 3L17 19L7 19Z" />
      <circle cx="12" cy="11" r="2.8" fill="#cf4528" stroke="none" />
    </template>
  </svg>
</template>

<style scoped>
.action-mark { flex: none; width: 20px; height: 20px; pointer-events: none; }
</style>
