<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { covered } from '../../design-system/rest'
import { accusedBy, nextSpeaker, targets } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, me, mine, send, chosen, who } = useRound(props, 'wood', (state) => state.phase)
const show = ref(false)
const historyOpen = ref(false)
const role = computed(() => s.value.roles[me.value] ?? '未知')
const available = computed(() => (mine.value ? targets(s.value, me.value) : []))
const canReveal = computed(() => me.value >= 0 && props.session.mode !== 'replay' && role.value !== '未知')
// 全明牌复盘和实时观战都没有座位，只有前者写出所有人的身份
const open = computed(() => props.session.mode === 'replay' && props.session.mySeat === null && !s.value.end)
function conceal() { show.value = false }
function onGuide(event: MouseEvent) {
  if ((event.target as Element)?.closest('.round-guide')) conceal()
}
function submit(at: number) {
  conceal()
  send(s.value.phase, at)
}
watch([me, canReveal, () => s.value.day, () => s.value.phase, () => s.value.end, () => props.session.isMyTurn], conceal)
watch(() => covered.value, on => { if (on) conceal() })
watch(show, (on, _, cleanup) => {
  if (!on) return
  const timer = setTimeout(conceal, 8000)
  cleanup(() => clearTimeout(timer))
})
onMounted(() => {
  document.addEventListener('visibilitychange', conceal)
  window.addEventListener('blur', conceal)
  window.addEventListener('pagehide', conceal)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', conceal)
  window.removeEventListener('blur', conceal)
  window.removeEventListener('pagehide', conceal)
})
function status(i: number) {
  const r = s.value.roles[i]!
  if (s.value.end) return r
  if (show.value && canReveal.value) {
    if (i === me.value || (role.value === '狼人' && r === '狼人')) return r
    if (role.value === '预言家') {
      const seen = s.value.seen[me.value]?.[i]
      if (seen === 1) return '查验为狼'
      if (seen === 0) return '查验好人'
    }
  }
  if (!s.value.alive[i]) return '离场'
  const suspected = s.value.suspicion[i]!
  return s.value.phase !== 'night' && suspected >= 0 ? '疑 ' + (suspected + 1) + ' 号' : '在场'
}
const task = computed(() => {
  if (s.value.defending) return (s.value.turn + 1) + ' 号自辩，可改指认或跳过'
  if (s.value.phase === 'talk') {
    const next = nextSpeaker(s.value)
    return '请语音发言，再选择怀疑对象或跳过' + (s.value.first != null && next !== null ? ' · 下位 ' + (next + 1) + ' 号' : '')
  }
  if (s.value.phase === 'vote') return '选择放逐对象，最高票平票无人出局'
  if (!show.value) return '私下查看身份，8 秒后收起'
  if (role.value === '狼人') return '与同伴选择袭击对象'
  if (role.value === '守卫') return '守护一人，不能连续守同一人'
  if (role.value === '预言家') return '选择一人查验，天亮后显示结果'
  return '闭眼等待天亮'
})
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#65578b"
    :title="
      '第 ' + s.day + (s.phase === 'night' ? ' 夜 · 全员行动' : s.phase === 'talk' ? ' 天 · 依次发言' : ' 天 · 同时投票')
    "
    :hint="task"
    @click="onGuide"
  >
    <template #seal>
      <path fill="#77689b" d="M7 27 4 4 17 12Q24 9 31 12L44 4 41 27 24 44Z" />
      <path d="m9 10 5 4-4 1Zm30 0-5 4 4 1Z" stroke="none" fill="#edb289" />
      <path fill="#fff0c9" d="M4 23Q19 22 24 34Q29 22 44 23L39 30 41 31Q33 40 24 44Q14 39 7 31L9 30Z" />
      <path d="M10 17q3 4 9 5m19-5q-3 4-9 5" stroke-width="3" />
      <path d="M20 34Q24 33 28 34L24 38Z" fill="#34263f" />
    </template>
    <div class="werewolf-layout" data-tour="step-1">
      <div class="moon">
        <button class="piece identity" :disabled="!canReveal" :aria-expanded="show" @click="show = !show">{{ show ? role + ' · 收起' : '查看身份' }}</button>
        <span>在场 {{ s.alive.filter(Boolean).length }} 人 · 初始 {{ s.roles.length >= 9 ? 3 : 2 }} 狼</span>
        <button class="piece journal" :disabled="!s.history.length" @click="conceal(); historyOpen = true">回顾</button>
      </div>
      <div class="village">
        <button
          v-for="(_, i) in s.roles"
          :key="i"
          class="piece person"
          :data-hint="`s${i}`"
          :class="{ marked: i === chosen, out: !s.alive[i] }"
          :disabled="!available.includes(i)"
          @click="chosen = i"
        >
          <b>{{ i + 1 }} · {{ who(i).slice(0, 4) }}</b>
          <small>{{ open ? s.roles[i] + ' · ' : '' }}{{ status(i) }}{{ s.phase !== 'night' && s.first === i ? ' · 首谈' : '' }}{{ s.phase !== 'night' && s.defenseMin && accusedBy(s, i) ? ' · 被指 ' + accusedBy(s, i) : '' }}{{ s.defending && s.turn === i ? ' · 自辩' : '' }}</small>
        </button>
      </div>
      <span class="label">{{ s.history.at(-1) || '守卫可自守，狼人同票随机选择' }}</span>
      <BaseDialog :open="historyOpen" title="村庄记事 · 公开记录" icon="moon" @close="historyOpen = false">
        <div class="entries">
          <p v-for="(line, i) in s.history.slice().reverse()" :key="s.history.length - i" :class="{ dawn: line.startsWith('第 ') }">{{ line }}</p>
        </div>
      </BaseDialog>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button v-if="s.phase === 'talk' || !available.length" class="piece" :disabled="!mine" @click="submit(-2)">
          {{ s.defending ? '跳过自辩' : s.phase === 'talk' ? '发言结束' : '闭眼' }}
        </button>
        <button v-if="available.length" class="piece commit" :disabled="chosen < 0 || !mine" @click="submit(chosen)">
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
  box-shadow: inset 0 0 0 2px #3e3257;
  color: #fff6df;
  border-radius: 19px 17px 21px 16px;
  padding: 9px;
  font-size: 14px;
}
.moon span { text-align: center; font-size: 12px; }
.moon .piece { padding-inline: 6px; font-size: 13px; }
.moon .piece:disabled { opacity: .65; }
.entries { display: grid; gap: 6px; }
.entries p { padding: 5px 4px; border-bottom: 1px dashed var(--border); line-height: 1.5; }
.entries .dawn { color: var(--text-h); font-family: var(--serif); font-weight: 800; border-bottom-color: var(--wood-mid); }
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
@container (min-width:500px) and (max-height:370px) {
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
  .werewolf-layout {
    gap: 6px;
  }
}
@container (max-width:499px) and (max-height:530px) {
  .moon { padding: 4px; }
  .werewolf-layout { gap: 6px; }
  .village { gap: 5px; }
}
@container (max-width:499px) and (max-height:465px) {
  .village { grid-template-columns: repeat(4, 1fr); }
  .village .piece { padding: 2px; }
}
</style>
