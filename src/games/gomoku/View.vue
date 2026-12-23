<script setup lang="ts">
import { Flag, Undo2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import { SIZE, type GomokuAction, type GomokuState } from './engine'

const props = defineProps<{ session: GameSession<GomokuState, GomokuAction> }>()
const STEP = 40, PAD = 30, FULL = PAD * 2 + STEP * (SIZE - 1)
const xy = (at: number) => ({ x: PAD + (at % SIZE) * STEP, y: PAD + Math.floor(at / SIZE) * STEP })
const hover = ref<number | null>(null)
/** 触屏先点出虚影再确认，避免手指遮挡点错 */
const armed = ref<number | null>(null)
const s = computed(() => props.session.state)
const last = computed(() => s.value.moves.at(-1))
const myColor = computed(() => (props.session.mySeat === s.value.black ? 1 : 2))
const ghost = computed(() => { const at = armed.value ?? hover.value; return at !== null && !s.value.board[at] && props.session.isMyTurn ? at : null })
const stones = computed(() => s.value.moves.map((at, i) => ({ at, n: i + 1, color: s.value.board[at], ...xy(at) })))
const lineEnds = computed(() => { const l = s.value.line; return l.length ? { a: xy(l[0]!), b: xy(l.at(-1)!) } : null })
/** 联机时只能收回自己刚下、对方还没应的那一手 */
const canUndo = computed(() => s.value.moves.length >= (s.value.solo ? 2 : 1) && (s.value.solo || !!s.value.hotseat || !props.session.isMyTurn))
const names = computed(() => props.session.players.map((p) => p.name))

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
  if (at === null || !props.session.isMyTurn || props.session.busy || s.value.board[at]) return
  if (e.pointerType !== 'mouse' && armed.value !== at) { armed.value = at; play('tick'); return }
  props.session.dispatch({ type: 'place', at })
}
</script>

<template>
  <div class="gomoku">
    <svg class="board" data-tour="step-1" :class="{ mine: session.isMyTurn }" :viewBox="`0 0 ${FULL} ${FULL}`" role="img" :aria-label="`五子棋棋盘，已下 ${s.moves.length} 手`" @pointermove="onMove" @pointerleave="hover = null" @pointerup="onUp">
      <defs>
        <linearGradient id="gm-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--gm-a)" /><stop offset=".5" stop-color="var(--gm-b)" /><stop offset="1" stop-color="var(--gm-c)" /></linearGradient>
        <radialGradient id="gm-black" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#6a6d75" /><stop offset=".45" stop-color="#26272c" /><stop offset="1" stop-color="#0d0e11" /></radialGradient>
        <radialGradient id="gm-white" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff" /><stop offset=".6" stop-color="#f1efe8" /><stop offset="1" stop-color="#c9c5b8" /></radialGradient>
        <filter id="gm-grain"><feTurbulence type="fractalNoise" baseFrequency=".012 .22" numOctaves="3" seed="7" /><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .2  0 0 0 0 .06  0 0 0 .32 0" /></filter>
      </defs>
      <rect :width="FULL" :height="FULL" rx="18" fill="url(#gm-wood)" /><rect :width="FULL" :height="FULL" rx="18" filter="url(#gm-grain)" />
      <g stroke="var(--gm-line)" stroke-width="1.3"><path v-for="i in SIZE" :key="i" :d="`M${PAD} ${PAD + (i - 1) * STEP}H${FULL - PAD}M${PAD + (i - 1) * STEP} ${PAD}V${FULL - PAD}`" /></g>
      <circle v-for="p in [48, 56, 112, 168, 176]" :key="p" :cx="xy(p).x" :cy="xy(p).y" r="4" fill="var(--gm-line)" />
      <g v-for="m in stones" :key="`${m.n}-${m.at}`" class="stone" :style="{ transformOrigin: `${m.x}px ${m.y}px` }">
        <ellipse :cx="m.x + 1.5" :cy="m.y + 3.5" rx="17" ry="16" fill="#3a220a" opacity=".35" />
        <circle :cx="m.x" :cy="m.y" r="17.5" :fill="m.color === 1 ? 'url(#gm-black)' : 'url(#gm-white)'" /><path v-if="m.color === 1" class="jade" :d="`M${m.x - 15} ${m.y - 7}A16.500 16.500 0 0 1 ${m.x + 7} ${m.y - 15}`" />
        <circle v-if="m.at === last && !s.line.length" :cx="m.x" :cy="m.y" r="4.5" fill="#e5484d" />
      </g>
      <g v-if="ghost !== null" class="ghost"><circle :cx="xy(ghost).x" :cy="xy(ghost).y" r="17" :fill="myColor === 1 ? '#1c1d21' : '#fff'" /><circle v-if="armed !== null" :cx="xy(ghost).x" :cy="xy(ghost).y" r="23" fill="none" stroke="#e11d48" stroke-width="3" /></g>
      <line v-if="lineEnds" class="five" :x1="lineEnds.a.x" :y1="lineEnds.a.y" :x2="lineEnds.b.x" :y2="lineEnds.b.y" pathLength="1" />
    </svg>
    <footer data-tour="step-3">
      <p data-tour="step-2"><i :class="s.board && s.turn === s.black ? 'b' : 'w'" />{{ session.result ? '对局结束' : armed !== null ? '再点一次确认落子' : session.isMyTurn ? `轮到你，执${myColor === 1 ? '黑' : '白'}` : `等 ${names[s.turn]} 落子` }}</p>
      <template v-if="session.mySeat !== null && !session.result && session.mode !== 'replay'">
        <UiButton v-if="s.undo" size="sm" :disabled="!canUndo" @click="session.dispatch({ type: 'undo' })"><Undo2 :size="15" />悔棋</UiButton>
        <UiButton size="sm" variant="ghost" @click="session.dispatch({ type: 'resign' })"><Flag :size="15" />认输</UiButton>
      </template>
    </footer>
  </div>
</template>

<style scoped>
.gomoku { --gm-a: #e5bb7c; --gm-b: #d8a764; --gm-c: #cd9851; --gm-line: #6b471f; --gm-jade: #ffffff33; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; height: 100%; padding: 8px 10px max(10px, env(safe-area-inset-bottom)); container-type: size; }
.board { width: min(100cqw - 20px, 100cqh - 76px, 760px); aspect-ratio: 1; border-radius: 3%; box-shadow: var(--shadow-3); touch-action: manipulation; }
/* 夜间换成胡桃木，黑子加一道玉石高光，和棋盘拉开 */
[data-theme='dark'] .gomoku { --gm-a: #8c6239; --gm-b: #7d5530; --gm-c: #6e4a28; --gm-line: #2b1a0bb8; --gm-jade: #a9e6d6a6; }
.jade { fill: none; stroke: var(--gm-jade); stroke-width: 1.6; stroke-linecap: round; }
.mine { cursor: pointer; }
.stone { animation: drop .34s var(--ease-spring) both; }
@keyframes drop { from { transform: scale(1.45); opacity: 0; } }
.ghost { opacity: .5; pointer-events: none; }
.five { stroke: #ff6a3d; stroke-width: 7; stroke-linecap: round; stroke-dasharray: 1; animation: draw .5s .15s var(--ease-out) both, glow 1s .7s ease-in-out infinite alternate; }
@keyframes draw { from { stroke-dashoffset: 1; } }
@keyframes glow { to { stroke-width: 11; opacity: .75; } }
footer { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 40px; }
p { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--text-h); }
i { width: 16px; height: 16px; border-radius: 50%; background: #1c1d21; border: 1px solid var(--border-strong); }
i.w { background: #f7f6f1; }
</style>
