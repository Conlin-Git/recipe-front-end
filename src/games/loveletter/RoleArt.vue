<script setup lang="ts">
/** 八个角色的半身像（没有正式插画时的兜底）。画布 360 × 520，人物集中在上方六成，下面留给牌面文字。 */
import { computed } from 'vue'

const props = defineProps<{ card: number }>()
/** 每个角色：背景上下两色、衣服主色与暗部、肤色、发色 */
const LOOKS = [
  { sky: ['#e6dfcd', '#a89d88'], cloth: '#8d8574', dark: '#5f584b', skin: '#f3cfa9', hair: '#5b4331' },
  { sky: ['#f4e2bc', '#c69d62'], cloth: '#8a5c35', dark: '#5f3d22', skin: '#f6d5b0', hair: '#7a5533' },
  { sky: ['#f2d2bd', '#b9624a'], cloth: '#a63a24', dark: '#6f2415', skin: '#f1c9a2', hair: '#3a312b' },
  { sky: ['#dcead2', '#86b391'], cloth: '#2d7353', dark: '#1c4f38', skin: '#f9dcbd', hair: '#8c5a35' },
  { sky: ['#d9e6ea', '#7fa6c4'], cloth: '#2d6699', dark: '#1f486e', skin: '#f9d9b6', hair: '#e0ad4c' },
  { sky: ['#f9e6b2', '#d3a04a'], cloth: '#b13a26', dark: '#7d2415', skin: '#f2cba4', hair: '#ece5d6' },
  { sky: ['#ecdbe3', '#ab8199'], cloth: '#815073', dark: '#5a3550', skin: '#fbdfc8', hair: '#3a2a30' },
  { sky: ['#fde2e6', '#e998ae'], cloth: '#eda3b6', dark: '#cf6a86', skin: '#fce3cd', hair: '#dca158' },
]
const look = computed(() => LOOKS[props.card - 1]!)
/** 女性角色睫毛与唇色更明显 */
const lady = computed(() => [4, 7, 8].includes(props.card))
const LIPS: Record<number, string> = { 4: '#c9685f', 7: '#a8405f', 8: '#d2507a' }
</script>

<template>
  <svg class="role-art" viewBox="0 0 360 520" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <rect width="360" height="520" :fill="look.sky[1]" />
    <!-- 拱窗与光 -->
    <path d="M40 520V190a140 150 0 0 1 280 0v330z" :fill="look.sky[0]" />
    <path d="M40 520V190a140 150 0 0 1 280 0v330" fill="none" stroke="#211b16" stroke-opacity=".55" stroke-width="4" />
    <path d="M58 520V192a122 132 0 0 1 244 0v328" fill="none" stroke="#fffdf7" stroke-opacity=".6" stroke-width="3" />
    <circle cx="180" cy="168" r="104" fill="#fffdf7" opacity=".26" />

    <!-- 身后的东西：戟、长发、披风 -->
    <g v-if="card === 1">
      <path d="M291 70v450" stroke="#211b16" stroke-width="15" /><path d="M291 70v450" stroke="#a0703f" stroke-width="8" />
      <path d="M291 20l13 44-13 22-13-22z" fill="#fffdf7" stroke="#211b16" stroke-width="3.8" />
      <path d="M296 84c26-12 40-6 48 8-4 28-22 40-48 34z" fill="#e7decb" stroke="#211b16" stroke-width="3.8" />
      <path d="M286 92l-26 12 26 12z" fill="#d2c7b0" stroke="#211b16" stroke-width="3.8" />
    </g>
    <path v-else-if="card === 2" d="M180 72c-62 0-84 50-84 104 0 46 10 74 26 96h116c16-22 26-50 26-96 0-54-22-104-84-104z" :fill="look.dark" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path v-else-if="card === 5" d="M96 292c-34 40-44 120-44 228h256c0-108-10-188-44-228z" fill="#b13a26" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path v-else-if="card === 7" d="M180 40c-46 0-70 34-68 76 1 34 10 66 22 92h92c12-26 21-58 22-92 2-42-22-76-68-76z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path v-else-if="card === 8" d="M180 88c-54 0-72 40-72 88 0 62-26 98-14 158 12 34 44 26 50-6h72c6 32 38 40 50 6 12-60-14-96-14-158 0-48-18-88-72-88z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path v-else-if="card === 4" d="M180 92c-44 0-60 32-60 72 0 30 4 52 12 66h96c8-14 12-36 12-66 0-40-16-72-60-72z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />

    <!-- 肩膀与脖子 -->
    <path d="M48 520c0-120 18-196 62-222 20-12 38-16 52-22h36c14 6 32 10 52 22 44 26 62 102 62 222z" :fill="look.cloth" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path d="M160 214h40v52c0 16-9 26-20 26s-20-10-20-26z" :fill="look.skin" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <path d="M160 226c8 14 30 16 40 2v16c-12 12-30 10-40-2z" fill="#211b16" opacity=".1" />

    <!-- 头：耳朵先画，内侧的描边让脸盖住 -->
    <g v-if="card !== 1 && card !== 2" :fill="look.skin" stroke="#211b16" stroke-width="4" stroke-linejoin="round"><ellipse cx="135" cy="174" rx="8" ry="12" /><ellipse cx="225" cy="174" rx="8" ry="12" /></g>
    <path d="M136 166c0-36 18-58 44-58s44 22 44 58c0 40-22 72-44 72s-44-32-44-72z" :fill="look.skin" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
    <!-- 五官 -->
    <g fill="#211b16"><ellipse cx="162" cy="172" rx="4.6" ry="6" /><ellipse cx="198" cy="172" rx="4.6" ry="6" /></g>
    <g fill="#fffdf7"><circle cx="163.6" cy="169.6" r="1.7" /><circle cx="199.6" cy="169.6" r="1.7" /></g>
    <path v-if="lady" d="M154 168c4-7 13-7 17-1M189 167c4-6 13-6 17 1" fill="none" stroke="#211b16" stroke-width="2.6" stroke-linecap="round" />
    <path d="M180 176c-3 9-5 13-4 15 2 2 5 2 7 1" fill="none" stroke="#211b16" stroke-opacity=".24" stroke-width="2.4" stroke-linecap="round" />
    <g fill="#e8736b" :opacity="lady ? .34 : .18"><ellipse cx="150" cy="192" rx="9" ry="6" /><ellipse cx="210" cy="192" rx="9" ry="6" /></g>
    <path v-if="lady" d="M170 208c4-4 7-3 10-1 3-2 6-3 10 1-4 7-16 7-20 0z" :fill="LIPS[card]" />
    <path v-else-if="card !== 6" d="M169 208c6 6 16 6 22 0" fill="none" stroke="#8f4a3a" stroke-width="3" stroke-linecap="round" />

    <!-- 1 卫兵：锁子甲头巾、宽檐盔、胸甲 -->
    <g v-if="card === 1">
      <path d="M150 156h24M186 156h24" stroke="#4a3626" stroke-width="5" stroke-linecap="round" />
      <path d="M134 150c-8 50 0 92 20 120-28 6-50 18-60 34h172c-10-16-32-28-60-34 20-28 28-70 20-120 2 62-20 90-46 90s-48-28-46-90z" fill="#bdb5a4" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M160 254h14M187 254h14M152 268h22M187 268h22M130 284h34M198 284h34" stroke="#7d7464" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 5" />
      <path d="M112 142c4-52 32-78 68-78s64 26 68 78c-40-12-96-12-136 0z" fill="#f0eadc" stroke="#211b16" stroke-width="4" />
      <path d="M180 64v68" stroke="#a89f8c" stroke-width="6" />
      <path d="M92 146c50-20 126-20 176 0 6 6 2 12-6 11-54-13-110-13-164 0-8 1-12-5-6-11z" fill="#d6cdba" stroke="#211b16" stroke-width="4" />
      <path d="M98 314c36-16 128-16 164 0 18 60 16 130 10 206H88c-6-76-8-146 10-206z" fill="#e6dfce" stroke="#211b16" stroke-width="4" />
      <path d="M180 304v216" stroke="#9a907c" stroke-width="4" /><path d="M118 330c-6 40-6 90-2 130" stroke="#fffdf7" stroke-width="7" stroke-linecap="round" fill="none" opacity=".8" />
    </g>
    <!-- 2 神父：兜帽、罗马领、十字架与书 -->
    <g v-else-if="card === 2">
      <path d="M150 157c6-4 16-4 21-1M189 156c5-3 15-3 21 1" stroke="#5e4028" stroke-width="5" stroke-linecap="round" fill="none" />
      <path d="M134 168c-2-42 18-66 46-66s48 24 46 66c-6-22-16-34-22-40-14 8-36 8-48 0-8 6-18 20-22 40z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M180 72c-62 0-84 50-84 104 0 46 10 74 26 96 6-4 18-8 28-14-18-22-26-52-26-84 0-46 20-76 56-76s56 30 56 76c0 32-8 62-26 84 10 6 22 10 28 14 16-22 26-50 26-96 0-54-22-104-84-104z" :fill="look.cloth" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M146 266c10 24 22 34 34 34s24-10 34-34l14 10c-8 36-26 54-48 54s-40-18-48-54z" :fill="look.dark" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M158 262h44v20h-44z" fill="#fdfaf2" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M142 288c4 40 20 66 38 66s34-26 38-66" fill="none" stroke="#e7c25d" stroke-width="4" stroke-dasharray="3 5" stroke-linecap="round" />
      <path d="M174 346h12v14h13v12h-13v32h-12v-32h-13v-12h13z" fill="#f2cf69" stroke="#211b16" stroke-width="3.8" />
    </g>
    <!-- 3 男爵：背头、单片镜、八字胡、金肩章 -->
    <g v-else-if="card === 3">
      <path d="M148 158c7-7 17-7 23-2M189 156c6-5 16-5 23 2" stroke="#2e2620" stroke-width="5.5" stroke-linecap="round" fill="none" />
      <path d="M134 172c-8-50 14-78 48-78 36 0 54 26 44 78-4-16-6-26-12-36-22 0-48-4-62-16-8 12-14 30-18 52z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M134 172c0-14 3-24 6-32l6 4c-4 10-6 18-6 30zM226 172c0-14-2-22-5-30l-6 3c3 9 5 17 5 28z" fill="#aaa296" />
      <circle cx="198" cy="172" r="15" fill="#fffdf7" fill-opacity=".22" stroke="#e0b64c" stroke-width="3.5" /><path d="M211 181c8 20 8 40 2 62" fill="none" stroke="#e0b64c" stroke-width="2" />
      <path d="M180 199c-10-7-24-4-34 6-5 4-10 4-14 0 2 12 14 16 26 13 9-2 16-6 22-10 6 4 13 8 22 10 12 3 24-1 26-13-4 4-9 4-14 0-10-10-24-13-34-6z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M152 262l28 26 28-26 14 18-24 56h-36l-24-56z" fill="#fbf7ef" stroke="#211b16" stroke-width="4" stroke-linejoin="round" /><path d="M168 292l12-6 12 6 8 52-20 22-20-22z" fill="#efe6d8" stroke="#211b16" stroke-width="3.2" />
      <circle cx="180" cy="300" r="8" fill="#4a9a94" stroke="#e0b64c" stroke-width="3" />
      <path d="M138 280l-36 24 44 216h-20L84 316M222 280l36 24-44 216h20l42-204" :fill="look.dark" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <g fill="#e8bf55" stroke="#211b16" stroke-width="3.8"><path d="M60 322c8-22 28-34 52-34l4 22c-20 2-36 10-46 24z" /><path d="M300 322c-8-22-28-34-52-34l-4 22c20 2 36 10 46 24z" /></g>
      <path d="M62 330v18M72 326v20M82 321v20M92 316v19M298 330v18M288 326v20M278 321v20M268 316v19" stroke="#e8bf55" stroke-width="4" stroke-linecap="round" />
    </g>
    <!-- 4 侍女：荷叶边发带、麻花辫、白围裙 -->
    <g v-else-if="card === 4">
      <path d="M151 155c5-4 14-5 20-2M189 153c6-3 15-2 20 2" stroke="#7a4f30" stroke-width="3.6" stroke-linecap="round" fill="none" />
      <path d="M134 176c-6-48 14-74 46-74s52 26 46 74c-4-24-14-36-24-44-18 14-44 18-56 12-6 8-10 18-12 32z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M126 122c-9-3-13-13-6-20-2-11 9-17 17-12 4-11 17-13 23-5 6-9 20-9 26 0 6-8 19-6 23 5 8-5 19 1 17 12 7 7 3 17-6 20-26-18-68-18-94 0z" fill="#fffdf7" stroke="#211b16" stroke-width="3.8" />
      <path d="M126 122c28-20 80-20 108 0" fill="none" stroke="#2d7353" stroke-width="6" stroke-linecap="round" />
      <g :fill="look.hair" stroke="#211b16" stroke-width="3.2"><ellipse cx="236" cy="222" rx="12" ry="15" /><ellipse cx="243" cy="248" rx="12" ry="15" /><ellipse cx="246" cy="275" rx="11" ry="14" /></g><path d="M236 290l20-2-3 12-13 2z" fill="#e66487" />
      <path d="M146 268c4 24 18 34 34 34s30-10 34-34l22 14c-8 34-28 48-56 48s-48-14-56-48z" fill="#fffdf7" stroke="#211b16" stroke-width="3.8" />
      <path d="M126 336c30 16 78 16 108 0l20 184H106z" fill="#fffdf7" stroke="#211b16" stroke-width="4" stroke-linejoin="round" /><path d="M126 336c30 16 78 16 108 0" fill="none" stroke="#211b16" stroke-width="4" />
      <path d="M180 302l-22-10v20zM180 302l22-10v20z" fill="#e66487" /><circle cx="180" cy="302" r="5" fill="#b9415f" />
    </g>
    <!-- 5 王子：金发、额环、礼服绶带 -->
    <g v-else-if="card === 5">
      <path d="M150 157c6-5 15-5 21-2M189 155c6-3 15-3 21 2" stroke="#b07f28" stroke-width="4.6" stroke-linecap="round" fill="none" />
      <path d="M130 186c-14-54 6-98 52-98 48 0 62 42 48 98-6-12-6-26-10-40-10 2-20-4-26-14-14 14-34 18-46 16-8 10-12 24-18 38z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M182 88c-22 4-38 18-42 42M196 92c14 8 24 20 26 40" fill="none" stroke="#f6d88b" stroke-width="5" stroke-linecap="round" />
      <path d="M131 134c30-15 68-15 98 0l-3 11c-28-12-64-12-92 0z" fill="#f4cd58" stroke="#211b16" stroke-width="3.8" /><path d="M180 112l10 14-10 14-10-14z" fill="#d94a2b" stroke="#211b16" stroke-width="3.8" />
      <path d="M150 262l30 22 30-22 8 26-38 24-38-24z" fill="#fffdf7" stroke="#211b16" stroke-width="3.8" />
      <path d="M180 312v208" stroke="#1f486e" stroke-width="4" />
      <g stroke="#f0c75a" stroke-width="5" stroke-linecap="round"><path d="M136 344h36M188 344h36M132 372h40M188 372h40M130 400h42M188 400h42" /></g>
      <path d="M92 318c-16 6-26 14-32 26l60 20c0-22-10-36-28-46zM268 318c16 6 26 14 32 26l-60 20c0-22 10-36 28-46z" fill="#f0c75a" stroke="#211b16" stroke-width="3.8" />
      <path d="M118 296l22-12 118 180-26 22z" fill="#f7f3e6" opacity=".95" stroke="#211b16" stroke-width="4" stroke-linejoin="round" /><path d="M124 293l122 186M134 287l121 182" stroke="#d94a2b" stroke-width="3.5" />
    </g>
    <!-- 6 国王：大皇冠、白胡须、貂皮领 -->
    <g v-else-if="card === 6">
      <path d="M130 180c-6-22-4-44 6-56h88c10 12 12 34 6 56l-10-20h-80z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M148 158c7-6 17-6 23-1M189 157c6-5 16-5 23 1" stroke="#cfc8bb" stroke-width="7" stroke-linecap="round" fill="none" />
      <path d="M134 176c2 14 8 20 18 20 8-6 18-8 28-2 10-6 20-4 28 2 10 0 16-6 18-20 12 50-4 112-46 124-42-12-58-74-46-124z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M180 197c-12-6-24-2-30 8 10 4 22 4 30-2 8 6 20 6 30 2-6-10-18-14-30-8z" fill="#fbf8f1" /><path d="M171 214c5 4 13 4 18 0" fill="none" stroke="#9a5243" stroke-width="3.4" stroke-linecap="round" />
      <path d="M156 236c4 20 10 36 18 48M204 236c-4 20-10 36-18 48M180 232v54" fill="none" stroke="#c9c1b2" stroke-width="3" stroke-linecap="round" />
      <path d="M126 122c14-34 94-34 108 0z" fill="#c03a1d" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M118 126l-10-62 34 26 38-52 38 52 34-26-10 62c-38-14-86-14-124 0z" fill="#f6cc4f" stroke="#211b16" stroke-width="4.2" stroke-linejoin="round" />
      <path d="M116 124c40-16 88-16 128 0v18c-40-14-88-14-128 0z" fill="#f9dc7e" stroke="#211b16" stroke-width="4" />
      <g stroke="#211b16" stroke-width="3.2"><circle cx="180" cy="38" r="8" fill="#2d6699" /><circle cx="108" cy="64" r="7" fill="#d94a2b" /><circle cx="252" cy="64" r="7" fill="#d94a2b" /><path d="M180 88l9 13-9 13-9-13z" fill="#d94a2b" /><circle cx="146" cy="104" r="5" fill="#4a9a94" /><circle cx="214" cy="104" r="5" fill="#4a9a94" /></g>
      <path d="M142 276c-36 8-62 24-74 50 30 34 68 48 112 48s82-14 112-48c-12-26-38-42-74-50-8 22-22 34-38 34s-30-12-38-34z" fill="#fffaf0" stroke="#211b16" stroke-width="3.8" />
      <g fill="#3b332c"><path d="M104 318l5 14-9-3zM134 338l5 14-9-3zM168 348l5 14-9-3zM202 346l5 14-9-3zM234 334l5 14-9-3zM262 314l5 14-9-3zM122 300l5 13-9-3zM242 298l5 13-9-3z" /></g>
    </g>
    <!-- 7 女伯爵：高髻、珠宝、折扇 -->
    <g v-else-if="card === 7">
      <path d="M150 155c6-7 15-7 21-3M189 152c6-4 15-4 21 3" stroke="#3a2a30" stroke-width="3.6" stroke-linecap="round" fill="none" />
      <path d="M132 180c-6-46 12-76 48-76s54 30 48 76c-4-20-10-32-20-42-12 8-30 10-44 4-14 6-26 18-32 38z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M142 70c10-18 66-18 76 0M136 92c16-20 72-20 88 0" fill="none" stroke="#6b515c" stroke-width="4" stroke-linecap="round" />
      <path d="M222 78c26-34 54-40 74-32-8 26-34 44-70 44z" fill="#b98aa9" stroke="#211b16" stroke-width="3.8" /><path d="M226 86c22-12 44-26 66-38" stroke="#211b16" stroke-width="3.2" fill="none" />
      <circle cx="218" cy="88" r="10" fill="#f3cf6b" stroke="#211b16" stroke-width="3.8" /><circle cx="218" cy="88" r="4.5" fill="#d2507a" />
      <circle cx="206" cy="203" r="2.4" fill="#211b16" />
      <g fill="#f3cf6b" stroke="#211b16" stroke-width="2.6"><circle cx="134" cy="192" r="4" /><path d="M134 197l5 10-5 7-5-7z" /><circle cx="226" cy="192" r="4" /><path d="M226 197l5 10-5 7-5-7z" /></g>
      <path d="M132 284c10 40 30 62 48 62s38-22 48-62l-26-14c-4 14-12 22-22 22s-18-8-22-22z" :fill="look.skin" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M150 276c6 22 18 34 30 34s24-12 30-34" fill="none" stroke="#fffdf7" stroke-width="7" stroke-linecap="round" stroke-dasharray=".1 10" /><path d="M180 312l9 12-9 14-9-14z" fill="#d2507a" stroke="#f3cf6b" stroke-width="3" />
      <path d="M126 280c8 46 30 74 54 74s46-28 54-74l22 14c-6 54-34 88-76 88s-70-34-76-88z" fill="#a9769a" stroke="#211b16" stroke-width="4" stroke-linejoin="round" /><path d="M126 280c8 46 30 74 54 74s46-28 54-74" fill="none" stroke="#f5e4ec" stroke-width="5" stroke-dasharray="1 9" stroke-linecap="round" />
      <g transform="translate(284 356) rotate(-18)"><path d="M0 40L-66-28C-40-66 40-66 66-28z" fill="#efd6e2" stroke="#211b16" stroke-width="4" /><path d="M0 40L-44-44M0 40L-15-55M0 40L15-55M0 40L44-44" stroke="#211b16" stroke-width="3.8" /><path d="M-56-18C-34-48 34-48 56-18" fill="none" stroke="#b98aa9" stroke-width="6" /></g>
    </g>
    <!-- 8 公主：冕冠、长发、手里的情书 -->
    <g v-else-if="card === 8">
      <path d="M151 155c5-5 14-5 20-2M189 153c6-3 15-3 20 2" stroke="#b57a3a" stroke-width="3.4" stroke-linecap="round" fill="none" />
      <path d="M132 192c-10-56 10-90 48-90s58 34 48 90c-4-26-14-44-28-56-12 14-34 18-46 14-10 10-18 24-22 42z" :fill="look.hair" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M116 214c-8 40-22 64-14 104M126 222c-6 40-14 70-6 98M244 214c8 40 22 64 14 104M234 222c6 40 14 70 6 98" fill="none" stroke="#f1c385" stroke-width="4.5" stroke-linecap="round" />
      <path d="M134 118l-2-30 22 12 26-34 26 34 22-12-2 30c-28-14-64-14-92 0z" fill="#fbe39a" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <g stroke="#211b16" stroke-width="2.6"><path d="M180 84c-5-8-16-3-12 6 2 5 8 9 12 13 4-4 10-8 12-13 4-9-7-14-12-6z" fill="#e66487" /><circle cx="180" cy="62" r="5" fill="#fffdf7" /><circle cx="132" cy="86" r="4.5" fill="#fffdf7" /><circle cx="228" cy="86" r="4.5" fill="#fffdf7" /></g>
      <path d="M128 292c14 30 32 44 52 44s38-14 52-44l-30-20c-4 14-12 20-22 20s-18-6-22-20z" :fill="look.skin" stroke="#211b16" stroke-width="4" stroke-linejoin="round" />
      <path d="M154 282c8 14 16 20 26 20s18-6 26-20" fill="none" stroke="#fffdf7" stroke-width="5.5" stroke-linecap="round" stroke-dasharray=".1 8" />
      <path d="M120 290c14 36 36 52 60 52s46-16 60-52c22 0 44 14 50 38-34 20-68 28-110 28s-76-8-110-28c6-24 28-38 50-38z" fill="#fff6f4" stroke="#211b16" stroke-width="3.8" />
      <g transform="rotate(-7 180 384)"><rect x="118" y="346" width="124" height="82" rx="7" fill="#fffaf0" stroke="#211b16" stroke-width="4" /><path d="M119 350l61 44 61-44" fill="none" stroke="#211b16" stroke-width="4" /><circle cx="180" cy="392" r="17" fill="#d94a2b" stroke="#211b16" stroke-width="3.8" /><path d="M180 388c-4-6-12-2-9 5 2 4 6 6 9 9 3-3 7-5 9-9 3-7-5-11-9-5z" fill="#ffd9d0" /></g>
    </g>
  </svg>
</template>

<style scoped>
.role-art { width: 100%; height: 100%; }
</style>
