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
const colors = ['#bce2ed', '#b4d5b5', '#e5edaf', '#f7ce94', '#fce4a7', '#f6d8dd']
</script>

<template>
  <RoundTable
    :session="session"
    color="#43805d"
    :title="'第 ' + s.round + ' / 16 轮 · ' + who(p) + ' ' + s.scores[p] + ' 分'"
    :hint="
      p !== s.turn ? '点自己的名字回到你的桌面' : chosen < 0 ? '先挑一张地形或动物' : '选择空格放置，数字是本步增分'
    "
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
        <path d="M8 21Q7 41 24 45Q41 41 40 21Z" fill="#edac53" />
        <path d="M5 23Q4 9 22 10V3H27V10Q43 10 43 23Z" fill="#915d37" />
        <path d="M25 8Q32 -1 44 5Q36 15 25 8Z" fill="#73ae6a" />
        <path d="M19 42V34A5 5 0 0 1 29 34V42Z" fill="#2d7353" />
      </svg>
    </template>
    <div class="valley-layout" data-tour="step-1">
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
          @click="send('place', chosen * 16 + i)"
        >
          <template v-if="x >= 0"
            ><Tile :value="x" /><small>{{ faces[x] }}</small></template
          >
          <span v-else>{{ chosen >= 0 && p === s.turn ? '+' + gain(i) : '·' }}</span>
        </button>
      </div>
      <span class="label">鹿配水草 · 雀配水林 · 兔配林草 · 单人目标 48 分</span>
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
.valley-layout {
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
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
  background: #699178;
  border: 2px solid #44342b;
  border-radius: 16px;
  padding: 8px;
}
.plot {
  height: clamp(46px, 11cqh, 73px);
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
    height: 42px;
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
  .valley-layout {
    gap: 6px;
  }
}
@container (max-width:599px) and (max-height:570px) {
  .plot {
    height: 47px;
    flex-direction: row;
  }
}
@container (max-width:599px) and (max-height:530px) {
  .valley-layout {
    gap: 6px;
  }
  .plots {
    gap: 4px;
    padding: 5px;
  }
}
</style>
