<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move } from '../shared/round'
import { useRound } from '../shared/roundView'
import game from './index'
import RoundTable from '../shared/RoundTable.vue'
import type { State } from './engine'
import { computed, ref, watch } from 'vue'
import { plotPreview } from '../shared/parcelPreview'
import { place } from '../shared/parcel'
import { faces, points, marketBonus, pairs, tourRow } from './engine'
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
const hover = ref(-1)
watch([chosen, p], () => { hover.value = -1 })
const score = (b: number[]) => points(b) + marketBonus(s.value, p.value, b)
const preview = computed(() => mine.value && chosen.value >= 0 && p.value === s.value.turn
  ? plotPreview(board.value, s.value.stock[chosen.value]!, score, hover.value)
  : null)
const projection = computed(() => {
  const at = preview.value?.focus ?? -1
  return at < 0 ? board.value : place(board.value, at, s.value.stock[chosen.value]!)
})
const pairCells = computed(() => s.value.pairBonus ? pairs(projection.value).flatMap(i => [i, 4, 8 - i]) : [])
const bonus = computed(() => [
  s.value.pairBonus ? '对街 ' + pairCells.value.length / 3 + '/2' : '',
  s.value.tours ? '巡第' + (tourRow(s.value.round) + 1) + '排 · 余' + (3 - (s.value.round - 1) % 3) + '轮' : '',
].filter(Boolean).join(' · '))
const colors = ['#bddec5', '#f4d3ab', '#ffd3d8', '#edd2eb', '#ffe2a2']
</script>

<template>
  <RoundTable
    :session="session"
    :rules="game.rules"
    color="#91496b"
    :title="'第 ' + s.round + ' / 9 轮 · ' + who(p) + ' ' + s.scores[p] + ' 分'"
    :hint="p !== s.turn ? '点自己的名字回到你的桌面' : chosen < 0 ? '先从备选中挑一个摊位' : '数字为增分，金框标出最高分'"
  >
    <template #seal>
      <path fill="#ffda72" d="M7 19H41L40 38Q23 39 7 37Z" />
      <path fill="#724437" d="M11 22H37V29H11Z" />
      <path d="M14 28v-4h5v4m8 0v-3h6v3" fill="#ffdf94" stroke="#f7c489" stroke-width="1.2" />
      <path fill="#d94a2b" d="M10 6Q24 5 38 6L46 18Q42 25 35 19Q29 25 24 19Q18 25 13 19Q6 25 2 18Z" />
      <path fill="#fff6df" d="M18 6H30L35 19Q29 25 24 19Q18 25 13 19Z" />
      <path d="M24 7v12" stroke-width="1.4" />
      <circle cx="13" cy="40" r="5" fill="#6a95a4" />
      <circle cx="35" cy="40" r="5" fill="#6a95a4" />
      <path d="M13 40h.1M35 40h.1" stroke="#fff3cb" stroke-width="3" />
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
          :class="{ award: pairCells.includes(i) || s.tours?.[p]?.includes(i), touring: s.tours && Math.floor(i / 3) === tourRow(s.round), best: preview?.best.includes(i), focus: preview?.focus === i, linked: preview?.linked.includes(i) }"
          :aria-label="preview && x < 0 ? '第 ' + (i + 1) + ' 格，增加 ' + preview.gains[i] + ' 分' + (preview.best.includes(i) ? '，本步最高' : '') : undefined"
          @pointerenter="hover = i"
          @pointerleave="hover = -1"
          @focus="hover = i"
          @blur="hover = -1"
          :style="{ background: x < 0 ? '#fff3d7' : colors[x] }"
          :disabled="!mine || p !== s.turn || chosen < 0 || x >= 0"
          @click="send('place', chosen * 9 + i)"
        >
          <template v-if="x >= 0"
            ><Tile :value="x" /><small>{{ faces[x] }}</small></template
          >
          <span v-else>{{ preview ? '+' + preview.gains[i] : '·' }}</span>
        </button>
      </div>
      <span v-if="s.pairBonus || s.tours" class="label" data-tip-tap tabindex="0" data-tip="扩展预览|每条对角线若两端同类、中央异类且无灯可获对街奖。每三轮按上中下排巡场，当前排新灯已有两家非灯邻铺加 2 分，每期一次。">{{ bonus }}{{ preview ? " · +" + preview.gains[preview.focus < 0 ? board.indexOf(-1) : preview.focus] : "" }}</span>
      <span v-else class="label" aria-live="polite">{{ preview?.text ?? '横排集三种 · 竖列凑同类 · 灯铺照亮四邻' }}</span>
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
  border-image: var(--nib-ctl);
  box-shadow: 0 3px 0 var(--paint-brown);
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
  border-radius: 9px 7px 10px 8px;
  border: 1px dashed #b28e6d;
  font-size: 16px;
  font-weight: 800;
}
.plot:enabled {
  border: 2px solid var(--wood-dark);
  box-shadow: 0 2px 0 var(--paint-brown);
}
.plot.best {
  border-color: #9a501e;
  box-shadow: inset 0 0 0 3px #f6c65b;
  color: #943619;
}
.plot.focus {
  border-color: #ab3d21;
  border-radius: 11px 7px 12px 8px;
  box-shadow: inset 0 0 0 4px #f6c65b;
}
.plot.linked {
  border: 2px solid #357457;
}
.plot.touring { border-color: var(--accent); border-style: dashed; }
.plot.award { outline: 2px solid var(--accent); outline-offset: -4px; }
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
@container (min-width:500px) and (max-height:370px) {
  .plots {
    max-width: 310px;
    gap: 3px;
    padding: 4px;
  }
  .plot {
    height: clamp(35px, 19cqh, 54px);
    flex-direction: row;
  }
  .strip button.peek {
    min-height: 36px;
    padding-block: 2px;
  }
  .strip button.stock {
    min-width: 0;
    padding-inline: 2px;
    white-space: nowrap;
  }
  .plot svg {
    width: 24px;
    height: 24px;
  }
}
@container (min-width:500px) and (max-height:370px) {
  .nightfair-layout {
    gap: 6px;
  }
}
@container (max-width:499px) and (max-height:570px) {
  .plot {
    height: 62px;
  }
}
@container (max-width:499px) and (max-height:530px) {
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
.strip button.peek { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
