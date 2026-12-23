<script setup lang="ts">
/** 机会 / 命运：烫金卡背翻到正面，写清发生了什么、钱怎么变。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { DECK_NAME, DECKS } from './data'
import { effectTitle } from './ui'

const props = defineProps<{ deck: 0 | 1; id: number; small?: boolean }>()
const card = computed(() => DECKS[props.deck][props.id]!)
const cash = computed(() => { const e = card.value.effect; return e.do === 'cash' || e.do === 'each' ? e.amount : 0 })
</script>

<template>
  <div class="drawn" :class="[`d${deck}`, { small }]" role="status">
    <div class="flip">
      <div class="side back" aria-hidden="true">
        <svg viewBox="0 0 120 80"><rect x="5" y="5" width="110" height="70" rx="8" class="gild" /><rect x="9" y="9" width="102" height="62" rx="6" class="gild thin" />
          <text v-if="deck === 0" x="60" y="57">?</text>
          <g v-else class="gild"><circle cx="60" cy="40" r="21" /><circle cx="60" cy="40" r="12" class="thin" /><path d="M60 13V67M33 40H87M41 21 79 59M79 21 41 59" class="thin" /><path d="M60 26l3.500 10.500L74 40l-10.500 3.500L60 54l-3.500-10.500L46 40l10.500-3.500Z" fill="currentColor" /></g>
        </svg>
      </div>
      <div class="side front">
        <AssetImage :src="`monopoly/cards/${deck ? 'fate' : 'chance'}-bg`" class="bg" />
        <small>{{ DECK_NAME[deck] }}</small><b>{{ effectTitle(card.effect) }}</b><p>{{ card.text }}</p>
        <span v-if="cash" class="coins" :class="{ minus: cash < 0 }" aria-hidden="true"><i v-for="n in 5" :key="n" /></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.drawn { --a: #f6a54a; --b: #d9671d; --paper: #fff4e4; --ink: #4b2a0d; width: min(290px, 100%); perspective: 900px; }
.d1 { --a: #5b8de0; --b: #2a4fa6; --paper: #ecf3ff; --ink: #143456; }
[data-theme='dark'] .drawn { --a: #b8651f; --b: #6d3410; --paper: #2a2016; --ink: #ffe3c2; }
[data-theme='dark'] .d1 { --a: #3a5fae; --b: #1b2f66; --paper: #17233f; --ink: #d9e7ff; }
.flip { position: relative; transform-style: preserve-3d; animation: flip .85s var(--ease-out) both; }
@keyframes flip { 0% { transform: translateY(40px) rotateY(180deg) scale(.7); } 35% { transform: translateY(-8px) rotateY(180deg) scale(1.04); } 100% { transform: none; } }
.side { border-radius: 16px; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; box-shadow: 0 14px 30px -10px #0008; }
.back { position: absolute; inset: 0; display: grid; place-items: center; background: linear-gradient(145deg, var(--a), var(--b)); color: #ffe3a3; transform: rotateY(180deg); }
.back svg { width: 100%; height: 100%; } .gild { fill: none; stroke: #ffe3a3; stroke-width: 1.600; } .thin { stroke-width: .7; opacity: .75; }
.back text { fill: #ffe3a3; font-size: 50px; font-weight: 800; text-anchor: middle; }
.front { position: relative; display: grid; gap: 3px; padding: 14px 18px 16px; border: 1px solid color-mix(in srgb, var(--a) 45%, transparent); background: radial-gradient(110% 80% at 100% 0, color-mix(in srgb, var(--a) 34%, transparent), transparent 70%), var(--paper); color: var(--ink); text-align: center; }
.front > :not(.bg) { position: relative; }
.front > .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .4; }
small { font-size: 12px; letter-spacing: .2em; opacity: .75; } b { font-size: 19px; line-height: 1.35; } p { font-size: 14px; line-height: 1.5; opacity: .9; }
.coins { position: absolute !important; inset: 0; pointer-events: none; }
.coins i { position: absolute; left: calc(12% + var(--i, 0) * 1%); top: -14px; width: 14px; height: 14px; border: 1.500px solid #b57a10; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffe89a, #e9ab2b); animation: fall .9s .55s var(--ease-out) both; }
.coins i:nth-child(2) { left: 30%; animation-delay: .65s; } .coins i:nth-child(3) { left: 50%; animation-delay: .5s; } .coins i:nth-child(4) { left: 68%; animation-delay: .72s; } .coins i:nth-child(5) { left: 84%; animation-delay: .6s; }
@keyframes fall { 0% { transform: translateY(-10px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(120px) rotate(200deg); opacity: 0; } }
.minus i { animation-name: leave; } @keyframes leave { 0% { transform: translateY(110px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(-20px) rotate(-200deg); opacity: 0; } }
.small { width: min(230px, 100%); } .small .front { padding: 8px 12px 10px; gap: 0; } .small b { font-size: 15px; } .small p { font-size: 12.5px; line-height: 1.4; }
</style>
