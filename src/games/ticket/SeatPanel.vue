<script setup lang="ts">
/** 一位玩家：车厢、手牌、车票、分数。 */
import { Layers, Ticket, TrainFront } from 'lucide-vue-next'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { COLOR_NAME } from './data'
import { SEAT_COLOR, SEAT_MARK } from './palette'
import { LOW, type Player } from './rules'

const props = defineProps<{ player: Player; seat: number; name: string; turn: boolean; me: boolean; tight?: boolean; /** 复盘拖进度时不飘增减 */ still?: boolean; /** 开了环球旅客房规 */ globe?: boolean }>()
const seen = () => props.player.seen.flatMap((n, c) => (n ? [`${COLOR_NAME[c]} ${n}`] : [])).join('、') || '没有'
</script>

<template>
  <div class="panel" :class="{ turn, me, tight }" :style="{ '--seat': SEAT_COLOR[seat] }" :data-seat="seat" :data-tip="`${name}|车厢剩 ${player.trains} 节，手牌 ${player.cards} 张，车票 ${player.ticketCount} 张${globe ? '（终局完成最多的加 15 分）' : ''}。大家看见拿走、还没打出的牌：${seen()}`" data-tip-tap>
    <p class="who"><svg viewBox="-9 -9 18 18" aria-hidden="true"><rect x="-9" y="-9" width="18" height="18" rx="5" :fill="SEAT_COLOR[seat]" /><path :d="SEAT_MARK[seat]" fill="#fffdf7" /></svg><b>{{ name }}</b></p>
    <p class="score num" :aria-label="`${player.score} 分`"><RollingNumber :value="player.score" /><small>分</small><FloatingDelta v-if="!still" class="rise" :value="player.score" /></p>
    <p class="bits num">
      <span class="wagons" :class="{ low: player.trains <= LOW + 4 }" :aria-label="`车厢剩 ${player.trains} 节`"><TrainFront :size="13" /><RollingNumber :value="player.trains" /></span>
      <span class="held" data-cards :aria-label="`手牌 ${player.cards} 张`"><Layers :size="13" />{{ player.cards }}</span>
      <span class="fares" data-fares :aria-label="`车票 ${player.ticketCount} 张`"><Ticket :size="13" />{{ player.ticketCount }}</span>
    </p>
  </div>
</template>

<style scoped>
.panel { position: relative; display: grid; grid-template: "who score" auto "bits bits" auto / minmax(0, 1fr) auto; align-content: center; gap: 1px 4px; min-width: 0; padding: 4px 6px; border: 1.500px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); transition: border-color .2s, box-shadow .2s; }
.turn { border-color: var(--seat); box-shadow: 0 0 0 2px color-mix(in srgb, var(--seat) 38%, transparent); }
.who { grid-area: who; display: flex; align-items: center; gap: 4px; min-width: 0; } .who svg { flex: none; width: 14px; height: 14px; }
.who b { overflow: hidden; font-size: 12px; font-weight: 650; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; }
.score { grid-area: score; position: relative; font-size: 14px; font-weight: 800; line-height: 17px; white-space: nowrap; } .score small { margin-left: 1px; color: var(--text); font-size: 11px; font-weight: 500; }
.rise { top: 14px; }
.bits { grid-area: bits; display: flex; justify-content: space-between; gap: 3px; color: var(--text); font-size: 11.5px; font-weight: 600; line-height: 16px; }
.bits span { display: inline-flex; align-items: center; gap: 1px; } .low { color: var(--rose); }
/* 手机上四五个人：每格只有六十多像素宽，名字独占一行，四个数排成两行 */
@container ttr (max-width: 859px) {
  .tight { grid-template: "who who" auto "score wagons" auto "held fares" auto / minmax(0, 1fr) auto; gap: 0 3px; padding: 2px 5px; }
  .tight .who b { font-size: 11.5px; line-height: 15px; } .tight .who svg { width: 12px; height: 12px; } .tight .score { font-size: 12.5px; line-height: 15px; } .tight .score small { display: none; }
  .tight .bits { display: contents; } .tight .bits span { font-size: 11.5px; line-height: 14px; color: var(--text); } .wagons { grid-area: wagons; } .held { grid-area: held; } .fares { grid-area: fares; } .tight .bits .low { color: var(--rose); }
}
@container ttr (min-width: 860px) {
  .panel { padding: 9px 13px; gap: 4px 10px; border-radius: 14px; }
  .who { gap: 8px; } .who svg { width: 18px; height: 18px; } .who b { font-size: 14px; line-height: 20px; }
  .score { font-size: 19px; line-height: 22px; } .score small { font-size: 12px; }
  .bits { justify-content: flex-start; gap: 18px; font-size: 13.5px; line-height: 19px; } .bits span { gap: 5px; }
  .tight { padding: 6px 11px; gap: 1px 8px; } .tight .who b { font-size: 13px; } .tight .score { font-size: 17px; } .tight .bits { justify-content: space-between; gap: 6px; } .tight .bits span { gap: 3px; }
}
</style>
