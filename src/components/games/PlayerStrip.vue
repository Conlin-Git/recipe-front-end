<script setup lang="ts">
/** 玩家条：头像、分数、行动指示、掉线与托管状态。 */
import { Bot, Eye, WifiOff } from 'lucide-vue-next'
import type { PlayerInfo, Seat } from '../../games/core/types'
import UserAvatar from '../common/UserAvatar.vue'

defineProps<{ players: PlayerInfo[]; active: Seat[]; me: Seat | null; scores?: Record<Seat, number | string>; vertical?: boolean; canManage?: boolean; thinking?: Seat | null }>()
const emit = defineEmits<{ select: [player: PlayerInfo] }>()
</script>

<template>
  <ul class="strip" :class="{ vertical }">
    <li v-for="p in players" :key="p.seat" :class="{ on: active.includes(p.seat), me: p.seat === me, off: !p.connected }">
      <component :is="canManage && p.seat !== me ? 'button' : 'div'" class="cell" :type="canManage && p.seat !== me ? 'button' : undefined" @click="canManage && p.seat !== me && emit('select', p)">
        <span class="face"><UserAvatar role="user" :avatar-url="p.avatar" :size="32" /><i v-if="p.kind === 'ai' || p.autopilot"><Bot :size="11" /></i><i v-else-if="!p.connected" class="warn"><WifiOff :size="11" /></i></span>
        <span class="who"><b>{{ p.name }}<em v-if="p.seat === me">你</em></b><small>{{ thinking === p.seat ? '思考中…' : p.autopilot ? 'AI 托管中' : !p.connected ? '掉线' : active.includes(p.seat) ? '行动中' : active.length ? '等待' : '' }}</small></span>
        <span v-if="scores" class="score num">{{ scores[p.seat] }}</span>
      </component>
    </li>
    <slot name="after"><li v-if="false"><Eye /></li></slot>
  </ul>
</template>

<style scoped>
.strip { display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; overflow-x: auto; scrollbar-width: none; }
.vertical { flex-direction: column; overflow: visible; }
.vertical li { flex: none; }
li { flex: 1 1 0; min-width: 108px; border-radius: 14px; border: 1.5px solid transparent; background: var(--surface-2); transition: border-color .2s, background-color .2s; }
li.on { border-color: var(--accent); background: var(--surface); }
li.off { opacity: .7; }
.cell { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 48px; padding: 6px 12px 6px 7px; border: 0; background: none; text-align: left; }
.face { position: relative; flex: none; }
.face i { position: absolute; right: -3px; bottom: -3px; display: grid; place-items: center; width: 17px; height: 17px; border: 2px solid var(--surface); border-radius: 50%; background: var(--text-h); color: var(--surface); }
.face .warn { background: var(--danger); }
.who { flex: 1; min-width: 0; }
.who small { white-space: nowrap; }
b { display: block; overflow: hidden; font-size: 13.5px; font-weight: 600; color: var(--text-h); line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
em { margin-left: 5px; padding: 0 4px; border-radius: 5px; background: var(--accent-bg); color: var(--accent); font-size: 10.5px; font-style: normal; }
small { display: block; font-size: 11.5px; line-height: 1.35; color: var(--text-faint); }
.on small { color: var(--accent); }
.score { font-size: 19px; font-weight: 700; color: var(--text-h); }
@media (max-width: 767px) { .cell { min-height: 42px; gap: 7px; padding: 4px 9px 4px 5px; } .strip:not(.vertical) .score { font-size: 16px; } .strip:not(.vertical) .face { display: none; } .strip:not(.vertical) .cell { padding-left: 11px; } li { min-width: 88px; } }
</style>
