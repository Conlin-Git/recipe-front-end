<script setup lang="ts">
/**
 * 桌沿：对局里唯一的一条栏，左边离开，中间是大家的头像和分数，右边三个按钮从插槽传进来。
 * 手机竖屏横着放在上面，横屏和电脑收起侧栏时竖着放在边上。收薄后只剩一条细边，点一下展开四秒，展开时盖在棋盘上，棋盘不跳。
 */
import { Bot, ChevronLeft, Coffee, Users, WifiOff } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNow } from '../../composables/useCountdown'
import { play } from '../../design-system/sound'
import { awayShown, awayText } from '../../games/core/awayText'
import type { GameResult, PlayerInfo, Seat } from '../../games/core/types'
import type { PalLine } from '../../games/palTalk'
import type { PalMood } from '../../games/pals'
import { vAnchor } from '../../games/social/anchor'
import PlayerFace from './PlayerFace.vue'
import type { TableForm } from './tableForm'

const props = defineProps<{ form: TableForm; slim: boolean; floating?: boolean; players: PlayerInfo[]; active: Seat[]; me: Seat | null; scores?: Record<Seat, number | string>; speaking?: Set<string>; result?: GameResult | null; said?: PalLine | null; mine: boolean; clock?: number }>()
const emit = defineEmits<{ out: []; people: [] }>()

// ---- 放得下几个头像就放几个，正在行动的人一定在里面 ----
const SIZE = 32, GAP = 10
const row = ref<HTMLElement | null>(null)
const fits = ref(4)
let observer: ResizeObserver | undefined
onMounted(() => {
  if (!('ResizeObserver' in window)) return
  observer = new ResizeObserver(([e]) => {
    const long = props.form === 'bar' ? e!.contentRect.width : e!.contentRect.height
    if (long > 0) fits.value = Math.max(2, Math.floor((long + GAP) / (SIZE + GAP)))
  })
  observer.observe(row.value!)
})
const shown = computed(() => {
  const { players, active, me } = props
  if (players.length <= fits.value) return players
  const keep = new Set<Seat>()
  for (const seat of [active.find((s) => s !== me) ?? active[0], me, ...players.map((p) => p.seat)]) if (seat !== undefined && seat !== null && keep.size < fits.value - 1) keep.add(seat)
  // 照座位顺序排，换人行动时别人不跟着挪位
  return players.filter((p) => keep.has(p.seat))
})
const hidden = computed(() => props.players.filter((p) => !shown.value.includes(p)))

const now = useNow(() => props.clock ?? 0, 1000)
const mark = (p: PlayerInfo) => (p.autopilot ? 'ai' : awayShown(p.away, now.value) ? 'away' : !p.connected ? 'lost' : '')
const moodOf = (p: PlayerInfo): PalMood => (props.result?.unranked ? 'calm' : props.result ? (props.result.winners.includes(p.seat) ? 'win' : 'lose') : props.said?.seat === p.seat ? (props.said.glad ? 'win' : 'lose') : props.active.includes(p.seat) ? 'think' : 'calm')
const label = computed(() => {
  const who = props.players.filter((p) => props.active.includes(p.seat)).map((p) => (p.seat === props.me ? '你' : p.name))
  const gone = props.players.filter((p) => mark(p) === 'away').map((p) => `${p.name}${awayText(p.away!)}`)
  return [`${props.players.length} 位玩家`, who.length ? `轮到${who.join('、')}` : '', ...gone, '点开看分数和状态'].filter(Boolean).join('，')
})

// ---- 收薄以后点一下展开 ----
const peek = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function open() { peek.value = true; play('slide'); hold() }
/** 手还在上面点着就不收 */
function hold() { clearTimeout(timer); if (peek.value) timer = setTimeout(() => { peek.value = false }, 4000) }
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(timer) })
</script>

<template>
  <header class="edge" :class="[`at-${form}`, { mine, slim, peek, floating }]">
    <button v-if="slim" class="thin" type="button" data-silent :aria-expanded="peek" aria-label="展开桌沿" @click="open"><i v-for="p in players" :key="p.seat" :class="{ on: active.includes(p.seat), talk: speaking?.has(p.id), me: p.seat === me }" /><span v-if="mine && form === 'bar'">轮到你</span></button>
    <div v-show="!slim || peek" class="deck" @pointerdown="hold">
      <button class="icon-button" type="button" aria-label="离开对局" @click="emit('out')"><ChevronLeft :size="21" /></button>
      <button ref="row" class="seats" type="button" :aria-label="label" :title="floating ? '玩家与分数' : undefined" aria-haspopup="dialog" @click="emit('people')">
        <template v-if="floating">
          <Users :size="19" />
          <i v-for="p in players" :key="p.seat" v-anchor="p.id" class="seat-anchor" />
        </template>
        <template v-else>
          <span v-for="p in shown" :key="p.seat" v-anchor="p.id" class="pearl" :class="{ on: active.includes(p.seat), talk: speaking?.has(p.id), dim: mark(p), self: p.seat === me }">
            <PlayerFace :player="p" :size="SIZE" :mood="moodOf(p)" />
            <i v-if="mark(p)" class="mark" :class="mark(p)"><Bot v-if="mark(p) === 'ai'" :size="10" /><Coffee v-else-if="mark(p) === 'away'" :size="10" /><WifiOff v-else :size="10" /></i>
            <b v-if="scores" class="num">{{ scores[p.seat] }}</b>
          </span>
          <!-- 收起来的人也留个落点：丢过来的道具飞到这里 -->
          <span v-if="hidden.length" class="rest num">+{{ hidden.length }}<i v-for="p in hidden" :key="p.seat" v-anchor="p.id" /></span>
        </template>
      </button>
      <slot />
    </div>
  </header>
</template>

<style scoped>
.edge { position: relative; z-index: 21; flex: none; }
.deck { position: relative; display: flex; align-items: center; gap: 3px; height: 44px; padding: 0 6px 3px; background: var(--surface); }
/* 木桌的沿：平时是木色，轮到自己变朱红、一明一暗 */
.deck::after { content: ''; position: absolute; background: linear-gradient(90deg, var(--wood-mid), var(--wood) 30%, var(--wood-mid) 70%, var(--wood-dark)); }
.deck::after { left: 0; right: 0; bottom: 0; height: 3px; }
.mine .deck::after { background: var(--accent); }
@media (prefers-reduced-motion: no-preference) { .mine .deck::after { animation: glow 1.6s ease-in-out infinite; } }
@keyframes glow { 50% { opacity: .4; } }
.seats { flex: 1; min-width: 0; align-self: stretch; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 0; border: 0; border-radius: 11px; background: none; }
.pearl { position: relative; flex: none; width: 32px; height: 32px; transition: transform .3s var(--ease-spring); }
.pearl > :deep(:first-child) { border-radius: 50%; } .self > :deep(:first-child) { box-shadow: 0 0 0 1.5px var(--sakura); }
.pearl.on { transform: scale(1.06); }
.pearl.on::before, .pearl.talk::before { content: ''; position: absolute; inset: -3px; border: 2.5px solid var(--accent); border-radius: 50%; }
.pearl.talk::before { border-color: var(--pine); } @media (prefers-reduced-motion: no-preference) { .pearl.talk::before { animation: voice .9s ease-out infinite; } } @keyframes voice { to { inset: -7px; opacity: 0; } }
.pearl b { position: absolute; right: -6px; bottom: -4px; min-width: 17px; padding: 0 4px; border: 1.5px solid var(--surface); border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 10.5px; font-weight: 800; line-height: 14px; text-align: center; white-space: nowrap; }
.mark { position: absolute; left: -5px; top: -4px; display: grid; place-items: center; width: 17px; height: 17px; border: 1.5px solid var(--surface); border-radius: 50%; background: var(--brass-dark); color: var(--ivory); } .mark.lost { background: var(--danger); } .mark.ai { background: var(--sky-solid); }
.dim > :deep(:first-child) { opacity: .5; }
.rest { position: relative; flex: none; display: grid; place-items: center; height: 28px; padding: 0 8px; border-radius: 99px; background: var(--surface-3); color: var(--text-h); font-size: 12px; font-weight: 800; } .rest i { position: absolute; inset: 0; }
.icon-button { flex: none; }
/* 细边：看上去 20px，手指能按到的往下多出一截 */
.thin { position: relative; display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; height: 20px; padding: 0; border: 0; border-bottom: 3px solid var(--wood-mid); background: var(--surface); } .mine .thin { border-color: var(--accent); }
.thin::before { content: ''; position: absolute; inset: 0 0 -20px; }
.thin i { width: 8px; height: 8px; border-radius: 9px; background: var(--border-strong); transition: width .25s var(--ease-spring); } .thin .me { box-shadow: 0 0 0 1.5px var(--sakura); } .thin .on { width: 22px; background: var(--accent); } .thin .talk { background: var(--pine); }
.thin span { position: absolute; right: 12px; color: var(--accent); font-size: 11px; font-weight: 800; line-height: 1; }
.slim .deck { position: absolute; inset: 0 0 auto; box-shadow: var(--shadow-2); animation: drop .22s var(--ease-out); } @keyframes drop { from { opacity: 0; transform: translateY(-14px); } }
/* 竖条：手机横屏在左边，电脑收起侧栏时在右边 */
.at-rail, .at-side { display: flex; }
.at-rail .deck, .at-side .deck { flex-direction: column; width: 52px; height: 100%; padding: 4px 3px 4px 0; } .at-rail .deck::after, .at-side .deck::after { inset: 0 0 0 auto; width: 3px; height: auto; background: linear-gradient(var(--wood-mid), var(--wood) 40%, var(--wood-dark)); } .at-rail.mine .deck::after, .at-side.mine .deck::after { background: var(--accent); }
.at-rail .seats, .at-side .seats { flex-direction: column; min-width: 0; min-height: 0; width: 100%; }
.at-side { order: 2; } .at-side .deck { gap: 8px; width: 60px; padding: 12px 0 12px 3px; } .at-side .deck::after { inset: 0 auto 0 0; }
.at-rail .thin { flex-direction: column; width: 18px; height: 100%; border: 0; border-right: 3px solid var(--wood-mid); } .at-rail.mine .thin { border-color: var(--accent); } .at-rail .thin::before { inset: 0 -22px 0 0; } .at-rail .thin .on { width: 8px; height: 22px; }
.at-rail.slim .deck { inset: 0 auto 0 0; animation-name: slide; } @keyframes slide { from { opacity: 0; transform: translateX(-14px); } }
/* 刘海在左边时，竖条把那一截也用上 */
.at-rail { margin-left: calc(-1 * max(12px, env(safe-area-inset-left))); padding-left: env(safe-area-inset-left); background: var(--surface); } .at-rail.slim .deck { left: env(safe-area-inset-left); }
@media (max-height: 370px) { .at-rail .icon-button, .at-rail :deep(.icon-button) { min-height: 34px; height: 34px; } }
/* 留出中间的座位和房间信息，只让按键本身接收触摸。 */
.edge.floating { pointer-events: none; }
.floating .deck {
  padding: 0 0 0 66%; gap: 0; justify-content: flex-end; background: transparent;
}
.floating .deck::after { content: none; }
.floating .deck > .icon-button:first-child { position: absolute; top: 0; left: 0; }
.floating :deep(.deck > .voice), .floating :deep(.deck > .icon-button), .floating .seats {
  flex: 0 1 44px; min-width: 0; width: 44px; height: 44px;
}
.floating :deep(.voice .mic) { width: 100%; }
.floating :deep(.deck .icon-button), .floating .seats {
  position: relative; isolation: isolate; pointer-events: auto; height: 44px; min-width: 0;
  padding: 0; color: var(--text-h); background: transparent;
}
.floating :deep(.deck .icon-button)::before, .floating .seats::before {
  content: ''; position: absolute; z-index: -1; inset: 5px min(5px, 10%);
  border: 1px solid var(--border-strong); border-image: var(--nib-sm); border-radius: 10px;
  background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d);
}
.floating.mine .seats, .floating :deep(.bulb[aria-pressed='true']) { color: var(--accent); }
.floating :deep(.mic[aria-pressed='true']) { color: var(--cyan); }
.floating .seat-anchor { position: absolute; inset: 6px; pointer-events: none; }
</style>
