<script setup lang="ts">
/** 多米诺王国的桌景：从高处看下去的一片田野。自己拼一块地，桌上就长出一片同样地形的田；庄稼借用 ArtDefs 里现成的图形。 */
import { computed } from 'vue'
import TableScene from '../shared/TableScene.vue'
import { acresOf, RIDGES } from './fields'
import type { Kingdom } from './rules'
import { PALETTE } from './theme'

const props = defineProps<{ kingdom: Kingdom }>()
const acres = computed(() => acresOf(props.kingdom))
/** 每种地形长什么，顺序与 TERRAINS 一致；湖泊画水纹 */
const CROPS = ['kd-ear', 'kd-pine', '', 'kd-tuft', 'kd-reed', 'kd-rock'] as const
</script>

<template>
  <TableScene class="farmland">
    <path :d="RIDGES" fill="none" stroke="#c9b68e" stroke-width="2.500" stroke-linejoin="round" stroke-dasharray="2 13" stroke-linecap="round" opacity=".7" />
    <TransitionGroup tag="g" name="acre">
      <g v-for="x in acres" :key="x.key" class="acre"><path :d="x.d" :fill="PALETTE[x.kind]" stroke="#8d7a55" stroke-width="3" stroke-linejoin="round" /><g class="crop"><template v-for="([cx, cy], i) in x.sprouts" :key="i"><path v-if="x.kind === 2" :d="`M${cx - 20} ${cy}q7-7 14 0t14 0 14 0`" fill="none" stroke="#f2f6ea" stroke-width="4" stroke-linecap="round" /><use v-else :href="`#${CROPS[x.kind]}`" :x="cx" :y="cy" /></template></g></g>
    </TransitionGroup>
  </TableScene>
</template>

<style scoped>
.acre { opacity: .34; transform-box: fill-box; transform-origin: 50% 100%; }
.acre-enter-active { transition: transform .6s var(--ease-spring), opacity .4s; }
.acre-enter-from { opacity: 0; transform: scaleY(.3); }
.acre-leave-active { display: none; }
/* 深色的桌布本来就暗，画跟着淡下去 */
[data-theme='dark'] .farmland { opacity: .8; }
/* 画到桌子边上就淡出去，不留硬边：复盘时下面接着播放条，宽屏右边挨着玩家栏、上边挨着顶栏 */
.farmland { mask: linear-gradient(to bottom, #000 95%, transparent); }
@container (min-width: 820px) { .farmland { mask: linear-gradient(to right, #000 88%, transparent) intersect, linear-gradient(to bottom, transparent, #000 9%, #000 95%, transparent); } }
</style>
