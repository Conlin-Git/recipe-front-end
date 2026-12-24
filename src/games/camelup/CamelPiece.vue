<script setup lang="ts">
/** 一只骆驼的侧影，默认面朝右。有插画用插画，没有就画矢量木偶：深色描边保证叠在一起时每只都分得清。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { ASSETS, COATS } from './paint'
import { isCrazy, nameOfCamel } from './rules'

const props = defineProps<{ camel: number; /** 打瞌睡点头 */ doze?: boolean }>()
const coat = computed(() => COATS[props.camel]!)
const BODY = 'M8.2 42.6 9.2 30.5C6.6 27.4 6 22.6 8.6 19 11 15.8 15 16 17.4 13.2 19.6 9.8 21.4 5.4 25 5.4 28.6 5.4 30.4 9.4 32.6 13.2 34 15.6 36.4 17 38.8 16.6 41.8 15.8 42.4 11.4 43.4 7.8 44.4 4.4 47 2.8 50 3.2 53.2 3.4 56.6 5 57.6 7.4 58.4 9.6 56.6 11.4 54 11.4 51.6 11.4 50 11.6 49.4 13.4 48.2 17.4 47.6 22.2 44.6 25.8 43 27.6 41.8 28.8 41.4 30.6L42.4 42.6H36.2L34.8 32C30.8 33.4 22.2 33.4 17.8 32L14.6 42.6Z'
</script>

<template>
  <span class="piece" role="img" :aria-label="nameOfCamel(camel)">
    <AssetImage class="art" :src="`camelup/${ASSETS[camel]}`"><template #fallback>
      <svg class="art" viewBox="3 0 58 45" aria-hidden="true">
        <g stroke-linejoin="round" stroke-linecap="round">
          <path d="M18.4 30 17.4 41.6H22.6L24.6 30ZM29 30 30.6 41.6H35.4L34.6 30Z" :fill="coat.shade" :stroke="coat.line" stroke-width="1.9" />
          <path d="M8.6 20.4C5.6 21.6 5.4 26 6.4 29" fill="none" :stroke="coat.line" stroke-width="2.6" />
          <!-- 打瞌睡时头和身子分成两半画，头绕着脖子点；两半叠了一点，点下去不露缝 -->
          <template v-if="doze"><clipPath id="cu-trunk"><path d="M0 0H40V11.6H64V50H0Z" /></clipPath><clipPath id="cu-head"><path d="M40-6H70V13.5H40Z" /></clipPath></template>
          <path :d="BODY" :fill="coat.body" :stroke="coat.line" stroke-width="2.2" :clip-path="doze ? 'url(#cu-trunk)' : undefined" />
          <path d="M9.6 28.6C16 31 34 31.2 42.6 26.6 41 28.6 40.4 29.6 40.2 31L35.4 30.8C31 32.2 22 32.2 17.2 30.8L10.4 30.4Z" :fill="coat.shade" opacity=".75" />
          <path d="M11 20.4C13 18 16.4 18 18.8 14.8" fill="none" :stroke="coat.light" stroke-width="1.7" />
          <!-- 鞍毯 -->
          <path d="M19.4 12.2C21.2 8.8 22.6 6.4 25 6.4 27.4 6.4 28.9 8.9 30.8 12.2L32.8 24.4C28.6 26 22 26 17.6 24.4Z" :fill="coat.cloth" :stroke="coat.line" stroke-width="1.3" />
          <path v-if="isCrazy(camel)" d="M18.6 20 21 16.8 23.4 20 25.8 16.8 28.2 20 30.6 16.8 32 19.2" fill="none" :stroke="coat.line" stroke-width="1.5" />
          <path v-else d="M18.7 18.2C23 19.6 27.4 19.6 31.8 18.2M18.1 21.4C22.6 22.9 28 22.9 32.4 21.4" fill="none" :stroke="coat.shade" stroke-width="1.4" />
          <g :class="{ nod: doze }">
            <path v-if="doze" :d="BODY" :fill="coat.body" :stroke="coat.line" stroke-width="2.2" clip-path="url(#cu-head)" />
            <path d="M45.4 8.8C46 6.4 47.6 5 50 5.2" fill="none" :stroke="coat.light" stroke-width="1.7" />
            <path d="M46.4 4.6 45 1.6 48.4 3.2Z" :fill="coat.body" :stroke="coat.line" stroke-width="1.3" />
            <path v-if="doze" d="M49.6 6.8q1.4 1.1 2.8 0" fill="none" :stroke="coat.line" stroke-width="1.2" />
            <template v-else-if="isCrazy(camel)"><circle cx="51" cy="6.6" r="2.3" fill="#fffdf7" :stroke="coat.line" stroke-width=".9" /><circle cx="51.7" cy="6.2" r=".9" fill="#211b16" /></template>
            <circle v-else cx="51" cy="6.6" r="1.15" :fill="coat.line" />
            <path d="M54.4 9.4H57" fill="none" :stroke="coat.line" stroke-width="1.1" />
          </g>
        </g>
      </svg>
    </template></AssetImage>
  </span>
</template>

<style scoped>
.piece { display: block; aspect-ratio: 58 / 45; }
.art { display: block; width: 100%; height: 100%; max-width: none; object-fit: contain; object-position: bottom; }
/* 慢慢沉下去，猛地一点又抬起来 */
.nod { transform-origin: 45.7px 13px; animation: nod 4.2s ease-in-out infinite; }
@keyframes nod { 0%, 8%, 100% { transform: none; } 52%, 66% { transform: rotate(13deg); } 74% { transform: rotate(-4deg); } 84% { transform: none; } }
</style>
