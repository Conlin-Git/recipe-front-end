<script setup lang="ts">
/** 结算板：每位玩家一行，逐张翻开押注卡并记账。赛段票本来就是明的，翻到时只亮出收支；终局押注翻开前是牌背。 */
import { X } from 'lucide-vue-next'
import { computed } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import type { Seat } from '../core/types'
import BetCard from './BetCard.vue'
import CamelPiece from './CamelPiece.vue'
import GoldCoin from './GoldCoin.vue'

export interface SettleCard { seat: Seat; camel: number | null; mark: string | number; delta: number }
export interface Settle { title: string; heads: Array<{ camel: number; label: string }>; cards: SettleCard[]; /** 已翻开几张 */ open: number; /** 翻开前是否盖着 */ secret: boolean; /** 可以关掉（已放完或回看） */ still: boolean }
const props = defineProps<{ settle: Settle; coins: number[]; names: string[]; me: Seat | null }>()
const emit = defineEmits<{ skip: []; close: [] }>()
const rows = computed(() => props.names.map((name, seat) => ({ seat, name, cards: props.settle.cards.flatMap((c, i) => (c.seat === seat ? [{ ...c, i }] : [])) })))
</script>

<template>
  <div class="settle" role="dialog" :aria-label="settle.title" @click="settle.still ? emit('close') : emit('skip')">
    <section class="sheet" @click="settle.still && $event.stopPropagation()">
      <header>
        <b class="title">{{ settle.title }}</b>
        <span v-for="h in settle.heads" :key="h.label" class="head"><CamelPiece :camel="h.camel" /><small>{{ h.label }}</small></span>
        <button v-if="settle.still" type="button" class="icon-button" aria-label="关闭结算" @click="emit('close')"><X :size="19" /></button>
        <small v-else class="skip">点一下跳过</small>
      </header>
      <ul>
        <li v-for="row in rows" :key="row.seat" :class="{ mine: row.seat === me }">
          <b class="who">{{ row.name }}</b>
          <span class="cards"><span v-for="c in row.cards" :key="c.i" class="slip" :data-slip="c.i">
            <span class="turner" :class="{ turned: c.i < settle.open }"><BetCard mini :camel="settle.secret && c.i >= settle.open ? null : c.camel" :mark="settle.secret && c.i >= settle.open ? undefined : c.mark" :faded="c.i < settle.open && c.delta < 0" /></span>
            <em class="num" :class="{ minus: c.delta < 0 }">{{ c.i < settle.open ? (c.delta > 0 ? `+${c.delta}` : c.delta) : '' }}</em>
          </span><small v-if="!row.cards.length" class="none">没有押注</small></span>
          <span class="purse num" :data-purse="row.seat"><GoldCoin /><RollingNumber :value="coins[row.seat] ?? 0" /></span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.settle { position: absolute; z-index: 40; inset: 0; display: grid; place-items: center; padding: 8px; background: var(--scrim); animation: fade .22s ease backwards; }
@keyframes fade { from { opacity: 0; } }
.sheet { display: flex; flex-direction: column; gap: 10px; width: min(100%, 720px); max-height: 100%; padding: 12px 14px 14px; border: 1px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-3); animation: rise .34s var(--ease-spring) backwards; }
@keyframes rise { from { opacity: 0; transform: translateY(18px) scale(.97); } }
header { flex: none; display: flex; align-items: center; gap: 14px; min-height: 40px; }
.title { color: var(--text-h); font-size: 16px; }
.head { display: flex; align-items: center; gap: 5px; }
.head > .piece { width: 38px; }
.head small { color: var(--text-h); font-size: 12.5px; font-weight: 600; white-space: nowrap; }
header .icon-button, .skip { margin-left: auto; }
.skip { color: var(--text); font-size: 12px; white-space: nowrap; }
ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 6px 10px; margin: 0; padding: 0; overflow-y: auto; list-style: none; scrollbar-width: none; }
li { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; align-items: center; gap: 8px; min-height: 58px; padding: 5px 10px; border-radius: 12px; background: var(--surface-2); }
li.mine { box-shadow: inset 0 0 0 1.5px var(--accent-border); }
.who { overflow: hidden; color: var(--text-h); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.cards { display: flex; flex-wrap: wrap; gap: 4px; }
.slip { display: grid; justify-items: center; width: 27px; }
.turner { display: block; width: 27px; height: 33px; }
.turned { animation: flip .3s var(--ease-out) backwards; }
@keyframes flip { from { transform: perspective(200px) rotateY(88deg); } }
.slip em { min-height: 15px; color: var(--emerald); font-size: 12px; font-style: normal; font-weight: 750; line-height: 15px; }
.slip .minus { color: var(--rose); }
.none { color: var(--text); font-size: 12px; }
.purse { display: inline-flex; align-items: center; gap: 5px; min-width: 50px; color: var(--text-h); font-size: 17px; font-weight: 750; }
/* 手机竖屏：两列，名字和金币在上、押注在下，八个人也不用滚动 */
@container cu (max-width: 560px) {
  ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  li { grid-template: "who purse" auto "cards cards" minmax(50px, 1fr) / minmax(0, 1fr) auto; gap: 3px 6px; padding: 6px 9px; }
  .who { grid-area: who; } .cards { grid-area: cards; gap: 3px; } .purse { grid-area: purse; }
}
@container cu (max-height: 420px) {
  .settle { padding: 4px; }
  .sheet { gap: 4px; padding: 3px 10px 7px; }
  ul { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 4px 6px; }
  li { grid-template-columns: 30px minmax(0, 1fr) auto; gap: 6px; min-height: 53px; padding: 2px 8px; }
}
</style>
