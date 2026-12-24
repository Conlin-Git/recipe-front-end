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
.sea-mini { --w0: #e6eee7; --w1: #b4d0d4; --w2: #8db3bf; flex: none; display: flex; flex-direction: column; align-items: center; width: var(--mini, 30px); aspect-ratio: 8 / 11; overflow: hidden; border-radius: 4px; background: var(--c); border: 1px solid #211b16; box-shadow: 0 1.500px 0 var(--ivory-edge); }
.pic { width: calc(100% - 1.500px); height: 71%; margin-top: .750px; overflow: hidden; border-radius: 3px 3px 0 0; background: #faf3e4; }
.shot { display: block; width: 100%; height: 100%; object-fit: cover; }
.mark { flex: 1; width: 36%; min-height: 0; padding: 1px 0; fill: var(--c-ink); }
</style>
