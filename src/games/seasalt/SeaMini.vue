<script setup lang="ts">
/** 缩小的牌：桌面上的对子、亮出来的手牌用。纸色铺底，图形看种类，角上的图案看颜色；全名在悬停说明里。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { FIGURE, MARK, paperVars } from './art'
import { colorOf, kindOf, nameOf, noteOf } from './data'

const props = defineProps<{ card: number }>()
const kind = computed(() => kindOf(props.card))
const color = computed(() => colorOf(props.card))
</script>

<template>
  <span class="sea-mini" :style="paperVars(color)" role="img" :aria-label="nameOf(card)" :data-tip="`${nameOf(card)}|${noteOf(kind)}`">
    <span class="pic"><AssetImage class="shot" :src="`seasalt/cards/${kind}`"><template #fallback><svg class="shot" viewBox="4 8 192 184" aria-hidden="true" v-html="FIGURE[kind]" /></template></AssetImage></span>
    <svg class="mark" viewBox="0 0 12 12" aria-hidden="true"><path :d="MARK[color]" fill-rule="evenodd" /></svg>
  </span>
</template>

<style scoped>
.sea-mini { --w0: #dff2f8; --w1: #a9d6e6; --w2: #7fbdd3; flex: none; display: flex; flex-direction: column; align-items: center; width: var(--mini, 30px); aspect-ratio: 8 / 11; overflow: hidden; border-radius: 4px; background: var(--c); box-shadow: inset 0 0 0 1px #0d1b3040, 0 1px 3px #0004; }
.pic { width: calc(100% - 3px); height: 70%; margin-top: 1.500px; overflow: hidden; border-radius: 3px 3px 0 0; background: #eaf4f7; }
.shot { display: block; width: 100%; height: 100%; object-fit: cover; }
.mark { flex: 1; width: 36%; min-height: 0; padding: 1px 0; fill: var(--ink); }
</style>
