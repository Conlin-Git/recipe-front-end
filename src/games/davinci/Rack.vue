<script setup lang="ts">
/** 一位玩家的木托和牌列。按可用区域算出最大的牌宽，一排放不下时折成两三排；插入新牌时其他牌滑开让位。 */
import { Check, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import Stone from './Stone.vue'
import { COLOR_NAMES, faceName, JOKER, tileName, type Tile } from './rules'

export interface Ask { k: number; n: number; verdict: 'hit' | 'miss' | null }
const props = defineProps<{
  /** 名字放左边而不是上面 */
  aside?: boolean
  tiles: Tile[]
  /** 还有几块暗牌。摆牌时百搭可能还没放进来，所以由外面给 */
  lives: number
  name: string
  own?: boolean
  /** 轮到他 */
  on: boolean
  out: boolean
  /** 名字旁的小标签 */
  badge?: string
  said?: string
  limit: number
  fx: Record<number, string>
  /** 正在飞来的牌，先空着位置 */
  landing: number | null
  ask: Ask | null
  chosen: number | null
  usable: (tile: Tile) => boolean
  /** 能点的牌要不要描金边：只在该点的时候描 */
  lit: boolean
  gaps: number[]
  notes: (tile: Tile) => number[]
  misses: (tile: Tile) => number[]
}>()
const emit = defineEmits<{ pick: [tile: Tile]; gap: [at: number] }>()

const area = ref<HTMLElement | null>(null)
const size = ref({ w: 340, h: 90 })
/** 首次量好尺寸之后才开启让位动画，进场时不会整排滑动 */
const settled = ref(false)
let observer: ResizeObserver | null = null
function measure() { const el = area.value; if (el) size.value = { w: el.clientWidth, h: el.clientHeight } }
onMounted(() => { measure(); observer = new ResizeObserver(measure); observer.observe(area.value!); void nextTick(() => { settled.value = true }) })
onBeforeUnmount(() => observer?.disconnect())
const GAP = 4, PAD = { top: 7, bottom: 11 }, RATIO = 1.36, LINE = 9
const side = computed(() => (size.value.w < 420 ? 7 : 10))
const layout = computed(() => {
  const n = Math.max(1, props.tiles.length), { w, h } = size.value
  let best = { width: 0, per: n }
  for (let lines = 1; lines <= 3; lines++) {
    const per = Math.ceil(n / lines)
    const width = Math.min(props.limit, (w - side.value * 2 - GAP * (per - 1)) / per, (h - PAD.top - PAD.bottom - LINE * (lines - 1)) / lines / RATIO)
    // 一排读起来最顺：牌已经够大时，折行要明显更大才值得
    if (width > best.width * (best.width >= 44 ? 1.4 : 1.02)) best = { width, per }
  }
  // 可猜的牌优先保证独立触点，长牌列横滑查看。
  const target = props.tiles.some(props.usable)
  const width = Math.max(target ? 50 : 24, Math.floor(best.width))
  const height = Math.max(target ? 50 : 32, Math.min(width * RATIO, h - PAD.top - PAD.bottom))
  return { width, style: { '--w': `${width}px`, '--cell-height': `${height}px`, width: `${best.per * width + (best.per - 1) * GAP + side.value * 2}px`, gap: `${LINE}px ${GAP}px`, padding: `${PAD.top}px ${side.value}px ${PAD.bottom}px` } }
})
const label = (t: Tile, i: number) => `${props.own ? '我' : props.name}的第 ${i + 1} 块，${tileName(t.c, t.n)}${t.up ? '，已亮出' : ''}`
function tip(t: Tile, i: number) {
  if (t.up) return `${tileName(t.c, t.n)}|已经亮出，所有人都看得到。`
  if (props.own) return `${tileName(t.c, t.n)}|还没被猜出，只有你能看到数字。`
  const misses = props.misses(t)
  return `第 ${i + 1} 块，${COLOR_NAMES[t.c]}牌|${misses.length ? `已经猜过不是 ${misses.map(faceName).join('、')}。` : '还没有人猜过这一块。'}`
}
</script>

<template>
  <section class="rack" :class="{ own, on, aside, fallen: out }" :aria-label="`${own ? '我' : name}的牌列，还有 ${lives} 块暗牌`">
    <header>
      <b>{{ name }}</b><i v-if="badge" class="badge">{{ badge }}</i>
      <em v-if="out" class="gone">出局</em>
      <em v-else class="lives">暗牌<span class="count"><RollingNumber :value="lives" /><FloatingDelta :value="lives" /></span></em>
      <Transition name="say"><i v-if="said" class="said">{{ said }}</i></Transition>
    </header>
    <div ref="area" class="area">
      <TransitionGroup tag="div" :name="settled ? 'shift' : 'still'" class="tray" :style="layout.style">
        <div v-for="(t, i) in tiles" :key="t.k" class="cell" :class="{ landing: landing === t.k }" :data-tile="t.k" :data-tip="tip(t, i)">
          <button type="button" class="spot" :class="[fx[t.k], { can: usable(t), lit: lit && usable(t), chosen: chosen === t.k }]" :aria-label="label(t, i)" :aria-disabled="!usable(t)" :tabindex="usable(t) ? 0 : -1" @click="usable(t) && emit('pick', t)">
            <Stone :c="t.c" :n="t.n" :up="t.up" :notes="notes(t)" :misses="misses(t)" :room="layout.width >= 56 ? 3 : 2" />
          </button>
          <span v-if="ask?.k === t.k" class="ask" :class="ask.verdict" aria-hidden="true"><Check v-if="ask.verdict === 'hit'" :size="20" :stroke-width="3.2" /><X v-else-if="ask.verdict === 'miss'" :size="20" :stroke-width="3.2" /><template v-else>{{ ask.n === JOKER ? '–' : ask.n }}?</template></span>
          <button v-if="gaps.includes(i)" type="button" class="gap" :data-gap="i" :aria-label="i ? `插在第 ${i} 块和第 ${i + 1} 块之间` : '插在最左边'" @click="emit('gap', i)"><i /></button>
          <button v-if="i === tiles.length - 1 && gaps.includes(i + 1)" type="button" class="gap after" :data-gap="i + 1" aria-label="插在最右边" @click="emit('gap', i + 1)"><i /></button>
        </div>
      </TransitionGroup>
    </div>
  </section>
</template>

<style scoped>
.rack { display: flex; flex-direction: column; gap: 3px; min-width: 0; min-height: 0; }
header { position: relative; flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; height: 20px; font-size: 13px; color: var(--text-h); }
header b { overflow: hidden; max-width: 10em; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
i, em { font-style: normal; }
.badge { flex: none; padding: 0 6px; border-radius: 6px; background: var(--surface-3); color: var(--text-h); font-size: 11px; line-height: 17px; }
.lives { flex: none; display: flex; align-items: baseline; gap: 5px; font-size: 12px; color: var(--text); }
.count { position: relative; min-width: 1ch; color: var(--text-h); font-size: 15px; font-weight: 750; }
.count :deep(.deltas) { top: 14px; left: 26px; }
.gone { flex: none; padding: 0 8px; border-radius: 6px; background: var(--rose-bg); color: var(--rose); font-size: 12px; font-weight: 600; line-height: 18px; }
.said { position: absolute; left: calc(50% + 74px); top: -2px; padding: 1px 10px; border-radius: 10px; background: var(--text-h); color: var(--surface); font-size: 12px; font-weight: 600; white-space: nowrap; }
.say-enter-active { transition: transform .26s var(--ease-spring), opacity .16s; } .say-leave-active { transition: opacity .2s; }
.say-enter-from { transform: scale(.6); opacity: 0; } .say-leave-to { opacity: 0; }

.area { flex: 1; display: grid; place-items: start center; min-height: 0; min-width: 0; }
/* 名字放在牌列左边：手机上坐满四人时省出一行高度 */
.aside { flex-direction: row; align-items: stretch; gap: 4px; }
.aside header { flex-direction: column; justify-content: center; gap: 1px; width: 54px; height: auto; }
.aside header b { max-width: 100%; }
.aside .lives { font-size: 11px; gap: 3px; }
.aside .area { place-items: center; }
.aside .said { left: 0; top: 2px; z-index: 6; padding: 1px 8px; }
/* 暖木牌架：黑牌白牌放上去都清楚，两套主题用同一种木色，夜里压暗一点 */
.tray { position: relative; display: flex; flex-wrap: wrap; align-content: center; box-sizing: border-box; border-radius: 13px; background: repeating-linear-gradient(91deg, #0000 0 11px, #6b4e3826 12px 13px, #0000 14px 29px), linear-gradient(var(--tray-a), var(--tray-b)); --tray-a: #c98f4c; --tray-b: #a9713a; --tray-c: #8c6239; box-shadow: inset 0 1.5px 0 #f0cd97aa, inset 0 -5px 0 var(--tray-c), 0 0 0 1.5px var(--ink), 0 0 0 1.5px transparent, 0 7px 14px -5px #26180c80; transition: box-shadow .25s; }
[data-theme='dark'] .tray { --tray-a: #8c6239; --tray-b: #6e4a28; --tray-c: #4a2e19; }
.on .tray { box-shadow: inset 0 1.5px 0 #f0cd97aa, inset 0 -5px 0 var(--tray-c), 0 0 0 1.5px var(--ink), 0 0 0 4px var(--accent), 0 7px 18px -5px #26180c80; }
.fallen .tray { filter: saturate(.45) brightness(.86); }
.cell { position: relative; flex: none; width: var(--w); height: var(--cell-height); }
.landing { opacity: 0; }
.shift-move { transition: transform .38s var(--ease-spring); }
.shift-leave-active { display: none; }
.spot { position: relative; display: block; width: 100%; height: 100%; padding: 0; border: 0; border-radius: calc(var(--w) * .15); background: none; cursor: default; }
/* 点击区把牌缝也算进来，小屏也有 40px 左右 */
.spot::after { content: ''; position: absolute; inset: -4px -2px; }
.spot:not(.can) { --lift: 0px; }
.can { cursor: pointer; }
.lit::before { content: ''; position: absolute; inset: -2px -2px calc(var(--w) * -.1 - 2px); z-index: 1; border: 2px solid #f6d365; border-radius: calc(var(--w) * .18); opacity: .85; pointer-events: none; }
.chosen { z-index: 2; }
.chosen::before { content: ''; position: absolute; inset: -4px -4px calc(var(--w) * -.1 - 4px); z-index: 1; pointer-events: none; border-radius: calc(var(--w) * .2); border: 3px solid var(--accent); opacity: 1; box-shadow: 0 0 0 3px var(--accent-bg), 0 0 16px var(--accent); }

/* 翻倒亮出：先向前倒到看不见，换上牌面，再落平 */
.fall { animation: fall .17s ease-in forwards; transform-origin: 50% 100%; }
.rise { animation: rise .4s var(--ease-spring) backwards; transform-origin: 50% 100%; }
.rise.good :deep(.stone) { filter: drop-shadow(0 0 9px #7ec99b); } .rise.bad :deep(.stone) { filter: drop-shadow(0 0 9px #ef6a46); }
.wobble { animation: wobble .42s var(--ease-out); }
@keyframes fall { to { transform: perspective(260px) rotateX(-88deg); } }
@keyframes rise { from { transform: perspective(260px) rotateX(82deg); } }
@keyframes wobble { 20% { transform: rotate(-7deg); } 45% { transform: rotate(5deg); } 70% { transform: rotate(-3deg); } }

.ask { position: absolute; z-index: 6; left: 50%; top: 46%; display: grid; place-items: center; min-width: 38px; height: 38px; padding: 0 7px; border: 2.5px solid var(--ivory); border-radius: 19px; background: #2d6699; color: var(--ivory); font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; box-shadow: 0 0 0 1.5px var(--ink), 0 5px 12px #26180c80; translate: -50% -50%; pointer-events: none; animation: ask .3s var(--ease-spring) backwards; }
/* 牌放倒后数字在下半截，勾挪到上面空出来的地方 */
.hit { top: 12%; background: #2d7353; transition: top .2s var(--ease-out); } .miss { background: #b92f2a; }
@keyframes ask { from { transform: scale(.3); opacity: 0; } }

.gap { position: absolute; z-index: 5; left: -22px; top: -5px; display: grid; place-items: center; width: 40px; height: calc(100% + 10px); padding: 0; border: 0; background: none; cursor: pointer; }
.after { left: auto; right: -22px; }
.gap i { width: 8px; height: 82%; border: 2px solid var(--ivory); border-radius: 6px; background: var(--accent-solid); box-shadow: 0 0 0 1.5px var(--ink), 0 0 10px #f6d365; animation: beckon .7s ease-in-out infinite alternate; }
.gap:hover i { width: 13px; }
@keyframes beckon { to { transform: scale(1.12, 1.05); } }
.area, .aside .area { display: flex; align-items: center; overflow: auto; }
.area .tray { flex: none; margin: auto; }
.cell .spot > * { max-height: 100%; }
</style>
