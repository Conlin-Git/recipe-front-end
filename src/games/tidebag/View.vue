<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import game from './index'
import type { State } from './engine'
import { computed } from 'vue'
import { flipHint } from './preview'
import { name, numbers, targets, roundScore, stopScore, fourBonus, canRisk } from './engine'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who, me } = useRound(props, 'card')

const effect = computed(() => s.value.effects[0])
const canPick = (p: number) => mine.value && !!effect.value && targets(s.value, effect.value.card).includes(p)
/** 一键指定给谁：先给别人，场上只剩自己时才落到自己头上 */
const quick = computed(() => {
  if (!effect.value) return 0
  const list = targets(s.value, effect.value.card)
  return list.find(p => p !== effect.value!.owner) ?? list[0]!
})
const face = computed(() => s.value.rows[s.value.turn]!)
const palette = ['#fbcc64', '#a9d6ce', '#f8ac99', '#bdd7e9', '#f5d9af']
</script>
<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#297c83"
    :title="'第 ' + s.lap + ' 轮 · 目标 200 分'"
    :hint="flipHint(s)"
  >
    <template #seal>
      <path fill="#e98466" d="M18 41Q1 26 3 18Q4 10 11 12Q11 5 19 7Q24 1 29 7Q37 5 37 12Q45 10 45 18Q47 25 30 41Z" />
      <path d="M11 12Q14 26 21 36M19 7Q19 19 23 33M29 7Q30 18 25 33M37 12Q35 26 27 36" stroke-width="1.6" />
      <circle cx="24" cy="35" r="8" fill="#ffedac" />
      <path d="M20 34q1-3 4-3" stroke="#fffdf7" stroke-width="2.5" />
    </template>

    <div class="sea" :class="{ targeting: mine && effect }" data-tour="step-1">
      <div class="deck" :class="{ expanded: s.fourStop || s.risk }">
        <svg viewBox="0 0 55 50" width="46" height="42" stroke="#30231b" stroke-width="2" stroke-linejoin="round">
          <path d="M1 10 29 2 40 40 13 48Z" fill="#f9d36f" />
          <path d="M18 4 49 9 43 48 12 42Z" fill="#6db6b1" />
          <path d="M23 14 42 17 28 39" fill="none" stroke="#fff9eb" stroke-width="5" />
        </svg>
        <b>{{ who(s.turn).slice(0, 6) }} · {{ roundScore(s, s.turn) }} 分</b>
        <span>余 {{ s.pile.length }} 张</span>
        <span v-if="s.fourStop" class="label" tabindex="0" data-tip-tap data-table-keep data-tip="四张小满|恰有四张数字且含 0 至 4 时主动停牌得奖。冻结不算，奖励不翻倍。">{{ fourBonus(s, s.turn) ? '可收' : '四张' }} +{{ s.fourStop }}</span>
        <span v-if="s.risk" class="label" tabindex="0" data-tip-tap data-table-keep data-tip="舍盾加码|每轮一次，弃第二次机会翻新数字另加 6 分，奖励不翻倍，爆牌全失。">{{ s.risk[s.turn] === -1 ? '舍盾' : s.risk[s.turn] ? '加码 +6' : '已舍盾' }}</span>
      </div>
      <div class="line">
        <div
          v-for="n in 7"
          :key="n"
          class="card"
          :class="{ vacant: n > numbers(face).length }"
          :style="n <= numbers(face).length ? { background: palette[numbers(face)[n - 1]! % 5] } : {}"
        >
          <b>{{ numbers(face)[n - 1] ?? (n === 7 ? '+15' : '') }}</b>
          <svg
            v-if="n <= numbers(face).length"
            width="20"
            height="13"
            viewBox="0 0 24 15"
            stroke="#443326"
            stroke-width="1.6"
            fill="none"
            stroke-linecap="round"
          >
            <path d="M2 5Q6 1 10 5T18 5L22 3M3 11Q7 7 11 11T20 10" />
          </svg>
        </div>
      </div>
      <div class="chips">
        <b v-for="c in face.filter((x) => x > 12)" :key="c">{{ name(c) }}</b><span v-if="face.every((c) => c <= 12)">{{
          s.lap > 1 && me >= 0 ? '上轮 +' + s.previous[me] + ' · 七种奖励 15 分' : '翻齐七种数字额外得 15 分'
        }}</span>
      </div>
      <div class="fleet" :class="{ many: s.rows.length > 6 }">
        <button
          v-for="(row, p) in s.rows"
          :key="p"
          class="seat"
          :disabled="!canPick(p)"
          :class="{ active: p === s.turn, pick: canPick(p), out: !!s.status[p] }"
          @click="send('target', p)"
        >
          <span
            ><b>{{ p === me ? '你' : who(p).slice(0, 4) }}</b> {{ s.scores[p] }}
            <em>{{ s.status[p] || '+' + roundScore(s, p) }}</em></span
          >
          <small>{{ row.map(name).join(' ') || '待发牌' }}</small>
        </button>
      </div>
    </div>
    <template #controls
      ><div class="strip" data-tour="step-2">
        <button
          v-if="effect"
          class="piece commit mainAction"
          :disabled="!mine"
          @click="send('target', quick)"
        >
          {{ name(effect.card) }}给{{ who(quick).slice(0, 4) }}
        </button>
        <template v-else>
          <button class="piece" :disabled="!mine || !face.length" @click="send('stay')">
            停牌 +{{ stopScore(s, s.turn) }}
          </button>
          <button class="piece commit mainAction" :disabled="!mine" @click="send('hit')">要牌</button>
          <button v-if="canRisk(s, s.turn)" class="piece" :disabled="!mine" @click="send('risk')">舍盾要牌</button>
        </template>
      </div></template
    >
  </RoundTable>
</template>
<style scoped>
.sea,
.fleet,
.deck,
.line,
.chips,
.seat {
  display: flex;
  align-items: center;
}
.sea {
  width: 100%;
  flex-direction: column;
  gap: 10px;
}
.deck {
  width: 100%;
  gap: 10px;
  font-size: 17px;
}
.deck span {
  margin-left: auto;
  font-size: 13px;
  color: var(--text);
}
.line {
  gap: 5px;
  width: 100%;
  justify-content: center;
}
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  width: 13%;
  height: clamp(56px, 13cqh, 102px);
  font-size: clamp(21px, 4.7cqw, 36px);
  border: 2px solid var(--ink);
  border-radius: 10px;
  box-shadow: 0 3px 0 var(--wood-dark);
  color: var(--ink);
}
.card.vacant {
  border: 1.5px dashed var(--border-strong);
  background: var(--surface-2);
  box-shadow: none;
  font-size: 14px;
  color: var(--text);
}
.chips {
  gap: 5px;
  justify-content: center;
  font-size: 12px;
  min-height: 22px;
}
.chips b {
  border: 1px solid var(--ink);
  color: var(--ink);
  padding: 2px 5px;
  background: #ffdb82;
  border-radius: 6px;
}
.fleet {
  width: 100%;
  flex-wrap: wrap;
  align-items: stretch;
  justify-content: center;
  gap: 6px;
}
.seat {
  flex-direction: column;
  gap: 2px;
  width: 47%;
  min-width: 0;
  padding: 5px;
  background: var(--surface);
  color: var(--text-h);
  border: 1.5px solid var(--border-strong);
  border-radius: 10px;
  font-size: 13px;
}
.seat em {
  font-style: normal;
  font-weight: 700;
  color: var(--accent);
}
.seat small {
  width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text);
  font-size: 11px;
}
.out {
  opacity: 0.64;
}
.active {
  border-color: var(--accent);
}
.pick {
  border-color: #297c83;
  background: #d1ece4;
  color: #1a3d3a;
}
@container (max-height:630px) {
  .sea {
    gap: 5px;
  }
  .fleet {
    gap: 4px;
  }
  .seat {
    padding: 2px 3px;
    font-size: 12px;
  }
  .deck svg {
    height: 29px;
    width: 34px;
  }
  .deck {
    font-size: 14px;
  }
  .card {
    height: 49px;
  }
  .chips {
    min-height: 16px;
  }
  .many .seat small {
    display: none;
  }
}
@container (max-height:370px) {
  .deck svg {
    height: 23px;
  }
  .card {
    height: 40px;
    font-size: 19px;
    border-radius: 7px;
  }
  .card svg {
    display: none;
  }
  .seat {
    width: 32%;
    padding: 2px 1px;
    font-size: 11px;
  }
  .seat small {
    font-size: 10px;
  }
  .many .seat {
    width: 46%;
  }
}
@container (max-height:270px) {
  .sea,
  .fleet {
    gap: 3px;
  }
  .chips b {
    padding: 0 3px;
  }
  .seat {
    line-height: 1.25;
  }
}
.deck .label { flex: none; background: var(--accent-bg); color: var(--accent); border-radius: 6px; padding: 1px 4px; font-size: clamp(11px, 3vmin, 13px); }
@container (max-width: 500px) {
  .deck.expanded { gap: 4px; flex-wrap: wrap; }
  .deck.expanded svg { display: none; }
}
.targeting .line, .targeting .deck, .targeting .chips, .targeting .seat:disabled { display: none; }
.targeting .fleet { overflow-y: auto; align-content: start; }
.targeting .seat.pick { min-height: var(--tap-min, 44px); flex: none; }
.targeting .seat.pick small { display: block; white-space: normal; overflow: visible; }
</style>
