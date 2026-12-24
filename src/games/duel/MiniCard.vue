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

<template><span class="mc" :style="{ '--dye': INK[card.color] }" :data-tip="cardTip(card)" data-tip-tap><Effects :card="card" mini /></span></template>

<style scoped>
.mc { display: grid; place-items: center; height: 26px; border-radius: 6px; background: linear-gradient(160deg, color-mix(in srgb, var(--dye) 82%, #fff3da), var(--dye)); box-shadow: inset 0 0 0 1.3px var(--ink), inset 0 0 0 2.300px #fff3da66, 0 1.5px 0 var(--ivory-edge); font-size: 17px; }
</style>
