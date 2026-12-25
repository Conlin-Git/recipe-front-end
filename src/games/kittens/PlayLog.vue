<script setup lang="ts">
/** 弃牌堆的明细：最近打出了什么、有没有被否决。 */
import { X } from 'lucide-vue-next'
import { computed } from 'vue'
import type { Seat } from '../core/types'
import { kindOf } from './data'
import { record } from './explain'
import KittyCard from './KittyCard.vue'
import type { LogEntry } from './rules'

const props = defineProps<{ log: LogEntry[]; who: (seat: Seat) => string; total: number; /** 快速局开局移走了几张 */ missing?: number; /** 移走的是哪些：只有全明牌复盘才有 */ away?: number[] }>()
const emit = defineEmits<{ close: [] }>()
/** 摸牌太多会刷屏，只列打出的牌和炸弹相关的事 */
const rows = computed(() => props.log.filter((e) => e.type !== 'draw').slice(-16).reverse())
</script>

<template>
  <div class="play-log" role="dialog" aria-label="最近打出的牌">
    <header><h3>最近打出的牌<small class="num">弃牌堆共 {{ total }} 张</small></h3><button type="button" aria-label="关闭" @click="emit('close')"><X :size="20" /></button></header>
    <ol v-if="rows.length"><li v-for="(e, i) in rows" :key="rows.length - i" :class="{ void: !e.ok }">
      <span class="pics"><span v-for="id in e.cards" :key="id"><KittyCard :kind="kindOf(id)" mini /></span><span v-if="!e.cards.length"><KittyCard :kind="e.type === 'out' || e.type === 'bury' ? 'bomb' : null" mini /></span></span>
      <p><b>{{ who(e.seat) }}</b>{{ record(e, who) }}<small v-if="e.nopes">{{ e.ok ? `否决来回 ${e.nopes} 次，最后有效` : e.nopes > 1 ? `否决来回 ${e.nopes} 次，最后无效` : '被否决，没有生效' }}</small></p>
    </li></ol>
    <p v-else class="nothing">还没有人出牌</p>
    <p v-if="missing" class="away">快速局：开局移走了 {{ missing }} 张，{{ away?.length ? '分别是' : '谁都不知道是哪些' }}<span v-if="away?.length" class="pics"><span v-for="id in away" :key="id"><KittyCard :kind="kindOf(id)" mini /></span></span></p>
  </div>
</template>

<style scoped>
.play-log { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 8px; width: min(420px, 100%); max-height: 100%; padding: 12px 16px 16px; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); animation: up .3s var(--ease-spring); }
@keyframes up { from { transform: translateY(22px) scale(.95); opacity: 0; } }
header { display: flex; align-items: center; justify-content: space-between; } h3 { display: flex; align-items: baseline; gap: 10px; margin: 0; color: var(--text-h); font-size: 17px; font-weight: 700; } h3 small { color: var(--text); font-size: 12.5px; font-weight: 500; }
header button { display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text-h); cursor: pointer; }
ol { display: grid; align-content: start; gap: 6px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
li { display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 5px 12px 5px 8px; border: 1px solid var(--border); border-radius: 13px; background: var(--surface-2); }
.pics { flex: none; display: flex; min-width: 34px; } .pics > span { width: 32px; } .pics > span + span { margin-left: -20px; }
li p { color: var(--text); font-size: 14px; line-height: 1.45; } li b { margin-right: 3px; color: var(--text-h); font-weight: 650; } li small { display: block; color: var(--danger); font-size: 12px; }
.void .pics { filter: saturate(.25); opacity: .6; }
.away { padding: 2px 4px 0; color: var(--text); font-size: 13px; line-height: 1.5; } .away .pics { flex-wrap: wrap; row-gap: 4px; margin-top: 6px; padding-left: 20px; } .away .pics > span { margin-left: -20px; }
.nothing { padding: 18px 0; color: var(--text); font-size: 14px; text-align: center; }
</style>
