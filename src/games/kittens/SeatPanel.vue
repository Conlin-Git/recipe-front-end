<script setup lang="ts">
/** 对手座位：牌背、张数、要连续进行几个回合、是否出局。可以被选为目标时整块可点。 */
import { Crosshair, Skull } from 'lucide-vue-next'
import type { Seat } from '../core/types'
import { kindOf } from './data'
import KittyCard from './KittyCard.vue'

defineProps<{
  seat: Seat
  name: string
  count: number
  alive: boolean
  /** 正在行动 */
  on: boolean
  /** 还要进行几个回合；不是他的回合为 0 */
  turns: number
  attacked: boolean
  next: boolean
  aim: 'can' | 'no' | null
  why: string
  /** 复盘全明牌时的手牌 */
  open: number[]
}>()
const emit = defineEmits<{ pick: [] }>()
</script>

<template>
  <component :is="aim ? 'button' : 'article'" class="kitty-seat" :type="aim ? 'button' : undefined" :class="{ on, out: !alive, can: aim === 'can', no: aim === 'no' }" :data-seat="seat" :aria-disabled="aim === 'no' || undefined" :data-tip="aim === 'no' ? why : undefined" :data-tip-tap="aim === 'no' ? '' : undefined" @click="aim === 'can' && emit('pick')">
    <span v-if="open.length" class="faces"><span v-for="id in open" :key="id"><KittyCard :kind="kindOf(id)" mini /></span></span>
    <span v-else class="backs">
      <template v-if="alive"><span v-for="i in Math.min(6, count)" :key="i" :style="{ '--i': i - (Math.min(6, count) + 1) / 2 }"><KittyCard :kind="null" /></span></template>
      <Skull v-else class="bones" :size="26" aria-hidden="true" />
    </span>
    <span class="who">{{ name }}</span>
    <span class="info">
      <b v-if="alive" class="num">{{ count }} 张</b><b v-else>出局</b>
      <em v-if="turns > 1 || (turns && attacked)" class="more"><i>还要 </i>{{ turns }} 回合</em>
      <em v-else-if="on">行动中</em>
      <em v-else-if="next">下家</em>
    </span>
    <Crosshair v-if="aim === 'can'" class="sight" :size="20" aria-hidden="true" />
  </component>
</template>

<style scoped>
.kitty-seat { position: relative; flex: 0 1 150px; display: grid; justify-items: center; align-content: start; gap: 2px; min-width: 0; padding: 7px 5px 6px; border: 2px solid var(--border); border-radius: 15px; background: color-mix(in srgb, var(--surface) 86%, transparent); box-shadow: 0 2px 0 var(--edge-3d); color: inherit; font: inherit; transition: border-color .2s, box-shadow .2s, filter .4s, opacity .4s; }
.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d), 0 0 0 3px var(--accent-bg); }
.backs { position: relative; display: flex; align-items: center; justify-content: center; height: 33px; }
.backs > span { width: 23px; margin: 0 -7px; transform: rotate(calc(var(--i) * 6deg)) translateY(calc(var(--i) * var(--i) * .6px)); transform-origin: 50% 120%; }
.faces { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; max-height: 70px; overflow-y: auto; scrollbar-width: none; } .faces > span { width: 22px; }
.who { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 13px; font-weight: 600; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.info { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1px 5px; color: var(--text); font-size: 12px; line-height: 1.4; white-space: nowrap; }
.info b { font-weight: 650; } .more i { font-style: normal; } .info em { padding: 0 5px; border-radius: 6px; background: var(--surface-3); font-size: 11px; font-style: normal; }
.on .info em { background: var(--accent-bg); color: var(--accent); } .info .more, .on .info .more { background: #b84c18; color: var(--ivory); font-weight: 650; }
.out { filter: grayscale(1); opacity: .52; } .bones { color: var(--text); }
.can { border-color: #d9682a; background: var(--surface); cursor: pointer; }
.no { opacity: .5; cursor: not-allowed; }
.sight { position: absolute; top: 5px; right: 5px; color: #d9682a; }
@media (prefers-reduced-motion: no-preference) { .can { animation: aimed .7s ease-in-out infinite alternate; } @keyframes aimed { to { box-shadow: 0 0 0 5px #d9773c40; } } }
@media (hover: hover) { .can:hover { transform: translateY(-2px); } }
@container (min-width: 700px) and (min-height: 480px) { .kitty-seat { flex-basis: 168px; gap: 2px; padding: 9px 10px 8px; } .backs { height: 46px; } .backs > span { width: 31px; margin: 0 -9px; } .who { font-size: 14px; } .info { font-size: 13px; } .info em { font-size: 12px; } .faces > span { width: 28px; } .faces { max-height: 84px; } }
/* 手机竖屏：张数压在牌背上，标记单独一行，座位不长高 */
@container (max-width: 539.98px) { .kitty-seat { padding: 6px 3px 5px; } .info { display: grid; min-height: 17px; } .info b.num { position: absolute; top: 25px; left: 50%; padding: 0 7px; border-radius: 9px; background: #211b16d9; color: var(--ivory); font-size: 11.5px; line-height: 17px; translate: -50% 0; } .info em { line-height: 17px; } .faces { max-height: 52px; } .faces > span { width: 17px; } .faces ~ .info b.num { display: none; } .sight { top: 2px; right: 2px; } }
/* 手机横屏：只留名字和一行状态 */
@container (min-width: 540px) and (max-height: 479.98px) { .kitty-seat { gap: 0; min-height: 42px; padding: 2px 3px; border-radius: 11px; } .backs { display: none; } .faces { flex-wrap: nowrap; max-height: 26px; } .faces > span { width: 16px; } .who { font-size: 12px; } .info { flex-wrap: nowrap; gap: 3px; font-size: 11px; } .info em { padding: 0 4px; } .more i { display: none; } .sight { top: 1px; right: 1px; width: 15px; height: 15px; } }
@container (max-height: 199.98px) { .faces { display: none; } }
</style>
