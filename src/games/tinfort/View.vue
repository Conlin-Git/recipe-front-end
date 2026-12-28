<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed } from 'vue'
import { orders, forts, supplyPath, valueAt } from './engine'
import { previewOrder } from './preview'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, me, send, chosen } = useRound(props, 'wood')
const actions = computed(() => (mine.value ? orders(s.value, me.value) : []))
const order = computed(() => actions.value.find((a) => a.at === chosen.value))
const build = computed(() => actions.value.find(a => a.at === chosen.value && a.type === 'build'))
const path = computed(() => chosen.value < 0 ? [] : supplyPath(s.value, chosen.value))
const preview = computed(() => order.value ? previewOrder(s.value, me.value, order.value) : null)
const labels: Record<string, string> = { march: '进驻', hit: '突袭', fire: '远射', reinforce: '增援' }
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#b74730"
    :title="'铁皮兵团 · 第 ' + Math.min(16, Math.ceil((s.step + 1) / 2)) + ' / 16 轮'"
    :hint="preview?.text ?? '选有边框的地块查看可用命令'"
  >
    <template #seal>
      <path d="M10 29Q2 29 3 37Q4 44 12 43H36Q46 43 45 35Q44 29 37 29Z" fill="#517060" />
      <path d="M6 29V19H10V10Q17 8 29 9V16H45V22H34L39 29Z" fill="#df6c3a" />
      <circle cx="13" cy="36" r="4" fill="#f6d365" />
      <circle cx="34" cy="36" r="4" fill="#f6d365" />
      <path d="M21 36h5M41 16v6" />
      <path d="M15 14H24V21H15Z" fill="#9cd5cf" />
      <path d="M17 18l2-2" stroke="#fffdf7" stroke-width="1.5" />
    </template>
    <div class="tinfort-layout" data-tour="step-1">
      <div class="strip">
        <b>红方 {{ s.scores[0] }} 分</b><span>对</span><b>蓝方 {{ s.scores[1] }} 分</b>
      </div>
      <div class="field">
        <button
          v-for="(x, i) in s.units"
          :key="i"
          class="post"
          :class="{ red: x > 0, blue: x < 0, fort: forts.includes(i), aim: i === chosen, support: preview?.support.includes(i) || path.includes(i) }"
          :disabled="!(s.supply && forts.includes(i)) && !actions.some((a) => a.at === i)"
          @click="chosen = i"
        >
          <small>{{ forts.includes(i) ? (s.supply ? valueAt(s, i) + ' 分' : '据点') : '地块' }}</small>
          <strong>{{ x ? (x > 0 ? '红' : '蓝') + Math.abs(x) : '＋' }}</strong>
        </button>
      </div>
      <div v-if="s.supply || s.works" class="label" data-tip-tap tabindex="0" :data-tip="'战地规则|' + (s.supply ? '同色地块共边连到起始角，据点额外加 ' + s.supply + ' 分。' : '') + (s.works ? '每方一次，单队据点耗一弹增至三队。' : '')">
        {{ s.supply ? '补给 +' + s.supply + ' · ' : '' }}余弹 红 {{ s.ammo[0] }} 蓝 {{ s.ammo[1] }}{{ s.works ? ' · 筑垒 ' + s.works.map(x => x ? '可' : '用尽').join('/') : '' }}
      </div>
      <div v-else class="label">据点 3 分 · 地块 1 分 · 远射余量 红 {{ s.ammo[0] }} 蓝 {{ s.ammo[1] }}</div>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button v-if="build" class="piece" @click="send('build', build.at)">耗 1 弹至 3 队</button>
        <button class="piece commit" :disabled="!mine || !order" @click="order && send(order.type, order.at)">
          {{ order ? '确认' + labels[order.type] : '请选阵地' }}
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.tinfort-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.field {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  width: 100%;
  max-width: 360px;
  padding: 10px;
  border-radius: 16px;
  background: #8a6643;
  border: 2px solid #352819;
  border-image: var(--nib-ctl);
  box-shadow: 0 3px 0 var(--paint-brown);
}
.post {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: clamp(48px, 12cqh, 72px);
  background: #fff0c9;
  border-radius: 10px 8px 9px 7px;
  border: 2px solid #352819;
  color: #513b2a;
  box-shadow: 0 3px 0 #49372a;
}
.post:disabled {
  border-color: transparent;
  box-shadow: none;
}
.post small {
  font-size: 11px;
}
.red {
  background: #ad3e2b;
  color: #fff8e7;
}
.blue {
  background: #315e88;
  color: #fff8e7;
}
.post.fort {
  box-shadow: inset 0 0 0 3px #ffc147;
}
.post.support {
  border: 2px dashed #fff6df;
}
.aim {
  outline: 3px solid #fffdf7;
  transform: translateY(-3px);
}
@container (min-width:500px) and (max-height:370px) {
  .field {
    max-width: 300px;
    padding: 6px;
    gap: 4px;
  }
  .post {
    height: clamp(37px, 15.5cqh, 45px);
  }
}
@container (min-width:500px) and (max-height:370px) {
  .tinfort-layout {
    gap: 6px;
  }
}
@container (max-width:499px) and (max-height:530px) {
  .field {
    padding: 6px;
  }
  .post {
    height: 51px;
  }
}
@container (max-width:499px) and (max-height:465px) {
  .post { height: 45px; }
  .tinfort-layout { gap: 5px; }
}
.field .post { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
