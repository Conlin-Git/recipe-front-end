<script setup lang="ts">
/** 牌面兜底插画：五种地貌。数字越大走得越深——遗迹从地平线上的一个小点，一直到占满画面、门里透出光。 */
import { computed } from 'vue'
import { mix } from './art'

const props = defineProps<{ color: number; /** 2–10；押注卡为 0，画出发地 */ value: number }>()
/** 0 是刚出发，1 是走到遗迹跟前 */
const d = computed(() => (props.value ? (props.value - 1) / 9 : 0))
const ruin = computed(() => `translate(45 ${86 + d.value * 12}) scale(${(0.34 + d.value * 1).toFixed(3)})`)
/** 前景随着深入退到画面外 */
const near = computed(() => `translate(0 ${(d.value * 16).toFixed(1)})`)
const lit = computed(() => (d.value > 0.55 ? (d.value - 0.4) * 1.5 : 0))
</script>

<template>
  <svg class="terrain-art" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <!-- 沙漠：阶梯金字塔 -->
    <template v-if="color === 0">
      <path d="M0 0h90v120H0Z" :fill="mix('#ffe9b8', '#f0a04c', d)" />
      <path d="M0 34h90v30H0Z" fill="#fff" opacity=".22" />
      <circle cx="68" :cy="30 + d * 12" :r="9 + d * 6" fill="#fff4d2" />
      <path d="M0 80Q20 62 44 73t46-9v56H0Z" :fill="mix('#efc071', '#c9812f', d)" />
      <g v-if="value" :transform="ruin"><path d="M-30 0v-9h6v-9h6v-9h6v-9h6v-9H6v9h6v9h6v9h6v9h6v9Z" fill="#c48a3c" /><path d="M0-45h6v9h6v9h6v9h6v9h6v9H0Z" fill="#96612a" /><path d="M-24-9h48M-18-18h36M-12-27h24" stroke="#6f441a" stroke-width="1.200" opacity=".5" /><path d="M-5.500 0v-10a5.500 5.500 0 0 1 11 0V0Z" fill="#3a2108" /><path d="M-3.500 0v-9.500a3.500 3.500 0 0 1 7 0V0Z" fill="#ffd968" :opacity="lit" /></g>
      <g :transform="near"><path d="M0 104q26-19 54-6t36-7v44H0Z" fill="#e6ad50" /><path d="M0 112q30-14 60-3t30-4v30H0Z" fill="#cf9138" /><path v-if="d < .5" d="M16 98V82m0 9h-5v-5m5 2h5v-6" fill="none" stroke="#5e8a43" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round" /></g>
    </template>
    <!-- 深海：沉没的神殿，越往下越暗 -->
    <template v-else-if="color === 1">
      <path d="M0 0h90v120H0Z" :fill="mix('#8edcf0', '#0c3a78', d)" />
      <path d="M0 42h90v78H0Z" :fill="mix('#4bb0dc', '#08285c', d)" opacity=".75" />
      <path d="M12 0h12L10 90H-8ZM42 0h14l4 80H34ZM70 0h12l20 84H84Z" fill="#fff" :opacity="0.24 - d * 0.18" />
      <path d="M0 96q24-12 46-4t44-5v33H0Z" :fill="mix('#2a78ac', '#051a3e', d)" />
      <g v-if="value" :transform="ruin"><ellipse cy="-20" rx="38" ry="30" fill="#7ff3df" :opacity="lit * 0.3" /><path d="M-30-34 0-50l30 16Z" fill="#a8d9d8" /><path d="M0-50l30 16H0Z" fill="#6fa9b4" /><path d="M-28-34h56v5h-56ZM-30-5h60v5h-60Z" fill="#8cc4c8" /><path d="M-25-29h7v24h-7ZM-11-29h6v24h-6ZM5-29h6v24H5ZM18-29h7v24h-7Z" fill="#b9e4e0" /><path d="M-5-5v-18H5v18Z" fill="#0a2c52" /><path d="M-3.500-5v-15h7v15Z" fill="#aefbe8" :opacity="lit" /></g>
      <g :transform="near"><path d="M0 110q30-12 58-3t32-4v30H0Z" :fill="mix('#1c5f92', '#04122e', d)" /><g fill="none" stroke="#f08a78" stroke-width="3" stroke-linecap="round"><path d="M12 112V98m0 7-5-6m5 2 5-6M78 112v-10m0 5 5-5" /></g></g>
      <g v-if="d < .6" fill="#fff" opacity=".85"><path d="M60 44q7-6 14 0q-7 6-14 0l-5-4v8Z" /><path d="M24 60q5-4 10 0q-5 4-10 0l-4-3v6Z" opacity=".7" /></g>
      <g fill="none" stroke="#fff" stroke-width="1.300" opacity=".6"><circle cx="20" cy="38" r="3" /><circle cx="26" cy="29" r="2" /><circle cx="72" cy="70" r="2.500" /></g>
    </template>
    <!-- 雨林：藤蔓后面的石阶神庙 -->
    <template v-else-if="color === 2">
      <path d="M0 0h90v120H0Z" :fill="mix('#dff0b4', '#2f7a4c', d)" />
      <g :fill="mix('#a3d27d', '#1f5f3a', d)"><circle cx="6" cy="58" r="22" /><circle cx="32" cy="50" r="18" /><circle cx="60" cy="54" r="21" /><circle cx="86" cy="48" r="20" /></g>
      <path d="M0 66h90v54H0Z" :fill="mix('#7dba5f', '#1a4f30', d)" />
      <g v-if="value" :transform="ruin"><path d="M-30 0l4-14h4l3-12h4l3-12h24l3 12h4l3 12h4l4 14Z" fill="#a9b08f" /><path d="M0-38h12l3 12h4l3 12h4l4 14H0Z" fill="#7d8769" /><path d="M-9-38v-10H9v10Z" fill="#c3c8a8" /><path d="M-12-48h24l-3-5H-9Z" fill="#8a9474" /><path d="M-5 0v-30H5V0Z" fill="#d6d9bd" /><path d="M-5-6H5M-5-12H5M-5-18H5M-5-24H5" stroke="#7d8769" stroke-width="1.400" /><path d="M-4-38v-7a4 4 0 0 1 8 0v7Z" fill="#1d2f1c" /><path d="M-2.500-38v-6.500a2.500 2.500 0 0 1 5 0v6.500Z" fill="#ffe27a" :opacity="lit" /><path d="M-26-14q4 7 1 12M22-14q-3 8 1 13" stroke="#3f8f4b" stroke-width="2.600" fill="none" stroke-linecap="round" /></g>
      <g :transform="near" fill="#1d6a3a"><path d="M-4 122Q-2 92 22 86 20 112-4 122ZM94 122Q94 90 66 84q2 28 28 38Z" /><path d="M14 124q2-24 24-30 0 24-24 30ZM76 124Q72 102 50 96q2 22 26 28Z" fill="#2f8f4e" /></g>
      <path :d="`M10 0q4 ${20 - d * 6} -2 ${34 - d * 10}M78 0q-6 ${24 - d * 6} 2 ${42 - d * 12}`" fill="none" stroke="#1d6a3a" stroke-width="3" stroke-linecap="round" />
    </template>
    <!-- 火山：熔岩边的石门 -->
    <template v-else-if="color === 3">
      <path d="M0 0h90v120H0Z" :fill="mix('#ffd9a8', '#5a1a20', d)" />
      <path d="M22 0q10 12 22 12T70 2l8 14q-20 12-36 8T14 14Z" fill="#7a5a56" :opacity="0.35 + d * 0.4" />
      <path :d="`M${-6 - d * 14} 98 35 ${38 - d * 10}h20l${41 + d * 14} ${60 + d * 10}Z`" :fill="mix('#8a4034', '#3c1519', d)" />
      <path :d="`M35 ${38 - d * 10}h20l5 9-7-3-5 8-6-7-9 4Z`" fill="#ff9a2e" />
      <path :d="`M44 ${44 - d * 10}q8 16 2 28t8 26`" fill="none" stroke="#ff6a1f" :stroke-width="3 + d * 5" stroke-linecap="round" />
      <path d="M0 90q26-10 50-2t40-4v36H0Z" :fill="mix('#6b2f28', '#26090d', d)" />
      <g v-if="value" :transform="ruin"><path d="M-27 0v-34l5-6h8l3 6V0ZM11 0v-34l3-6h8l5 6V0Z" fill="#5c4448" /><path d="M-30-40h60l-5-9h-50Z" fill="#7b5d60" /><path d="M18-40h12l-5-9H14ZM19 0v-38l3-2 5 6V0Z" fill="#3e2b30" /><path d="M-11 0v-30a11 11 0 0 1 22 0V0Z" fill="#1c0b0e" /><path d="M-9 0v-28a9 9 0 0 1 18 0V0Z" fill="#ffb53d" :opacity="lit" /><path d="M-22-28v14M22-28v14" stroke="#ff7a26" stroke-width="2.400" stroke-linecap="round" /></g>
      <g :transform="near"><path d="M0 108q24-12 48-4t42-6v36H0Z" fill="#331316" /><path d="M8 114q14-6 28 0M54 110q12-6 26-1" fill="none" stroke="#ff7a26" stroke-width="2.600" stroke-linecap="round" /></g>
      <g fill="#ffc25a"><circle cx="18" cy="42" r="1.700" /><circle cx="70" cy="50" r="2" /><circle cx="62" cy="28" r="1.500" /><circle cx="28" cy="64" r="1.400" /></g>
    </template>
    <!-- 雪山：冰封的宫殿，深处有极光 -->
    <template v-else>
      <path d="M0 0h90v120H0Z" :fill="mix('#cfe7f8', '#2a4d80', d)" />
      <g v-if="d > .4" fill="none" stroke-linecap="round" :opacity="d * 0.75"><path d="M-4 26q22-16 46-4t52-10" stroke="#7df0cc" stroke-width="7" /><path d="M-4 38q26-12 50-2t48-10" stroke="#b7a4ff" stroke-width="4" /></g>
      <path d="M-8 92 20 42l16 26 18-34 44 58Z" :fill="mix('#9dbbd3', '#4a6f9c', d)" /><path d="m20 42 9 15-6-2-4 5-5-5-4 4ZM54 34l13 17-8-3-5 6-5-6-6 3Z" fill="#fff" />
      <path d="M0 88q26-12 48-3t42-5v40H0Z" :fill="mix('#eef6fc', '#a9c6e0', d)" />
      <g v-if="value" :transform="ruin"><path d="M-28 0v-24l6-13 6 13v5h5v-14L0-52l11 19v14h5v-5l6-13 6 13V0Z" fill="#eaf7ff" /><path d="M0-52l11 19v14h5v-5l6-13 6 13V0H0Z" fill="#a9cfea" /><path d="M-22-18v7M22-18v7" stroke="#4f86b8" stroke-width="3" stroke-linecap="round" /><path d="M-6 0v-15l6-7 6 7V0Z" fill="#2c5a8c" /><path d="M-4 0v-14l4-5 4 5V0Z" fill="#fff0a8" :opacity="lit" /></g>
      <g :transform="near"><path d="M0 108q28-14 52-4t38-6v36H0Z" fill="#fff" /><path v-if="d < .6" d="m14 82-8 15h4l-6 11h20l-6-11h4ZM78 86l-6 12h3l-4 9h15l-4-9h3Z" fill="#4f7f78" /></g>
      <g fill="#fff"><circle cx="14" cy="24" r="1.800" /><circle cx="38" cy="14" r="1.400" /><circle cx="74" cy="22" r="1.900" /><circle cx="66" cy="62" r="1.500" /><circle cx="30" cy="54" r="1.500" /></g>
    </template>
  </svg>
</template>

<style scoped>
.terrain-art { display: block; }
</style>
