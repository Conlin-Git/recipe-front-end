<script setup lang="ts">
/** 统一牌背：朱砂底、和风麻叶纹、正中一枚「方」字印。铺满父元素，父元素自己定宽高和圆角。seal 换成别的字可以区分两副牌。过年那几天「方」换成「福」。 */
import { computed, useId } from 'vue'
import { feast } from '../../design-system/season'

const props = withDefaults(defineProps<{ seal?: string; tone?: string }>(), { seal: '方', tone: '#d94a2b' })
const id = `cb${useId()}`
const mark = computed(() => (props.seal === '方' && feast.value ? '福' : props.seal))
</script>

<template>
  <svg class="card-back" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><pattern :id="id" width="20" height="34.640" patternUnits="userSpaceOnUse" patternTransform="scale(.8)"><path d="M0 0 10 5.770 20 0M10 5.770v11.550M0 0v11.550l10 5.770 10-5.770V0M0 34.640V23.090l10-5.770 10 5.770v11.550M10 17.320v11.550M0 34.640l10-5.770 10 5.770M0 11.550 10 5.770l10 5.780M0 23.090l10 5.780 10-5.780" fill="none" stroke="#fffdf7" stroke-width=".9" opacity=".42" /></pattern></defs>
    <rect width="100" height="140" :fill="tone" /><rect width="100" height="140" :fill="`url(#${id})`" />
    <rect x="6" y="6" width="88" height="128" rx="7" fill="none" stroke="#fffdf7" stroke-width="1.8" /><rect x="9.500" y="9.500" width="81" height="121" rx="5" fill="none" stroke="#f6d365" stroke-width="1" />
    <g transform="translate(50 70) rotate(-4)"><rect x="-19" y="-19" width="38" height="38" rx="9" fill="#fffdf7" stroke="#211b16" stroke-width="1.8" /><rect x="-15" y="-15" width="30" height="30" rx="6" :fill="tone" /><text y="8" text-anchor="middle" font-size="22" font-weight="900" fill="#fffdf7" font-family="Songti SC, Noto Serif SC, serif">{{ mark }}</text></g>
  </svg>
</template>

<style scoped>
.card-back { display: block; width: 100%; height: 100%; }
[data-theme='dark'] .card-back { filter: brightness(.86); }
</style>
