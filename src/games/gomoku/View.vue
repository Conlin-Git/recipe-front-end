<script setup lang="ts">
import { Flag, Undo2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import { SIZE, tooNear, type GomokuAction, type GomokuState } from './engine'

const props = defineProps<{ session: GameSession<GomokuState, GomokuAction> }>()
const STEP = 40, PAD = 30, FULL = PAD * 2 + STEP * (SIZE - 1)
const xy = (at: number) => ({ x: PAD + (at % SIZE) * STEP, y: PAD + Math.floor(at / SIZE) * STEP })
const resignOpen = ref(false)
function resign() {
  if (!resignOpen.value) return
  resignOpen.value = false
  if (!props.session.result && !props.session.busy && props.session.mySeat !== null) props.session.dispatch({ type: 'resign' })
}
const hover = ref<number | null>(null)
/** 触屏先点出虚影再确认，避免手指遮挡点错 */
const armed = ref<number | null>(null)
const s = computed(() => props.session.state)
const last = computed(() => s.value.moves.at(-1))
const myColor = computed(() => (props.session.mySeat === s.value.black ? 1 : 2))
const ghost = computed(() => { const at = armed.value ?? hover.value; return at !== null && !s.value.board[at] && !tooNear(s.value, at) && props.session.isMyTurn ? at : null })
const fence = computed(() => {
  if (!s.value.outer || s.value.moves.length !== 2 || props.session.result) return null
  const p = xy(s.value.moves[0]!), radius = STEP * 3.5
  const x = Math.max(10, p.x - radius), y = Math.max(10, p.y - radius)
  return { x, y, width: Math.min(FULL - 10, p.x + radius) - x, height: Math.min(FULL - 10, p.y + radius) - y }
})
const stones = computed(() => s.value.moves.map((at, i) => ({ at, n: i + 1, color: s.value.board[at], ...xy(at) })))
const lineEnds = computed(() => { const l = s.value.line; return l.length ? { a: xy(l[0]!), b: xy(l.at(-1)!) } : null })
/** 联机时只能收回自己刚下、对方还没应的那一手 */
const canUndo = computed(() => !props.session.previewing && s.value.moves.length >= (s.value.solo ? 2 : 1) && (s.value.solo ? props.session.isMyTurn : !!s.value.hotseat || !props.session.isMyTurn))
const names = computed(() => props.session.players.map((p) => p.name))
/** 榧木板上的年轮弧线，压在格线下面 */
const RINGS = 'M18 74Q230 116 602 52M18 196q250 -34 584 26M18 338q214 44 584 -16M18 470q300 -40 584 22M18 566q236 26 584 -12'

props.session.onEvents((events) => {
  for (const e of events) {
    if (e.type === 'place') { play('wood'); vibrate(8) }
    if (e.type === 'undo') play('slide')
    if (e.type === 'five') setTimeout(() => { play('combo', 5); vibrate([20, 40, 20]) }, 160)
  }
  armed.value = null
})
function locate(e: PointerEvent) {
  const r = (e.currentTarget as SVGElement).getBoundingClientRect()
  const x = Math.round((((e.clientX - r.left) / r.width) * FULL - PAD) / STEP), y = Math.round((((e.clientY - r.top) / r.height) * FULL - PAD) / STEP)
  return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? y * SIZE + x : null
}
function onMove(e: PointerEvent) { if (e.pointerType === 'mouse') hover.value = locate(e) }
function onUp(e: PointerEvent) {
  const at = locate(e)
  if (at === null || !props.session.isMyTurn || props.session.busy || s.value.board[at] || tooNear(s.value, at)) return
  if (e.pointerType !== 'mouse' && armed.value !== at) { armed.value = at; play('tick'); return }
  props.session.dispatch({ type: 'place', at })
  // 联机时棋子先摆上去等确认，虚影用完了
  if (s.value.board[at]) armed.value = null
}
</script>

<template>
  <div class="gomoku">
    <svg class="board" data-tour="step-1" data-open-zone="board" :class="{ mine: session.isMyTurn }" :viewBox="`0 0 ${FULL} ${FULL}`" role="img" :aria-label="`五子棋棋盘，已下 ${s.moves.length} 手`" @pointermove="onMove" @pointerleave="hover = null" @pointerup="onUp">
      <defs>
        <linearGradient id="gm-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--gm-a)" /><stop offset=".5" stop-color="var(--gm-b)" /><stop offset="1" stop-color="var(--gm-c)" /></linearGradient>
        <radialGradient id="gm-black" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#6e6155" /><stop offset=".45" stop-color="#332b25" /><stop offset="1" stop-color="#1c1712" /></radialGradient>
        <radialGradient id="gm-white" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fffdf7" /><stop offset=".6" stop-color="#f7efe0" /><stop offset="1" stop-color="#d9ccb4" /></radialGradient>
        <filter id="gm-grain"><feTurbulence type="fractalNoise" baseFrequency=".012 .22" numOctaves="3" seed="7" /><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .27  0 0 0 0 .12  0 0 0 .3 0" /></filter>
      </defs>
      <rect :width="FULL" :height="FULL" rx="18" fill="url(#gm-wood)" /><rect :width="FULL" :height="FULL" rx="18" filter="url(#gm-grain)" />
      <path class="rings" :d="RINGS" />
      <g stroke="var(--gm-line)" stroke-width="1.3"><path v-for="i in SIZE" :key="i" :d="`M${PAD} ${PAD + (i - 1) * STEP}H${FULL - PAD}M${PAD + (i - 1) * STEP} ${PAD}V${FULL - PAD}`" /></g>
      <circle v-for="p in [48, 56, 112, 168, 176]" :key="p" :cx="xy(p).x" :cy="xy(p).y" r="4" fill="var(--gm-line)" />
      <path v-for="at in s.stones" :key="'stone'+at" :d="`M${xy(at).x-10} ${xy(at).y-10}l20 20m-20 0l20-20`" stroke="var(--gm-line)" stroke-width="7" data-tip-tap data-tip="石阵|双方均不可落在叉号上，连线到此中断。" />
      <rect v-if="fence" v-bind="fence" fill="none" stroke="var(--gm-line)" stroke-dasharray="12 5" stroke-width="4" pointer-events="none" />
      <!-- 墨晕单独垫在所有棋子下面：跟着每枚子一起挂载，悔棋时留下的子不会重放 -->
      <circle v-for="m in stones" :key="`w${m.n}-${m.at}`" class="wash" :cx="m.x" :cy="m.y" r="17" :style="{ transformOrigin: `${m.x}px ${m.y}px` }" />
      <g v-for="m in stones" :key="`${m.n}-${m.at}`" class="stone" :class="{ wait: session.previewing && m.at === last }" :style="{ transformOrigin: `${m.x}px ${m.y}px` }">
        <ellipse :cx="m.x + 1.5" :cy="m.y + 3.5" rx="17" ry="16" fill="#3d2710" opacity=".35" />
        <circle class="body" :cx="m.x" :cy="m.y" r="17" :fill="m.color === 1 ? 'url(#gm-black)' : 'url(#gm-white)'" /><path v-if="m.color === 1" class="sheen" :d="`M${m.x - 11.5} ${m.y - 4.5}A12.5 12.5 0 0 1 ${m.x - 1} ${m.y - 12.5}`" /><path v-else class="shell" :d="`M${m.x - 13} ${m.y + 4}q13 -7 26 -1M${m.x - 10} ${m.y + 9.5}q10 -5 20 -1`" />
        <circle v-if="m.at === last && !s.line.length" :cx="m.x" :cy="m.y" r="4.8" fill="#d94a2b" stroke="#fffdf7" stroke-width="1.6" />
      </g>
      <g v-if="ghost !== null" class="ghost"><circle :cx="xy(ghost).x" :cy="xy(ghost).y" r="17" :fill="myColor === 1 ? '#332b25' : '#fffdf7'" stroke="#211b16" stroke-width="2" /><circle v-if="armed !== null" :cx="xy(ghost).x" :cy="xy(ghost).y" r="23" fill="none" stroke="#d94a2b" stroke-width="3.5" /></g>
      <line v-if="lineEnds" class="five" :x1="lineEnds.a.x" :y1="lineEnds.a.y" :x2="lineEnds.b.x" :y2="lineEnds.b.y" pathLength="1" />
    </svg>
    <footer data-tour="step-3">
      <small v-if="s.outer && s.moves.length <= 2" tabindex="0" data-tip-tap data-tip="远近开局|黑方第二子须在框外，横向或纵向距首子至少四格。">{{ fence ? '落框外' : '远近' }}</small>
      <p data-tour="step-2"><i :class="s.board && s.turn === s.black ? 'b' : 'w'" />{{ session.result ? '对局结束' : armed !== null ? '再点一次确认落子' : session.isMyTurn ? `轮到你，执${myColor === 1 ? '黑' : '白'}` : `等 ${names[s.turn]} 落子` }}</p>
      <template v-if="session.mySeat !== null && !session.result && session.mode !== 'replay'">
        <UiButton v-if="s.undo" size="sm" :disabled="!canUndo" :title="s.solo && !session.isMyTurn ? '等电脑落子后再悔棋' : undefined" @click="session.dispatch({ type: 'undo' })"><Undo2 :size="15" />悔棋</UiButton>
        <UiButton size="sm" variant="ghost" :disabled="session.busy" @click="resignOpen = true"><Flag :size="15" />认输</UiButton>
      </template>
    </footer>
    <BaseDialog :open="resignOpen && !session.result" title="确定认输吗？" @close="resignOpen = false">
      <p>确认后本局结束，对方获胜。</p>
      <template #footer>
        <UiButton @click="resignOpen = false">继续对局</UiButton>
        <UiButton variant="ghost" :disabled="session.busy" @click="resign">确认认输</UiButton>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.gomoku { --gm-a: #ecc892; --gm-b: #e2b574; --gm-c: #d6a45f; --gm-line: #6b4e38; --gm-ring: #c98f4c; --gm-rim: #c98f4c; --gm-sheen: #b3a08a; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; height: 100%; padding: 8px 10px max(10px, env(safe-area-inset-bottom)); container-type: size; }
.board { width: min(100cqw - 20px, 100cqh - 76px, 760px); aspect-ratio: 1; border-radius: 3%; box-shadow: 0 0 0 2px var(--ink), 0 4px 0 1px var(--gm-rim), 0 4px 0 3px var(--ink), 0 22px 34px -16px rgba(38, 28, 16, .5); touch-action: manipulation; }
/* 夜间换成胡桃木，黑子的高光提亮一点，和棋盘拉开 */
[data-theme='dark'] .gomoku { --gm-a: #8c6239; --gm-b: #7d5530; --gm-c: #6e4a28; --gm-line: #2b1a0bb8; --gm-ring: #5b3a1f; --gm-rim: #4a2e19; --gm-sheen: #e6cfae; }
.rings { fill: none; stroke: var(--gm-ring); stroke-width: 2.4; stroke-linecap: round; opacity: .5; }
.body { stroke: #211b16; stroke-width: 2.2; }
.sheen, .shell { fill: none; stroke: var(--gm-sheen); stroke-width: 2.4; stroke-linecap: round; opacity: .85; }
/* 蛤碁石的贝纹，极淡 */
.shell { stroke: #d6cab4; stroke-width: 1.4; }
.wash { fill: none; stroke: #211b16; stroke-width: 5; opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) { .wash { animation: wash 1.1s .12s var(--ease-out); } }
@keyframes wash { 0% { opacity: .2; stroke-width: 10; } 100% { opacity: 0; stroke-width: 1; transform: scale(2.5); } }
.mine { cursor: pointer; }
.stone { animation: drop .34s var(--ease-spring) both; }
@keyframes drop { from { transform: scale(1.45); opacity: 0; } }
/* 先摆上去、还没等到确认：网快时看不出区别，等久了才变淡 */
.wait { animation: drop .34s var(--ease-spring) both, wait .4s .5s ease-out forwards; }
@keyframes wait { to { opacity: .55; } }
.ghost { opacity: .5; pointer-events: none; }
.five { stroke: #d94a2b; stroke-width: 7; stroke-linecap: round; stroke-dasharray: 1; animation: draw .5s .15s var(--ease-out) both, glow 1s .7s ease-in-out infinite alternate; }
@keyframes draw { from { stroke-dashoffset: 1; } }
@keyframes glow { to { stroke-width: 11; opacity: .75; } }
footer { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 40px; }
p { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--text-h); }
i { width: 17px; height: 17px; border-radius: 50%; background: #332b25; border: 1.5px solid var(--ink); box-shadow: 0 1.5px 0 var(--edge-3d); }
[data-theme='dark'] i.b { border-color: #8c7d6c; }
i.w { background: var(--ivory); }
.gomoku footer :deep(.ui-button.sm) { min-height: var(--tap-min, 44px); }
@container (min-width: 540px) and (max-height: 470px) {
  .gomoku .board { width: min(100cqh - 20px, 100cqw - 210px); }
  footer { flex-direction: column; }
}
@media (orientation: landscape) and (max-height: 520px) { .gomoku { flex-direction: row; } }
</style>
