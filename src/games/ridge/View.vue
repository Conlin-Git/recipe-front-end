<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import game from './index'
import type { State } from './engine'
import { computed } from 'vue'
import { cols, top, used, routes, height, campHeight } from './engine'
import { campHint } from './preview'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, who } = useRound(props, 'dice')

const options = computed(() => routes(s.value))
const ink = ['#d95133', '#2876a3', '#41916a', '#99519a']
const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
</script>
<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#32729a"
    :title="'欲罢不能 · ' + who(s.turn).slice(0, 5) + '行动'"
    :hint="campHint(s)"
  >
    <template #seal>
      <path d="M25 31V4Q32 2 43 9Q37 9 25 15" fill="#e94b29" />
      <path fill="#4278a1" d="M2 43 14 24 18 29 25 16 35 32 39 28 46 43Q24 45 2 43Z" />
      <path fill="#fffdf7" d="M16 32 25 16 35 32 27 29 24 34 22 28Z" />
      <path d="M10 40l4-7m14 2 3 5m6-4 2 4" stroke="#27486b" stroke-width="1.6" />
    </template>

    <div class="range" data-tour="step-1">
      <div class="legend">
        <span v-for="(v, i) in s.scores" :key="i" :class="{ active: i === s.turn }"
          ><i :style="{ background: ink[i] }" />{{ who(i).slice(0, 3) }} {{ v }}/3</span
        >
      </div>
      <div class="cliffs">
        <div v-for="i in cols" :key="i" class="track" :class="{ open: s.progress[i], locked: s.owners[i] !== -1 }">
          <div v-for="h in top(i)" :key="h" class="step" :class="{ summit: h === 1 }">
            <template v-for="(r, p) in s.saved" :key="p">
              <i v-if="r[i] === top(i) + 1 - h" class="marker" :style="{ background: ink[p] }" />
            </template>
            <b v-if="s.progress[i] && height(s, i) === top(i) + 1 - h" class="climber" />
          </div>
          <strong :style="s.owners[i] !== -1 ? { background: ink[s.owners[i]!], color: '#fff' } : {}">{{ i }}</strong>
        </div>
      </div>
      <div class="dice">
        <span v-if="s.soloCamp" data-tip-tap data-table-keep tabindex="0" data-tip="单道扎营|本回合只开一道且已推进至少两格，扎营多走一格，不超过顶点。">单道 +1</span>
        <span v-if="s.rerolls" data-tip-tap data-table-keep tabindex="0" data-tip="改道重掷|有合法配对时可重掷全部四骰。若无路可走，照常撤回本回合白子。">改道 ×{{ s.rerolls[s.turn] }}</span>
        <svg v-for="(die, i) in s.dice" :key="i" viewBox="0 0 36 36" width="34" height="34" :aria-label="String(die)">
          <rect x="1" y="1" width="34" height="34" rx="8" fill="#fffaf0" stroke="#382c1d" stroke-width="2" />
          <circle
            v-for="pip in pips[die - 1]"
            :key="pip"
            :cx="9 + (pip % 3) * 9"
            :cy="9 + Math.floor(pip / 3) * 9"
            r="3"
            :fill="die === 1 ? '#d94a2b' : '#32251a'"
          />
        </svg>
        <span v-if="!s.dice.length"
          >白子 {{ used(s).length }} / 3　·　{{ s.soloCamp || s.rerolls ? '' : used(s).length ? '可继续掷骰或扎营' : '选择配对后开始登山' }}</span
        >
      </div>
    </div>
    <template #controls
      ><div class="strip" data-tour="step-2">
        <template v-if="s.dice.length">
          <button
            v-for="(r, index) in options"
            :key="index"
            class="piece path"
            :disabled="!mine"
            @click="send('climb', index)"
          >
            {{ r.join(' + ') }}
          </button>
          <button v-if="s.rerolls?.[s.turn]" class="piece path" :disabled="!mine" @click="send('reroll')">重掷</button>
        </template>
        <template v-else>
          <button v-if="used(s).length" class="piece" :disabled="!mine" @click="send('camp')">扎营{{ used(s).some(i => campHeight(s, i) > height(s, i)) ? ' +1' : '' }}</button>
          <button class="piece commit" :disabled="!mine" @click="send('roll')">掷骰探路</button>
        </template>
      </div></template
    >
  </RoundTable>
</template>
<style scoped>
.range {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cliffs,
.step,
.legend,
.legend span,
.dice {
  display: flex;
  align-items: center;
  justify-content: center;
}
.legend {
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
}
.legend span {
  gap: 3px;
}
.active {
  font-weight: 800;
  text-decoration: underline;
}
.legend i,
.marker,
.climber {
  display: block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid #41271a;
  flex: none;
}
.cliffs {
  gap: 3px;
  padding: 8px 4px;
  border-radius: 16px;
  align-items: flex-end;
  background: linear-gradient(165deg, #d4ebe6, #91bfd2);
  border: 1.5px solid #4e6a76;
}
.track {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: center;
}
.track strong {
  border-radius: 6px;
  background: #ffefcd;
  color: #382c1d;
  font-size: 14px;
  padding: 3px 0;
}
.step {
  position: relative;
  background: #f9fbef;
  border-radius: 4px;
  height: clamp(12px, 2.9cqh, 23px);
  border: 1px solid #6795aa;
}
.summit {
  background: #ffce70;
}
.open strong {
  background: #283c57;
  color: #fff;
}
.locked .step {
  background: #a3bdc8;
}
.marker {
  width: 23%;
  height: 70%;
  border-radius: 3px;
}
.climber {
  position: absolute;
  top: 5%;
  left: 27%;
  width: 46%;
  height: 90%;
  background: white;
  border: 1.5px solid #33291d;
}
.dice {
  min-height: 34px;
  gap: 6px;
  font-weight: 700;
  font-size: 13px;
}
.strip .piece.path {
  min-width: 62px;
  flex: 1;
  white-space: nowrap;
  padding: 4px 6px;
}
@container (max-height:520px) {
  .range {
    gap: 4px;
  }
  .cliffs {
    padding: 4px;
    gap: 2px;
  }
  .track {
    gap: 1px;
  }
  .track strong {
    font-size: 12px;
    padding: 1px;
  }
  .legend {
    font-size: 11px;
    gap: 5px;
  }
  .step {
    height: clamp(8px, 2.8cqh, 14px);
  }
  .dice {
    min-height: 22px;
    font-size: 12px;
  }
  .dice svg {
    height: 24px;
    width: 24px;
  }
}
.dice [data-tip-tap] { background: var(--accent-bg); color: var(--accent); border-radius: 5px; padding: 1px 3px; white-space: nowrap; font-size: clamp(11px, 3vmin, 13px); }
@container (max-height: 300px) {
  .range { gap: 2px; }
  .step { height: clamp(4px, 2.7cqh, 8px); }
  .cliffs { padding-block: 1px; }
}
</style>
