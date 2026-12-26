<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed, ref } from 'vue'
import { targets } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, me, mine, send, chosen, who } = useRound(props, 'wood', (state) => state.phase)
const show = ref(false)
const role = computed(() => s.value.roles[me.value] ?? '未知')
const available = computed(() => (mine.value ? targets(s.value, me.value) : []))
const task = computed(() =>
  s.value.phase === 'talk'
    ? '请语音发言，再选择怀疑对象或跳过'
    : s.value.phase === 'vote'
      ? '选择放逐对象，最高票平票无人出局'
      : role.value === '狼人'
        ? '与同伴选择袭击对象'
        : role.value === '守卫'
          ? '守护一人，不能连续守同一人'
          : role.value === '预言家'
            ? '选择一人查验，天亮后显示结果'
            : '闭眼等待天亮',
)
</script>

<template>
  <RoundTable
    :session="session"
    color="#65578b"
    :title="
      '第 ' + s.day + (s.phase === 'night' ? ' 夜 · 全员行动' : s.phase === 'talk' ? ' 天 · 依次发言' : ' 天 · 同时投票')
    "
    :hint="task"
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
        <path fill="#77689b" d="M7 27 4 4 17 12Q24 9 31 12L44 4 41 27 24 44Z" />
        <path fill="#fff0c9" d="M4 23Q19 22 24 34Q29 22 44 23L36 34 24 44 12 34Z" />
        <path d="M9 17 19 22M39 17 29 22" stroke-width="3" />
        <path d="M20 34H28L24 38Z" fill="#34263f" />
      </svg>
    </template>
    <div class="werewolf-layout" data-tour="step-1">
      <div class="moon">
        <button class="piece" :disabled="me < 0" @click="show = !show">{{ show ? role + ' · 收起' : '查看身份' }}</button>
        <span>在场 {{ s.alive.filter(Boolean).length }} 人 · {{ s.roles.length >= 9 ? 3 : 2 }} 狼</span>
      </div>
      <div class="village">
        <button
          v-for="(r, i) in s.roles"
          :key="i"
          class="piece person"
          :class="{ marked: i === chosen, out: !s.alive[i] }"
          :disabled="!available.includes(i)"
          @click="chosen = i"
        >
          <b>{{ i + 1 }} · {{ who(i).slice(0, 4) }}</b>
          <small>{{
            s.end || (show && r !== '未知')
              ? r
              : show && s.seen[me]?.[i] === 1
                ? '查验为狼'
                : show && s.seen[me]?.[i] === 0
                  ? '查验好人'
                  : !s.alive[i]
                    ? '离场'
                    : s.phase !== 'night' && s.suspicion[i]! >= 0
                      ? '疑 ' + (s.suspicion[i]! + 1) + ' 号'
                      : '在场'
          }}</small>
        </button>
      </div>
      <span class="label">{{ s.history.slice(-2).join(' · ') || '守卫可自守，狼人同票随机选择' }}</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button v-if="s.phase === 'talk' || !available.length" class="piece" :disabled="!mine" @click="send(s.phase, -2)">
          {{ s.phase === 'talk' ? '发言结束' : '闭眼' }}
        </button>
        <button v-if="available.length" class="piece commit" :disabled="chosen < 0 || !mine" @click="send(s.phase, chosen)">
          {{ chosen < 0 ? '请选一人' : '确认选择 ' + (chosen + 1) + ' 号' }}
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.werewolf-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.moon {
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  width: 100%;
  background: #504469;
  color: #fff6df;
  border-radius: 19px;
  padding: 9px;
  font-size: 14px;
}
.village {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  width: 100%;
}
.person {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.person b {
  max-width: 100%;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  font-size: 13px;
}
.person small {
  font-size: 12px;
  font-weight: 500;
}
.out {
  opacity: 0.5;
}
@container (min-width:600px) and (max-height:370px) {
  .village {
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
  }
  .village button.person {
    padding: 2px;
    min-height: 42px;
  }
  .moon {
    padding: 2px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .werewolf-layout {
    gap: 6px;
  }
}
@container (max-width:599px) and (max-height:530px) {
  .moon { padding: 4px; }
  .werewolf-layout { gap: 6px; }
  .village { gap: 5px; }
}
</style>
