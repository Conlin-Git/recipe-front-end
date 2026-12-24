<script setup lang="ts">
/** 押注卡：赛段票（带面额）和终局押注卡（冠 / 底）共用。camel 为 null 是别人的暗牌，只画牌背。 */
import { computed } from 'vue'
import CardBack from '../shared/CardBack.vue'
import CamelPiece from './CamelPiece.vue'
import { COATS } from './paint'

const props = defineProps<{ camel: number | null; /** 左上角的面额或「冠」「底」 */ mark?: string | number; mini?: boolean; picked?: boolean; faded?: boolean }>()
const tone = computed(() => { const c = props.camel === null ? null : COATS[props.camel]!; return c ? { '--body': c.body, '--shade': c.shade, '--word': c.ink } : {} })
</script>

<template>
  <span class="bet-card card-lift" :class="{ mini, picked, faded, back: camel === null }" :style="tone">
    <b v-if="mark !== undefined" class="mark num">{{ mark }}</b>
    <CamelPiece v-if="camel !== null" class="rider" :camel="camel" />
    <CardBack v-else class="cover" seal="驼" tone="#3f8580" />
  </span>
</template>

<style scoped>
/* 象牙卡纸留白边，里面整块是骆驼的颜色：缩到 20px 也能一眼认出押的是谁 */
.bet-card { --rim: 4px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; width: 100%; height: 100%; padding: 3px 4px 5px; border-radius: 10px; background: linear-gradient(160deg, #fff0d238, transparent 45%), linear-gradient(var(--body), color-mix(in srgb, var(--body) 80%, var(--shade))); color: var(--word); box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 0 0 var(--rim) var(--ivory), inset 0 0 0 calc(var(--rim) + 1px) var(--shade), 0 2.5px 0 var(--ivory-edge), var(--lift-shadow); }
.back { background: var(--ivory); box-shadow: 0 0 0 1.5px var(--ink), 0 3px 0 1px var(--ivory-edge), var(--lift-shadow); }
.cover { position: absolute; inset: 0; }
.mark { align-self: flex-start; padding: 2px 0 0 3px; font-size: var(--mark, 20px); font-weight: 800; line-height: 1.05; }
.rider { width: min(100%, 54px); margin-top: auto; }
.faded { filter: saturate(.75) opacity(.5); }
.picked { box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 0 0 var(--rim) var(--ivory), inset 0 0 0 calc(var(--rim) + 1px) var(--shade), 0 0 0 2.5px var(--accent), 0 6px 0 2px var(--accent-soft), 0 8px 18px 2px #f6d36580, var(--lift-shadow); transform: translateY(-4px); }
.mini { --rim: 2.5px; padding: 2px 2px 3px; border-radius: 6px; --mark: 12px; box-shadow: inset 0 0 0 1px var(--ink), inset 0 0 0 var(--rim) var(--ivory), 0 1.5px 0 var(--ivory-edge), var(--lift-shadow); }
.mini.back { box-shadow: inset 0 0 0 1px var(--ink), 0 1.5px 0 var(--ivory-edge), var(--lift-shadow); }
.mini .mark { line-height: 1; padding: 1px 0 0 2px; }
[data-theme='dark'] .bet-card:not(.back) { filter: brightness(.9); }
[data-theme='dark'] .faded:not(.back) { filter: brightness(.9) saturate(.75) opacity(.5); }
</style>
