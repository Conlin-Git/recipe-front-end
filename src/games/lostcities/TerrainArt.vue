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
/** 主要轮廓统一的墨线；藤蔓先描墨再描绿，叠出带边的枝条 */
const LINE = { stroke: '#211b16', 'stroke-width': 1.7 }
const VINE = [{ c: '#211b16', w: 5 }, { c: '#4d9468', w: 2.6 }]
</script>

<template>
  <svg class="terrain-art" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
    <!-- 沙漠：阶梯金字塔 -->
    <template v-if="color === 0">
      <path d="M0 0h90v120H0Z" :fill="mix('#fbeecb', '#e8a55e', d)" />
      <path d="M0 34q24-6 46 0t44-2v26H0Z" fill="#fffdf7" opacity=".24" />
      <circle cx="68" :cy="30 + d * 12" :r="9 + d * 6" fill="#fff3cf" v-bind="LINE" />
      <path d="M-3 80Q20 62 44 73t49-9v60H-3Z" :fill="mix('#ecc985', '#c68d43', d)" v-bind="LINE" />
      <g v-if="value" :transform="ruin"><path d="M-30 0v-9h6v-9h6v-9h6v-9h6v-9H6v9h6v9h6v9h6v9h6v9Z" fill="#d6a157" v-bind="LINE" /><path d="M1-44h5v9h6v9h6v9h6v9h5v8H1Z" fill="#a8733a" /><path d="M-24-9h48M-18-18h36M-12-27h24" stroke="#211b16" stroke-width="1" opacity=".5" /><path d="M-5.500 0v-10a5.500 5.500 0 0 1 11 0V0Z" fill="#3a2412" /><path d="M-3.500 0v-9.500a3.500 3.500 0 0 1 7 0V0Z" fill="#f6d365" :opacity="lit" /></g>
      <g :transform="near"><path d="M-3 104q29-19 57-6t39-7v47H-3Z" fill="#e4b566" v-bind="LINE" /><path d="M-3 113q33-15 63-4t33-4v33H-3Z" fill="#c98f4c" /><g v-if="d < .5" fill="none"><path d="M16 98V82m0 9h-5v-5m5 2h5v-6" stroke="#211b16" stroke-width="5.600" /><path d="M16 98V82m0 9h-5v-5m5 2h5v-6" stroke="#6ba05e" stroke-width="2.800" /></g></g>
    </template>
    <!-- 深海：沉没的神殿，越往下越暗 -->
    <template v-else-if="color === 1">
      <path d="M0 0h90v120H0Z" :fill="mix('#d3e6e0', '#2f5a78', d)" />
      <path d="M-3 42q12-5 24 0t24 0 24 0 24-1v82H-3Z" :fill="mix('#98c2ca', '#234763', d)" opacity=".85" />
      <path d="M12 0h12L10 90H-8ZM42 0h14l4 80H34ZM70 0h12l20 84H84Z" fill="#fffdf7" :opacity="0.26 - d * 0.18" />
      <path d="M-3 96q27-12 49-4t47-5v36H-3Z" :fill="mix('#5f93ab', '#1b3851', d)" v-bind="LINE" />
      <g v-if="value" :transform="ruin"><ellipse cy="-20" rx="38" ry="30" fill="#f6e3a0" :opacity="lit * 0.3" /><path d="M-25-29h50v24h-50Z" fill="#7d9c98" /><path d="M-30-34 0-50l30 16Z" fill="#d3dfcc" v-bind="LINE" /><path d="M-28-34h56v5h-56ZM-30-5h60v5h-60Z" fill="#b5cabd" v-bind="LINE" /><path d="M-25-29h7v24h-7ZM-11-29h6v24h-6ZM5-29h6v24H5ZM18-29h7v24h-7Z" fill="#e4ebda" stroke="#211b16" stroke-width="1.200" /><path d="M-4.500-5v-18h9v18Z" fill="#1c3448" /><path d="M-3-5v-15h6v15Z" fill="#fbeab0" :opacity="lit" /></g>
      <g :transform="near"><path d="M-3 110q33-12 61-3t35-4v33H-3Z" :fill="mix('#4a7c9b', '#142b43', d)" v-bind="LINE" /><g fill="none" stroke="#211b16" stroke-width="5"><path d="M12 112V98m0 7-5-6m5 2 5-6M78 112v-10m0 5 5-5" /></g><g fill="none" stroke="#e88f7c" stroke-width="2.600"><path d="M12 112V98m0 7-5-6m5 2 5-6M78 112v-10m0 5 5-5" /></g></g>
      <g v-if="d < .6" stroke="#211b16" stroke-width="1.200"><path d="M60 44q7-6 14 0q-7 6-14 0l-5-4v8Z" fill="#ef7e46" /><path d="M24 60q5-4 10 0q-5 4-10 0l-4-3v6Z" fill="#fffaf0" /></g>
      <g fill="#fffdf7" fill-opacity=".35" stroke="#fffdf7" stroke-width="1.300" opacity=".75"><circle cx="20" cy="38" r="3" /><circle cx="26" cy="29" r="2" /><circle cx="72" cy="70" r="2.500" /></g>
    </template>
    <!-- 雨林：藤蔓后面的石阶神庙 -->
    <template v-else-if="color === 2">
      <path d="M0 0h90v120H0Z" :fill="mix('#f0f2d2', '#5c9468', d)" />
      <path d="M-3 74V48q6-12 18-9 4-9 16-8 9 1 13 10 8-9 19-6 8 2 11 9 8-6 19-2v32Z" :fill="mix('#b9d294', '#3b7350', d)" v-bind="LINE" />
      <path d="M-3 68q14-7 26-1t26-1 24 1 20-2v58H-3Z" :fill="mix('#94bb77', '#2f6045', d)" v-bind="LINE" />
      <g v-if="value" :transform="ruin"><path d="M-30 0l4-14h4l3-12h4l3-12h24l3 12h4l3 12h4l4 14Z" fill="#c2bb98" v-bind="LINE" /><path d="M6-37h6l3 12h4l3 12h4l3 12H8Z" fill="#96916f" /><path d="M-9-38v-10H9v10Z" fill="#d8d1b1" v-bind="LINE" /><path d="M-12-48h24l-3-5H-9Z" fill="#a39d7a" v-bind="LINE" /><path d="M-5 0v-30H5V0Z" fill="#ebe4ca" stroke="#211b16" stroke-width="1.200" /><path d="M-5-6H5M-5-12H5M-5-18H5M-5-24H5" stroke="#8a8463" stroke-width="1.200" /><path d="M-4-38v-7a4 4 0 0 1 8 0v7Z" fill="#24301e" /><path d="M-2.500-38v-6.500a2.500 2.500 0 0 1 5 0v6.500Z" fill="#f6d365" :opacity="lit" /><path d="M-26-14q4 7 1 12M22-14q-3 8 1 13" stroke="#4d9468" stroke-width="2.600" fill="none" /></g>
      <g :transform="near" v-bind="LINE"><path d="M-4 122Q-2 92 22 86 20 112-4 122ZM94 122Q94 90 66 84q2 28 28 38Z" fill="#2d7353" /><path d="M14 124q2-24 24-30 0 24-24 30ZM76 124Q72 102 50 96q2 22 26 28Z" fill="#5aa070" /><path d="M0 116Q10 100 20 90M88 114Q80 96 70 88" fill="none" stroke-width="1" /></g>
      <g fill="none"><path v-for="s in VINE" :key="s.w" :d="`M10-2q4 ${22 - d * 6}-2 ${36 - d * 10}M78-2q-6 ${26 - d * 6} 2 ${44 - d * 12}`" :stroke="s.c" :stroke-width="s.w" /></g>
    </template>
    <!-- 火山：熔岩边的石门 -->
    <template v-else-if="color === 3">
      <path d="M0 0h90v120H0Z" :fill="mix('#ffe5bd', '#8a3a2b', d)" />
      <path d="M22-2q10 14 22 14T70 0l8 16q-20 12-36 8T14 16Z" fill="#9b7a6b" :opacity="0.45 + d * 0.4" />
      <path :d="`M${-6 - d * 14} 98 35 ${38 - d * 10}h20l${41 + d * 14} ${60 + d * 10}Z`" :fill="mix('#b0603f', '#5a2a20', d)" v-bind="LINE" />
      <path :d="`M35 ${38 - d * 10}h20l5 9-7-3-5 8-6-7-9 4Z`" fill="#f3a846" stroke="#211b16" stroke-width="1.200" />
      <path :d="`M44 ${44 - d * 10}q8 16 2 28t8 26`" fill="none" stroke="#e8622c" :stroke-width="3 + d * 5" />
      <path d="M-3 90q29-10 53-2t43-4v40H-3Z" :fill="mix('#8f4c38', '#3a1b15', d)" v-bind="LINE" />
      <g v-if="value" :transform="ruin"><path d="M-27 0v-34l5-6h8l3 6V0ZM11 0v-34l3-6h8l5 6V0Z" fill="#84665a" v-bind="LINE" /><path d="M-30-40h60l-5-9h-50Z" fill="#a78474" v-bind="LINE" /><path d="M20-38l2-.500 4 5V-1h-6Z" fill="#5a4139" /><path d="M-11 0v-30a11 11 0 0 1 22 0V0Z" fill="#2a1512" v-bind="LINE" /><path d="M-9 0v-28a9 9 0 0 1 18 0V0Z" fill="#f6b45a" :opacity="lit" /><path d="M-22-28v14M17-28v14" stroke="#ef7e46" stroke-width="2.400" /></g>
      <g :transform="near"><path d="M-3 108q27-12 51-4t45-6v40H-3Z" fill="#4a251c" v-bind="LINE" /><path d="M8 114q14-6 28 0M54 110q12-6 26-1" fill="none" stroke="#ef7e46" stroke-width="2.600" /></g>
      <g fill="#fbd27c" stroke="#a63218" stroke-width=".6"><circle cx="18" cy="42" r="1.700" /><circle cx="70" cy="50" r="2" /><circle cx="62" cy="28" r="1.500" /><circle cx="28" cy="64" r="1.400" /></g>
    </template>
    <!-- 雪山：冰封的宫殿，深处有极光 -->
    <template v-else>
      <path d="M0 0h90v120H0Z" :fill="mix('#e4eeec', '#62859b', d)" />
      <g v-if="d > .4" fill="none" :opacity="d * 0.7"><path d="M-4 26q22-16 46-4t52-10" stroke="#c4e6c4" stroke-width="7" /><path d="M-4 38q26-12 50-2t48-10" stroke="#f0c0c6" stroke-width="4" /></g>
      <path d="M-8 92 20 42l16 26 18-34 44 58Z" :fill="mix('#b7cad2', '#7594a8', d)" v-bind="LINE" /><path d="m20 42 9 15-6-2-4 5-5-5-4 4ZM54 34l13 17-8-3-5 6-5-6-6 3Z" fill="#fffdf7" stroke="#211b16" stroke-width="1" />
      <path d="M-3 88q29-12 51-3t45-5v44H-3Z" :fill="mix('#f7f5ea', '#c9d8dc', d)" v-bind="LINE" />
      <g v-if="value" :transform="ruin"><path d="M-28 0v-24l6-13 6 13v5h5v-14L0-52l11 19v14h5v-5l6-13 6 13V0Z" fill="#f9f8ef" v-bind="LINE" /><path d="M1-49l9 16.500V-18h7v-5.500l5-11 5 11V-1H1Z" fill="#c6d8dd" /><path d="M-22-18v7M22-18v7" stroke="#5c87a1" stroke-width="3" /><path d="M-6 0v-15l6-7 6 7V0Z" fill="#456f8b" stroke="#211b16" stroke-width="1.200" /><path d="M-4 0v-14l4-5 4 5V0Z" fill="#ffe9a8" :opacity="lit" /></g>
      <g :transform="near"><path d="M-3 108q31-14 55-4t41-6v40H-3Z" fill="#fffdf7" v-bind="LINE" /><path v-if="d < .6" d="m14 82-8 15h4l-6 11h20l-6-11h4ZM78 86l-6 12h3l-4 9h15l-4-9h3Z" fill="#6a9484" stroke="#211b16" stroke-width="1.400" /></g>
      <g fill="#fffdf7"><circle cx="14" cy="24" r="1.800" /><circle cx="38" cy="14" r="1.400" /><circle cx="74" cy="22" r="1.900" /><circle cx="66" cy="62" r="1.500" /><circle cx="30" cy="54" r="1.500" /></g>
    </template>
  </svg>
</template>

<style scoped>
.terrain-art { display: block; }
</style>
