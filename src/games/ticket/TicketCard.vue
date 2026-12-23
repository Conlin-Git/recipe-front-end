<script setup lang="ts">
/** 一张车票：两座城市、票面分和状态。 */
import { Check, TriangleAlert } from 'lucide-vue-next'
import { CITIES, TICKETS } from './data'

withDefaults(defineProps<{ ticket: number; state?: 'open' | 'made' | 'lost'; picked?: boolean; note?: string; tall?: boolean }>(), { state: 'open', picked: false, note: '', tall: false })
</script>

<template>
  <span class="fare" :class="[state, { picked, tall, long: TICKETS[ticket]!.long }]">
    <span class="ends"><b>{{ CITIES[TICKETS[ticket]!.a]!.name }}</b><i aria-hidden="true" /><b>{{ CITIES[TICKETS[ticket]!.b]!.name }}</b></span>
    <small v-if="note">{{ note }}</small>
    <em class="num"><Check v-if="state === 'made'" :size="13" :stroke-width="3" aria-label="已完成" /><TriangleAlert v-else-if="state === 'lost'" :size="13" aria-label="连不上了" />{{ TICKETS[ticket]!.points }}</em>
  </span>
</template>

<style scoped>
/* 纸票：固定拟物色，两套主题都一样；左右各咬掉一个小圆口 */
.fare { --paper: #fdf6e3; --ink: #3f3320; --stub: #b5532d; position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 8px; min-height: 40px; padding: 4px 6px 4px 11px; border-radius: 9px; background: var(--paper); color: var(--ink); box-shadow: 0 1px 3px #0004, inset 0 0 0 1px #0000001c; text-align: left; transition: box-shadow .2s, transform .28s var(--ease-spring); }
.fare::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; border-radius: 9px 0 0 9px; background: var(--stub); }
.long { --stub: #5b3fc4; }
.ends { display: flex; align-items: center; gap: 5px; min-width: 0; } .ends b { font-size: 12.5px; font-weight: 700; line-height: 17px; white-space: nowrap; }
.ends i { flex: 0 1 18px; min-width: 6px; height: 0; border-top: 2px dashed currentColor; opacity: .5; }
small { grid-row: 2; color: #7b6a4c; font-size: 11px; line-height: 14px; white-space: nowrap; }
em { grid-column: 2; grid-row: 1 / span 2; display: inline-flex; align-items: center; justify-content: center; gap: 2px; min-width: 27px; height: 27px; padding: 0 6px; border-radius: 8px; background: var(--stub); color: #fff; font-size: 13.5px; font-style: normal; font-weight: 800; }
.made { --paper: #e3f6e6; --stub: #1c8a4c; --ink: #14532d; } .made small { color: #2c6b45; }
.lost { --paper: #eee7da; --stub: #8a7f70; --ink: #6b6151; }
.picked { box-shadow: 0 0 0 2.500px var(--accent), 0 6px 14px -6px #0008; }
/* 手机上挑票时三张并排：两座城市上下排 */
@container ttr ((max-width: 859px) or (max-height: 519px)) {
  .tall { gap: 0 4px; padding: 5px 5px 5px 10px; } .tall .ends { display: grid; gap: 0; } .tall .ends i { width: 0; height: 5px; margin-left: 7px; border-top: 0; border-left: 2px dashed currentColor; } .tall .ends b { line-height: 16px; } .tall em { grid-row: 1; align-self: start; }
}
</style>
