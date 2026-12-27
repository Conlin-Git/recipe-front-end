<script setup lang="ts">
/** 一局结算：逐人亮牌，得分一项一项加上去。不计分的项目画掉。局间等真人确认，多人时带倒计时。 */
import { Check, Minimize2, Sailboat } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { reducedMotion } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { GROUP_NAME, type Group } from './data'
import { cardsOf, DRAIN_AT, scoreOf, type SeaState, sumOf } from './rules'
import SeaMini from './SeaMini.vue'

const props = defineProps<{ s: SeaState; nameOf: (seat: number) => string; /** 逐项播放；复盘和重连后直接显示结果 */ animate: boolean; canGo: boolean; clock: () => number; waiting: string }>()
const emit = defineEmits<{ go: []; fold: [] }>()
const r = computed(() => props.s.recap!)
const over = computed(() => props.s.phase === 'over')
const blank = computed(() => r.value.how === 'void')
const title = computed(() => {
  const who = r.value.caller === null ? '' : props.nameOf(r.value.caller)
  switch (r.value.how) {
    case 'void': return '牌堆摸空，本局作废'
    case 'drain': return '又一次摸空，按牌面分结算'
    case 'stop': return `${who}喊了立刻停`
    case 'mermaid': return `${who}集齐四张美人鱼`
    default: return `${who}的${r.value.early ? '抢先喊停' : '最后机会'}${r.value.success ? '赌赢了' : '没赌赢'}`
  }
})
const text = computed(() => {
  switch (r.value.how) {
    case 'void': return `没人喊停，谁都不得分。连续作废 ${props.s.voids} 局${props.s.voids + 1 >= DRAIN_AT ? '，下一局再摸空就按牌面分结算' : ''}`
    case 'drain': return '连续作废到了上限，所有人都得牌面分'
    case 'stop': return '所有人都得自己的牌面分'
    case 'mermaid': return '不用再比分，直接赢得整场'
    default: return r.value.success ? '喊的人得牌面分加花色奖励，其他人只得花色奖励' : '喊的人只得花色奖励，其他人得牌面分'
  }
})
interface Chip { label: string; points: number; counted: boolean }
/** 喊的人排最前，其余按本局得分从高到低 */
const rows = computed(() => props.s.totals.map((total, seat) => {
  const cards = [...cardsOf(props.s, seat)].sort((a, b) => a - b), hidden = props.s.counts[seat]! > props.s.hands[seat]!.length, score = scoreOf(cards), gain = r.value.gains[seat]!
  const faces = (['pair', 'set', 'mult', 'mermaid'] as Group[]).filter((g) => score.parts[g]), full = r.value.how !== 'last' || (seat === r.value.caller) === r.value.success
  const chips: Chip[] = hidden || r.value.how === 'mermaid' ? [] : faces.map((g) => ({ label: GROUP_NAME[g], points: score.parts[g], counted: full }))
  if (r.value.how === 'last') chips.push({ label: `花色 ${score.bonusColor}`, points: score.bonus, counted: gain.bonus > 0 })
  return { seat, cards, hidden, chips, face: score.points, gain: sumOf(gain), total }
}).sort((a, b) => Number(b.seat === r.value.caller) - Number(a.seat === r.value.caller) || b.gain - a.gain))

// ---- 逐步播放：每一行先亮牌，再把每一项加上去 ----
const beats = computed(() => rows.value.reduce((n, row) => n + 1 + row.chips.length, 0))
const beat = ref(0)
const startOf = (i: number) => rows.value.slice(0, i).reduce((n, row) => n + 1 + row.chips.length, 0)
const opened = (i: number) => beat.value > startOf(i)
const lit = (i: number, k: number) => beat.value > startOf(i) + 1 + k
const running = (i: number) => rows.value[i]!.chips.reduce((sum, c, k) => sum + (c.counted && lit(i, k) ? c.points : 0), 0)
const finished = computed(() => beat.value >= beats.value)
let ticker: ReturnType<typeof setInterval> | undefined
function finish() { clearInterval(ticker); beat.value = beats.value }
const left = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => { left.value = props.s.restUntil ? Math.max(0, Math.ceil((props.s.restUntil - props.clock()) / 1000)) : 0 }
onMounted(() => {
  tick()
  timer = setInterval(tick, 500)
  if (!props.animate || blank.value || document.hidden || reducedMotion()) { finish(); return }
  ticker = setInterval(() => { beat.value++; if (finished.value) { clearInterval(ticker); play('success') } else play('combo', beat.value % 8) }, Math.min(430, 5200 / beats.value))
})
watch(() => props.s, () => { if (!props.animate) finish() })
onBeforeUnmount(() => { clearInterval(ticker); clearInterval(timer) })
</script>

<template>
  <div class="cover" @click="finish">
    <section class="recap" aria-live="polite">
      <header>
        <span class="seal"><Sailboat :size="22" /></span>
        <div><h3>{{ title }}</h3><p>第 {{ s.round }} 局 · {{ text }}</p></div>
        <button type="button" class="fold" aria-label="收起，看牌桌" data-tip="收起，看看牌桌" @click.stop="emit('fold')"><Minimize2 :size="17" /></button>
      </header>
      <ul v-if="!blank">
        <li v-for="(row, i) in rows" :key="row.seat" :class="{ best: over && s.winners.includes(row.seat) }">
          <div class="who"><b>{{ nameOf(row.seat) }}</b><small v-if="r.how === 'last'">牌面 {{ row.face }} 分</small><span class="got">+<RollingNumber :value="finished ? row.gain : running(i)" /></span><span class="all">累计 <RollingNumber :value="finished ? row.total : row.total - row.gain" />/{{ s.goal }}</span></div>
          <div class="cards" :class="{ closed: !opened(i) }"><SeaMini v-for="(c, k) in row.cards" :key="c" :card="c" :style="{ '--i': k }" /><span v-if="row.hidden" class="secret">手牌没有亮出</span></div>
          <div class="chips"><span v-for="(c, k) in row.chips" :key="c.label" class="bit" :class="{ on: lit(i, k), out: !c.counted }">{{ c.label }}<b>{{ c.points }}</b></span><span v-if="!row.chips.length && !row.hidden && r.how !== 'mermaid'" class="bit on">没有得分的牌</span></div>
        </li>
      </ul>
      <footer v-if="!over"><UiButton v-if="canGo" variant="primary" data-ready @click.stop="emit('go')"><Check :size="17" />下一局</UiButton><p v-else>{{ waiting }}</p><small v-if="left" class="num">{{ left }} 秒后自动开始</small></footer>
    </section>
  </div>
</template>

<style scoped>
.cover { position: absolute; z-index: 24; inset: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 56%, transparent); }
.recap { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; width: min(560px, 100%); max-height: 100%; padding: 14px 16px; border: 1.500px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
header { display: flex; align-items: center; gap: 12px; } header > div { flex: 1; min-width: 0; } h3 { font-size: 16.500px; line-height: 1.4; } header p { font-size: 13px; line-height: 1.5; }
.seal { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border-radius: 12px; border: 1.500px solid var(--ink); background: linear-gradient(135deg, #5caaa3 50%, #3d8580 50%); box-shadow: 0 2px 0 #2c625e; color: var(--ivory); }
.fold { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text); }
ul { display: grid; align-content: start; gap: 8px; min-height: 0; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
li { --mini: 26px; display: grid; gap: 7px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 13px; background: var(--surface-2); } .best { background: var(--amber-bg); }
.who { display: flex; align-items: baseline; gap: 8px; min-width: 0; } .who > b { min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14.500px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; } .who small { flex: none; font-size: 12px; }
.got { flex: none; margin-left: auto; color: var(--emerald); font-size: 18px; font-weight: 800; line-height: 1.2; } .all { flex: none; min-width: 82px; font-size: 12.500px; text-align: right; }
.cards { display: flex; flex-wrap: wrap; gap: 3px; min-height: 36px; transition: opacity .3s; } .closed { opacity: 0; } .secret { align-self: center; font-size: 12.500px; }
.chips { display: flex; flex-wrap: wrap; gap: 5px; min-height: 24px; }
.bit { display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; border-radius: 8px; background: var(--surface); color: var(--text-h); font-size: 12px; line-height: 24px; opacity: .16; transition: opacity .25s, scale .3s var(--ease-spring); scale: .92; } .on { opacity: 1; scale: 1; } .out { color: var(--text); text-decoration: line-through; } .out.on { opacity: .62; }
footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px; min-height: 44px; } footer p { color: var(--text-h); font-size: 14px; } footer small { font-size: 12.500px; }
@media (prefers-reduced-motion: no-preference) { .cover { animation: veil .2s backwards; } .recap { animation: arrive .36s var(--ease-spring) backwards; } .cards:not(.closed) .sea-mini { animation: flip .32s calc(min(var(--i), 12) * 22ms) var(--ease-spring) backwards; } }
@keyframes veil { from { opacity: 0; } } @keyframes arrive { from { opacity: 0; transform: scale(.92) translateY(18px); } } @keyframes flip { from { opacity: 0; transform: rotateY(90deg); } }
/* 手机横屏：下一局放到标题行，名单排两列 */
@container (max-height: 420px) { .cover { padding: 6px; } .recap { grid-template: 'head foot' auto 'list list' minmax(0, 1fr) / minmax(0, 1fr) auto; width: min(760px, 100%); gap: 6px 10px; padding: 8px 12px; } header { grid-area: head; } ul { grid-area: list; grid-template-columns: 1fr 1fr; } footer { grid-area: foot; } li { --mini: 22px; gap: 4px; padding: 6px 10px; } .cards { min-height: 30px; } .seal { display: none; } }
</style>
