<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed } from 'vue'
import { choices, solutions } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, me, send, chosen } = useRound(props, 'tick')
const legal = computed(() => (mine.value ? choices(s.value, me.value) : []))
const can = (k: number) => legal.value.some((a) => a.type === 'cut' && a.at === k)
const privateClues = computed(() => props.session.mode === 'replay' || me.value < 0 ? [] : s.value.clues[me.value] ?? [])
// 所有剩余接法都指向同一个号码，才在这一排做记号。不能读取答案或其他座位的情报。
const certain = computed(() => {
  if (!mine.value) return new Set<number>()
  const pool = solutions(s.value, me.value)
  const found = new Set<number>()
  if (!pool.length) return found
  for (const a of legal.value) {
    if (a.type === 'cut' && pool.every(row => row[a.at >> 2] === a.at % 4)) found.add(a.at)
  }
  return found
})
const hint = computed(() => {
  if (chosen.value >= 0) return certain.value.has(chosen.value) ? '已确定安全，再点切断' : '尚未确定，可换线再切断'
  if (certain.value.size) return '◎ 是你能确定的安全线'
  return s.value.clock <= s.value.fixed.filter(n => n < 0).length ? '步数紧张，报告也耗一步' : '选一条线，或报告排除项'
})
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#a74727"
    :title="'剩 ' + s.clock + ' 步 · 保险丝 × ' + s.lives"
    :hint="hint"
  >
    <template #seal>
      <path d="M22 23Q12 21 7 14L6 4 17 13 24 12 31 13 42 4 41 14Q36 21 26 23Z" fill="#9baac0" />
      <path d="M10 13l5 4m18 0 5-4" stroke="#fffdf7" />
      <path d="M21 20Q5 29 6 42Q10 45 14 43Q15 31 25 26L34 43Q38 45 42 42Q41 30 27 20Z" fill="#db5732" />
      <path d="M10 38q1-5 5-9" stroke="#ffbd80" />
      <circle cx="24" cy="20" r="6" fill="#f6d365" />
      <path d="m22 22 4-4" />
    </template>
    <div class="relay-layout" data-tour="step-1">
      <div class="panel">
        <div v-for="(v, r) in s.fixed" :key="r" class="strip">
          <b>{{ 'ABCD'[r] }}</b>
          <button
            v-for="x in 4"
            :key="x"
            class="piece wire"
            :aria-label="'ABCD'[r] + String(x) + (certain.has(r * 4 + x - 1) ? ' 确定安全' : '')"
            :aria-pressed="chosen === r * 4 + x - 1"
            :disabled="!can(r * 4 + x - 1)"
            :class="{ marked: chosen === r * 4 + x - 1, fixed: v === x - 1, certain: certain.has(r * 4 + x - 1) }"
            @click="chosen = r * 4 + x - 1"
          >
            {{
              v === x - 1
                ? '已切'
                : v >= 0 || s.fixed.includes(x - 1) || s.blocked.includes(r * 4 + x - 1)
                  ? '×'
                  : privateClues.includes(r * 4 + x - 1)
                    ? '／'
                    : certain.has(r * 4 + x - 1) ? '◎' + x : x
            }}
          </button>
        </div>
      </div>
      <span class="label">× 排除 · ／ 私人线索 · ◎ 确定安全</span>
    </div>
    <template #controls>
      <div class="strip switches" data-tour="step-2">
        <button
          v-for="a in legal.filter((m) => m.type === 'report')"
          :key="a.at"
          class="piece"
          @click="send('report', a.at)"
        >
          报 {{ 'ABCD'[a.at >> 2] }}≠{{ (a.at % 4) + 1 }}
        </button>
        <button class="piece commit" :disabled="!mine || chosen < 0" @click="send('cut', chosen)">
          切断{{ chosen < 0 ? '' : 'ABCD'[chosen >> 2] + String((chosen % 4) + 1) }}
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.relay-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.panel {
  padding: 13px 5px;
  width: 100%;
  border: 3px solid #362922;
  border-image: var(--nib-on);
  background: #405361;
  box-shadow: 0 3px 0 var(--paint-brown);
  color: #fff1cb;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.panel b {
  font-size: 19px;
  font-family: var(--serif);
  width: 22px;
}
.wire {
  width: 18%;
  border-bottom: 5px solid #df7257;
}
.wire:disabled {
  background: #afbbb5;
  color: #203448;
  box-shadow: none;
}
.panel .wire.certain, .panel .wire.fixed { border-image-source: none; }
.panel .wire.certain {
  color: #15462b;
  border-color: #286745;
  background: #c9eab1;
  padding-inline: 2px;
}
.panel .wire.certain.marked { background: #ffdc79; border-color: #a63218; }
.panel .wire.fixed {
  padding-inline: 2px;
  white-space: nowrap;
  background: #99dfad;
  border-color: #296548;
}
@container (min-width:500px) and (max-height:370px) {
  .panel { padding: 6px 4px; gap: 6px; }
  .strip.switches {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 5px;
  }
  .switches .commit:last-child:nth-child(odd) {
    grid-column: 1 / 3;
  }
  .relay-layout {
    gap: 6px;
  }
}
@container (max-height:465px) {
  .panel { padding: 4px; gap: 4px; }
  .relay-layout { gap: 4px; }
}
@container (max-width:499px) and (max-height:465px) {
  .strip.switches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
}
@container (min-width:500px) and (max-height:260px) {
  /* 两人开局有五条情报与一个切断动作，三列可留出完整的两行。 */
  .strip.switches { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .strip.switches .piece { min-height: 39px; min-width: 0; font-size: 13px; padding: 2px; white-space: nowrap; }
  .switches .commit:last-child:nth-child(odd) { grid-column: auto; }
}
</style>
