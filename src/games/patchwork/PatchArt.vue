<script setup lang="ts">
/** 单独的一块布：按格子大小画成一张小图，卡片、排队区、预览都用它。 */
import { computed } from 'vue'
import { sizeOf } from '../shared/polyomino'
import ClothShape from './ClothShape.vue'
import { U } from './outline'
import { cellsOf } from './rules'

const props = defineProps<{ id: number; /** 一格多少像素；不给就由外面的样式决定大小 */ unit?: number }>()
const size = computed(() => sizeOf(cellsOf(props.id)))
</script>

<template>
  <svg class="patch-art" :viewBox="`-1 -1 ${size.w * U + 2} ${size.h * U + 3}`" :width="unit && size.w * unit" :height="unit && size.h * unit" :style="{ '--w': size.w, '--h': size.h }" aria-hidden="true"><ClothShape :id="id" /></svg>
</template>

<style scoped>
.patch-art { flex: none; overflow: visible; }
</style>
