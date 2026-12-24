<script setup lang="ts">
/** 食物骰：roll 变化时从上方翻滚落下。 */
import FoodIcon from './FoodIcon.vue'

defineProps<{ face: number; roll?: number; index?: number }>()
</script>

<template>
  <span :key="roll" class="die" :class="{ fall: roll }" :style="{ '--i': index ?? 0 }"><FoodIcon :food="face" /></span>
</template>

<style scoped>
.die { display: grid; place-items: center; width: var(--die, 38px); height: var(--die, 38px); border-radius: 24%; background: linear-gradient(145deg, #fffdf7, #f8ebcd); box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 -4px 0 1px #e2c48c, 0 2px 0 #6b4e38; --food: calc(var(--die, 38px) * .68); }
@media (prefers-reduced-motion: no-preference) {
  .fall { animation: fall .62s cubic-bezier(.3, .7, .4, 1) backwards; animation-delay: calc(var(--i) * 55ms); }
}
@keyframes fall { 0% { opacity: 0; transform: translateY(-90px) rotate(-260deg); } 55% { opacity: 1; transform: translateY(4px) rotate(18deg); } 72% { transform: translateY(-9px) rotate(-8deg); } 100% { transform: none; } }
</style>
