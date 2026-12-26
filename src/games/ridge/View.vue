<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { campHeight, routeHint } from './preview'
import { distance } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send } = useRound(props, 'dice')
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#32729a"
    :title="'第 ' + s.lap + ' 轮 · 风险 ' + s.risk + '/6'"
    :hint="s.dice.length ? '选路线 · 同奇偶多走 2 米' : s.pitch ? '探路安全率 ' + (6 - s.risk) + '/6 · 扎营到 ' + campHeight(s) + ' 米' : '风骰大于风险才安全。扎营能锁定高度。'"
  >
    <template #seal>
      <path d="M25 31V4Q32 2 43 9Q37 9 25 15" fill="#e94b29" />
      <path fill="#4278a1" d="M2 43 14 24 18 29 25 16 35 32 39 28 46 43Q24 45 2 43Z" />
      <path fill="#fffdf7" d="M16 32 25 16 35 32 27 29 24 34 22 28Z" />
      <path d="M10 40l4-7m14 2 3 5m6-4 2 4" stroke="#27486b" stroke-width="1.6" />
    </template>
    <div class="ridge-layout" data-tour="step-1">
      <div class="peak">
        <svg viewBox="0 0 300 142" width="100%" height="142">
          <g stroke-linecap="round" stroke-linejoin="round" fill="none">
            <circle cx="227" cy="33" r="23" fill="#f6d365" />
            <path d="M24 36q4-11 16-8 11-20 24-3 12-2 16 9ZM212 53q8-11 15-9 12-20 27-4 19-3 22 11Z" fill="#fffdf7" />
            <path d="M-5 142 24 96 34 92 65 40 102 76 120 90 151 50 172 15 214 67 225 74 275 142Z" fill="#6592b0" stroke="#352c21" stroke-width="2" />
            <path d="M65 41 84 90 111 116 63 85 44 92ZM172 18 190 89 207 87 248 142 273 141 225 75 214 68Z" fill="#497493" />
            <path d="M132 73 151 50 172 15 214 67 178 56 166 70 151 59ZM48 68 65 40 91 66 68 59 61 68 58 60Z" fill="#fff9df" stroke="#352c21" stroke-width="2" />
            <path d="M15 130Q69 120 110 105L62 76Q114 88 186 93L170 31" stroke="#fff3c5" stroke-width="3" stroke-dasharray="5 5" />
            <path d="M173 19V3Q186 1 204 8Q192 7 173 14" fill="#d94a2b" stroke="#382410" stroke-width="2" />
          </g>
        </svg>
        <div v-for="(v, i) in s.scores" :key="i" class="path">
          <b>{{ i + 1 }}号</b>
          <div class="trail">
            <div :style="{ width: ((v + (s.turn === i ? s.pitch : 0)) * 100) / 42 + '%' }" :class="{ lead: i === s.turn }" />
          </div>
          <span>{{ v }}{{ i === s.turn && s.pitch ? '+' + s.pitch : '' }} m</span>
        </div>
      </div>
      <span class="label">终点 42 米 · 跨过 12、24、36 米扎营奖励 2 米</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <template v-if="s.dice.length">
          <button v-for="(v, i) in s.dice" :key="i" class="piece commit" :disabled="!mine" @click="send('climb', i)">
            {{ v }} 点 · +{{ distance(s, v) }} 米
            <small>{{ routeHint(s, v) }}</small>
          </button>
        </template>
        <template v-else>
          <button class="piece commit" :disabled="!mine" @click="send('roll')">掷骰探路</button>
          <button class="piece" :disabled="!mine || !s.pitch" @click="send('camp')">扎营 +{{ campHeight(s) - s.scores[s.turn]! }}</button>
        </template>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.ridge-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.piece small {
  display: block;
  font-size: 12px;
}
.peak {
  width: 100%;
  background: #c9e4e8;
  color: #263749;
  padding: 4px 12px 12px;
  border: 2px solid #39291d;
  border-image: var(--nib-ctl);
  border-radius: 16px;
}
.path {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 13px;
  margin-top: 5px;
}
.path span {
  width: 68px;
  text-align: right;
}
.trail {
  flex: 1;
  background: #fff7e1;
  box-shadow: inset 0 0 0 1.5px #84654c;
  border-radius: 8px;
  overflow: hidden;
  height: 12px;
}
.trail div {
  height: 12px;
  background: #32729a;
  border-radius: 4px 8px 5px 6px;
  transition: width 0.2s;
}
.trail .lead {
  background: #dd562f;
}
@container (min-width:500px) and (max-height:370px) {
  .peak svg {
    height: 80px;
  }
}
@container (min-width:500px) and (max-height:370px) {
  .ridge-layout {
    gap: 6px;
  }
}
@container (max-width:499px) and (max-height:465px) {
  .peak svg { height: 100px; }
}
</style>
