<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import game from './index'
import type { State } from './engine'
import { computed, ref, watch } from 'vue'
import { habitatDelta, habitats, needSpirit } from './engine'
import { allowed, patterns, full, brief, value } from './animals'
import { board, shape, legal, names, paint, surface, landscape } from './land'
import Tile from './Tile.vue'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who, me } = useRound(props, 'ceramic')

const target = ref<number | null>(null)
const page = ref(false),
  token = ref(0),
  animal = ref(-1),
  looking = ref(-1)
const seat = computed(() => (looking.value >= 0 ? looking.value : s.value.turn))
const field = computed(() => s.value.fields[seat.value]!)
const columns = computed(() =>
  shape(s.value.islands).map((_, x) => board(field.value).pos.flatMap((pos, i) => (pos.x === x ? [i] : []))),
)
const cards = computed(() => s.value.cards[seat.value]!)
const owned = computed(() => cards.value.map((c, j) => ({ ...c, j })).filter((c) => !full(c)))
const picking = computed(() => needSpirit(s.value, s.value.turn))
const species = computed(() => cards.value[animal.value])
const own = computed(() => mine.value && seat.value === me.value)
const replace = computed(
  () => s.value.taken && !s.value.hand.length && s.value.fields.length === 1 && !s.value.adopted && s.value.deck.length > 0,
)
const terrain = computed(() => s.value.hand[token.value])
const habitatLabel = computed(() => {
  const points = habitats(s.value, field.value)
  return [s.value.wetland && '湿地' + points.wetland, s.value.migration && '廊道' + points.migration].filter(Boolean).join(' · ')
})
const habitatTip = computed(
  () => '版图奖励|格上数字预览本步奖励增减。' +
    (s.value.wetland ? '树或田恰邻两格水，各加 ' + s.value.wetland + ' 分，多一格水失去奖励。' : '') +
    (s.value.migration ? '动物和自然之灵落户格相连至少三格，每片加 3 分，连成一片后只算一次。' : ''),
)
const changes = computed(() =>
  habitatLabel.value ? field.value.map((_, i) => {
    if (!can(i)) return ''
    const delta = habitatDelta(s.value, field.value, i, species.value ? undefined : terrain.value)
    return delta ? (delta > 0 ? '+' : '') + delta : ''
  }) : [],
)
const description = computed(
  () =>
    landscape(field.value)
      .map((n, i) => ['树', '山', '田', '屋', s.value.islands ? '岛' : '河'][i] + String(n))
      .join(' · ') +
    ' · 动物' +
    cards.value.reduce((a, c) => a + value(c, field.value), 0),
)
const hint = computed(() => {
  if (target.value !== null) return `第 ${target.value + 1} 格，再点一次放置，点别格改选`
  if (!own.value) return '点自己的名字返回'
  if (picking.value) return '选择一位自然之灵'
  if (page.value) return '图案首格为落点，数字是高度'
  if (species.value)
    return (
      patterns[species.value.id]!.name +
      ' · ' +
      brief(species.value.id) +
      (possible(species.value.id) ? ' · 点亮格落户' : ' · 暂无栖息地')
    )
  if (!s.value.taken) return '取一组三枚地形，也可先收养动物'
  return terrain.value != null ? '点格子放「' + names[terrain.value] + '」，可换顺序' : '可安置动物或结束回合'
})
watch([seat, terrain, species, page, token], () => { target.value = null })
function reset() {
  target.value = null
  page.value = false
  animal.value = looking.value = -1
  token.value = 0
}
watch(() => s.value.step, reset)
function see(i: number) {
  reset()
  looking.value = i
}
function showCards() {
  animal.value = -1
  page.value = !page.value
}
function choose(i: number) {
  animal.value = i
  page.value = false
}
function can(i: number) {
  if (!own.value || picking.value || page.value) return false
  if (species.value) return allowed(field.value, species.value.id, i)
  return terrain.value != null && legal(field.value[i]!, terrain.value)
}
function place(i: number) {
  if (!can(i)) return
  if (target.value !== i) { target.value = i; return }
  target.value = null
  if (species.value) send('settle', animal.value * 32 + i)
  else send('place', token.value * 32 + i)
}
function possible(id: number) {
  return field.value.some((_, i) => allowed(field.value, id, i))
}
function reward(id: number) {
  if (id === 32) return '高山 ×4'
  if (id === 33) return '田群 2 / 10'
  return patterns[id]!.track.join(' / ')
}
</script>
<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#447963"
    :title="'自然和弦 · ' + (s.final ? '最后一轮' : '第 ' + s.lap + ' 轮')"
    :hint="hint"
  >
    <template #seal>
      <path d="M8 21Q7 41 24 45Q41 41 40 21Z" fill="#edac53" />
      <path d="M5 23Q4 9 22 10L21 4 26 3 27 10Q43 10 43 23Q25 21 5 23Z" fill="#915d37" />
      <path d="M25 8Q32 -1 44 5Q36 15 25 8Z" fill="#73ae6a" />
      <path d="M12 18l4-3m4 3 4-3m4 3 3-2" stroke="#e7ad6d" stroke-width="1.6" />
      <path d="M19 42V34A5 5 0 0 1 29 34V42Z" fill="#2d7353" />
      <path d="M26 36h.1" stroke="#ffdf77" />
    </template>

    <div class="habitat" data-tour="step-1">
      <div class="players">
        <button v-for="(score, p) in s.scores" :key="p" :class="{ focus: p === seat }" @click="see(p)">
          {{ who(p).slice(0, 3) }} {{ score }}
        </button>
      </div>
      <template v-if="picking || page">
        <div class="market">
          <template v-for="(id, i) in picking ? [32, 33] : s.market" :key="i">
            <button
              v-if="id >= 0"
              class="animal"
              :data-hint="`m${i}`"
              :disabled="!own || (!picking && (s.adopted || owned.length >= 4))"
              @click="picking ? send('spirit', id) : send('take', i)"
            >
              <strong>{{ patterns[id]!.name }}</strong><span>{{ brief(id) }}</span
              ><b>{{ reward(id) }}</b>
            </button>
          </template>
        </div>
        <template v-if="!picking">
          <div class="label">待安置 {{ owned.length }} / 4 · 累计完成 {{ cards.length - owned.length }}</div>
          <div class="companions">
            <button v-for="c in owned" :key="c.id" :disabled="!own" :class="{ focus: possible(c.id) }" @click="choose(c.j)">
              {{ patterns[c.id]!.name }} {{ c.count }} · {{ brief(c.id) }}
            </button>
          </div>
        </template>
      </template>
      <template v-else>
        <div class="island" :class="{ wide: s.islands }">
          <div v-for="(column, k) in columns" :key="k" class="column">
            <button
              v-for="i in column"
              :key="i"
              class="plot"
              :data-hint="`p${i}`"
              :class="{ legal: can(i), chosen: target === i, locked: field[i]!.cube }"
              :aria-label="i + 1 + ' 格 ' + (names[surface(field[i]!)] ?? '空地') + (changes[i] ? ' 奖励' + changes[i] : '')"
              :disabled="!can(i)"
              @click="place(i)"
            >
              <svg class="hex" viewBox="0 0 58 50" aria-hidden="true">
                <path
                  d="M16 1L42 1Q44 1 45 3L56 23Q57 25 56 27L45 47Q44 49 42 49H16Q14 49 13 47L2 27Q1 25 2 23L13 3Q14 1 16 1Z"
                  :fill="paint[surface(field[i]!)] ?? '#fcf2d7'"
                  :stroke="can(i) ? '#297557' : '#99835c'"
                  :stroke-width="can(i) ? 3 : 1.3"
                />
              </svg>
              <Tile v-if="field[i]!.stack.length" :value="surface(field[i]!)" />
              <span v-else-if="!changes[i]">{{ can(i) ? '+' : '·' }}</span>
              <small v-if="changes[i]" class="delta">{{ changes[i] }}</small>
              <b v-if="field[i]!.stack.length > 1">{{ field[i]!.stack.length }}</b>
              <i v-if="field[i]!.cube"></i>
            </button>
          </div>
        </div>
        <div class="label">
          {{ description }}
          <span v-if="habitatLabel" class="bonus" data-tip-tap tabindex="0" :data-tip="habitatTip">{{ habitatLabel }}</span>
        </div>
      </template>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <template v-if="!picking">
          <button v-if="!own && mine" class="piece commit" @click="see(me)">回到我的版图</button>
          <template v-else-if="own && !page && !species">
            <div v-if="!s.taken" class="supply">
              <button
                v-for="(group, i) in s.stock"
                :key="i"
                class="stock"
                :data-hint="`g${i}`"
                :disabled="group.length !== 3"
                @click="send('draft', i)"
              >
                <span v-for="(t, j) in group" :key="j" :style="{ background: paint[t] }">{{ names[t] }}</span>
              </button>
            </div>
            <template v-else-if="s.hand.length">
              <button
                v-for="(t, j) in s.hand"
                :key="j"
                class="piece token"
                :data-hint="`t${j}`"
                :class="{ marked: j === token }"
                @click="token = j"
              >
                <Tile :value="t" />{{ names[t] }}
              </button>
            </template>
            <button v-else class="piece commit" @click="send('end')">完成回合</button>
          </template>
          <button v-if="species" class="piece" @click="choose(-1)">取消落户</button>
          <button v-else class="piece" @click="showCards">{{ page ? '回到版图' : '动物 · ' + owned.length }}</button>
          <template v-if="own && page && replace"
            ><button v-for="(_, i) in s.market" :key="i" class="piece" @click="send('replace', i)">
              换 {{ i + 1 }} 结束
            </button></template
          >
        </template>
      </div>
    </template>
  </RoundTable>
</template>
<style scoped>
.habitat,
.column,
.market,
.stock {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.habitat,
.market {
  width: 100%;
  gap: 6px;
}
.players,
.island,
.plot,
.supply,
.token,
.companions,
.animal {
  display: flex;
  align-items: center;
  justify-content: center;
}
.players,
.supply,
.companions {
  gap: 5px;
}
.habitat button,
.stock {
  border: 1.5px solid #8e7651;
  border-radius: 9px;
  background: #fffae9;
  font-weight: 700;
  padding: 5px;
  font-size: 13px;
  color: #473722;
}
.habitat button:disabled {
  opacity: 1;
}
.habitat .focus {
  background: #386c56;
  color: #fff;
}
.island {
  width: 100%;
  padding: 4px;
  background: #bfdbc4;
  border-radius: 20px;
}
.column {
  gap: 1px;
  margin: 0 -1.2%;
}
.plot.plot {
  width: clamp(32px, min(15cqw, 10cqh), 74px);
  height: clamp(28px, min(13cqw, 8.6cqh), 64px);
  border-radius: 32%;
  padding: 0;
  position: relative;
  border: 0;
  background: transparent;
  color: #8f7859;
  font-size: 20px;
}
.wide .plot {
  width: clamp(30px, min(12cqw, 10cqh), 64px);
  height: clamp(26px, min(10cqw, 8.6cqh), 56px);
}
.plot.legal {
  color: #297557;
}
.plot svg {
  width: 65%;
  height: 72%;
  position: relative;
}
.plot span {
  position: relative;
}
.bonus, .delta {
  color: var(--accent);
  background: var(--surface);
  border-radius: 0.5em;
  padding: 0 0.3em;
  white-space: nowrap;
}
.bonus { cursor: help; }
.delta {
  position: absolute;
  font-size: clamp(11px, 3.4vmin, 15px);
  pointer-events: none;
}
.plot .hex {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}
.plot b,
.plot i {
  position: absolute;
  right: 1px;
  top: 1px;
  font-size: 11px;
  border-radius: 50%;
  color: white;
  background: #513c23;
  width: 14px;
  height: 14px;
  line-height: 14px;
}
.plot i {
  left: 1px;
  top: auto;
  bottom: 1px;
  background: #e2552d;
  border: 2px solid white;
}
.supply {
  width: 100%;
}
.stock {
  flex: 1;
  max-width: 62px;
  gap: 2px;
  padding: 4px 0;
  box-shadow: 0 2px #987249;
}
.stock span {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  line-height: 25px;
  border-radius: 50%;
  font-size: 14px;
}
.token svg {
  width: 22px;
  height: 22px;
}
.market .animal {
  width: 100%;
  justify-content: space-between;
  background: #fdf6db;
  padding: 8px 12px;
}
.market .animal:disabled {
  opacity: 0.65;
}
.animal strong {
  color: #397251;
}
.companions {
  flex-wrap: wrap;
}
@container (max-height:480px) {
  .habitat,
  .market {
    gap: 3px;
  }
  .market .animal {
    padding: 4px 7px;
  }
  .plot.plot {
    width: clamp(30px, 12cqh, 47px);
    height: clamp(26px, 10.7cqh, 41px);
  }
  .stock span {
    width: 21px;
    line-height: 20px;
    font-size: 12px;
  }
}
@container (min-width:500px) and (max-width:800px) {
  .plot.plot {
    width: clamp(32px, min(10cqw, 12cqh), 55px);
    height: clamp(28px, min(8.6cqw, 10.7cqh), 48px);
  }
  .wide .plot {
    width: clamp(26px, 7cqw, 47px);
    height: clamp(23px, 6cqw, 41px);
  }
}
@container (max-width:499px) and (max-height:630px) {
  .stock span {
    line-height: 21px;
    width: 22px;
  }
}
@container (max-width:499px) and (max-height:570px) {
  .supply {
    width: 66%;
    gap: 3px;
  }
  .stock {
    padding: 2px;
  }
  .stock span {
    line-height: 19px;
    width: 20px;
    font-size: 12px;
  }
  .habitat,
  .market {
    gap: 3px;
  }
  .plot.plot {
    height: clamp(25px, 6.4cqh, 36px);
    width: clamp(29px, 7.6cqh, 43px);
  }
  .market .animal {
    padding: 4px 7px;
  }
}
@container (min-width:500px) and (max-height:280px) {
  .stock {
    padding: 1px;
  }
  .stock span {
    width: 18px;
    line-height: 16px;
  }
  .supply {
    gap: 3px;
  }
}
@container (min-width:500px) and (max-height:365px) {
  .companions {
    gap: 3px;
    width: 100%;
  }
  .companions button {
    width: 48%;
    font-size: 12px;
    line-height: 16px;
    padding: 3px 0;
  }
  .market .animal {
    font-size: 12px;
    line-height: 16px;
    padding: 4px 8px;
  }
}
@container (min-width:500px) and (max-height:280px) {
  .habitat,
  .market,
  .companions {
    gap: 2px;
  }
  .players button,
  .market .animal,
  .companions button {
    padding: 2px 4px;
    font-size: 11px;
    line-height: 14px;
  }
}
.players button { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
.island .plot.chosen { outline: 3px solid var(--accent); background: var(--accent-bg); }
</style>
