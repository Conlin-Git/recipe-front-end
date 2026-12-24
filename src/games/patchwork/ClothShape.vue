<script setup lang="ts">
/** 一块布的图形（放在 <svg> 里用）：布料纹样、鼓起的明暗、锁边、缝线，以及表示收入的纽扣。 */
import { computed } from 'vue'
import { artOf } from './art'
import { U } from './outline'

const props = defineProps<{ id: number }>()
const art = computed(() => artOf(props.id))
</script>

<template>
  <g>
    <path :d="art.body" transform="translate(.4 1.2)" fill="#211b16" fill-opacity=".34" />
    <path :d="art.body" :fill="`url(#pw-f${id})`" />
    <path :d="art.body" fill="url(#pw-puff)" stroke="#211b16" stroke-opacity=".88" stroke-width="1.15" stroke-linejoin="round" />
    <path :d="art.seam" fill="none" stroke="#3b2413" stroke-opacity=".34" stroke-width="1.6" stroke-dasharray="3.2 2.4" stroke-linecap="round" transform="translate(.3 .5)" />
    <path :d="art.seam" fill="none" stroke="#fffdf7" stroke-width="1.25" stroke-dasharray="3.2 2.4" stroke-linecap="round" />
    <use v-for="([r, c], i) in art.buttons" :key="i" href="#pw-sewn" :x="(c + .5) * U - 5.6" :y="(r + .5) * U - 5.6" width="11.2" height="11.2" />
  </g>
</template>
