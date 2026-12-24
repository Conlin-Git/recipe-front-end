<script setup lang="ts">
/** 玩家条：头像、分数、行动指示、掉线与托管状态。AI 牌友插话时，电脑上写在名字下面那行，手机上从格子下面冒一个小气泡。 */
import { Bot, Eye, WifiOff } from 'lucide-vue-next'
import { nextTick, ref, watch } from 'vue'
import type { GameResult, PlayerInfo, Seat } from '../../games/core/types'
import type { PalLine } from '../../games/palTalk'
import type { PalMood } from '../../games/pals'
import { vAnchor } from '../../games/social/anchor'
import PlayerFace from './PlayerFace.vue'

const props = defineProps<{ players: PlayerInfo[]; active: Seat[]; me: Seat | null; scores?: Record<Seat, number | string>; vertical?: boolean; canPick?: boolean; thinking?: Seat | null; speaking?: Set<string>; result?: GameResult | null; said?: PalLine | null }>()
const emit = defineEmits<{ select: [player: PlayerInfo, el: HTMLElement] }>()
const strip = ref<HTMLElement | null>(null)
const moodOf = (p: PlayerInfo): PalMood => (props.result ? (props.result.winners.includes(p.seat) ? 'win' : 'lose') : props.said?.seat === p.seat ? (props.said.glad ? 'win' : 'lose') : props.active.includes(p.seat) ? 'think' : 'calm')
// 人多时玩家条可以横滑，轮到谁就把谁带进视野
watch(() => props.active.join(), () => nextTick(() => {
  const el = strip.value, on = el?.querySelector<HTMLElement>('.on')
  if (el && on && !props.vertical && props.active.length === 1) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' })
}))
</script>

<template>
  <ul ref="strip" class="strip" :class="{ vertical, scored: !!scores, crowd: players.length > 6 }">
    <li v-for="p in players" :key="p.seat" v-anchor="p.id" :class="{ on: active.includes(p.seat), me: p.seat === me, off: !p.connected, talking: speaking?.has(p.id) }">
      <component :is="canPick && p.seat !== me ? 'button' : 'div'" class="cell" :type="canPick && p.seat !== me ? 'button' : undefined" @click="canPick && p.seat !== me && emit('select', p, $event.currentTarget as HTMLElement)">
        <span v-anchor.main="p.id" class="face"><PlayerFace :player="p" :size="32" :mood="moodOf(p)" /><i v-if="p.kind === 'ai' || p.autopilot"><Bot :size="11" /></i><i v-else-if="!p.connected" class="warn"><WifiOff :size="11" /></i></span>
        <span class="who"><b>{{ p.name }}<em v-if="p.seat === me">你</em></b><small v-if="said?.seat === p.seat" class="quip">{{ said.text }}</small><small v-else :class="{ note: p.autopilot || !p.connected }">{{ thinking === p.seat ? '思考中…' : p.autopilot ? 'AI 托管中' : !p.connected ? '掉线' : active.includes(p.seat) ? '行动中' : active.length ? '等待' : '' }}</small></span>
        <span v-if="scores" class="score num">{{ scores[p.seat] }}</span>
      </component>
    </li>
    <slot name="after"><li v-if="false"><Eye /></li></slot>
  </ul>
</template>

<style scoped>
.strip { position: relative; display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; overflow-x: auto; scrollbar-width: none; }
.vertical { flex-direction: column; overflow: visible; }
.vertical li { flex: none; }
li { flex: 1 1 0; min-width: 108px; border-radius: 13px; border: 1.5px solid var(--border); background: var(--surface-2); transition: border-color .2s, background-color .2s, box-shadow .2s; }
li.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2.5px 0 var(--accent-dark); }
li.off { opacity: .7; }
.cell { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 48px; padding: 6px 12px 6px 7px; border: 0; background: none; text-align: left; }
.face { position: relative; flex: none; }
.face i { position: absolute; right: -3px; bottom: -3px; display: grid; place-items: center; width: 17px; height: 17px; border: 2px solid var(--surface); border-radius: 50%; background: var(--text-h); color: var(--surface); }
.face .warn { background: var(--danger); }
.talking .face { border-radius: 50%; box-shadow: 0 0 0 2px var(--cyan); }
@media (prefers-reduced-motion: no-preference) { .talking .face { animation: voice .9s ease-out infinite; } }
@keyframes voice { 0% { box-shadow: 0 0 0 2px var(--cyan), 0 0 0 2px color-mix(in srgb, var(--cyan) 60%, transparent); } 100% { box-shadow: 0 0 0 2px var(--cyan), 0 0 0 9px transparent; } }
.who { flex: 1; min-width: 0; }
.who small { white-space: nowrap; }
b { display: block; overflow: hidden; font-size: 13.5px; font-weight: 600; color: var(--text-h); line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
em { margin-left: 5px; padding: 0 4px; border-radius: 5px; background: var(--accent-bg); color: var(--accent); font-size: 10.5px; font-style: normal; }
small { display: block; font-size: 11.5px; line-height: 1.35; color: var(--text-faint); }
.on small { color: var(--accent); } .quip, .on .quip { overflow: hidden; color: var(--amber); font-weight: 650; text-overflow: ellipsis; animation: quip .3s var(--ease-spring); } @keyframes quip { from { opacity: 0; transform: translateY(4px); } }
/* 七人以上横排时名字和分数上下放，收起头像，否则名字会被分数挤没 */
.crowd:not(.vertical) .cell { flex-direction: column; align-items: flex-start; justify-content: center; gap: 0; padding: 5px 11px; } .crowd:not(.vertical) .who { flex: none; width: 100%; } .crowd:not(.vertical) .face, .crowd:not(.vertical) em, .crowd:not(.vertical) .who small:not(.note) { display: none; } .crowd:not(.vertical) .score { font-size: 15px; line-height: 1.35; }
.score { font-size: 19px; font-weight: 700; color: var(--text-h); }
/* 手机横条：名字独占一行，分数在下；轮到谁由描边表示，只有掉线和托管才显示文字 */
@media (max-width: 767px) {
  .strip:not(.vertical) li { min-width: 72px; border-radius: 12px; }
  .strip:not(.vertical) .cell { flex-direction: column; align-items: flex-start; justify-content: center; gap: 0; min-height: 46px; padding: 5px 11px; }
  .strip:not(.vertical) .who { flex: none; width: 100%; } .strip:not(.vertical) .face, .strip:not(.vertical) em { display: none; }
  .strip:not(.vertical) .who small:not(.note), .strip:not(.vertical) .quip { display: none; } .strip:not(.vertical):not(.scored) .who small { display: block; }
  .strip:not(.vertical) b { font-size: 12.5px; font-weight: 550; } .strip:not(.vertical) .score { font-size: 15px; line-height: 1.35; }
  .strip:not(.vertical) .me { background: var(--accent-bg); }
  /* 手机上头像收起了，说话时改为整格亮边 */
  .strip:not(.vertical) .talking { box-shadow: inset 0 0 0 2px var(--cyan); }
}
</style>
