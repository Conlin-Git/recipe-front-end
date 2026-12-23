<script setup lang="ts">
/** 奇迹横幅：没建时压暗，建成点亮，作废划掉。下方或右侧的操作文字由插槽给。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { wonderOf } from './data'
import Glyph from './Glyph.vue'
import WonderArt from './WonderArt.vue'

const props = defineProps<{ id: number; built?: boolean; gone?: boolean; lit?: boolean; plain?: boolean }>()
const w = computed(() => wonderOf(props.id))
const cost = computed(() => w.value.cost.flatMap((n, r) => Array.from({ length: n }, () => `r${r}`)))
</script>

<template>
  <span class="wb" :class="{ built, gone, lit, plain }">
    <AssetImage class="view" :src="`duel/wonders/w${id + 1}`"><template #fallback><WonderArt class="view" :id="id" /></template></AssetImage>
    <span class="veil" />
    <span class="label"><b>{{ w.name }}</b><slot><span v-if="!built && !gone" class="need"><Glyph v-for="(g, i) in cost" :key="i" :name="g" /></span><small v-else>{{ built ? '已建成' : '作废' }}</small></slot></span>
  </span>
</template>

<style scoped>
.wb { position: relative; display: block; overflow: hidden; border-radius: 10px; background: #2a2440; color: #fff; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .16), 0 2px 6px rgba(0, 0, 0, .3); isolation: isolate; }
.view { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: saturate(.35) brightness(.62); transition: filter .7s ease; }
.built .view, .plain .view { filter: none; }
.gone .view { filter: grayscale(1) brightness(.4); }
.veil { position: absolute; inset: 0; background: linear-gradient(transparent 20%, rgba(12, 10, 28, .82)); }
.label { position: absolute; inset: auto 0 0; display: grid; gap: 1px; padding: 3px 7px 5px; text-align: left; }
b { overflow: hidden; font-size: 12px; font-weight: 700; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 1px 3px rgba(0, 0, 0, .8); }
.need { display: flex; gap: 1px; font-size: 13px; }
small { color: #ffe39a; font-size: 11px; line-height: 1.3; }
.gone b { text-decoration: line-through; opacity: .7; } .gone small { color: #cbd5e1; }
.built { box-shadow: inset 0 0 0 2px #f3c64b, 0 2px 8px rgba(0, 0, 0, .35); }
@media (prefers-reduced-motion: no-preference) {
  .lit { animation: kindle 1.2s ease-out; }
  .lit::after { content: ''; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255, 240, 190, .85) 50%, transparent 70%); animation: sweep 1.1s ease-out backwards; transform: translateX(110%); }
}
@keyframes kindle { 30% { box-shadow: inset 0 0 0 2px #ffe39a, 0 0 26px 6px rgba(255, 205, 90, .85); } }
@keyframes sweep { from { transform: translateX(-110%); } }
</style>
