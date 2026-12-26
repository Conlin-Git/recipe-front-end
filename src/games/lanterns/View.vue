<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { signs, messages } from './engine'
import { computed } from 'vue'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, me, mine, send, chosen, who } = useRound(props, 'gem')
const canSeeOthers = computed(() => me.value >= 0 && props.session.mode !== 'replay')
const canMark = computed(() => mine.value ? messages(s.value, me.value) : [])
// 每种灯恰好一盏。只看标记和已送出的图案，不从原始手牌补出未知信息。
const target = computed(() => {
  if (!mine.value || chosen.value < 0) return null
  const row = s.value.notes[me.value]!
  const known = row[chosen.value]!
  if (known >= 0) return { sign: known, source: '标记' }
  const remaining = signs.map((_, i) => i).filter(i => !row.includes(i))
  return remaining.length === 1 ? { sign: remaining[0]!, source: '推断' } : null
})
const hint = computed(() => {
  if (chosen.value < 0) return '点自己的灯放飞，点队友的灯标记'
  if (!target.value) return '图案未定，可换灯或先帮队友'
  const { sign, source } = target.value
  return source + '为' + signs[sign] + '灯 · 送对得' + (sign === s.value.wish ? 3 : 1) + '分'
})
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#aa4050"
    :title="'心愿 · ' + signs[s.wish] + '灯　灯油 ' + s.oil"
    :hint="hint"
  >
    <template #seal>
      <path d="M24 2V45M20 45L24 38 28 45" />
      <path d="M15 7q9-2 18 0v31q-9 2-18 0Z" fill="#f6d365" />
      <path d="M23 9C48 8 51 35 25 35S-2 11 23 9Z" fill="#d94a2b" />
      <path d="M24 9C11 8 10 35 24 35S38 10 24 9Z" fill="#f38a4b" />
      <path d="M24 14 29 22 24 30 19 22Z" fill="#ffdf7c" />
      <path d="M10 20q1-4 5-6" stroke="#ffe7b9" />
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
          :disabled="!mine || x === -2 || (i !== me && !canMark.includes(i * 3 + j))"
          @click="i === me ? (chosen = j) : send('note', i * 3 + j)"
        >
          {{ signs[s.notes[i]![j]!] || (canSeeOthers && i !== me ? signs[x] : '') || '？' }}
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
          :class="{ target: target?.sign === i }"
          :aria-label="'送' + x + '楼' + (target?.sign === i ? '，与' + target.source + '相符' : '')"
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
  box-shadow: inset 0 0 0 1.5px #583442;
  color: #fff6df;
}
.paper {
  width: 18%;
  height: 44px;
  border-radius: 44% 48% 43% 46%;
  font-family: var(--serif);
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
.strip .commit.target {
  color: #402719;
  background: #ffda72;
  border-color: #7f431b;
  border-image-source: none;
  box-shadow: 0 3px 0 #7f431b, inset 0 0 0 2px #fff1af;
  transform: translateY(-2px);
}
.picked {
  outline: 3px solid #ffde90;
  transform: translateY(-3px);
}
@container (min-width:500px) and (max-height:370px) {
  .paper {
    height: 36px;
  }
  .string {
    padding: 1px;
  }
  .lanterns-layout {
    gap: 3px;
  }
}
@container (max-width:499px) and (max-height:530px) {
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
@container (max-width:499px) and (max-height:465px) {
  .lanterns-layout { gap: 3px; }
  .paper { height: 36px; }
}
</style>
