<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'

const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send } = useRound(props, 'card')
</script>

<template>
  <RoundTable
    :session="session"
    color="#297c83"
    :title="'第 ' + s.trip + ' / 4 趟 · 潮汐号 ' + s.tide"
    :hint="s.buoy ? '浮标可抵一次重复，试试深潜' : '浅滩补浮标，深潜多得分，回港可入账'"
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
        <path fill="#e98466" d="M18 41Q1 26 3 18Q4 10 11 12Q11 5 19 7Q24 1 29 7Q37 5 37 12Q45 10 45 18Q47 25 30 41Z" />
        <path d="M11 12L21 36M19 7L23 33M29 7L25 33M37 12L27 36" fill="none" />
        <circle cx="24" cy="35" r="8" fill="#ffedac" />
      </svg>
    </template>
    <div class="tidebag-layout" data-tour="step-1">
      <div class="sea">
        <svg viewBox="0 0 300 105" width="100%" height="106">
          <circle cx="240" cy="30" r="20" fill="#ffdd72" />
          <path d="M0 77Q40 56 90 76T190 76T300 76V110H0Z" fill="#478ea2" />
          <g stroke="#39291d" stroke-width="2.5" stroke-linejoin="round">
            <path d="M148 10V71M147 16L97 60H147Z" fill="#fff6df" />
            <path d="M156 19L188 57H156Z" fill="#d94a2b" />
            <path d="M79 65H210L189 88H105Z" fill="#e2a35a" />
            <circle v-if="s.buoy" cx="203" cy="78" r="10" fill="#d94a2b" stroke="#fff6df" stroke-width="6" />
          </g>
          <path d="M0 88Q40 70 90 88T190 88T300 88V110H0Z" fill="#297c83" />
        </svg>
        <strong>船上 {{ s.cargo }} 分 · {{ s.buoy ? '浮标就位' : '没有浮标' }}</strong>
      </div>
      <div class="strip">
        <div v-for="i in 6" :key="i" class="shell" :class="{ filled: s.shells[i - 1] }">{{ s.shells[i - 1] || '·' }}</div>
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
  transform: rotate(-3deg);
}
@container (min-width:600px) and (max-height:370px) {
  .tidebag-layout {
    gap: 6px;
  }
}
</style>
