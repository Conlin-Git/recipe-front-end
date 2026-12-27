<script setup lang="ts">
/** 一条线顶端的小牌子：当前净分（负红正绿）、倍数徽章、离回本还差多少；没开的线显示地貌名。 */
import { computed } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { signed } from './art'
import { BONUS, COST, LONG, routeScore, valueOf, campColor, type LostState, TERRAINS } from './rules'
import TerrainIcon from './TerrainIcon.vue'

const props = defineProps<{ state: LostState; seat: number; cards: number[]; color: number; owner: string; /** 刚刚从负分翻正，闪一下 */ turned?: boolean }>()
const s = computed(() => routeScore(props.state, props.seat, props.cards))
const terrain = computed(() => TERRAINS[props.color]!)
/** 还要多少点数字才回本 */
const short = computed(() => Math.ceil(-s.value.net / s.value.times))
const camp = computed(() => props.color === campColor(props.state))
const streak = computed(() => {
  const { digits, camp: won } = s.value, end = digits.at(-1)
  if (won) return '驿 +' + won
  if (!end) return '驿路'
  if (end === 10) return '驿止'
  return (digits.at(-2) === end-1 ? (end-1) + '·' : '') + end + '→' + (end+1)
})
const note = computed(() => (s.value.net < 0 ? `差 ${short.value} 回本` : s.value.count >= LONG ? `满八 +${BONUS}` : `${s.value.count}/${LONG} 张`))
const surveyed = computed(() => {
  const change = props.state.surveys?.[props.seat]
  return change && props.cards.includes(change.card) ? '。勘测 ' + valueOf(change.card) + '→' + (valueOf(change.card) + change.shift) : ''
})
const tip = computed(() => {
  const { count, sum, wagers, times, bonus, net } = s.value, head = `${props.owner}的${terrain.value.name}线`
  if (!count) return `${head}，还没开|放下第一张就先欠 ${COST} 分，之后把数字加回来`
  return `${head}，净分 ${signed(net)}|（数字和 ${sum} − ${COST}）${wagers ? ` × ${times}，押注 ${wagers} 张` : ''}${bonus ? `，满 ${LONG} 张再加 ${BONUS}` : `，再放 ${LONG - count} 张有 ${BONUS} 分奖励`}`
})
</script>

<template>
  <span class="line-chip" :class="[s.count ? (s.net < 0 ? 'owing' : 'earning') : 'closed', { turned, long: s.count >= LONG }]" :data-tip="tip + surveyed + (camp ? '。补给驿路连续三个相邻数字另加 ' + state.camp + ' 分，不乘押注倍数。' : '')" data-tip-tap tabindex="0">
    <template v-if="s.count"><span class="net"><RollingNumber :value="s.net" :format="signed" /><b v-if="s.wagers" class="times">×{{ s.times }}</b></span><small>{{ camp ? streak : note }}</small></template>
    <template v-else><TerrainIcon class="glyph" :color="color" /><small>{{ camp ? terrain.name + '驿' : terrain.name }}</small></template>
    <FloatingDelta :value="s.net" />
  </span>
</template>

<style scoped>
.line-chip { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 0; height: var(--chip-h); padding: 0 2px; border-radius: 9px; background: var(--surface); box-shadow: inset 0 0 0 1.500px var(--border-strong); color: var(--text); line-height: 1.2; white-space: nowrap; transition: background-color .3s, box-shadow .3s; }
.net { display: flex; align-items: center; justify-content: center; gap: 3px; font-size: var(--net); letter-spacing: -.02em; font-weight: 800; }
.times { padding: 1px 3px; border-radius: 6px; background: #e9b13c; color: #3a2603; font-size: max(11px, .72em); font-weight: 800; }
small { font-size: var(--note); }
.closed { flex-direction: row; gap: 5px; background: transparent; box-shadow: none; }
.glyph { color: color-mix(in srgb, var(--deep) 72%, var(--text-h)); font-size: 15px; }
.owing { background: color-mix(in srgb, var(--danger) 9%, var(--surface)); box-shadow: inset 0 0 0 1.500px color-mix(in srgb, var(--danger) 42%, transparent); } .owing .net { color: var(--danger); }
.earning { background: color-mix(in srgb, var(--success) 11%, var(--surface)); box-shadow: inset 0 0 0 1.500px color-mix(in srgb, var(--success) 48%, transparent); } .earning .net { color: var(--success); }
.long { box-shadow: inset 0 0 0 1.500px #d99c26; } .long small { color: var(--warning); font-weight: 700; }
@media (prefers-reduced-motion: no-preference) { .turned { animation: turn .9s var(--ease-out) backwards; } }
@keyframes turn { 0% { background: var(--danger); transform: rotateX(80deg); } 45% { background: #a9d39a; box-shadow: 0 0 0 6px color-mix(in srgb, var(--success) 45%, transparent), 0 0 26px var(--success); transform: rotateX(0) scale(1.1); } }
@container lostcities (max-height: 200px) { small, .glyph { display: none; } .closed small { display: inline; } .line-chip { border-radius: 6px; } }
</style>
