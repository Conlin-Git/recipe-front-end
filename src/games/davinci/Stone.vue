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
      <svg v-if="!notes.length" class="crest" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" /><path d="M8.5 9.5h23v23h-23zM20 5v30M8.5 9.5l23 23M31.5 9.5l-23 23M5 20h30" /><circle cx="20" cy="20" r="4.2" /></svg>
      <span v-else class="notes"><i v-for="x in notes.slice(0, notes.length > 4 ? 3 : 4)" :key="x">{{ x === JOKER ? '–' : x }}</i><i v-if="notes.length > 4">…</i></span>
      <span v-if="misses.length" class="misses"><s v-for="x in latest" :key="x">{{ x === JOKER ? '–' : x }}</s><i v-if="misses.length > latest.length">+{{ misses.length - latest.length }}</i></span>
    </template>
  </span>
</template>

<style scoped>
.stone { display: block; width: var(--w); height: calc(var(--w) * 1.36); border-radius: .3em; font-size: calc(var(--w) * .5); line-height: 1; text-align: center; user-select: none; }
.onyx { --ink: #f4e7c8; --line: #c9a45c; background: linear-gradient(158deg, #59606f 0, #2b2f39 34%, #17191f 100%); box-shadow: inset 0 0 0 1px #6d7484, inset 0 .07em 0 #ffffff59, inset 0 -.16em .3em #000b, 0 .2em 0 #08090c, 0 .22em 0 1px #4a4f5c, 0 .42em .5em #0007, var(--lift-shadow); }
.ivory { --ink: #2d2413; --line: #9b7836; background: linear-gradient(158deg, #fffefa 0, #f5ecd8 48%, #ddcfae 100%); box-shadow: inset 0 0 0 1px #cbb98f, inset 0 .07em 0 #fff, inset 0 -.16em .3em #a8905a66, 0 .2em 0 #b09c70, 0 .22em 0 1px #8f7d55, 0 .42em .5em #0005, var(--lift-shadow); }
.stone::before { content: ''; position: absolute; inset: .13em; border: 1px solid var(--line); border-radius: .2em; opacity: .38; }
.digit { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ink); font-family: Palatino, 'Palatino Linotype', 'Times New Roman', serif; font-size: 1.12em; font-variant-numeric: lining-nums tabular-nums; font-weight: 700; letter-spacing: -.04em; }
.onyx .digit { text-shadow: 0 -1px 0 #000, 0 1px 1px #fff3; }
.ivory .digit { text-shadow: 0 1px 0 #fff; }
.dash { width: .72em; height: .17em; border-radius: .09em; background: currentColor; box-shadow: 0 1px 0 #fff4; }
.crest { position: absolute; left: 50%; top: 50%; width: 1.36em; height: 1.36em; translate: -50% -50%; fill: none; stroke: var(--line); stroke-width: 1; opacity: .72; }
/* 底部留给猜错的数字时，纹章往上让一点 */
.crest:has(+ .misses) { top: 40%; width: 1.12em; height: 1.12em; }
.notes { position: absolute; inset: .22em .1em auto; display: flex; flex-wrap: wrap; justify-content: center; gap: .04em .24em; color: var(--ink); font-size: max(12px, .58em); font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.12; }
.notes i { min-width: 1.1em; font-style: normal; }
.misses { position: absolute; inset: auto 0 .22em; display: flex; justify-content: center; gap: 3px; color: var(--ink); font-size: max(11px, .4em); font-variant-numeric: tabular-nums; line-height: 1.1; }
/* 斜着划一道，数字本身仍然看得清 */
.misses s { padding: 1px 2px; background: linear-gradient(to top right, transparent 45%, #e5484d 45% 56%, transparent 56%); font-weight: 600; text-decoration: none; }
.misses i { font-style: normal; opacity: .75; }
/* 放倒：朝自己这边躺下，金边表示数字已经公开 */
.is-up { transform: perspective(8em) rotateX(40deg); transform-origin: 50% 100%; }
.is-up::before { border-width: 2px; opacity: 1; border-color: #e0ac4a; }
.is-up.onyx { background: linear-gradient(158deg, #4a4f5c, #2a2d36 60%, #22252d); }
</style>
