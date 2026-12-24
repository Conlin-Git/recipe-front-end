<script setup lang="ts">
/**
 * 一桌一景：铺在整张对局桌面底下的一幅静态画，默认插槽放 SVG 图形（画布 1200 × 800，四边会被裁掉一点，要紧的别画在边上）。
 *
 * 用法：放在 View 根元素里最前面，根元素要有 position: relative 和 isolation: isolate。
 * 画只当底：对比度压得很低，不接收点击，不放循环动画；win 插槽放赢下那一刻要动的东西，也是同一张画布。
 */
defineProps<{ /** 底色，留空就透出外壳的桌布 */ tint?: string; /** 赢了，见 useWin */ won?: boolean }>()
</script>

<template>
  <div class="table-scene" :class="{ won }" aria-hidden="true">
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice"><rect v-if="tint" width="1200" height="800" :fill="tint" /><g class="picture"><slot /></g><g v-if="won && $slots.win" class="win"><slot name="win" /></g></svg>
  </div>
</template>

<style scoped>
.table-scene { position: absolute; z-index: -1; inset: 0; overflow: hidden; pointer-events: none; }
svg { display: block; width: 100%; height: 100%; }
[data-theme='dark'] svg { filter: brightness(.4) saturate(.8); }
</style>
