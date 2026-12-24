<script setup lang="ts">
/** 小牌条：只写点数、用颜色分红黑，一行放不下就换行。用在亮出的剩余手牌和复盘明牌。 */
import { faceOf, isJoker, isRed, cardName } from '../shared/cards'

defineProps<{ cards: string[] }>()
</script>

<template><span class="mini-cards" role="img" :aria-label="cards.map(cardName).join('、')"><i v-for="card in cards" :key="card" :class="{ warm: isRed(card) }" aria-hidden="true">{{ isJoker(card) ? '王' : faceOf(card) }}</i></span></template>

<style scoped>
.mini-cards { display: flex; flex-wrap: wrap; gap: 2px; }
i { display: grid; place-items: center; width: 17px; height: 22px; border: 1px solid #211b168c; border-radius: 4px; background: linear-gradient(160deg, var(--ivory), var(--ivory-2)); color: var(--ink); font-size: 12px; font-style: normal; font-weight: 750; letter-spacing: -.06em; line-height: 1; }
.warm { color: #cf3f22; }
[data-theme='dark'] i { background: linear-gradient(160deg, #f1e9d9, #e4dac6); }
</style>
