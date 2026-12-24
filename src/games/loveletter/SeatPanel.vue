<script setup lang="ts">
/** 一位玩家的座位：名字、徽章、手牌（牌背或我知道的牌）、保护与出局状态、打出过的牌。可以被选作目标时整块能点。 */
import { Eye, Heart, Shield } from 'lucide-vue-next'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { nameOfCard } from './data'
import MiniCard from './MiniCard.vue'
import RoleCard from './RoleCard.vue'
import type { Player } from './rules'

const props = defineProps<{
  seat: number
  name: string
  player: Player
  badges: number
  goal: number
  /** 正在行动 */
  active: boolean
  /** 自己的座位：手牌在旁边大卡显示，这里不重复 */
  own?: boolean
  /** 我确切知道他手里是这张 */
  known?: number | null
  /** 现在可以选他当目标 */
  can?: boolean
  /** 选目标时不能选他的原因 */
  why?: string
  /** 正在播放的状态：shield 刚打出侍女，out 刚出局，eye 正被神父看 */
  fx?: string
}>()
defineEmits<{ pick: [] }>()
/** 复盘全明牌时能看到手牌；平时只有看过的那张 */
const faces = () => (props.player.hand.length ? props.player.hand : Array.from({ length: props.player.count }, (_, i) => (i === 0 ? props.known ?? null : null)))
</script>

<template>
  <button
    type="button" class="seat" :class="[{ on: active, own, can, no: why, fallen: player.out }, fx && `fx-${fx}`]" :data-seat="seat" :tabindex="can ? 0 : -1" :aria-disabled="!can"
    :aria-label="`${name}，${badges} 枚徽章${player.out ? '，已出局' : player.safe ? '，侍女保护中' : ''}${can ? '，点一下选为目标' : ''}`" :data-tip="why ? `不能选${name}|${why}` : undefined" :data-tip-tap="why ? '' : undefined" @click="can && $emit('pick')"
  >
    <span v-if="!own" class="held" :class="{ spread: player.hand.length > 1 }" :data-hand="seat">
      <span v-for="(c, i) in faces()" :key="i" class="slot"><RoleCard :card="c" /></span>
      <span v-if="player.out" class="gone">出局</span>
      <i v-if="known && !player.hand.length && player.count" class="saw" :data-tip="`你知道他手里有${nameOfCard(known)}|他打出或换掉之后就不再显示`"><Eye :size="12" /></i>
    </span>
    <span class="who">
      <b>{{ name }}</b>
      <i v-if="player.safe" class="flag guarded"><Shield :size="12" /><span>保护中</span></i>
      <i v-if="own && player.out" class="flag lost">出局</i>
      <span class="hearts" :data-hearts="seat" :data-tip="`好感徽章 ${badges} 枚|集齐 ${goal} 枚赢得整场`"><Heart :size="13" fill="currentColor" /><RollingNumber :value="badges" /><small>/{{ goal }}</small><FloatingDelta class="rise" :value="badges" /></span>
    </span>
    <span class="pile" :data-pile="seat"><MiniCard v-for="(d, i) in player.pile" :key="i" class="tile" :card="d.card" :how="d.how" /><em v-if="!player.pile.length">还没出牌</em></span>
  </button>
</template>

<style scoped>
.seat { --mini: 38px; --slot: 36px; position: relative; display: grid; grid-template: 'held who' auto 'held pile' minmax(0, 1fr) / auto minmax(0, 1fr); gap: 3px 9px; width: 100%; min-width: 0; padding: 6px 8px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: color-mix(in srgb, var(--surface) 92%, transparent); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); font: inherit; text-align: left; cursor: default; container-type: inline-size; transition: border-color .2s, background-color .2s, box-shadow .25s, opacity .2s; }
.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d), 0 0 0 4px var(--accent-bg); }
.held { grid-area: held; position: relative; display: flex; align-items: center; justify-content: center; width: calc(var(--slot) + 4px); }
.slot { width: var(--slot); } .slot + .slot { margin-left: calc(var(--slot) * -.75); transform: translateY(3px) rotate(7deg); }
/* 复盘亮出两张时摊开，两个点数都看得见 */
.spread { width: calc(var(--slot) * 1.75); } .spread .slot + .slot { margin-left: calc(var(--slot) * -.28); }
.gone { display: grid; place-items: center; width: var(--slot); aspect-ratio: 360 / 520; border: 1.5px dashed var(--border-strong); border-radius: 5px; color: var(--text); font-size: 11.5px; font-weight: 600; }
.saw { position: absolute; right: -3px; top: 0; display: grid; place-items: center; width: 20px; height: 20px; border: 2px solid var(--surface); border-radius: 50%; background: var(--sky); color: var(--surface); }
.who { grid-area: who; display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 20px; }
.who b { overflow: hidden; font-size: 13.5px; font-weight: 650; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.flag { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; border-radius: 7px; background: var(--emerald-bg); color: var(--emerald); font-size: 11px; font-style: normal; font-weight: 600; line-height: 18px; }
.lost { background: var(--surface-3); color: var(--text); }
.hearts { position: relative; flex: none; display: inline-flex; align-items: center; gap: 3px; margin-left: auto; color: var(--rose); font-size: 14px; font-weight: 750; line-height: 1.4; } .hearts small { margin-left: -2px; color: var(--text); font-size: 11.5px; font-weight: 500; }
.hearts .rise { top: 8px; }
.pile { grid-area: pile; display: flex; gap: 3px; min-width: 0; min-height: calc(var(--mini) * 1.12); }
.pile em { align-self: center; color: var(--text-faint); font-size: 11.5px; font-style: normal; }
.fallen { border-style: dashed; background: transparent; box-shadow: none; } .fallen .who b { color: var(--text); text-decoration: line-through; text-decoration-color: var(--border-strong); } .fallen .tile { filter: saturate(.6); opacity: .78; }
.can { cursor: pointer; border-color: var(--accent); background: var(--surface); }
@media (prefers-reduced-motion: no-preference) { .can { animation: beckon 1.1s ease-in-out infinite alternate; } .tile { animation: drop-in .34s var(--ease-spring) backwards; } }
@keyframes beckon { from { box-shadow: 0 0 0 0 var(--accent-border); } to { box-shadow: 0 0 0 5px var(--accent-bg), 0 0 18px var(--accent-border); } }
@keyframes drop-in { from { opacity: 0; transform: translateY(-14px) rotate(-9deg) scale(1.2); } }
@media (hover: hover) { .can:hover { background: var(--accent-bg); } }
.can:active { transform: scale(.98); }
.no { opacity: .55; }
/* 侍女：抹茶色护住座位；神父：烛光扫过 */
.fx-shield::after, .fx-eye::after { content: ''; position: absolute; inset: -2px; border-radius: inherit; pointer-events: none; }
.fx-shield::after { border: 3px solid #52b386; box-shadow: inset 0 0 18px #7ec99b80; animation: halo .9s ease-out both; }
.fx-eye::after { background: radial-gradient(circle at 30px 50%, #f6d365b3, transparent 62%); animation: halo 1.1s ease-out both; }
.fx-out { animation: fall .55s var(--ease-out); }
@keyframes halo { 0% { opacity: 0; transform: scale(.96); } 30% { opacity: 1; transform: scale(1.02); } 100% { opacity: 0; transform: scale(1.03); } }
@keyframes fall { 20% { transform: translateX(-7px) rotate(-.8deg); } 45% { transform: translateX(6px) rotate(.7deg); } 70% { transform: translateX(-4px); } }

/* 自己的座位：没有手牌缩略 */
.own { grid-template: 'who' auto 'pile' minmax(0, 1fr) / minmax(0, 1fr); } .own .pile { flex-wrap: wrap; align-content: flex-start; } .own .tile { flex-shrink: 0; }
@container (max-width: 200px) { .guarded span { display: none; } }
/* 很窄：名字优先，目标数省掉，保护标记叠到手牌上 */
@container (max-width: 134px) { .hearts small { display: none; } .who { gap: 3px; } .who b { font-size: 12.5px; } .seat:not(.own) .guarded { position: absolute; left: 3px; bottom: 3px; z-index: 1; height: 19px; background: #2d7353; color: var(--ivory); } }
</style>
