<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { signs, messages } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, me, mine, send, chosen, who } = useRound(props, 'gem')
</script>

<template>
  <RoundTable
    :session="session"
    color="#aa4050"
    :title="'心愿 · ' + signs[s.wish] + '灯　灯油 ' + s.oil"
    :hint="chosen < 0 ? '点自己的灯来放飞，点队友的灯送出标记' : '要把它送往哪座灯楼？'"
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
        <path d="M24 1V45M20 45L24 38 28 45" fill="none" />
        <rect x="15" y="6" width="18" height="33" rx="2" fill="#f6d365" />
        <rect x="5" y="10" width="38" height="25" rx="12" fill="#d94a2b" />
        <ellipse cx="24" cy="22" rx="10" ry="13" fill="#f38a4b" />
        <path d="M24 14 29 22 24 30 19 22Z" fill="#ffdf7c" />
      </svg>
    </template>
    <div class="lanterns-layout" data-tour="step-1">
      <div class="strip">
        <b v-for="(v, i) in s.count" :key="i">{{ signs[i] }} {{ v }}</b
        ><span>熄灭 {{ s.errors }} / 2</span>
      </div>
      <div v-for="(row, i) in s.hands" :key="i" class="strip string" :class="{ own: i === me }">
        <b>{{ who(i) }}</b>
        <button
          v-for="(x, j) in row"
          :key="j"
          class="paper"
          :class="{ sent: x === -2, known: s.notes[i]![j]! >= 0, picked: i === me && j === chosen }"
          :disabled="!mine || x === -2 || (i !== me && !messages(s, me).includes(i * 3 + j))"
          @click="i === me ? (chosen = j) : send('note', i * 3 + j)"
        >
          {{ signs[s.notes[i]![j]!] || signs[x] || '？' }}
        </button>
      </div>
      <span class="label">金灯已标记，划线已送出 · 每人各有月、梅、鱼一盏</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button
          v-for="(x, i) in signs"
          :key="i"
          class="piece commit"
          :disabled="!mine || chosen < 0"
          @click="send('light', 3 * chosen + i)"
        >
          送{{ x }}楼
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.lanterns-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.string {
  padding: 4px;
  border-radius: 14px;
  background: var(--surface-2);
}
.string b {
  width: 27%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}
.own {
  background: #734657;
  color: #fff6df;
}
.paper {
  width: 18%;
  height: 44px;
  border-radius: 44%;
  background: #b63230;
  border: 2px solid #412822;
  color: #fff6df;
  font-size: 18px;
  font-weight: 900;
  box-shadow:
    inset 5px 0 0 #ffffff30,
    inset -5px 0 0 #30000030;
}
.known {
  color: #402719;
  background: #ffda72;
}
.sent {
  opacity: 0.62;
  text-decoration: line-through;
  background: var(--surface);
  color: var(--text);
  box-shadow: none;
}
.picked {
  outline: 3px solid #ffde90;
  transform: translateY(-3px);
}
@container (min-width:600px) and (max-height:370px) {
  .paper {
    height: 36px;
  }
  .string {
    padding: 1px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .lanterns-layout {
    gap: 4px;
  }
}
@container (max-width:599px) and (max-height:530px) {
  .lanterns-layout {
    gap: 5px;
  }
  .paper {
    height: 40px;
  }
  .string {
    padding: 1px;
  }
}
</style>
