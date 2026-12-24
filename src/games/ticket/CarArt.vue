<script setup lang="ts">
/** 六种车厢的矢量兜底图，400×260。放了 public/game-assets/ticket/* 就用图片，见 CarCard。 */
import { computed } from 'vue'
import { PAINT, SHADE } from './palette'

const props = defineProps<{ kind: number }>()
const SKY = ['#f8e3d2', '#dceaf0', '#e1eed9', '#faeec8', '#e9e2d5', '#f0e2e9']
const HILL = ['#ecc3a6', '#a9cbd9', '#b3d5ac', '#efd38a', '#c8bdac', '#d5bccb']
const body = computed(() => PAINT[props.kind]!)
const dark = computed(() => SHADE[props.kind]!)
const RAINBOW = ['#d94a2b', '#ea8a35', '#f0bf42', '#4c9d6e', '#2f6ea8', '#8a5a7c']
</script>

<template>
  <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" class="car-art">
    <rect width="400" height="260" :fill="SKY[kind]" />
    <circle cx="322" cy="50" r="25" fill="#fffdf7" opacity=".85" />
    <path d="M0 150Q60 96 122 134T246 118T400 138V260H0Z" :fill="HILL[kind]" opacity=".55" />
    <path d="M0 176Q92 136 190 168T400 160V260H0Z" :fill="HILL[kind]" />
    <!-- 路基与铁轨 -->
    <path d="M0 226H400V260H0Z" fill="#cdb48b" />
    <path v-for="x in 14" :key="x" :d="`M${x * 30 - 26} 229h15l3 11h-21Z`" fill="#8c6239" stroke="#211b16" stroke-width="2.500" />
    <path d="M0 224H400" stroke="#211b16" stroke-width="7" />

    <!-- 整节车厢共用一套墨线，细节再单独收细 -->
    <g stroke="#211b16" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <!-- 红：卧铺客车 -->
      <g v-if="kind === 0">
        <path d="M34 92Q36 72 56 72H344Q364 72 366 92Z" :fill="dark" /><rect x="28" y="90" width="344" height="100" rx="9" :fill="body" /><path d="M31 172H369V186H31Z" :fill="dark" stroke="none" /><path d="M30 166H370" stroke="#f6e3b4" stroke-width="6" stroke-linecap="butt" />
        <g v-for="i in 5" :key="i" stroke-width="3.500"><rect :x="54 + (i - 1) * 50" y="104" width="38" height="44" rx="6" fill="#fdeeb4" /><path :d="`M${54 + (i - 1) * 50} 106h13q-1 24-13 30ZM${92 + (i - 1) * 50} 106h-13q1 24 13 30Z`" fill="#fffdf7" stroke-width="2.500" /></g>
        <rect x="312" y="102" width="38" height="82" rx="5" :fill="dark" stroke-width="3.500" /><rect x="319" y="110" width="24" height="28" rx="4" fill="#fdeeb4" stroke-width="3" />
      </g>
      <!-- 蓝：玻璃穹顶观景车 -->
      <g v-else-if="kind === 1">
        <path d="M96 100Q104 42 200 42T304 100Z" fill="#eaf4f3" /><path d="M148 53L140 98M200 44V98M252 53L260 98" stroke-width="3.500" /><path d="M116 84Q124 64 142 58" fill="none" stroke="#fffdf7" stroke-width="7" />
        <rect x="28" y="98" width="344" height="92" rx="12" :fill="body" /><path d="M31 172H369V186H31Z" :fill="dark" stroke="none" /><path d="M31 157H369" stroke="#fffdf7" stroke-width="9" stroke-linecap="butt" />
        <rect v-for="i in 7" :key="i" :x="50 + (i - 1) * 44" y="110" width="33" height="32" rx="8" fill="#e3f0ee" stroke-width="3.500" />
      </g>
      <!-- 绿：邮政行李车 -->
      <g v-else-if="kind === 2">
        <path d="M40 78H360L372 94H28Z" :fill="dark" /><rect x="28" y="92" width="344" height="98" rx="5" :fill="body" /><path v-for="i in [1, 2, 3, 9, 10, 11]" :key="i" :d="`M${30 + i * 28} 96V186`" :stroke="dark" stroke-width="3" />
        <rect x="140" y="98" width="120" height="88" rx="4" :fill="dark" stroke-width="4" /><rect x="147" y="105" width="49" height="76" rx="3" fill="#8cc79d" stroke-width="3" /><rect x="204" y="105" width="49" height="76" rx="3" fill="#8cc79d" stroke-width="3" /><path d="M188 138V152M212 138V152" stroke-width="4" />
        <g stroke-width="4" fill="#fffdf7"><path d="M52 116H114V160H52ZM286 116H348V160H286Z" /><path d="M54 119L83 142L112 119M288 119L317 142L346 119" fill="none" /></g>
      </g>
      <!-- 黄：谷物漏斗车 -->
      <g v-else-if="kind === 3">
        <path d="M54 100Q92 60 130 82T206 68T276 80T346 100Z" fill="#dc9a3a" /><path d="M88 88l6-5M150 84l6-5M214 76l6-5M282 86l6-5" stroke-width="3" />
        <path d="M28 96H372V146L332 190H68L28 146Z" :fill="body" /><path d="M31 104H369" stroke="#fdeeb4" stroke-width="7" stroke-linecap="butt" /><path d="M85 112V188M315 112V188M142 112V188M258 112V188" :stroke="dark" stroke-width="4.500" />
        <path d="M200 122V170M200 144Q184 142 180 130M200 144Q216 142 220 130M200 160Q182 158 178 146M200 160Q218 158 222 146" fill="none" stroke-width="6" />
      </g>
      <!-- 黑：油罐车 -->
      <g v-else-if="kind === 4">
        <rect x="28" y="174" width="344" height="16" rx="4" fill="#6b4e38" /><rect x="172" y="66" width="56" height="28" rx="7" fill="#7d7063" /><rect x="162" y="62" width="76" height="11" rx="5" fill="#5a4e44" />
        <rect x="36" y="88" width="328" height="90" rx="44" :fill="body" /><path d="M70 103H330" stroke="#fffdf7" stroke-opacity=".38" stroke-width="8" /><path d="M112 90V176M288 90V176" stroke="#8d7f70" stroke-width="7" />
        <circle cx="200" cy="134" r="25" fill="#f0bf42" stroke-width="4" /><path d="M200 116Q213 134 213 141A13 13 0 0 1 187 141Q187 134 200 116Z" fill="#3f362e" stroke="none" />
      </g>
      <!-- 彩虹机车：流线型车头 -->
      <g v-else>
        <path d="M28 190V96Q28 84 42 84H230Q330 86 376 172Q380 190 364 190Z" fill="#fffdf7" />
        <path v-for="(c, i) in RAINBOW" :key="c" :d="`M31 ${126 + i * 8.500}H${316 + i * 8}L${325 + i * 8} ${134.500 + i * 8.500}H31Z`" :fill="c" stroke="none" />
        <path d="M28 190V96Q28 84 42 84H230Q330 86 376 172Q380 190 364 190Z" fill="none" /><path d="M31 178H376" stroke-width="3.500" />
        <path d="M236 96Q296 102 320 122H236Z" fill="#bfe0e2" stroke-width="4" /><rect v-for="i in 4" :key="i" :x="48 + (i - 1) * 45" y="97" width="32" height="22" rx="7" fill="#bfe0e2" stroke-width="3.500" />
        <circle cx="353" cy="164" r="10" fill="#f6d365" stroke-width="4" />
      </g>
      <!-- 轮子 -->
      <g v-for="x in [78, 122, 278, 322]" :key="x"><circle :cx="x" cy="203" r="17" fill="#e2b574" /><circle :cx="x" cy="203" r="4" fill="#211b16" stroke="none" /></g>
      <path d="M10 184H26M374 184H390" stroke-width="8" />
    </g>
  </svg>
</template>

<style scoped>
.car-art { display: block; width: 100%; height: 100%; }
</style>
