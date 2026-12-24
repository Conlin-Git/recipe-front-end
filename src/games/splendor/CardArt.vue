<script setup lang="ts">
/** 发展卡插画：优先用 public/game-assets/splendor/tiers 里的图，没有时画矢量小景，15 张各不相同，见 tiers.ts。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { tierArt } from './tiers'

const props = defineProps<{ level: 1 | 2 | 3; color: number }>()
const art = computed(() => tierArt(props.level, props.color))
</script>

<template>
  <AssetImage :src="`splendor/tiers/l${level}-c${color}`" class="art">
    <!-- 插画是代码里的常量 -->
    <template #fallback><svg class="art" viewBox="0 0 100 138" preserveAspectRatio="xMidYMid slice" aria-hidden="true" v-html="art" /></template>
  </AssetImage>
</template>

<style scoped>
.art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
