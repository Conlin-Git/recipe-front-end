<script setup lang="ts">
/** 玩家列表：头像、分数、谁在想、想了多久、谁暂时不在。电脑上常驻右侧，手机上点桌沿的头像打开。AI 牌友插话时写在名字下面那行。 */
import { BellRing, Bot, Coffee, WifiOff } from 'lucide-vue-next'
import { computed } from 'vue'
import { useNow } from '../../composables/useCountdown'
import { awayShown, awayText } from '../../games/core/awayText'
import type { GameResult, PlayerInfo, Seat } from '../../games/core/types'
import type { PalLine } from '../../games/palTalk'
import type { PalMood } from '../../games/pals'
import { vAnchor } from '../../games/social/anchor'
import PlayerFace from './PlayerFace.vue'

const props = defineProps<{ players: PlayerInfo[]; active: Seat[]; me: Seat | null; scores?: Record<Seat, number | string>; canPick?: boolean; thinking?: Seat | null; speaking?: Set<string>; result?: GameResult | null; said?: PalLine | null; /** 服务端时钟和本机差多少 */ clock?: number; /** 可以喊人：联机、还没打完 */ canNudge?: boolean; /** 这一手从什么时候开始想的（本机时间） */ turnAt: number; /** 正忙着、不该催的人，和他在做什么 */ busy?: Record<Seat, string> }>()
const emit = defineEmits<{ select: [player: PlayerInfo, el: HTMLElement]; nudge: [player: PlayerInfo] }>()
const moodOf = (p: PlayerInfo): PalMood => (props.result?.unranked ? 'calm' : props.result ? (props.result.winners.includes(p.seat) ? 'win' : 'lose') : props.said?.seat === p.seat ? (props.said.glad ? 'win' : 'lose') : props.active.includes(p.seat) ? 'think' : 'calm')

const now = useNow(() => 0, 1000)
const span = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const thought = computed(() => now.value - props.turnAt)
/** 刚轮到的几秒不报时，免得数字一直跳 */
const pondered = computed(() => (thought.value >= 5000 ? ` ${span(thought.value)}` : ''))
const gone = (p: PlayerInfo) => awayShown(p.away, now.value + (props.clock ?? 0))
function status(p: PlayerInfo) {
  if (props.result) return ''
  const away = gone(p) ? `${awayText(p.away!)} ${span(now.value + (props.clock ?? 0) - p.away!.at)}` : ''
  if (p.autopilot) return away ? `${awayText(p.away!)}，AI 替打` : 'AI 托管中'
  if (away) return away
  if (!p.connected) return '掉线'
  if (props.busy?.[p.seat]) return props.busy[p.seat]!
  if (props.active.includes(p.seat)) return props.thinking === p.seat ? `思考中…${pondered.value}` : p.seat === props.me ? '轮到你' : `想了${pondered.value || '一会儿'}`
  return props.active.length ? '等待' : ''
}
/** 该喊的才给按钮：人不在，或者轮到他想了有一阵了 */
const slow = (p: PlayerInfo) => props.canNudge && p.kind === 'human' && p.seat !== props.me && !p.autopilot && p.connected && (gone(p) || (props.active.includes(p.seat) && !props.busy?.[p.seat] && thought.value > 20_000))
</script>

<template>
  <ul class="strip" :class="{ scored: !!scores }">
    <li v-for="p in players" :key="p.seat" v-anchor="p.id" :class="{ on: active.includes(p.seat), me: p.seat === me, off: !p.connected || gone(p), talking: speaking?.has(p.id) }">
      <component :is="canPick && p.seat !== me ? 'button' : 'div'" class="cell" :type="canPick && p.seat !== me ? 'button' : undefined" @click="canPick && p.seat !== me && emit('select', p, $event.currentTarget as HTMLElement)">
        <span v-anchor.main="p.id" class="face"><PlayerFace :player="p" :size="32" :mood="moodOf(p)" /><i v-if="p.kind === 'ai' || p.autopilot"><Bot :size="11" /></i><i v-else-if="gone(p)" class="away"><Coffee :size="11" /></i><i v-else-if="!p.connected" class="warn"><WifiOff :size="11" /></i></span>
        <span class="who"><b>{{ p.name }}<em v-if="p.seat === me">你</em></b><small v-if="said?.seat === p.seat" class="quip">{{ said.text }}</small><small v-else class="num">{{ status(p) }}</small></span>
        <span v-if="scores" class="score num">{{ scores[p.seat] }}</span>
      </component>
      <button v-if="slow(p)" class="call" type="button" data-silent :aria-label="`喊${p.name}一声`" title="喊他一声" @click="emit('nudge', p)"><BellRing :size="16" /></button>
    </li>
  </ul>
</template>

<style scoped>
.strip { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; border-radius: 13px; border: 1.5px solid var(--border); background: var(--surface-2); transition: border-color .2s, background-color .2s, box-shadow .2s; }
li.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2.5px 0 var(--accent-dark); }
li.off .face, li.off .score { opacity: .6; }
.cell { flex: 1; display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 48px; padding: 6px 12px 6px 7px; border: 0; background: none; text-align: left; }
.face { position: relative; flex: none; }
.face i { position: absolute; right: -3px; bottom: -3px; display: grid; place-items: center; width: 17px; height: 17px; border: 2px solid var(--surface); border-radius: 50%; background: var(--text-h); color: var(--surface); }
.face .warn { background: var(--danger); } .face .away { background: var(--brass-dark); color: var(--ivory); }
.talking .face { border-radius: 50%; box-shadow: 0 0 0 2px var(--cyan); }
@media (prefers-reduced-motion: no-preference) { .talking .face { animation: voice .9s ease-out infinite; } }
@keyframes voice { 0% { box-shadow: 0 0 0 2px var(--cyan), 0 0 0 2px color-mix(in srgb, var(--cyan) 60%, transparent); } 100% { box-shadow: 0 0 0 2px var(--cyan), 0 0 0 9px transparent; } }
.who { flex: 1; min-width: 0; }
.who small { white-space: nowrap; }
b { display: block; overflow: hidden; font-size: 13.5px; font-weight: 600; color: var(--text-h); line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
em { margin-left: 5px; padding: 0 4px; border-radius: 5px; background: var(--accent-bg); color: var(--accent); font-size: 10.5px; font-style: normal; }
small { display: block; overflow: hidden; font-size: 11.5px; line-height: 1.35; color: var(--text); text-overflow: ellipsis; }
.on small { color: var(--accent); } .quip, .on .quip { overflow: hidden; color: var(--amber); font-weight: 650; text-overflow: ellipsis; animation: quip .3s var(--ease-spring); } @keyframes quip { from { opacity: 0; transform: translateY(4px); } }
.score { font-size: 19px; font-weight: 700; color: var(--text-h); }
.call { flex: none; display: grid; place-items: center; width: 38px; height: 38px; margin-right: 6px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); color: var(--amber); box-shadow: 0 2px 0 var(--edge-3d); } .call:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
</style>
