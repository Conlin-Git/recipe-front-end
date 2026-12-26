<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed } from 'vue'
import { choices } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, me, send, chosen } = useRound(props, 'tick')
const legal = computed(() => (mine.value ? choices(s.value, me.value) : []))
const can = (k: number) => legal.value.some((a) => a.type === 'cut' && a.at === k)
</script>

<template>
  <RoundTable
    :session="session"
    color="#c25b32"
    :title="'剩 ' + s.clock + ' 步 · 保险丝 × ' + s.lives"
    :hint="chosen < 0 ? '选一条安全线，或报告情报公开排除项' : '确认后切断，点别的号码可改选'"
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
        <path d="M22 23L7 14 6 4 17 13 24 12 31 13 42 4 41 14 26 23Z" fill="#9baac0" />
        <path d="M21 20Q5 29 6 43H14Q15 31 25 26L34 43H42Q41 30 27 20Z" fill="#db5732" />
        <circle cx="24" cy="20" r="6" fill="#f6d365" />
      </svg>
    </template>
    <div class="relay-layout" data-tour="step-1">
      <div class="panel">
        <div v-for="(v, r) in s.fixed" :key="r" class="strip">
          <b>{{ 'ABCD'[r] }}</b>
          <button
            v-for="x in 4"
            :key="x"
            class="piece wire"
            :disabled="!can(r * 4 + x - 1)"
            :class="{ marked: chosen === r * 4 + x - 1, fixed: v === x - 1 }"
            @click="chosen = r * 4 + x - 1"
          >
            {{
              v === x - 1
                ? '✓'
                : v >= 0 || s.fixed.includes(x - 1) || s.blocked.includes(r * 4 + x - 1)
                  ? '×'
                  : s.clues[me]?.includes(r * 4 + x - 1)
                    ? '／'
                    : x
            }}
          </button>
        </div>
      </div>
      <span class="label">× 已排除 · 斜线为私人情报 · ✓ 已切断</span>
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
  background: #355164;
  color: #fff1cb;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.panel b {
  font-size: 19px;
  width: 22px;
}
.wire {
  width: 18%;
  border-bottom: 5px solid #df7257;
}
.wire:disabled {
  background: #859596;
  color: #203448;
}
.wire.fixed {
  background: #99dfad;
  border-color: #296548;
}
@container (min-width:600px) and (max-height:370px) {
  .switches {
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
</style>
