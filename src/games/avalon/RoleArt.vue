<script setup lang="ts">
/**
 * 八个身份的半身像（没有正式插画时的兜底）。画布 360 × 520，人物集中在上方六成，下面留给牌面文字。
 * 统一画法：彩窗背景、正面半身，所有形体都分受光的左半和背光的右半；最后沿整块轮廓描一道松烟墨线（.ln），叠在明暗之上才不会被右半盖掉。
 */
import { computed } from 'vue'
import type { Role } from './data'

const props = defineProps<{ role: Role }>()
interface Look { sky: [string, string]; halo: string; cloth: string; trim: string; skin: string; eye: string }
/** 好人偏晴空与抹茶，坏人偏朱砂与梅紫；彩窗两色是同一颜料的浓淡两遍水彩 */
const LOOKS: Record<Role, Look> = {
  merlin: { sky: ['#2d6699', '#a3c6de'], halo: '#fff6dc', cloth: '#2d6699', trim: '#eac25f', skin: '#f5dcc0', eye: '#2d6699' },
  percival: { sky: ['#3a7f7a', '#abd4ca'], halo: '#fffbe8', cloth: '#4a9a94', trim: '#eac778', skin: '#f5d5b2', eye: '#2f5a57' },
  loyal: { sky: ['#55799b', '#c6d9e4'], halo: '#fffaf0', cloth: '#5d88ae', trim: '#e6c063', skin: '#f0ccaa', eye: '#2b3a4a' },
  assassin: { sky: ['#8f2c14', '#eaa78a'], halo: '#ffe9d6', cloth: '#a63218', trim: '#dca75e', skin: '#ebc7a6', eye: '#f6d365' },
  morgana: { sky: ['#6e4463', '#cfa9c0'], halo: '#fdeaf0', cloth: '#8a5a7c', trim: '#e3bb68', skin: '#f8e2d4', eye: '#8a3f6c' },
  mordred: { sky: ['#5e3024', '#cb9880'], halo: '#ffe2cc', cloth: '#5f463b', trim: '#cf9f52', skin: '#ebcaac', eye: '#c23f22' },
  oberon: { sky: ['#526e3c', '#bfd098'], halo: '#fdf8d8', cloth: '#71894a', trim: '#cba754', skin: '#dccfa2', eye: '#f6e08a' },
  minion: { sky: ['#80532f', '#e3bc91'], halo: '#fff2d8', cloth: '#a87243', trim: '#dcae60', skin: '#ebbd97', eye: '#3a2618' },
}
const look = computed(() => LOOKS[props.role])
const hooded = computed(() => props.role === 'assassin' || props.role === 'oberon')
</script>

<template>
  <svg class="role-art" viewBox="0 0 360 520" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <!-- 彩窗 -->
    <rect width="360" height="520" :fill="look.sky[0]" />
    <path d="M34 520V196C34 96 104 34 180 34s146 62 146 162v324z" :fill="look.sky[1]" />
    <g stroke="#fffdf7" stroke-opacity=".34" stroke-width="3.5"><path v-for="i in 9" :key="i" :d="`M180 190L${180 + 330 * Math.cos((i * 20 + 80) * Math.PI / 90)} ${190 + 330 * Math.sin((i * 20 + 80) * Math.PI / 90)}`" /></g>
    <circle cx="180" cy="186" r="112" :fill="look.halo" opacity=".3" /><circle cx="180" cy="186" r="112" fill="none" :stroke="look.halo" stroke-opacity=".65" stroke-width="3" />
    <path class="ln" d="M34 520V196C34 96 104 34 180 34s146 62 146 162v324" style="stroke-width: 15" /><path d="M34 520V196C34 96 104 34 180 34s146 62 146 162v324" fill="none" :stroke="look.trim" stroke-width="7" /><path d="M48 520V198C48 106 112 48 180 48s132 58 132 150v322" fill="none" :stroke="look.trim" stroke-opacity=".45" stroke-width="2.5" />

    <!-- 身后的东西 -->
    <g v-if="role === 'morgana'"><path d="M180 96c-58 0-78 46-76 100 2 60-18 104-34 150 34 22 76 18 110-6 34 24 76 28 110 6-16-46-36-90-34-150 2-54-18-100-76-100z" fill="#4a3044" /><path class="ln" d="M180 96c-58 0-78 46-76 100 2 60-18 104-34 150 34 22 76 18 110-6 34 24 76 28 110 6-16-46-36-90-34-150 2-54-18-100-76-100z" /></g>
    <g v-else-if="role === 'merlin'"><path class="ln" d="M300 150v370" style="stroke-width: 21" /><path d="M300 150v370" stroke="#8c6239" stroke-width="11" stroke-linecap="round" /><path class="ln" d="M300 150c-22-6-30-24-24-42M300 150c22-6 30-24 24-42" style="stroke-width: 17" /><path d="M300 150c-22-6-30-24-24-42M300 150c22-6 30-24 24-42" fill="none" stroke="#c98f4c" stroke-width="8" stroke-linecap="round" /><circle cx="300" cy="104" r="21" fill="#d3e6ef" stroke="#211b16" stroke-width="6" /><circle cx="294" cy="97" r="7" fill="#fffdf7" /></g>
    <g v-else-if="role === 'minion'"><path class="ln" d="M64 128v392" style="stroke-width: 21" /><path d="M64 128v392" stroke="#8c6239" stroke-width="11" stroke-linecap="round" /><path d="M64 140c-34-10-44 16-40 58 12 12 28 8 40-6z" fill="#e7decb" stroke="#211b16" stroke-width="6" stroke-linejoin="round" /><path d="M64 146l26 16-26 18z" fill="#c2b49a" stroke="#211b16" stroke-width="6" stroke-linejoin="round" /></g>
    <path v-else-if="role === 'mordred'" d="M88 300c-46 40-58 130-60 220h304c-2-90-14-180-60-220z" fill="#b8452b" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />

    <!-- 肩与衣服 -->
    <path d="M38 520c4-120 26-196 88-230l54-20 54 20c62 34 84 110 88 230z" :fill="look.cloth" />
    <path d="M180 270l54 20c62 34 84 110 88 230H180z" fill="#3a2618" opacity=".2" /><path class="ln" d="M38 520c4-120 26-196 88-230l54-20 54 20c62 34 84 110 88 230z" />
    <path v-if="!hooded" d="M160 228h40v46c0 14-9 22-20 22s-20-8-20-22z" :fill="look.skin" stroke="#211b16" stroke-width="5" />
    <path v-if="!hooded" d="M160 240c10 14 30 14 40 0v16c-12 10-28 10-40 0z" fill="#3a2618" opacity=".16" />

    <!-- 头 -->
    <template v-if="role !== 'loyal'">
      <path d="M134 184c0-38 19-60 46-60s46 22 46 60c0 42-22 68-46 68s-46-26-46-68z" :fill="look.skin" />
      <path d="M180 124c27 0 46 22 46 60 0 42-22 68-46 68z" fill="#3a2618" opacity=".1" /><path class="ln" d="M134 184c0-38 19-60 46-60s46 22 46 60c0 42-22 68-46 68s-46-26-46-68z" />
      <g :fill="look.eye"><path d="M150 190c5-7 17-7 22 0-5 5-17 5-22 0zM188 190c5-7 17-7 22 0-5 5-17 5-22 0z" /></g>
      <g v-if="!hooded" fill="#fffdf7"><circle cx="159" cy="188" r="1.9" /><circle cx="197" cy="188" r="1.9" /></g>
      <path v-if="!hooded" d="M180 192l-5 20h8" fill="none" stroke="#3a2618" stroke-opacity=".28" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    </template>

    <!-- 梅林：星纹尖帽、长须 -->
    <g v-if="role === 'merlin'">
      <path d="M136 206c-2 62 16 116 44 148 28-32 46-86 44-148-10 20-28 16-44 12-16 4-34 8-44-12z" fill="#fffdf7" /><path d="M224 206c2 62-16 116-44 148V218c16 4 34 8 44-12z" fill="#e2d9c6" /><path class="ln" d="M136 206c-2 62 16 116 44 148 28-32 46-86 44-148-10 20-28 16-44 12-16 4-34 8-44-12z" />
      <path d="M180 218c-12-12-28-10-34 2 12 8 26 6 34-2zM180 218c12-12 28-10 34 2-12 8-26 6-34-2z" fill="#fffdf7" stroke="#211b16" stroke-width="4" stroke-linejoin="round" /><path d="M170 230h20" stroke="#b5654a" stroke-width="3.4" stroke-linecap="round" />
      <path class="ln" d="M144 174c8-8 20-8 28-2M188 172c8-6 20-6 28 2" style="stroke-width: 14" /><path d="M144 174c8-8 20-8 28-2M188 172c8-6 20-6 28 2" fill="none" stroke="#fffdf7" stroke-width="7" stroke-linecap="round" />
      <path d="M112 168C132 120 150 66 196 20c-2 54 28 104 52 148-40-18-96-18-136 0z" fill="#3b78ab" /><path d="M196 20c-2 54 28 104 52 148-20-9-43-13.500-66-13.500z" fill="#2a5c87" /><path class="ln" d="M112 168C132 120 150 66 196 20c-2 54 28 104 52 148-40-18-96-18-136 0z" />
      <path d="M112 168c40-20 96-20 136 0l-4 14c-40-16-88-16-128 0z" :fill="look.trim" /><path class="ln" d="M112 168c40-20 96-20 136 0l-4 14c-40-16-88-16-128 0z" />
      <g fill="#fbe7ad"><path d="M168 104l5 11 12 1-9 8 3 12-11-6-10 6 2-12-9-8 12-1z" /><circle cx="198" cy="76" r="4" /><circle cx="208" cy="132" r="5" /><circle cx="186" cy="60" r="3" /></g>
      <path class="ln" d="M96 332l34-22M264 332l-34-22" style="stroke-width: 13" /><path d="M96 332l34-22M264 332l-34-22" stroke="#eac25f" stroke-width="5" stroke-linecap="round" />
    </g>

    <!-- 派西维尔：双翼盔、圣杯盾 -->
    <g v-else-if="role === 'percival'">
      <path d="M150 178c8-6 16-6 22-2M188 176c6-4 14-4 22 2" fill="none" stroke="#6b4e38" stroke-width="5" stroke-linecap="round" /><path d="M168 226c8 6 16 6 24 0" fill="none" stroke="#a65a40" stroke-width="3.400" stroke-linecap="round" />
      <path d="M136 172c4-22 18-30 44-30s40 8 44 30c-12-12-24-14-34-10-20 6-40 0-54 10z" fill="#8c6239" /><path class="ln" d="M136 172c4-22 18-30 44-30s40 8 44 30c-12-12-24-14-34-10-20 6-40 0-54 10z" />
      <path d="M126 190c-10-66 16-100 54-100s64 34 54 100l-14-6c2-34-12-46-40-46s-42 12-40 46z" fill="#f3ecde" /><path d="M180 90c38 0 64 34 54 100l-14-6c2-34-12-46-40-46z" fill="#cfc2aa" /><path class="ln" d="M126 190c-10-66 16-100 54-100s64 34 54 100l-14-6c2-34-12-46-40-46s-42 12-40 46z" /><path d="M172 88h16v58l-8 14-8-14z" :fill="look.trim" /><path class="ln" d="M172 88h16v58l-8 14-8-14z" />
      <path d="M124 148c-30-8-50-36-52-74 16 8 24 10 34 10-6-12-8-20-8-34 26 20 38 52 34 92z" fill="#fffdf7" stroke="#211b16" stroke-width="6" stroke-linejoin="round" /><path d="M236 148c30-8 50-36 52-74-16 8-24 10-34 10 6-12 8-20 8-34-26 20-38 52-34 92z" fill="#e7decb" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />
      <path class="ln" d="M100 322c0 74 22 116 80 142 58-26 80-68 80-142-28 2-56-4-80-18-24 14-52 20-80 18z" style="stroke-width: 17" /><path d="M100 322c0 74 22 116 80 142 58-26 80-68 80-142-28 2-56-4-80-18-24 14-52 20-80 18z" fill="#fffaf0" stroke="#eac778" stroke-width="7" stroke-linejoin="round" /><path d="M180 304c24 14 52 20 80 18 0 74-22 116-80 142z" fill="#3a2618" opacity=".12" />
      <path d="M154 346h52c0 28-10 42-20 46v18l14 10h-40l14-10v-18c-10-4-20-18-20-46z" fill="#e6ae47" /><path d="M180 346h26c0 28-10 42-20 46v18l14 10h-20z" fill="#b3761c" /><path class="ln" d="M154 346h52c0 28-10 42-20 46v18l14 10h-40l14-10v-18c-10-4-20-18-20-46z" />
    </g>

    <!-- 忠臣：全罩盔、羽饰、立剑 -->
    <g v-else-if="role === 'loyal'">
      <path d="M182 92c6-44 40-62 78-54-10 8-14 14-16 24 12 0 20 4 28 12-30 2-50 16-66 42z" fill="#d94a2b" /><path d="M182 92c18-30 44-46 78-54-10 8-14 14-16 24-24 6-40 18-52 36z" fill="#ef8a68" /><path class="ln" d="M182 92c6-44 40-62 78-54-10 8-14 14-16 24 12 0 20 4 28 12-30 2-50 16-66 42z" />
      <path d="M126 196c-6-70 16-108 54-108s60 38 54 108c-2 34-22 62-54 72-32-10-52-38-54-72z" fill="#f0e8d8" /><path d="M180 88c38 0 60 38 54 108-2 34-22 62-54 72z" fill="#cbbda4" /><path class="ln" d="M126 196c-6-70 16-108 54-108s60 38 54 108c-2 34-22 62-54 72-32-10-52-38-54-72z" />
      <path d="M130 172h100l-4 22h-92z" fill="#2b231d" /><path class="ln" d="M130 172h100l-4 22h-92z" /><path d="M172 90h16v178l-8 4-8-4z" :fill="look.trim" /><path class="ln" d="M172 90h16v178l-8 4-8-4z" /><g fill="#6b5a48"><circle v-for="i in 8" :key="i" :cx="i <= 4 ? 146 + (i % 2) * 12 : 202 + (i % 2) * 12" :cy="214 + (Math.ceil(i / 2) % 2) * 14" r="3.200" /></g>
      <path d="M84 334c10-30 34-44 62-44l-12 58zM276 334c-10-30-34-44-62-44l12 58z" fill="#e7decb" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />
      <path d="M170 312h20v208h-20z" fill="#fffdf7" /><path d="M180 312h10v208h-10z" fill="#d6cab4" /><path class="ln" d="M170 312h20v208h-20z" /><path d="M132 304h96v14h-96z" :fill="look.trim" /><path class="ln" d="M132 304h96v14h-96z" /><path d="M174 276h12v30h-12z" fill="#8c6239" /><path class="ln" d="M174 276h12v30h-12z" /><circle cx="180" cy="272" r="10" :fill="look.trim" stroke="#211b16" stroke-width="5" />
    </g>

    <!-- 刺客：深兜帽、蒙面、短匕 -->
    <g v-else-if="role === 'assassin'">
      <path d="M130 204c14 10 86 10 100 0 2 34-18 60-50 66-32-6-52-32-50-66z" fill="#4a221a" /><path d="M180 211c22 0 42-3 50-7 2 34-18 60-50 66z" fill="#35170f" /><path class="ln" d="M130 204c14 10 86 10 100 0 2 34-18 60-50 66-32-6-52-32-50-66z" />
      <path d="M94 300c-8-130 26-224 86-240 60 16 94 110 86 240-14 10-28 8-36-2 18-70 10-138-50-160-60 22-68 90-50 160-8 10-22 12-36 2z" fill="#c23f22" /><path d="M180 60c60 16 94 110 86 240-14 10-28 8-36-2 18-70 10-138-50-160z" fill="#8f2c14" /><path class="ln" d="M94 300c-8-130 26-224 86-240 60 16 94 110 86 240-14 10-28 8-36-2 18-70 10-138-50-160-60 22-68 90-50 160-8 10-22 12-36 2z" />
      <path d="M130 168c18-22 82-22 100 0-10-34-28-46-50-54-22 8-40 20-50 54z" fill="#3a2618" opacity=".5" />
      <path d="M146 178l28 8M214 178l-28 8" stroke="#4a221a" stroke-width="5" stroke-linecap="round" />
      <g transform="rotate(24 200 400)"><path d="M192 300l10-26 10 26v96h-20z" fill="#fffdf7" /><path d="M202 274l10 26v96h-10z" fill="#d6cab4" /><path class="ln" d="M192 300l10-26 10 26v96h-20z" /><path d="M172 392h60v12h-60z" :fill="look.trim" /><path class="ln" d="M172 392h60v12h-60z" /><path d="M195 404h14v54h-14z" fill="#6b4e38" /><path class="ln" d="M195 404h14v54h-14z" /><circle cx="202" cy="464" r="10" :fill="look.trim" stroke="#211b16" stroke-width="5" /></g>
    </g>

    <!-- 莫甘娜：新月冠、紫焰 -->
    <g v-else-if="role === 'morgana'">
      <path d="M134 188c-4-44 14-68 46-68s50 24 46 68c-8-26-22-38-46-46-24 8-38 20-46 46z" fill="#4a3044" /><path class="ln" d="M134 188c-4-44 14-68 46-68s50 24 46 68c-8-26-22-38-46-46-24 8-38 20-46 46z" /><path d="M147 184c6-9 20-9 27 0M186 184c7-9 21-9 27 0" fill="none" stroke="#4a3044" stroke-width="3.400" stroke-linecap="round" /><path d="M146 172l26 2M214 172l-26 2" stroke="#4a3044" stroke-width="3" stroke-linecap="round" />
      <path d="M166 226c6-5 10-4 14-1 4-3 8-4 14 1-6 9-22 9-28 0z" fill="#c2456a" />
      <path d="M128 142c-20-26-16-60 10-80-6 28 8 50 42 54 34-4 48-26 42-54 26 20 30 54 10 80-14-10-32-14-52-14s-38 4-52 14z" :fill="look.trim" /><path d="M180 116c34-4 48-26 42-54 26 20 30 54 10 80-14-10-32-14-52-14z" fill="#bd8b3a" /><path class="ln" d="M128 142c-20-26-16-60 10-80-6 28 8 50 42 54 34-4 48-26 42-54 26 20 30 54 10 80-14-10-32-14-52-14s-38 4-52 14z" /><path d="M180 108l9 13-9 14-9-14z" fill="#e66487" stroke="#211b16" stroke-width="5" stroke-linejoin="round" />
      <path d="M128 290l52 66 52-66-14-8-38 34-38-34z" :fill="look.trim" /><path class="ln" d="M128 290l52 66 52-66-14-8-38 34-38-34z" />
      <path d="M262 330c-26 18-32 44-18 66 6 10 30 10 38-2 12-18 2-28-4-44-4 8-8 10-12 10 4-12 2-20-4-30z" fill="#e58aa8" /><path class="ln" d="M262 330c-26 18-32 44-18 66 6 10 30 10 38-2 12-18 2-28-4-44-4 8-8 10-12 10 4-12 2-20-4-30z" /><path d="M264 360c-10 10-12 22-6 32 6 4 14 2 16-6 2-10-6-14-10-26z" fill="#fdeaf0" />
    </g>

    <!-- 莫德雷德：尖刺黑冠、半边铁面 -->
    <g v-else-if="role === 'mordred'">
      <path d="M150 176l24 6M210 174l-22 8" stroke="#3a2820" stroke-width="5" stroke-linecap="round" /><path d="M168 230c8-4 16-4 26 0" fill="none" stroke="#8f4a36" stroke-width="3.400" stroke-linecap="round" />
      <path d="M180 132v118c26-4 46-30 46-66 0-28-14-46-46-52z" fill="#6a5a4e" /><path class="ln" d="M180 132v118c26-4 46-30 46-66 0-28-14-46-46-52z" /><path d="M188 190c5-7 17-7 22 0-5 5-17 5-22 0z" fill="#ef7a52" /><path d="M192 214h26M194 226h20" stroke="#211b16" stroke-width="3.400" stroke-linecap="round" />
      <path d="M126 186c-4-26 0-40 8-52l-14-62 34 38 26-70 26 70 34-38-14 62c8 12 12 26 8 52-10-26-26-38-54-38s-44 12-54 38z" fill="#75655a" /><path d="M180 40l26 70 34-38-14 62c8 12 12 26 8 52-10-26-26-38-54-38z" fill="#564840" /><path class="ln" d="M126 186c-4-26 0-40 8-52l-14-62 34 38 26-70 26 70 34-38-14 62c8 12 12 26 8 52-10-26-26-38-54-38s-44 12-54 38z" /><circle cx="180" cy="126" r="9" fill="#d94a2b" stroke="#211b16" stroke-width="5" />
      <path d="M46 372c2-44 24-76 74-82l22 40-54 52zM314 372c-2-44-24-76-74-82l-22 40 54 52z" fill="#85756a" stroke="#211b16" stroke-width="6" stroke-linejoin="round" /><path d="M64 318l-22-34 44 14zM296 318l22-34-44 14z" fill="#b3a595" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />
      <path d="M180 330l24 28-24 50-24-50z" :fill="look.trim" /><path d="M180 330l24 28-24 50z" fill="#9c6c1e" /><path class="ln" d="M180 330l24 28-24 50-24-50z" />
    </g>

    <!-- 奥伯伦：鹿角、叶面具 -->
    <g v-else-if="role === 'oberon'">
      <g fill="none" stroke="#c09a62" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path class="ln" d="M150 112c-14-20-40-24-48-58M116 86c-18 0-30-8-36-24M106 66c2-14 8-22 18-28" style="stroke-width: 20" /><path d="M150 112c-14-20-40-24-48-58M116 86c-18 0-30-8-36-24M106 66c2-14 8-22 18-28" /><path class="ln" d="M210 112c14-20 40-24 48-58M244 86c18 0 30-8 36-24M254 66c-2-14-8-22-18-28" style="stroke-width: 20" /><path d="M210 112c14-20 40-24 48-58M244 86c18 0 30-8 36-24M254 66c-2-14-8-22-18-28" stroke="#a07c48" /></g>
      <path d="M100 312c-6-120 24-196 80-214 56 18 86 94 80 214-14 6-24 4-32-6 14-62 4-116-48-136-52 20-62 74-48 136-8 10-18 12-32 6z" fill="#6f8f45" /><path d="M180 98c56 18 86 94 80 214-14 6-24 4-32-6 14-62 4-116-48-136z" fill="#526e30" /><path class="ln" d="M100 312c-6-120 24-196 80-214 56 18 86 94 80 214-14 6-24 4-32-6 14-62 4-116-48-136-52 20-62 74-48 136-8 10-18 12-32 6z" />
      <path d="M132 168c22 2 38 8 48 20 10-12 26-18 48-20 2 34-12 54-34 52-6 0-10-4-14-12-4 8-8 12-14 12-22 2-36-18-34-52z" fill="#9ab85e" stroke="#211b16" stroke-width="6" stroke-linejoin="round" /><path d="M150 190c5-7 17-7 22 0-5 5-17 5-22 0zM188 190c5-7 17-7 22 0-5 5-17 5-22 0z" fill="#fbeeb0" stroke="#211b16" stroke-width="4" /><path d="M136 172c14 6 26 8 40 18M224 172c-14 6-26 8-40 18" fill="none" stroke="#dcebb0" stroke-width="2.500" />
      <path d="M168 236c8 5 16 5 24 0" fill="none" stroke="#5f4c30" stroke-width="3.400" stroke-linecap="round" />
      <g fill="#bdd486" stroke="#211b16" stroke-width="5" stroke-linejoin="round"><path d="M120 300c26-10 46 0 60 26-28 8-50 0-60-26zM240 300c-26-10-46 0-60 26 28 8 50 0 60-26zM150 346c14-10 24-10 30 0-4 20-10 32-18 40-10-10-14-24-12-40zM210 346c-14-10-24-10-30 0 4 20 10 32 18 40 10-10 14-24 12-40z" /></g>
    </g>

    <!-- 爪牙：牛角铁盔、毛领 -->
    <g v-else>
      <path d="M146 176l28 8M214 176l-28 8" stroke="#4a3222" stroke-width="6" stroke-linecap="round" /><path d="M150 216c4 34 16 48 30 50 14-2 26-16 30-50-8 8-18 6-30 4-12 2-22 4-30-4z" fill="#7a4c2a" /><path class="ln" d="M150 216c4 34 16 48 30 50 14-2 26-16 30-50-8 8-18 6-30 4-12 2-22 4-30-4z" /><path d="M168 232c8-4 16-4 24 0" fill="none" stroke="#f3d3b6" stroke-width="3.400" stroke-linecap="round" />
      <path d="M130 124c-34 4-58-14-62-58 18 20 36 26 74 28zM230 124c34 4 58-14 62-58-18 20-36 26-74 28z" fill="#f7ecd2" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />
      <path d="M126 178c-6-54 16-88 54-88s60 34 54 88l-16-10h-76z" fill="#c2b49a" /><path d="M180 90c38 0 60 34 54 88l-16-10h-38z" fill="#9a8b74" /><path class="ln" d="M126 178c-6-54 16-88 54-88s60 34 54 88l-16-10h-76z" /><path d="M171 92h18v110l-9 8-9-8z" fill="#dccfb8" stroke="#211b16" stroke-width="5" stroke-linejoin="round" /><path d="M126 160h108v14H126z" :fill="look.trim" /><path class="ln" d="M126 160h108v14H126z" />
      <path d="M78 334c2-30 30-52 58-52l12 16 14-10 18 14 18-14 14 10 12-16c28 0 56 22 58 52l-18-8-10 18-20-14-16 18-20-14-18 16-18-16-20 14-16-18-20 14-10-18z" fill="#e0c8a0" stroke="#211b16" stroke-width="6" stroke-linejoin="round" />
    </g>
  </svg>
</template>

<style scoped>
.role-art { display: block; }
.ln { fill: none; stroke: #211b16; stroke-width: 6; stroke-linejoin: round; stroke-linecap: round; }
</style>
