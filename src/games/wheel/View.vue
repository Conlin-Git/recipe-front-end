<script setup lang="ts">
import { Plus, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { celebrate, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { fractions, nextPool, hostOf, lastOne, quota, type WheelAction, type WheelItem, type WheelState } from './engine'
import { award } from '../../utils/trophies'

const props = defineProps<{ session: GameSession<WheelState, WheelAction>; conn: RoomConnection | null }>()
const COLORS = ['#d94a2b', '#e0a83f', '#2d7353', '#2d6699', '#e66487', '#8c6239', '#4a9a94', '#8a5a7c']
const IDEAS = ['火锅', '烧烤', '日料', '湘菜', '披萨', '麻辣烫', '在家做饭', '看电影', '桌游吧', 'KTV', '逛公园', '打羽毛球']
const s = computed(() => props.session.state)
const seated = computed(() => props.session.mySeat !== null && props.session.mode !== 'replay')
const mine = computed(() => s.value.items.filter((i) => i.seat === props.session.mySeat))
const lone = computed(() => lastOne(s.value))
const full = computed(() => mine.value.length >= quota(s.value))
const ideas = computed(() => IDEAS.filter((t) => !s.value.items.some((i) => i.text === t)).slice(0, 6))
const text = ref('')
const spinning = ref(false)
const winner = ref<WheelItem | null>(null)
const angle = ref(0)
const flap = ref(0)
let raf = 0

/** 转动期间盘面固定为起转那一刻的选项：中途有人加选项会改变每片大小，指针就停不到结果上了 */
const frozen = shallowRef<WheelItem[] | null>(null)
const spinPool = (state: WheelState) => state.items.filter(i => i.id !== state.spin?.skipped)
const disc = computed(() => frozen.value ?? spinPool(s.value))
const angles = computed(() => {
  let start = 0
  return fractions(disc.value, s.value.options.xEqualSeats).map(part => {
    const from = start, size = part * 360
    start += size
    return { from, size, to: start }
  })
})
const slice = computed(() => 360 / Math.max(1, disc.value.length))
const polar = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}` }
// 相邻两片（含首尾相接处）不撞色
const colorAt = (i: number, total: number) => COLORS[i === total - 1 && i % COLORS.length === 0 && i > 0 ? 3 : i % COLORS.length]!
const list = computed(() => {
  const pool = spinning.value ? disc.value : nextPool(s.value)
  const shares = fractions(pool, s.value.options.xEqualSeats)
  return s.value.items.map((item, i) => {
    const index = pool.findIndex(x => x.id === item.id)
    const share = index < 0 ? '本轮休息' : Number((shares[index]! * 100).toFixed(2)) + '%'
    const at = disc.value.findIndex(x => x.id === item.id)
    const color = colorAt(at < 0 ? i : at, disc.value.length)
    return { item, share, color }
  })
})
const paths = computed(() => disc.value.map((item, i) => {
  const { from, to, size } = angles.value[i]!
  return { item, color: colorAt(i, disc.value.length), mid: from + size / 2, d: disc.value.length === 1 ? 'M100 4A96 96 0 1 1 99.9 4Z' : `M100 100L${polar(from, 96)}A96 96 0 ${size > 180 ? 1 : 0} 1 ${polar(to, 96)}Z` }
}))
const fontSize = computed(() => Math.min(11, Math.max(5.6, slice.value * 0.34)))
/** 指针在正上方：让第 index 片的 offset 处停在 0° */
const rest = (index: number, offset: number) => -(angles.value[index]!.from + offset * angles.value[index]!.size)
const mod = (v: number) => ((v % 360) + 360) % 360

function spin(state: WheelState) {
  const info = state.spin!
  frozen.value = spinPool(state) // 先换成这次的盘面再算落点：上一次可能还没播完，每片大小不一样
  const index = disc.value.findIndex((i) => i.id === info.id)
  const from = angle.value
  const total = info.turns * 360 + mod(rest(index, info.offset) - from)
  cancelAnimationFrame(raf)
  winner.value = null
  spinning.value = true
  const done = () => {
    spinning.value = false
    flap.value = 0
    angle.value = from + total
    winner.value = disc.value[index]!
    frozen.value = null
    if (s.value.items !== state.items) settle()
    play('win')
    vibrate([20, 40, 20])
    void celebrate()
  }
  if (!info.turns || reducedMotion()) return done()
  const duration = 6200
  const start = performance.now()
  let last = Math.floor(from / slice.value)
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    // 前 8% 加速，之后按摩擦阻尼衰减到静止
    const eased = t < 0.08 ? 20.12 * t * t : 1 - (1 - 0.12877) * Math.pow((1 - t) / 0.92, 3.4)
    angle.value = from + total * eased
    const notch = Math.floor(angle.value / slice.value)
    if (notch !== last) { last = notch; play('tick'); flap.value = -18; if (t > 0.6) vibrate(4) } else flap.value *= 0.82
    if (t < 1) raf = requestAnimationFrame(frame); else done()
  }
  raf = requestAnimationFrame(frame)
}
/** 盘面变了（有人加减选项）：重新对准上次的结果 */
function settle() {
  const info = s.value.spin, index = disc.value.findIndex(i => i.id === info?.id)
  if (!info || index < 0) { winner.value = null; return }
  winner.value = disc.value[index]!
  angle.value = rest(index, info.offset)
}
/** 只剩一个，不再转：上一次还没播完的直接收掉 */
function halt() { cancelAnimationFrame(raf); spinning.value = false; winner.value = frozen.value = null; flap.value = 0 }
watch(() => s.value.items, () => {
  if (!s.value.spin) halt()
  else if (!spinning.value) settle()
})
props.session.onEvents((events, state) => {
  for (const e of events) {
    if (e.type === 'spin') spin(state)
    if (e.type === 'last') { halt(); play('success'); vibrate(20) }
    if (e.type === 'add') play('pop')
    if (e.type === 'remove') play('slide')
  }
})
onMounted(() => {
  award('wheel') // 没有输赢，转过就有一件纪念品
  // 中途进来或复盘：直接停在上次的结果
  const info = s.value.spin
  if (!info) return
  const index = disc.value.findIndex((i) => i.id === info.id)
  if (index >= 0) { angle.value = rest(index, info.offset); winner.value = disc.value[index]! }
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
function add(value: string) { const v = value.trim(); if (!v || full.value) return; props.session.dispatch({ type: 'add', text: v }); if (v === text.value.trim()) text.value = '' }
</script>

<template>
  <div class="wheel">
    <div class="disc" data-tour="step-1">
      <svg class="pointer" viewBox="0 0 24 34" :style="{ transform: `translateX(-50%) rotate(${flap}deg)` }" aria-hidden="true"><path d="M12 34 2 12a10.5 10.5 0 1 1 20 0Z" fill="var(--text-h)" /><circle cx="12" cy="10" r="4" fill="var(--surface)" /></svg>
      <svg class="face" viewBox="0 0 200 200" role="img" :aria-label="s.items.length ? `转盘：${s.items.map((i) => i.text).join('、')}` : '空转盘'">
        <circle cx="100" cy="100" r="99" fill="var(--text-h)" />
        <g :style="{ transform: `rotate(${angle}deg)` }" class="turn">
          <circle v-if="!s.items.length" cx="100" cy="100" r="96" fill="var(--surface-3)" />
          <g v-for="p in paths" :key="p.item.id"><path :d="p.d" :fill="p.color" stroke="#211b16" stroke-width="1" :opacity="winner && !spinning && winner.id !== p.item.id ? .42 : 1" /><text :transform="`rotate(${p.mid} 100 100) translate(100 ${disc.length > 12 ? 9 : 13}) rotate(90)`" :font-size="fontSize" dominant-baseline="central" fill="#fff">{{ p.item.text.length > 8 ? `${p.item.text.slice(0, 7)}…` : p.item.text }}</text></g>
        </g>
      </svg>
      <button type="button" class="go press" :disabled="spinning || s.items.length < 2 || !seated || session.busy" @click="session.dispatch({ type: 'spin' })">{{ spinning ? '…' : winner ? '再转' : '转' }}</button>
    </div>

    <section class="panel">
      <p class="verdict" aria-live="polite"><template v-if="winner"><small>就它了</small><strong>{{ winner.text }}</strong></template><template v-else-if="spinning"><small>{{ s.history.length > 1 ? '上一轮 · 本轮转动中' : '转起来了' }}</small><strong>{{ s.history.at(-2) ?? '…' }}</strong></template><template v-else-if="lone"><small>抽完了</small><strong>只剩 {{ lone.text }} 了</strong></template><template v-else><small>{{ s.items.length < 2 ? '至少放两个选项才能转' : '准备好了就转' }}</small><strong>{{ s.items.length }} 个选项</strong></template></p>
      <form v-if="seated" data-tour="step-2" @submit.prevent="add(text)"><input v-model="text" class="input" maxlength="14" :disabled="full" :placeholder="full ? `你的 ${quota(s)} 个都投好了` : '餐厅、电影、想去的地方'" aria-label="新增选项" enterkeyhint="done" /><UiButton type="submit" variant="primary" :disabled="full || !text.trim()" aria-label="加入"><Plus :size="18" /></UiButton></form>
      <div v-if="seated && !full" class="ideas"><button v-for="t in ideas" :key="t" type="button" class="chip" data-silent @click="add(t)">{{ t }}</button></div>
      <TransitionGroup tag="ul" name="item">
        <li v-for="p in list" :key="p.item.id" :class="{ win: winner?.id === p.item.id }"><i :style="{ background: p.color }" /><span>{{ p.item.text }}</span><small v-if="s.options.xEqualSeats || s.options.xSkipLast">{{ p.share }}</small><small v-if="s.seats > 1">{{ session.players[p.item.seat]?.name }}</small><button v-if="seated && !spinning && (p.item.seat === session.mySeat || session.mySeat === hostOf(s))" class="icon-button" type="button" :aria-label="`拿掉 ${p.item.text}`" @click="session.dispatch({ type: 'remove', id: p.item.id })"><X :size="16" /></button></li>
      </TransitionGroup>
      <p v-if="s.history.length > 1 || (!s.spin && !lone && s.history.length)" class="history">历史结果 · {{ (s.spin || lone ? s.history.slice(0, -1) : s.history).join('、') }}</p>
    </section>
  </div>
</template>

<style scoped>
.wheel { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); align-items: center; gap: 28px; height: 100%; max-width: 980px; margin: 0 auto; padding: 12px 20px 20px; overflow: auto; }
.disc { position: relative; justify-self: center; width: min(100%, 520px, 100dvh - 190px); aspect-ratio: 1; }
.face { width: 100%; height: 100%; filter: drop-shadow(0 14px 28px #0003); }
.turn { transform-origin: 100px 100px; will-change: transform; }
text { font-weight: 650; paint-order: stroke; stroke: #0003; stroke-width: .8px; }
.pointer { position: absolute; z-index: 2; left: 50%; top: -14px; width: 30px; transform-origin: 50% 30%; }
.go { position: absolute; inset: 0; width: 21%; aspect-ratio: 1; margin: auto; border: 5px solid var(--surface); border-radius: 50%; background: var(--text-h); color: var(--surface); font-size: clamp(16px, 2.4vw, 22px); font-weight: 700; }
.go:disabled { color: var(--text-faint); }
.panel { display: grid; align-content: center; gap: 14px; min-width: 0; }
.verdict small { display: block; font-size: 14px; } .verdict strong { font-size: clamp(26px, 4vw, 38px); line-height: 1.2; letter-spacing: -.02em; color: var(--text-h); overflow-wrap: anywhere; }
form { display: flex; gap: 8px; }
.ideas { display: flex; flex-wrap: wrap; gap: 6px; }
ul { display: grid; gap: 6px; max-height: 280px; margin: 0; padding: 0; overflow: auto; list-style: none; }
li { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 2px 4px 2px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
li i { width: 12px; height: 12px; border-radius: 4px; } li span { flex: 1; min-width: 0; color: var(--text-h); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } li small { font-size: 12.5px; color: var(--text-faint); }
.win { border-color: var(--hue); box-shadow: 0 0 0 2px color-mix(in srgb, var(--hue) 25%, transparent); }
.history { font-size: 13px; color: var(--text-faint); }
.item-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .item-enter-from { opacity: 0; transform: scale(.85); } .item-leave-active { display: none; }
@media (max-width: 760px) { .wheel { grid-template-columns: minmax(0, 1fr); align-items: start; align-content: start; gap: 16px; padding: 16px 14px; } .disc { width: min(86%, 46dvh); } .verdict { text-align: center; } ul { max-height: none; } .ideas { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } .ideas .chip { flex: none; } }
.ideas .chip { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
@media (min-width: 540px) and (max-height: 500px) {
  .wheel { grid-template-columns: minmax(0, 1fr) minmax(0, 55%); align-items: center; align-content: center; gap: 10px; padding: 10px; }
  .disc { width: min(90%, 65dvh); }
  .panel { align-content: start; gap: 7px; max-height: 100%; overflow-y: auto; }
  .ideas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
  .ideas .chip { justify-content: center; padding: 0 2px; }
  ul { max-height: 110px; }
}
</style>
