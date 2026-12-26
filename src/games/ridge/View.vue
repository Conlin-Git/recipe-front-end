<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { distance } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send } = useRound(props, 'dice')
</script>

<template>
  <RoundTable
    :session="session"
    color="#32729a"
    :title="'第 ' + s.lap + ' 轮 · 风险 ' + s.risk + '/6'"
    :hint="s.dice.length ? '选择路线，同奇偶额外前进 2 米' : '风骰大于风险才安全。扎营能锁定高度。'"
  >
    <template #seal>
      <svg
        width="52"
        height="52"
        viewBox="0 0 48 48"
        stroke="#211b16"
        stroke-linejoin="round"
        stroke-linecap="round"
        stroke-width="2"
        fill="none"
        aria-hidden="true"
      >
        <path d="M25 31V3L43 9 25 15" fill="#e94b29" />
        <path fill="#4278a1" d="M2 43 14 24 18 29 25 16 35 32 39 28 46 43Z" />
        <path fill="#fffdf7" d="M16 32 25 16 35 32 27 29 24 34 22 28Z" />
      </svg>
    </template>
    <div class="ridge-layout" data-tour="step-1">
      <div class="peak">
        <svg viewBox="0 0 300 142" width="100%" height="142">
          <circle cx="227" cy="33" r="23" fill="#f6d365" />
          <path d="M-5 142 65 40 120 90 172 15 275 142Z" fill="#6592b0" stroke="#352c21" stroke-width="2" />
          <path d="M132 73 172 15 213 66 178 56 166 70 151 59Z" fill="#fff9df" stroke="#352c21" stroke-width="2" />
          <path
            d="M15 130L110 105 62 71 186 93 170 31"
            stroke="#fff3c5"
            stroke-width="3"
            stroke-dasharray="5 5"
            fill="none"
          />
          <path d="M173 19V2L204 8 173 14" fill="#d94a2b" stroke="#382410" stroke-width="2" />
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
          </button>
        </template>
        <template v-else>
          <button class="piece commit" :disabled="!mine" @click="send('roll')">掷骰探路</button>
          <button class="piece" :disabled="!mine || !s.pitch" @click="send('camp')">扎营 +{{ s.pitch }}</button>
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
.peak {
  width: 100%;
  background: #c9e4e8;
  color: #263749;
  padding: 4px 12px 12px;
  border: 2px solid #39291d;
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
  border-radius: 8px;
  overflow: hidden;
  height: 12px;
}
.trail div {
  height: 12px;
  background: #32729a;
  transition: width 0.2s;
}
.trail .lead {
  background: #dd562f;
}
@container (min-width:600px) and (max-height:370px) {
  .peak svg {
    height: 100px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .ridge-layout {
    gap: 6px;
  }
}
</style>
