<script setup lang="ts">
/** 一位玩家的名牌：手牌张数、大家看见他从弃牌堆拿走的牌、这一局的净分和多局累计。复盘全明牌时列出整手牌。 */
import { Eye } from 'lucide-vue-next'
import { computed } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import type { PlayerInfo, Seat } from '../core/types'
import { vAnchor } from '../social/anchor'
import { signed } from './art'
import LostCard from './LostCard.vue'
import MiniCard from './MiniCard.vue'
import { type LostState, sorted, tableOf, totalOf } from './rules'

const props = defineProps<{ s: LostState; seat: Seat; player: PlayerInfo | undefined; name: string; own?: boolean; active: boolean; /** 正从手里飞出来的牌 */ leaving?: number | null }>()
const now = computed(() => tableOf(props.s, props.seat))
const total = computed(() => totalOf(props.s, props.seat))
const count = computed(() => props.s.counts[props.seat]!)
const open = computed(() => (props.own ? [] : sorted(props.s.hands[props.seat]!)))
const known = computed(() => (props.own || open.value.length ? [] : sorted(props.s.known[props.seat]!)))
</script>

<template>
  <section v-anchor.main="player?.id" class="seat-panel" :class="{ own, active, bared: open.length }" :aria-label="`${name}，手牌 ${count} 张，本局 ${now} 分`">
    <span v-if="!own" class="held" :data-hand="seat" :data-tip="`${name}有 ${count} 张手牌`"><LostCard :card="null" /><LostCard :card="null" /><b class="num">{{ count }}</b><span v-if="leaving !== null && leaving !== undefined" class="proxy"><LostCard :card="leaving" /></span></span>
    <span class="who">{{ name }}</span>
    <span v-if="open.length" class="cards bare" aria-label="手牌"><MiniCard v-for="c in open" :key="c" :card="c" /></span>
    <span v-else-if="!own" class="cards" :class="{ none: !known.length }" :data-tip="`看见${name}拿走的牌|从弃牌堆拿走、还没打出来的牌，双方都看见了`"><Eye :size="14" /><em v-if="!known.length">没有公开拿过的牌</em><MiniCard v-for="c in known" :key="c" :card="c" /></span>
    <span class="tally" :data-tip="s.options.rounds > 1 ? `本局净分 ${signed(now)}|${s.options.rounds} 局累计 ${signed(total)}` : `本局净分 ${signed(now)}|五条线的净分加起来`"><small>{{ s.options.rounds > 1 ? `第 ${s.round}/${s.options.rounds} 局` : '本局' }}</small><span class="sum" :class="{ owing: now < 0, earning: now > 0 }"><RollingNumber :key="seat" :value="now" :format="signed" /><FloatingDelta :key="`d${seat}-${s.round}`" :value="now" /></span><small v-if="s.options.rounds > 1" class="all">累计 {{ signed(total) }}</small></span>
  </section>
</template>

<style scoped>
.seat-panel { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 4px 10px; border-radius: 12px; background: color-mix(in srgb, var(--surface) 88%, transparent); box-shadow: inset 0 0 0 1.500px var(--border-strong), 0 2px 0 var(--edge-3d); color: var(--text); font-size: 12.5px; line-height: 1.3; }
.active { box-shadow: inset 0 0 0 1.500px var(--accent), 0 2px 0 var(--edge-3d); }
.held { position: relative; flex: none; width: 34px; height: 28px; font-size: 10px; }
.held > .lost-card { position: absolute; left: 1px; top: 1px; width: 20px; height: 26px; border-radius: 4px; rotate: -7deg; } .held > .lost-card + .lost-card { left: 10px; rotate: 6deg; }
.held b { position: absolute; z-index: 2; right: -5px; bottom: -4px; min-width: 18px; padding: 0 4px; border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 11.5px; line-height: 18px; text-align: center; }
.proxy { position: absolute; z-index: 1; left: 0; top: 0; width: 42px; height: 56px; font-size: 14px; }
.who { flex: 0 1 auto; min-width: 40px; max-width: 96px; overflow: hidden; color: var(--text-h); font-size: 13.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.cards { flex: 1; display: flex; align-items: center; gap: 3px; min-width: 0; margin-left: 4px; overflow: auto hidden; scrollbar-width: none; } .cards svg { flex: none; margin-right: 2px; }
.cards em { overflow: hidden; font-size: 11.5px; font-style: normal; text-overflow: ellipsis; white-space: nowrap; }
.none { opacity: .75; }
.tally { flex: none; display: flex; align-items: baseline; gap: 6px; margin-left: auto; white-space: nowrap; } .tally small { font-size: 11.5px; }
.sum { position: relative; color: var(--text-h); font-size: 18px; font-weight: 800; } .owing { color: var(--danger); } .earning { color: var(--success); }
/* 竖屏时自己的名牌收成一小块，放在提示旁边 */
.own { flex-direction: column; justify-content: center; gap: 0; min-width: 54px; padding: 4px 8px; } .own .who { min-width: 0; max-width: 64px; font-size: 12px; } .own .tally { flex-direction: column; align-items: center; gap: 0; margin: 0; line-height: 1.25; } .own .tally small:first-child { display: none; }
@container lostcities (max-height: 600px) { .seat-panel { padding-block: 2px; } .own .who { display: none; } }
/* 窄屏复盘全明牌：手牌逐张列出来，牌背和分数就让位 */
@container lostcities (max-width: 480px) { .bared { gap: 4px; padding-inline: 8px 6px; } .bared .held, .bared .tally { display: none; } .bared .who { max-width: 58px; } .bared .cards { gap: 2px; margin-left: 0; } .bared .mini-card { min-width: 0; padding: 0 3px; gap: 1px; } }
@container lostcities (min-width: 740px) and (min-height: 431px) and (min-aspect-ratio: 1/1) {
  .seat-panel { flex-flow: row wrap; justify-content: flex-start; gap: 8px 12px; padding: 10px 14px; border-radius: 15px; font-size: 13.500px; }
  .held { width: 46px; height: 40px; } .held > .lost-card { width: 28px; height: 37px; border-radius: 5px; } .held > .lost-card + .lost-card { left: 13px; } .held b { min-width: 21px; border-radius: 11px; font-size: 13px; line-height: 21px; }
  .proxy { width: 66px; height: 88px; font-size: 18px; } .who, .own .who { display: block; max-width: 128px; font-size: 15px; }
  .cards { flex: 1 0 100%; flex-wrap: wrap; order: 1; gap: 4px; margin: 0; overflow: visible; } .cards em { font-size: 12.500px; }
  .own .tally, .seat-panel .tally { flex-direction: row; align-items: baseline; gap: 8px; margin-left: auto; } .own .tally small:first-child { display: inline; } .tally small { font-size: 12.500px; } .sum { font-size: 23px; line-height: 1.2; }
}
@container lostcities (min-width: 740px) and (min-height: 431px) and (max-height: 600px) and (min-aspect-ratio: 1/1) { .seat-panel { gap: 5px 10px; padding: 6px 12px; } }
@container lostcities (max-height: 430px) and (min-aspect-ratio: 5/4) {
  .seat-panel { gap: 6px; padding: 0 8px; } .held { height: 25px; } .held > .lost-card { width: 17px; height: 22px; } .who { max-width: 58px; font-size: 12.5px; } .cards.none, .tally { display: none; }
}
</style>
