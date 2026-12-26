<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import { voyageHint } from './preview'
import type { State } from './engine'

const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send } = useRound(props, 'card')
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#297c83"
    :title="'第 ' + s.trip + ' / 4 趟 · 潮汐号 ' + s.tide"
    :hint="voyageHint(s)"
  >
    <template #seal>
      <path fill="#e98466" d="M18 41Q1 26 3 18Q4 10 11 12Q11 5 19 7Q24 1 29 7Q37 5 37 12Q45 10 45 18Q47 25 30 41Z" />
      <path d="M11 12Q14 26 21 36M19 7Q19 19 23 33M29 7Q30 18 25 33M37 12Q35 26 27 36" stroke-width="1.6" />
      <circle cx="24" cy="35" r="8" fill="#ffedac" />
      <path d="M20 34q1-3 4-3" stroke="#fffdf7" stroke-width="2.5" />
    </template>
    <div class="tidebag-layout" data-tour="step-1">
      <div class="sea">
        <svg viewBox="0 0 300 105" width="100%" height="106">
          <circle cx="240" cy="30" r="20" fill="#ffdd72" />
          <path d="M35 38q8-12 16-9 11-20 25-2 14-1 15 10ZM211 47q7-9 14-7 12-15 23-1 10 0 15 7Z" fill="#fffdf7" />
          <path d="M0 77Q40 56 90 76T190 76T300 76V110H0Z" fill="#478ea2" />
          <g stroke="#39291d" stroke-width="2.5" stroke-linejoin="round">
            <path d="M148 10V71M147 16Q118 28 97 60Q120 56 147 60Z" fill="#fff6df" />
            <path d="M156 19Q183 33 188 57Q170 54 156 57Z" fill="#d94a2b" />
            <path d="M121 51Q127 41 137 35" stroke="#d8b076" fill="none" stroke-linecap="round" />
            <path d="M79 65Q151 71 210 65L189 88H105Z" fill="#e2a35a" />
            <path d="M94 72Q140 77 195 72M117 81l24 1" fill="none" stroke="#8c532b" stroke-width="1.8" />
            <circle v-if="s.buoy" cx="203" cy="78" r="10" fill="#d94a2b" stroke="#fff6df" stroke-width="6" />
          </g>
          <path d="M0 88Q40 70 90 88T190 88T300 88V110H0Z" fill="#297c83" />
          <path d="M28 92q18-6 37-2m10 1 7 1m92 5q10-2 23 0m25-11q19-7 43-1" fill="none" stroke="#c7eee5" stroke-width="2" stroke-linecap="round" />
        </svg>
        <strong>船上 {{ s.cargo }} 分 · {{ s.buoy ? '浮标就位' : '没有浮标' }}</strong>
      </div>
      <div class="strip">
        <div v-for="i in 6" :key="i" class="shell" :class="{ filled: s.shells[i - 1], bonus: s.shells[i - 1] === s.tide }">{{ s.shells[i - 1] || '·' }}</div>
      </div>
      <span class="label">碰到 {{ s.tide }} 号多得 4 分 · 装满六格再奖 8 分</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button class="piece" :disabled="!mine" @click="send('shore')">浅滩 +2</button>
        <button class="piece commit" :disabled="!mine" @click="send('dive')">深潜 +4~9</button>
        <button class="piece" :disabled="!mine || !s.cargo" @click="send('dock')">回港</button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.tidebag-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.sea {
  width: 100%;
  background: #bbdfdc;
  border-radius: 22px;
  overflow: hidden;
  border: 2px solid #30241b;
  border-image: var(--nib-sheet);
}
.sea svg {
  display: block;
}
.sea strong {
  display: block;
  text-align: center;
  padding: 7px;
  color: #fff6df;
  background: #226973;
}
.shell {
  width: 13%;
  height: 55px;
  line-height: 52px;
  text-align: center;
  border: 2px dashed #ab987f;
  border-radius: 9px;
  font-size: 22px;
  font-weight: 900;
}
.filled {
  background: #ffe4a6;
  color: #93442e;
  border: 2px solid #473422;
  box-shadow: 0 2px 0 var(--wood-dark);
  transform: rotate(-3deg);
}
.bonus {
  border-color: #9c361b;
  background: #ffca5c;
  transform: rotate(4deg);
}
@container (min-width:500px) and (max-height:370px) {
  .tidebag-layout {
    gap: 6px;
  }
  .sea svg {
    height: 88px;
  }
}
</style>
