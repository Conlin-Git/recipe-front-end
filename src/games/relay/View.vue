<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import game from './index'
import type { State } from './engine'
import { computed, ref, watch } from 'vue'
import { missions, left, alone, tag, red, yellow, isBlue, ready, pair } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who, me, chosen } = useRound(props, 'card')

const first = ref(-1),
  second = ref(-1),
  double = ref(false),
  probe = ref(false)
const racks = computed(() => {
  const rows: number[][] = []
  s.value.wires.forEach((w, i) => (rows[w.rack] ??= []).push(i))
  return rows.map((row) => ({ row, owner: s.value.wires[row[0]!]!.owner }))
})
/** 谁猜错时报过哪些号码，手里还有 */
const said = computed(() => (s.value.said ?? []).flatMap((list, p) => (list.length ? [{ p, list: [...list].sort((a, b) => a - b).map((k) => (k === 13 ? '黄' : k)).join('、') }] : [])))
const own = computed(() => left(s.value, me.value))
const solo = computed(() => !s.value.marking && !s.value.reply && chosen.value >= 0 && alone(s.value, chosen.value))
const action = computed(() => {
  const t = s.value
  if (t.reply) return 'answer'
  if (t.marking) return own.value.some((i) => isBlue(t.wires[i]!.value)) ? 'mark' : 'skip'
  if (own.value.every((i) => red(t.wires[i]!.value))) return 'reveal'
  if (probe.value) return 'probe'
  return solo.value ? 'solo' : 'cut'
})
const labels = {
  answer: '回应探测',
  mark: '公开标记',
  skip: '无蓝线 · 跳过',
  reveal: '亮出红线',
  probe: '使用探针',
  solo: '独剪',
  cut: '配对剪线',
}
const ok = computed(
  () =>
    ['skip', 'reveal'].includes(action.value) ||
    (chosen.value >= 0 && (action.value !== 'cut' || (first.value >= 0 && (!double.value || second.value >= 0)))),
)
const hint = computed(() => {
  if (action.value === 'answer') return '请选择回应的电线'
  if (action.value === 'mark') return s.value.detector[me.value] ? '点自己的蓝线，向队友公开号码' : '再点一根不同的蓝线完成标记'
  if (probe.value) return '点一根未知线，公开它的颜色或号码'
  if (action.value !== 'cut') return labels[action.value]
  if (chosen.value < 0) return '先选自己的一根非红线'
  return double.value
    ? '双探测 · 在同一牌架选两根线'
    : '再点队友的线，与自己的 ' + tag(s.value.wires[chosen.value]!.value) + ' 配对'
})
function reset() {
  first.value = second.value = chosen.value = -1
  double.value = probe.value = false
}
watch(() => s.value.step, reset)
function toggled(mode: string) {
  const on = mode === 'probe' ? !probe.value : !double.value
  const prev = chosen.value
  reset()
  if (mode === 'probe') probe.value = on
  else {
    double.value = on
    chosen.value = prev
  }
}
function can(i: number) {
  const w = s.value.wires[i]!
  if (!mine.value || w.cut) return false
  if (s.value.reply) return s.value.reply.options.includes(i)
  if (probe.value) return !w.known && w.owner !== me.value
  if (w.owner === me.value) return s.value.marking ? !w.known && isBlue(w.value) : !red(w.value)
  return (
    action.value === 'cut' &&
    chosen.value >= 0 &&
    (!double.value || first.value < 0 || s.value.wires[first.value]!.rack === w.rack)
  )
}
function pick(i: number) {
  if (!can(i)) return
  if (probe.value || s.value.wires[i]!.owner === me.value) {
    chosen.value = chosen.value === i ? -1 : i
    first.value = second.value = -1
  } else if (i === first.value) {
    first.value = second.value
    second.value = -1
  } else if (!double.value || first.value < 0) first.value = i
  else second.value = second.value === i ? -1 : i
}
function play() {
  if (!ok.value) return
  if (action.value === 'cut') send('cut', pair(chosen.value, first.value, second.value).at)
  else send(action.value, Math.max(0, chosen.value))
}
</script>
<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#ba5c37"
    :title="missions[s.mission]!.name + ' · 引信 ' + s.lives + (s.returned ? ' · 已返1' : '')"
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

    <div class="workbench" :class="{ heard: said.length }" data-tour="step-1">
      <div class="legend">已剪 {{ s.scores[0] }} / {{ s.wires.length }}　探针 {{ s.tools.join(' · ') || '已用完' }}</div>
      <div v-if="s.markers.length" class="legend">
        <span v-if="missions[s.mission]!.extra">候选</span
        ><b v-for="v in s.markers" :key="v" :class="{ danger: red(v) }">{{ v / 10 }}</b>
      </div>
      <div v-if="said.length" class="legend said"><span>报过</span><b v-for="x in said" :key="x.p">{{ x.p === me ? '你' : x.p + 1 + '号' }} {{ x.list }}</b></div>
      <div v-for="({ row, owner }, k) in racks" :key="k" class="rack" :class="{ active: owner === s.turn }">
        <strong :title="who(owner)">{{ s.priority === k ? '优先' : owner === me ? '你' : owner + 1 + '号' }}</strong>
        <button
          v-for="i in row"
          :key="i"
          class="wire"
          :data-hint="`w${i}`"
          :disabled="!can(i)"
          :class="{
            veiled: s.wires[i]!.value < 0,
            danger: red(s.wires[i]!.value),
            gold: yellow(s.wires[i]!.value),
            cut: s.wires[i]!.cut,
            public: s.wires[i]!.known,
            picked: i === chosen || i === first || i === second,
          }"
          @click="pick(i)"
        >
          {{ tag(s.wires[i]!.value) }}<i v-if="s.wires[i]!.known && !s.wires[i]!.cut" />
        </button>
      </div>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button v-if="mine && s.marking && s.doubleReport && s.detector[me] && own.filter(i => isBlue(s.wires[i]!.value)).length >= 2"
          class="piece" :disabled="chosen < 0" @click="send('share', chosen)">弃双探测 · 加标一根</button>
        <template v-if="mine && !s.marking && !s.reply && action !== 'reveal'">
          <button v-if="s.detector[me] && !solo" class="piece" :class="{ marked: double }" @click="toggled('double')">
            {{ double ? '取消' : '双探测' }}
          </button>
          <button v-if="ready(s).length" class="piece" :class="{ marked: probe }" @click="toggled('probe')">
            {{ probe ? '取消' : '探针' }}
          </button>
        </template>
        <button class="piece commit" :disabled="!mine || !ok" @click="play">{{ mine ? labels[action] : '等待队友' }}</button>
      </div>
    </template>
  </RoundTable>
</template>
<style scoped>
.workbench {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
/* 多一行「报过」，小手机上从行距里省出来 */
.workbench.heard {
  gap: 6px;
}
.legend,
.rack {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
}
.legend {
  font-size: 13px;
  font-weight: 700;
  color: #775538;
  gap: 7px;
}
.legend.said {
  flex-wrap: wrap;
  gap: 2px 10px;
}
.legend b {
  color: #926111;
}
.legend b.danger {
  color: #b63c28;
}
.rack {
  padding: 6px;
  background: #e4d1b2;
  border-radius: 10px;
  border-bottom: 3px solid #986c46;
}
.rack.active {
  background: #ffd688;
  border-color: #bb572e;
}
.rack strong {
  width: 29px;
  font-size: 13px;
  text-align: center;
  flex: none;
}
.wire {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  padding: 0;
  max-width: 54px;
  height: clamp(35px, 8cqh, 62px);
  border: 1px solid #463d31;
  border-bottom: 4px solid #375977;
  background: #cae8f4;
  color: #254770;
  font-size: clamp(12px, 3cqw, 20px);
  font-weight: 850;
  border-radius: 6px;
  opacity: 1;
}
.wire.veiled {
  background: #46617a;
  color: #f6f1d7;
}
.wire.gold {
  background: #ffde64;
  color: #805110;
}
.wire.danger {
  background: #ff9479;
  color: #831e13;
}
.wire.public {
  border-bottom-color: #2ca073;
}
.wire i {
  position: absolute;
  width: 6px;
  height: 6px;
  top: 1px;
  right: 1px;
  background: #247854;
  border-radius: 50%;
}
.wire.cut {
  opacity: 0.44;
  text-decoration: line-through;
}
.wire.picked {
  transform: translateY(-4px);
  background: #fffbee;
  color: #992f16;
  box-shadow: 0 0 0 2px #df4a1d;
}
@container (max-width:680px) {
  .rack {
    gap: 1px;
    padding-inline: 2px;
  }
  .rack strong {
    width: 23px;
    font-size: 11px;
  }
  .wire {
    font-size: 12px;
  }
}
@container (max-height:480px) {
  .workbench {
    gap: 4px;
  }
  .rack {
    padding: 3px 2px;
    border-bottom-width: 2px;
  }
  .wire {
    height: 32px;
  }
  .legend {
    font-size: 12px;
  }
}
@container (max-height:270px) {
  .workbench {
    gap: 3px;
  }
  .rack {
    padding: 2px;
    border-bottom-width: 1px;
  }
  .wire {
    height: 28px;
    border-bottom-width: 2px;
  }
  .legend {
    line-height: 14px;
    gap: 4px;
  }
}
.rack .wire:enabled { min-height: var(--tap-min, 44px); }
@container (max-height: 370px) {
  .workbench { gap: 2px; }
  .rack { padding-block: 1px; border-bottom-width: 1px; }
}
@container (max-width: 499px) and (max-height: 550px) {
  .workbench { gap: 3px; }
  .rack { padding-block: 2px; border-bottom-width: 1px; }
  .rack .wire:disabled { height: 31px; }
}
</style>
