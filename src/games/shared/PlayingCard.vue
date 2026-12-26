<script setup lang="ts">
import { computed } from 'vue'
import CardBack from './CardBack.vue'
import { cardName, isJoker, isRed } from './cards'
import { rankInk, spots, suitInk } from './pokerArt'

/** 空牌沿用麻叶纹牌背，默认插槽可以完全替换牌面。largeIndex 供德州的桌面小牌使用。 */
const props = defineProps<{ card?: string | null; lift?: boolean; dim?: boolean; label?: string; largeIndex?: boolean }>()
const aria = computed(() => props.label ?? (props.card ? cardName(props.card) : '牌背'))
const joker = computed(() => !!props.card && isJoker(props.card))
const rank = computed(() => (joker.value ? props.card : props.card?.[1]) ?? '')
const suit = computed(() => suitInk[props.card?.[0] ?? ''])
const cat = computed(() => rank.value === 'K' || rank.value === 'X2')
const rabbit = computed(() => rank.value === 'Q' || rank.value === 'X1')
const coat = computed(() => cat.value ? '#f7b95f' : rabbit.value ? '#fff8ed' : '#c99363')
const trim = computed(() => props.card && isRed(props.card) ? '#d84227' : '#24775f')
</script>

<template>
  <span class="playing-card" :class="{ 'card-lift': lift, dim, red: card && isRed(card), back: !card && !$slots.default }" role="img" :aria-label="aria">
    <slot>
      <span v-if="card" class="corner" aria-hidden="true">
        <svg class="face" viewBox="0 0 70 98" fill="currentColor" stroke-linecap="round" stroke-linejoin="round">
          <path d="M7 95 Q34 96 60 95 M68 15 Q69 44 68 75 M20 2 L43 2" stroke="#b48857" opacity=".26" stroke-width="1.2" fill="none" />
          <g v-if="joker" class="joker" transform="translate(5 5) rotate(-1)" fill="none" stroke="currentColor" stroke-width="2.5">
            <path :d="rankInk[rank]" />
            <path d="M0 19 L12 18.5 M1 26 L11 25.5 M6 19 L6 33 M-1 33 L13 33" />
            <path d="M6 36 L8 40 12 40 9 43 10 47 6 45 2 47 3 43 0 40 4 40Z" stroke="none" fill="currentColor" />
          </g>
          <g v-for="i in joker ? 0 : largeIndex ? 1 : 2" :key="i" :class="{ turned: i === 2 }"
            :transform="i === 2 ? 'rotate(180 35 49)' : largeIndex ? 'translate(-1 -2) scale(1.87)' : undefined">
              <path :d="rankInk[rank]" transform="translate(5.5 5) rotate(-1.5)" stroke="currentColor" :stroke-width="rank === 'T' ? 2.6 : 3" fill="none" />
              <path :d="suit" transform="translate(11.5 31) rotate(-3) scale(.75)" />
          </g>
          <g v-if="joker || rank === 'J' || cat || rabbit" class="court" stroke="#30241c" stroke-width="1.65"
            :transform="largeIndex ? 'translate(49 75) scale(.84)' : joker ? 'translate(43 51) rotate(-5)' : 'translate(35 51) rotate(-5) scale(.88)'">
            <circle cy="1" r="20" :fill="trim" opacity=".11" stroke="none" />
            <template v-if="rabbit">
              <path d="M-13 -5 C-22 -32 -8 -29 -5 -7 M4 -7 C6 -32 22 -30 13 -5" :fill="coat" />
              <path d="M-11 -19 L-10 -12 M11 -20 L9 -12" stroke="#ef9a79" stroke-width="2.3" />
            </template>
            <template v-else-if="!cat">
              <circle cx="-12" cy="-10" r="5.4" :fill="coat" />
              <circle cx="12" cy="-10" r="5.1" :fill="coat" />
            </template>
            <path :d="cat ? 'M-15 -3 L-15 -16 -7 -11 Q0 -14 7 -11 L16 -16 15 -4 C21 16 -20 18 -15 -3Z' : 'M-16 -2 C-15 -17 15 -17 16 -2 C21 16 -20 18 -16 -2Z'" :fill="coat" stroke-width="1.85" />
            <path v-if="cat" d="M-4 -9 L-3 -6 M0 -10 L0 -6 M4 -9 L3 -6" stroke="#a24b26" />
            <path d="M-6 -1h.1 M6 -1h.1" stroke-width="3.2" />
            <path d="M-10 3h.1 M10 3h.1" stroke="#f08360" stroke-width="4.4" />
            <path d="M-3 4 Q-1 6 0 3 Q1 6 3 4 M0 3 L0 2" fill="none" stroke-width="1.25" />
            <template v-if="joker">
              <path d="M-11 -12 Q-16 -25 -19 -16 Q-18 -29 -4 -22 Q4 -31 17 -18 Q11 -20 9 -11 Q1 -16 -11 -12Z" :fill="trim" />
              <circle cx="-19" cy="-16" r="2.1" fill="#ffd366" />
              <circle cx="18" cy="-18" r="2.6" fill="#ffd366" />
              <path d="M-8 24 L-6 29 -2 30 -5 33 -4 36 -8 34 -12 36 -11 33 -14 30 -10 29Z" stroke="none" />
            </template>
            <path v-else-if="rank === 'J'" d="M-10 -13 Q-7 -26 10 -17 L8 -12 L-13 -11Z" :fill="trim" />
            <path v-else d="M-7 -12 L-9 -20 -3 -17 0 -23 4 -17 9 -20 7 -12Z" fill="#ffcf56" />
            <path d="M0 13 L-8 10 -7 18 0 15 7 18 8 10Z" :fill="trim" />
            <circle cy="14" r="2" fill="#f9bf48" />
          </g>
          <g v-else-if="largeIndex || rank === 'A'" class="center">
            <path :d="suit" :transform="largeIndex ? 'translate(49 75) scale(1.7)' : 'translate(35 49) rotate(-3) scale(1.35)'" />
            <path v-if="!largeIndex" d="M27 64 L24 67 M42 35 L44 31 M48 37 L53 34" fill="none" stroke="#cf8d3f" stroke-width="1.5" />
          </g>
          <g v-else class="center">
            <path v-for="pos in spots[rank]" :key="pos" :d="suit" :transform="pos" />
          </g>
        </svg>
      </span>
      <CardBack v-else />
    </slot>
  </span>
</template>

<style scoped>
.playing-card { --ink: #29221b; position: relative; display: block; width: 100%; aspect-ratio: 5 / 7; overflow: hidden; border: 1.5px solid #30241c; border-radius: 9% / 6.5%; background: linear-gradient(160deg, var(--ivory), #f8f0df); color: var(--ink); container-type: inline-size; }
.playing-card { box-shadow: 0 2.5px 0 var(--ivory-edge), 0 5px 9px -3px rgba(38, 28, 16, .3), var(--lift-shadow, 0 0 #0000); }
.red { --ink: #c9381f; }
[data-theme='dark'] .playing-card { background: linear-gradient(160deg, #f1e9d9, #e4dac6); }
.dim { filter: brightness(.68) saturate(.75); }
.corner { position: absolute; inset: 0; pointer-events: none; }
.playing-card .corner .face { display: block; width: 100%; height: 100%; }
/* 密排时只保留左上角的手写点数与花色，避免相邻两张读成一张。 */
.covered .court, .covered .center, .covered .turned { display: none; }
</style>
