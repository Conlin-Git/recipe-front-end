<script setup lang="ts">
/**
 * 一块立牌。看不到数字时露出背面的纹章，看得到时刻着数字；亮出后向前放倒，镶一圈金边。
 * 宽度由外面的 --w 决定，内部尺寸全部用 em，飞行动效的副本离开容器也不会变形。
 */
import { computed } from 'vue'
import { JOKER, type Color } from './rules'

const props = withDefaults(defineProps<{
  c: Color
  n: number | null
  up?: boolean
  /** 自己记的可能数字 */
  notes?: number[]
  /** 大家已经猜错过的数字 */
  misses?: number[]
  /** 牌面最多写几个猜错的数字 */
  room?: number
}>(), { notes: () => [], misses: () => [], room: 2 })
/** 写不下时留出位置给「+几」 */
const latest = computed(() => (props.misses.length > props.room ? props.misses.slice(1 - props.room) : props.misses))
</script>

<template>
  <span class="stone card-lift" :class="[c ? 'ivory' : 'onyx', { 'is-up': up }]">
    <b v-if="n !== null" class="digit"><i v-if="n === JOKER" class="dash" />{{ n === JOKER ? '' : n }}</b>
    <template v-else>
      <svg v-if="!notes.length" class="crest" viewBox="0 0 40 40" aria-hidden="true"><rect x="6" y="6" width="28" height="28" rx="7" /><rect x="10" y="10" width="20" height="20" rx="4.5" /><path d="M20 13.2v3M13.8 17.2h12.400M18.3 17.200q0 6.4-4.3 9.200M17.8 21h6.600q-.2 4.6-1.5 5.3-.9.5-2.9-.2" /></svg>
      <span v-else class="notes"><i v-for="x in notes.slice(0, notes.length > 4 ? 3 : 4)" :key="x">{{ x === JOKER ? '–' : x }}</i><i v-if="notes.length > 4">…</i></span>
      <span v-if="misses.length" class="misses"><s v-for="x in latest" :key="x">{{ x === JOKER ? '–' : x }}</s><i v-if="misses.length > latest.length">+{{ misses.length - latest.length }}</i></span>
    </template>
  </span>
</template>

<style scoped>
.stone { display: block; width: var(--w); height: calc(var(--w) * 1.36); border-radius: .3em; font-size: calc(var(--w) * .5); line-height: 1; text-align: center; user-select: none; }
/* 牌面一圈墨线，下面 .2em 是牌的厚度，底边再收一道墨线 */
.onyx { --num: #fdf0d2; --line: #c9a878; --groove: 0 -.045em 0 #0d0b09, 0 .035em 0 #8c7d6c; --rim: #211b16; background: linear-gradient(158deg, #5c5046 0, #3b322b 36%, #2a231d 100%); box-shadow: inset 0 0 0 1.5px var(--rim), inset 0 .1em 0 #8c7d6c66, 0 .2em 0 #171210, 0 .22em 0 1.5px #211b16, 0 .42em .5em #26180c80, var(--lift-shadow); }
.ivory { --num: #211b16; --line: #a5824a; --groove: 0 .045em 0 #fffdf7, 0 -.025em 0 #211b1666; background: linear-gradient(158deg, #fffdf7 0, #f8f0e0 48%, #ebdfc8 100%); box-shadow: inset 0 0 0 1.5px #211b16, inset 0 .1em 0 #fffdf7, 0 .2em 0 #d6c4a0, 0 .22em 0 1.5px #211b16, 0 .42em .5em #26180c66, var(--lift-shadow); }
/* 夜里黑牌的边提亮，不然会融进深色桌面 */
[data-theme='dark'] .onyx { --rim: #75675a; }
[data-theme='dark'] .ivory { background: linear-gradient(158deg, #efe6d5 0, #e4d9c4 48%, #d3c5a9 100%); }
.stone::before { content: ''; position: absolute; inset: .15em; border: 1px solid var(--line); border-radius: .2em; opacity: .42; }
.digit { position: absolute; inset: 0; display: grid; place-items: center; color: var(--num); font-family: Palatino, 'Palatino Linotype', 'Times New Roman', serif; font-size: 1.12em; font-variant-numeric: lining-nums tabular-nums; font-weight: 700; letter-spacing: -.04em; text-shadow: var(--groove); }
.dash { width: .72em; height: .17em; border-radius: .09em; background: currentColor; box-shadow: var(--groove); }
.crest { position: absolute; left: 50%; top: 50%; width: 1.36em; height: 1.36em; translate: -50% -50%; fill: none; stroke: var(--line); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; opacity: .85; }
/* 底部留给猜错的数字时，纹章往上让一点 */
.crest:has(+ .misses) { top: 40%; width: 1.12em; height: 1.12em; }
.notes { position: absolute; inset: .22em .1em auto; display: flex; flex-wrap: wrap; justify-content: center; gap: .04em .24em; color: var(--num); font-size: max(12px, .58em); font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.12; }
.notes i { min-width: 1.1em; font-style: normal; }
.misses { position: absolute; inset: auto 0 .22em; display: flex; justify-content: center; gap: 3px; color: var(--num); font-size: max(11px, .4em); font-variant-numeric: tabular-nums; line-height: 1.1; }
/* 斜着划一道，数字本身仍然看得清 */
.misses s { padding: 1px 2px; background: linear-gradient(to top right, transparent 45%, #d94a2b 45% 56%, transparent 56%); font-weight: 600; text-decoration: none; }
.misses i { font-style: normal; opacity: .75; }
/* 放倒：朝自己这边躺下，金边表示数字已经公开 */
.is-up { transform: perspective(8em) rotateX(40deg); transform-origin: 50% 100%; }
.is-up::before { border-width: 2px; opacity: 1; border-color: #d99a35; }
.is-up.onyx { background: linear-gradient(158deg, #54483e, #382f28 60%, #2c251f); }
</style>
