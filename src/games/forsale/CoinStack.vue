<script setup lang="ts">
/** 黄铜筹码堆：每 5 枚一摞，新加的从上面落下来。大小跟随字号，一枚宽 1.5em。 */
import { computed } from 'vue'

const props = defineProps<{ count: number }>()
const PILE = 5
const piles = computed(() => Array.from({ length: Math.ceil(props.count / PILE) }, (_, i) => Math.min(PILE, props.count - i * PILE)))
</script>

<template>
  <span class="coin-stack" aria-hidden="true"><span v-for="(size, i) in piles" :key="i" class="pile"><i v-for="n in size" :key="n" class="chip-coin" :style="{ '--n': n - 1 }" /></span></span>
</template>

<style scoped>
.coin-stack { display: inline-flex; align-items: flex-end; height: 1.9em; }
.pile { position: relative; width: 1.5em; height: 100%; }
.pile + .pile { margin-left: -.28em; }
.chip-coin { position: absolute; left: 0; bottom: calc(var(--n) * .28em); width: 1.5em; height: .74em; border-radius: 50%; border: .07em solid #211b16; background: radial-gradient(ellipse at 50% 42%, #fbe49a 0 36%, #f0bd4a 40% 64%, #dd9f33 68%); box-shadow: 0 .17em 0 #c4821a, 0 .17em 0 .07em #211b16; }
@media (prefers-reduced-motion: no-preference) { .chip-coin { animation: coin-drop .3s cubic-bezier(.34, 1.4, .64, 1) backwards; animation-delay: calc(var(--n) * 22ms); } }
@keyframes coin-drop { from { opacity: 0; transform: translateY(-1.6em); } }
</style>
