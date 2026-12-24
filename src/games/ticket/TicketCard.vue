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
/* 旧式票根：固定拟物色，两套主题都一样；左边是色带，分数那一截隔着一道撕票的齿孔 */
.fare { --paper: #fbf0d3; --txt: #211b16; --stub: #b8502c; position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 10px; min-height: 40px; padding: 4px 6px 4px 11px; border: 1.5px solid var(--ink); border-radius: 7px; background: var(--paper); color: var(--txt); box-shadow: 0 2px 0 #cdb88c, 0 3px 0 var(--ink); text-align: left; transition: box-shadow .2s, transform .28s var(--ease-spring); }
.fare::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; border-radius: 5px 0 0 5px; background: var(--stub); }
.long { --stub: #8a5a7c; }
.ends { display: flex; align-items: center; gap: 5px; min-width: 0; } .ends b { font-size: 12.5px; font-weight: 700; line-height: 17px; white-space: nowrap; }
.ends i { flex: 0 1 18px; min-width: 6px; height: 0; border-top: 2px dashed currentColor; opacity: .5; }
small { grid-row: 2; color: #6b5636; font-size: 11px; line-height: 14px; white-space: nowrap; }
em { position: relative; grid-column: 2; grid-row: 1 / span 2; display: inline-flex; align-items: center; justify-content: center; gap: 2px; min-width: 27px; height: 27px; padding: 0 6px; border: 1.5px solid var(--ink); border-radius: 7px; background: var(--stub); color: var(--ivory); font-size: 13.5px; font-style: normal; font-weight: 800; }
em::before { content: ''; position: absolute; left: -7px; top: -5px; bottom: -5px; border-left: 2px dotted var(--ink); opacity: .45; }
.made { --paper: #e4f0da; --stub: #2d7353; --txt: #1c4f38; } .made small { color: #35664b; }
.lost { --paper: #e7decb; --stub: #8a7d6e; --txt: #63584c; }
.picked { box-shadow: 0 0 0 2.500px var(--accent), 0 6px 14px -6px rgba(38, 28, 16, .55); transform: translateY(-1px); }
[data-theme='dark'] .fare { filter: brightness(.9); }
/* 手机上挑票时三张并排：两座城市上下排 */
@container ttr ((max-width: 859px) or (max-height: 519px)) {
  .tall { gap: 0 4px; padding: 5px 5px 5px 10px; } .tall .ends { display: grid; gap: 0; } .tall .ends i { width: 0; height: 5px; margin-left: 7px; border-top: 0; border-left: 2px dashed currentColor; } .tall .ends b { line-height: 16px; } .tall em { grid-row: 1; align-self: start; } .tall em::before { display: none; }
}
</style>
