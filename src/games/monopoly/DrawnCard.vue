<script setup lang="ts">
/** 机会 / 命运：方印牌背翻到象牙纸正面，写清发生了什么、钱怎么变。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { DECK_NAME, DECKS } from './data'
import { DECK_BACKS, effectTitle } from './ui'

const props = defineProps<{ deck: 0 | 1; id: number; small?: boolean }>()
const card = computed(() => DECKS[props.deck][props.id]!)
const cash = computed(() => { const e = card.value.effect; return e.do === 'cash' || e.do === 'each' ? e.amount : 0 })
</script>

<template>
  <div class="drawn" :class="[`d${deck}`, { small }]" role="status">
    <div class="flip">
      <div class="side back" :style="{ background: DECK_BACKS[deck] }" aria-hidden="true"><CardBack :seal="deck ? '命' : '机'" :tone="DECK_BACKS[deck]" /></div>
      <div class="side front">
        <AssetImage :src="`monopoly/cards/${deck ? 'fate' : 'chance'}-bg`" class="bg" />
        <small>{{ DECK_NAME[deck] }}</small><b>{{ effectTitle(card.effect) }}</b><p>{{ card.text }}</p>
        <span v-if="cash" class="coins" :class="{ minus: cash < 0 }" aria-hidden="true"><i v-for="n in 5" :key="n" /></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.drawn { --a: #e08a35; --b: #a8500f; width: min(290px, 100%); perspective: 900px; }
.d1 { --a: #6ea5d8; --b: #1f486e; }
[data-theme='dark'] .front { filter: brightness(.88); }
.flip { position: relative; transform-style: preserve-3d; animation: flip .85s var(--ease-out) both; }
@keyframes flip { 0% { transform: translateY(40px) rotateY(180deg) scale(.7); } 35% { transform: translateY(-8px) rotateY(180deg) scale(1.04); } 100% { transform: none; } }
.side { border-radius: 16px; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; border: 1.5px solid var(--ink); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 14px 26px -10px rgba(38, 28, 16, .5); }
/* 横放的卡比牌背扁得多：牌背收窄居中，方印才不会被上下裁掉，两侧露出同色底 */
.back { position: absolute; inset: 0; transform: rotateY(180deg); }
.back .card-back { width: 58%; margin: 0 auto; }
.front { position: relative; display: grid; gap: 3px; padding: 14px 18px 16px; background: radial-gradient(110% 80% at 100% 0, color-mix(in srgb, var(--a) 26%, transparent), transparent 70%), var(--ivory); color: var(--ink); text-align: center; }
.front::before { content: ''; position: absolute; inset: 4px; border: 1.5px solid var(--a); border-radius: 11px; opacity: .55; }
.front > :not(.bg) { position: relative; }
.front > .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .4; }
small { font-size: 12px; font-weight: 700; letter-spacing: .2em; color: var(--b); } b { font-size: 19px; line-height: 1.35; } p { font-size: 14px; line-height: 1.5; opacity: .9; }
.coins { position: absolute !important; inset: 0; pointer-events: none; }
.coins i { position: absolute; left: calc(12% + var(--i, 0) * 1%); top: -14px; width: 14px; height: 14px; border: 1.500px solid var(--ink); border-radius: 50%; background: radial-gradient(circle at 38% 34%, #f6d365 32%, #dc9c31 36%); animation: fall .9s .55s var(--ease-out) both; }
.coins i:nth-child(2) { left: 30%; animation-delay: .65s; } .coins i:nth-child(3) { left: 50%; animation-delay: .5s; } .coins i:nth-child(4) { left: 68%; animation-delay: .72s; } .coins i:nth-child(5) { left: 84%; animation-delay: .6s; }
@keyframes fall { 0% { transform: translateY(-10px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(120px) rotate(200deg); opacity: 0; } }
.minus i { animation-name: leave; } @keyframes leave { 0% { transform: translateY(110px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(-20px) rotate(-200deg); opacity: 0; } }
.small { width: min(230px, 100%); } .small .front { padding: 8px 12px 10px; gap: 0; } .small b { font-size: 15px; } .small p { font-size: 12.5px; line-height: 1.4; }
</style>
