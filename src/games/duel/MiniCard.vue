<script setup lang="ts">
/** 城市里叠放的小牌：颜色加一个主要图标，悬停或长按看说明。 */
import { computed } from 'vue'
import { cardOf } from './data'
import Effects from './Effects.vue'
import { INK } from './icons'
import { cardTip } from './text'

const props = defineProps<{ id: number }>()
const card = computed(() => cardOf(props.id))
</script>

<template><span class="mc" :style="{ '--ink': INK[card.color] }" :data-tip="cardTip(card)" data-tip-tap><Effects :card="card" mini /></span></template>

<style scoped>
.mc { display: grid; place-items: center; height: 26px; border-radius: 6px; background: linear-gradient(160deg, color-mix(in srgb, var(--ink) 84%, #fff), var(--ink)); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .22), 0 1px 3px rgba(0, 0, 0, .4); font-size: 17px; }
</style>
