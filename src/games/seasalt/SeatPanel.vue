<script setup lang="ts">
/** 对手的座位：累计分与目标线、手牌张数（亮牌时是牌面）、打出的对子。偷牌选人时整块能点。 */
import { Hand, Megaphone } from 'lucide-vue-next'
import { computed } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { KIND_NAME, kindOf, nameOf, PAIR_NAME, type PairKind, pairKind } from './data'
import SeaMini from './SeaMini.vue'

const props = defineProps<{
  seat: number; name: string; total: number; goal: number; count: number
  /** 看得见的手牌：喊了最后机会亮出来的，或复盘全明牌 */
  hand: number[]
  pairs: number[][]
  /** 我确切知道在他手里的牌，写进悬停说明 */
  known: number[]
  active: boolean
  caller: boolean
  /** 最后机会里还有一个回合没走 */
  due: boolean
  can: boolean
  /** 选人偷牌时，不能选他的原因 */
  why: string
}>()
defineEmits<{ pick: [] }>()
/** 同类对子叠在一起，右上角写几对 */
const stacks = computed(() => {
  const map = new Map<PairKind, number[][]>()
  for (const p of props.pairs) { const kind = pairKind(p[0]!, p[1]!)!; map.set(kind, [...(map.get(kind) ?? []), p]) }
  return [...map].map(([kind, list]) => ({ kind, list, tip: `${PAIR_NAME[kind]} ${list.length} 对|${list.map((p) => p.map(nameOf).join('、')).join('；')}` }))
})
const shownHand = computed(() => [...props.hand].sort((a, b) => a - b))
const handTip = computed(() => `手牌 ${props.count} 张|${props.known.length ? `你知道其中有${props.known.map(nameOf).join('、')}` : '看不到是什么牌'}`)
const aria = computed(() => `${props.name}，累计 ${props.total} 分，目标 ${props.goal} 分，手牌 ${props.count} 张，打出 ${props.pairs.length} 对${props.pairs.length ? `：${props.pairs.map((p) => p.map((c) => KIND_NAME[kindOf(c)]).join('配')).join('、')}` : ''}${props.can ? '。点一下偷他的牌' : ''}`)
</script>

<template>
  <button
    type="button" class="mate" :class="{ on: active, can, no: why, called: caller }" :data-seat="seat" :tabindex="can ? 0 : -1" :aria-disabled="!can" :aria-label="aria"
    :data-tip="why ? `不能偷${name}|${why}` : undefined" :data-tip-tap="why ? '' : undefined" @click="can && $emit('pick')"
  >
    <span class="top"><b>{{ name }}</b><i v-if="caller" class="tag loud"><Megaphone :size="11" />喊牌</i><i v-else-if="due" class="tag">还有一回合</i>
      <span class="sum"><RollingNumber :value="total" /><small>/{{ goal }}</small><FloatingDelta class="rise" :value="total" /></span></span>
    <span class="track" aria-hidden="true"><i :style="{ width: `${Math.min(100, (total / goal) * 100)}%` }" /></span>
    <span class="cards">
      <span class="held" :data-hand="seat" :data-tip="hand.length ? undefined : handTip">
        <template v-if="shownHand.length"><SeaMini v-for="c in shownHand" :key="c" :card="c" /></template>
        <template v-else><span class="backs" aria-hidden="true"><i v-for="n in Math.min(count, 5)" :key="n" /></span><em><Hand :size="13" aria-hidden="true" />{{ count }} 张</em></template>
      </span>
      <span class="laid" :data-table="seat">
        <span v-for="s in stacks" :key="s.kind" class="stack" :data-tip="s.tip"><SeaMini :card="s.list[0]![0]!" /><SeaMini class="second" :card="s.list[0]![1]!" /><i v-if="s.list.length > 1" class="times">×{{ s.list.length }}</i></span>
      </span>
    </span>
  </button>
</template>

<style scoped>
.mate { --mini: 27px; position: relative; display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 5px; width: 100%; min-width: 0; min-height: 0; padding: 7px 10px 8px; border: 1.500px solid var(--border-strong); border-radius: 14px; background: color-mix(in srgb, var(--surface) 92%, transparent); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font: inherit; text-align: left; cursor: default; container-type: inline-size; transition: border-color .2s, box-shadow .25s, opacity .2s, background-color .2s; }
.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d), 0 0 0 3px var(--accent-soft); }
.called { border-color: var(--brass); }
.top { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 20px; }
.top b { flex: 0 1 auto; min-width: 0; overflow: hidden; font-size: 13.500px; font-weight: 650; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.tag { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; border-radius: 6px; background: var(--sky-bg); color: var(--sky); font-size: 11px; font-style: normal; font-weight: 600; line-height: 18px; } .loud { background: #b84c18; color: var(--ivory); }
.sum { position: relative; flex: none; display: inline-flex; align-items: baseline; margin-left: auto; font-size: 16px; font-weight: 750; line-height: 1.250; } .sum small { color: var(--text); font-size: 11.500px; font-weight: 500; } .sum .rise { top: 14px; }
.track { display: block; height: 5px; overflow: hidden; border-radius: 3px; background: var(--surface-3); } .track i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #7fb8b2, #4a9a94); transition: width .6s var(--ease-out); }
.cards { display: flex; align-items: center; gap: 10px; min-width: 0; min-height: 40px; }
.held { flex: 0 1 auto; display: flex; align-items: center; gap: 6px; min-width: 0; } .held .sea-mini { --mini: 23px; } .held:has(.sea-mini) { flex-wrap: wrap; gap: 2px; max-height: 68px; overflow-y: auto; }
.held em { display: inline-flex; align-items: center; gap: 3px; font-size: 12.500px; font-style: normal; font-weight: 600; white-space: nowrap; } .held em svg { color: var(--text); }
.backs { display: flex; } .backs i { width: 17px; height: 24px; border: 1px solid #211b16; border-radius: 3px; background: radial-gradient(circle at 50% 50%, #fffdf7 0 2.500px, transparent 3px), linear-gradient(135deg, #5caaa3 50%, #4a9a94 50%); } .backs i + i { margin-left: -10px; } .backs:empty { width: 17px; height: 24px; border: 1.500px dashed var(--border-strong); border-radius: 3px; }
.laid { flex: 1; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 7px; min-width: 0; }
.stack { position: relative; display: flex; } .stack .second { margin-left: calc(var(--mini) * -.42); }
.times { position: absolute; right: -5px; top: -5px; min-width: 18px; padding: 0 3px; border-radius: 7px; background: var(--text-h); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 700; line-height: 16px; text-align: center; }
.can { cursor: pointer; border-color: #e0a52e; background: var(--surface); }
@media (prefers-reduced-motion: no-preference) { .can { animation: beckon 1s ease-in-out infinite alternate; } }
@keyframes beckon { from { box-shadow: 0 0 0 0 #f6d36566; } to { box-shadow: 0 0 0 5px #f6d36555, 0 0 18px #f0b42999; } }
.no { opacity: .55; }
/* 手机上矮一点 */
@container sea (max-width: 560px) { .mate { --mini: 22px; gap: 4px; padding-block: 5px 6px; } .cards { min-height: 31px; } }
@container sea (max-height: 479px) { .mate { --mini: 19px; gap: 2px; padding: 3px 9px 4px; } .cards { min-height: 27px; } .laid .sea-mini, .held .sea-mini { --mini: 19px; } .held:has(.sea-mini) { max-height: 28px; } }
/* 横屏复盘：每人只留一行 */
@container sea (min-width: 520px) and (max-height: 210px) { .mate { grid-template: 'top cards' minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 6px; min-height: 34px; padding-block: 0; } .track { display: none; } .held:has(.sea-mini) { flex-wrap: nowrap; overflow: auto hidden; } }
/* 三名对手挤在手机一行里：牌背省掉，对子只留一张 */
@container (max-width: 190px) { .backs, .stack .second { display: none; } .cards { gap: 6px; } .laid { gap: 4px 6px; } .laid .sea-mini { --mini: 21px; } .tag:not(.loud) { display: none; } }
@container (max-width: 120px) { .sum small, .loud svg { display: none; } .top { gap: 4px; } .top b { font-size: 12.500px; } .held em svg { display: none; } }
</style>
