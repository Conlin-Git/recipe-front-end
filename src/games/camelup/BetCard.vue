<script setup lang="ts">
/** 押注卡：赛段票（带面额）和终局押注卡（冠 / 底）共用。camel 为 null 是别人的暗牌，只画牌背。 */
import { computed } from 'vue'
import CamelPiece from './CamelPiece.vue'
import { COATS } from './paint'

const props = defineProps<{ camel: number | null; /** 左上角的面额或「冠」「底」 */ mark?: string | number; mini?: boolean; picked?: boolean; faded?: boolean }>()
const tone = computed(() => { const c = props.camel === null ? null : COATS[props.camel]!; return c ? { '--body': c.body, '--shade': c.shade, '--ink': c.ink } : {} })
</script>

<template>
  <span class="bet-card card-lift" :class="{ mini, picked, faded, back: camel === null }" :style="tone">
    <b v-if="mark !== undefined" class="mark num">{{ mark }}</b>
    <CamelPiece v-if="camel !== null" class="rider" :camel="camel" />
    <svg v-else class="seal" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4 21 19.6H3Z" fill="none" stroke="#f0c873" stroke-width="1.8" stroke-linejoin="round" /><path d="M8.6 9.6H15.4M6 14.6H18" stroke="#f0c873" stroke-width="1.4" /></svg>
  </span>
</template>

<style scoped>
.bet-card { display: flex; flex-direction: column; align-items: center; justify-content: space-between; width: 100%; height: 100%; padding: 3px 4px 5px; border-radius: 10px; background: linear-gradient(160deg, #ffffff2e, transparent 45%), linear-gradient(var(--body), color-mix(in srgb, var(--body) 72%, var(--shade))); color: var(--ink); box-shadow: inset 0 0 0 1.5px var(--shade), inset 0 0 0 3px #ffffff3d, 0 2px 4px #0003, var(--lift-shadow); }
.back { --shade: #1d2a4a; background: repeating-linear-gradient(45deg, #ffffff0d 0 5px, transparent 5px 10px), linear-gradient(#33477a, #223058); color: #f0c873; }
.mark { align-self: flex-start; font-size: var(--mark, 20px); font-weight: 800; line-height: 1.05; }
.rider { width: min(100%, 54px); margin-top: auto; filter: drop-shadow(0 1px 1.5px #0006); }
.seal { width: min(70%, 34px); margin: auto; }
.faded { filter: saturate(.75) opacity(.5); }
.picked { box-shadow: inset 0 0 0 1.5px var(--shade), 0 0 0 2.5px var(--surface), 0 0 0 5px var(--accent), var(--lift-shadow); transform: translateY(-4px); }
.mini { padding: 2px 2px 3px; border-radius: 6px; --mark: 12px; box-shadow: inset 0 0 0 1px var(--shade), 0 1px 2px #0003, var(--lift-shadow); }
.mini .mark { line-height: 1; padding-left: 1px; }
</style>
