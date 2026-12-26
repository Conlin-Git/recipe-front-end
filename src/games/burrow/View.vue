<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { stride, crew, powers, tactics } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who } = useRound(props, 'step')
</script>

<template>
  <RoundTable
    :session="session"
    color="#c3821e"
    :title="'第 ' + s.lap + ' 圈 · 基础步数 ' + s.pace"
    :hint="crew[s.runners[s.turn]!] + ' · ' + powers[s.runners[s.turn]!]"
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
        <path fill="#77af57" d="M26 18Q12 -2 26 4L31 11Q40 -4 40 6L36 14Q51 9 44 20L32 24Z" />
        <path fill="#ee7938" d="M5 43Q7 24 19 15C30 9 40 21 33 30Q22 42 5 43Z" />
        <path d="M14 21 21 26M29 34 25 30M9 33 14 36" />
      </svg>
    </template>
    <div class="burrow-layout" data-tour="step-1">
      <div v-for="(id, i) in s.runners" :key="i" class="lane" :class="{ focus: s.turn === i }">
        <div class="name">{{ who(i).slice(0, 4) }} · {{ crew[id] }}</div>
        <div class="road">
          <svg viewBox="0 0 40 40" width="34" height="34" :style="{ left: Math.min(100, s.scores[i]! * 2.5) + '%' }">
            <g
              stroke="#392a19"
              stroke-width="2"
              :fill="['#fff8de', '#ac927a', '#d8844f', '#8cba7b', '#eab161', '#e8703e'][id]"
            >
              <ellipse cx="11" cy="11" rx="5" :ry="id === 0 ? 10 : 5" />
              <ellipse cx="28" cy="11" rx="5" :ry="id === 0 ? 10 : 5" />
              <ellipse cx="20" cy="23" rx="16" ry="13" />
              <path d="M13 21v3M27 21v3M18 26h4l-2 2Z" fill="#392a19" />
            </g>
          </svg>
        </div>
        <strong>{{ s.scores[i] }}</strong><small>力 {{ s.energy[i] }}</small>
      </div>
      <span class="label">终点 40 步 · 慢跑恢复 2 力，跟跑用 1 力，冲刺用 2 力</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button
          v-for="(name, i) in tactics"
          :key="i"
          class="piece commit"
          :disabled="!mine || s.energy[s.turn]! < i"
          @click="send('run', i)"
        >
          {{ name }} +{{ stride(s, s.turn, i) }}
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.burrow-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.lane {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px;
  border-radius: 14px;
  color: #452616;
  background: #f4d098;
  border: 2px solid #81572e;
}
.focus {
  background: #fff0b1;
  border-color: #c04028;
}
.name {
  width: 30%;
  font-size: 12px;
  font-weight: 700;
}
.road {
  position: relative;
  flex: 1;
  height: 32px;
  background: #ae5735;
  border-right: 4px solid #fff9df;
  margin: 0 12px;
}
.road svg {
  position: absolute;
  margin-left: -17px;
  transition: left 0.35s;
}
.lane strong {
  width: 23px;
}
.lane small {
  width: 34px;
}
@container (min-width:600px) and (max-height:370px) {
  .lane {
    padding: 1px 5px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .burrow-layout {
    gap: 3px;
  }
}
@container (max-width:599px) and (max-height:530px) {
  .lane {
    padding: 2px 5px;
  }
  .burrow-layout {
    gap: 5px;
  }
}
</style>
