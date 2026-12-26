<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed, ref, watch } from 'vue'
import { place } from '../shared/parcel'
import { faces, points } from './engine'
import Tile from './Tile.vue'
const props = defineProps<{ session: GameSession<State, Move>; conn: unknown }>()
const { s, mine, send, chosen, who } = useRound(props, 'ceramic')
const looking = ref(-1)
function choose(i: number) {
  looking.value = -1
  chosen.value = i
}
watch(
  () => s.value.step,
  () => {
    looking.value = -1
  },
)
const p = computed(() => (looking.value < 0 ? s.value.turn : looking.value))
const board = computed(() => s.value.map[p.value]!)
const gain = (i: number) => points(place(board.value, i, s.value.stock[chosen.value]!)) - s.value.scores[p.value]!
const colors = ['#bddec5', '#f4d3ab', '#ffd3d8', '#edd2eb', '#ffe2a2']
</script>

<template>
  <RoundTable
    :session="session"
    color="#91496b"
    :title="'第 ' + s.round + ' / 9 轮 · ' + who(p) + ' ' + s.scores[p] + ' 分'"
    :hint="p !== s.turn ? '点自己的名字回到你的桌面' : chosen < 0 ? '先从备选中挑一个摊位' : '选择空格放置，数字是本步增分'"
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
        <path fill="#ffda72" d="M7 19H41V38H7Z" />
        <path fill="#724437" d="M11 22H37V29H11Z" />
        <path fill="#d94a2b" d="M10 6H38L46 18Q42 25 35 19Q29 25 24 19Q18 25 13 19Q6 25 2 18Z" />
        <path fill="#fff6df" d="M18 6H30L35 19Q29 25 24 19Q18 25 13 19Z" />
        <circle cx="13" cy="40" r="5" fill="#6a95a4" />
        <circle cx="35" cy="40" r="5" fill="#6a95a4" />
      </svg>
    </template>
    <div class="nightfair-layout" data-tour="step-1">
      <div v-if="s.map.length > 1" class="strip">
        <button v-for="(_, i) in s.map" :key="i" class="piece peek" :class="{ marked: p === i }" @click="looking = i">
          {{ who(i).slice(0, 3) }}
        </button>
      </div>
      <div class="plots">
        <button
          v-for="(x, i) in board"
          :key="i"
          class="plot"
          :style="{ background: x < 0 ? '#fff3d7' : colors[x] }"
          :disabled="!mine || p !== s.turn || chosen < 0 || x >= 0"
          @click="send('place', chosen * 9 + i)"
        >
          <template v-if="x >= 0"
            ><Tile :value="x" /><small>{{ faces[x] }}</small></template
          >
          <span v-else>{{ chosen >= 0 && p === s.turn ? '+' + gain(i) : '·' }}</span>
        </button>
      </div>
      <span class="label">横排集三种 · 竖列凑同类 · 灯铺照亮四邻</span>
    </div>
    <template #controls>
      <div class="strip" data-tour="step-2">
        <button
          v-for="(x, i) in s.stock"
          :key="i"
          class="piece stock"
          :class="{ marked: chosen === i }"
          :disabled="!mine"
          @click="choose(i)"
        >
          <Tile :value="x" />{{ faces[x] }}
        </button>
      </div>
    </template>
  </RoundTable>
</template>

<style scoped>
.nightfair-layout {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.plots {
  width: 100%;
  max-width: 330px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  background: #9b6b52;
  border: 2px solid #44342b;
  border-radius: 16px;
  padding: 8px;
}
.plot {
  height: clamp(46px, 15cqh, 94px);
  color: #48351f;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px dashed #b28e6d;
  font-size: 16px;
  font-weight: 800;
}
.plot:enabled {
  border: 2px solid #7a4d23;
}
.plot small {
  font-size: 11px;
}
.stock {
  display: flex;
  align-items: center;
  flex-direction: column;
  flex: 1;
}
.strip button.peek {
  flex: 1;
  min-width: 0;
  text-overflow: ellipsis;
  max-width: 23%;
  overflow: hidden;
  white-space: nowrap;
  padding: 5px;
  font-size: 13px;
}
@container (min-width:880px) and (min-height:480px) {
  .plots {
    max-width: 440px;
    gap: 9px;
  }
  .plot {
    height: clamp(66px, 14cqh, 102px);
  }
  .plot small {
    font-size: 14px;
  }
  .plot svg,
  .stock svg {
    width: 40px;
    height: 40px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .plots {
    max-width: 310px;
    gap: 3px;
    padding: 4px;
  }
  .plot {
    height: 54px;
    flex-direction: row;
  }
  .peek {
    min-height: 36px;
  }
  .plot svg {
    width: 24px;
    height: 24px;
  }
}
@container (min-width:600px) and (max-height:370px) {
  .nightfair-layout {
    gap: 6px;
  }
}
@container (max-width:599px) and (max-height:570px) {
  .plot {
    height: 62px;
  }
}
@container (max-width:599px) and (max-height:530px) {
  .nightfair-layout {
    gap: 6px;
  }
  .plots {
    gap: 4px;
    padding: 5px;
  }
  .plot {
    height: 56px;
  }
}
</style>
