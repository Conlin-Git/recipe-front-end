<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { finishRun } from './preview'
import { canWind, stride, crew, powers, tactics } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who } = useRound(props, 'step')
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#8f5c0d"
    :title="'第 ' + s.lap + ' 圈 · 基础步数 ' + s.pace"
    :hint="crew[s.runners[s.turn]!] + ' · ' + powers[s.runners[s.turn]!]"
  >
    <template #seal>
      <path fill="#77af57" d="M25 18Q14 1 24 3L30 11Q39 -2 40 6L36 15Q49 11 44 19L32 24Z" />
      <path d="M28 19 33 13M32 20l6-2" stroke="#36562e" stroke-width="1.5" />
      <path fill="#ee7938" d="M5 43Q7 24 19 15C30 9 40 21 33 30Q22 42 5 43Z" />
      <path d="M14 21l6 5m9 8-4-4M9 33l4 2" />
      <path d="M19 19q5-4 10-1" stroke="#ffe5aa" stroke-width="2.5" />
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
              <path v-if="id === 0" d="M9 16Q3 -1 12 2Q16 3 17 14M23 14Q24 1 30 2Q37 3 31 17" />
              <path v-else-if="id === 1 || id === 5" d="M6 19 3 4Q13 6 17 13M23 13Q28 6 37 4L34 19" />
              <path v-else-if="id === 2" d="M8 18Q1 6 10 7L14 3 17 15M23 15 26 3 30 7Q39 6 32 18" />
              <path v-else-if="id === 4" d="M14 15 10 8V2M10 7 5 5M26 15 30 8V2M30 7 35 5" fill="none" stroke-linecap="round" />
              <path d="M4 24C4 6 35 5 36 23Q37 35 20 36Q3 36 4 24Z" />
              <path v-if="id === 1" d="M6 19Q11 16 20 21Q29 16 34 19Q30 31 20 25Q10 31 6 19Z" fill="#624936" stroke="none" />
              <path v-if="id === 5" d="M5 24Q13 23 20 29Q27 23 35 24Q30 35 20 35Q9 35 5 24Z" fill="#fff6df" stroke="none" />
              <path d="M13 21v3M27 21v3" :stroke="id === 1 ? '#fff6df' : '#392a19'" stroke-linecap="round" />
              <path v-if="id === 3" d="M16 27q4 4 8 0" fill="none" />
              <path v-else d="M18 27h4l-2 2Z" fill="#392a19" />
            </g>
          </svg>
        </div>
        <strong>{{ s.scores[i] }}</strong><small>力 {{ s.energy[i] }}</small>
      </div>
      <span v-if="s.bend || s.wind" class="label" data-table-keep data-tip-tap tabindex="0" :data-tip="`接力规则|${s.bend ? '冲刺过 10、20、30 步不补体力。' : ''}${s.wind ? '轮初落后至少 5 步时可用 1 体力借风跟跑，整场一次。' : ''}`">
        {{ s.bend ? '10、20、30 冲刺不停 ' : '' }}{{ s.wind ? s.wind.used[s.turn] ? '借风已用' : s.wind.eligible[s.turn] ? '借风 +' + s.wind.bonus : '本轮未获借风' : '' }}
      </span>
      <span v-else class="label">终点 40 步 · 慢跑恢复 2 力，跟跑用 1 力，冲刺用 2 力</span>
    </div>
    <template #controls>
      <div class="tactics" data-tour="step-2">
        <button
          v-for="(name, i) in tactics"
          :key="i"
          class="piece commit"
          :disabled="!mine || s.energy[s.turn]! < i"
          @click="send('run', i)"
        >
          {{ name }} +{{ stride(s, s.turn, i) }}
          <small>{{ finishRun(s, i) }}</small>
        </button>
        <button v-if="canWind(s, s.turn)" class="piece" :disabled="!mine" @click="send('wind', 1)">
          借风 +{{ stride(s, s.turn, 1) + s.wind!.bonus }}
          <small>{{ finishRun(s, 1, true) }}</small>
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
.piece small {
  display: block;
  font-size: 12px;
  white-space: nowrap;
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
  border-image: var(--nib-ctl);
}
.focus {
  background: #fff0b1;
  border-color: #c04028;
  border-image-source: none;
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
  border-radius: 13px 4px 5px 12px;
  box-shadow: inset 0 0 0 2px #8a492b;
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
@container (min-width:500px) and (max-height:370px) {
  .lane { padding: 1px 5px; }
  .road { height: 28px; }
  .road svg { top: -3px; }
  .burrow-layout {
    gap: 3px;
  }
}
@container (max-width:499px) and (max-height:530px) {
  .lane {
    padding: 2px 5px;
  }
  .burrow-layout {
    gap: 5px;
  }
}
@container (max-width:499px) and (max-height:465px) {
  .lane { padding: 1px 4px; }
  .road { height: 28px; }
  .road svg { top: -3px; }
}
@container (orientation:landscape) and (max-height:260px) {
  .lane { padding: 0 4px; }
  .road, .road svg { height: 19px; }
  .road svg { top: 0; }
}
@container (min-width: 500px) and (max-height: 400px) {
  .tactics { display: grid; grid-template-columns: minmax(0, 1fr); }
  .tactics .piece { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 6px; }
  .piece small { white-space: normal; }
}
.tactics { display: flex; width: 100%; gap: 7px; }
@container (min-width: 500px) and (max-height: 400px) { .tactics { flex-direction: column; } .tactics .piece { flex: none; } }
</style>
