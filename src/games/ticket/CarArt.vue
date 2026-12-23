<script setup lang="ts">
/** 六种车厢的矢量兜底图，400×260。放了 public/game-assets/ticket/* 就用图片，见 CarCard。 */
import { computed } from 'vue'
import { PAINT, SHADE } from './palette'

const props = defineProps<{ kind: number }>()
const SKY = ['#fbe3d2', '#d8ebfb', '#dcf1dd', '#fdf0c4', '#dfe3ea', '#e9e2fd']
const HILL = ['#eec3a8', '#a9cdea', '#abd8b1', '#f0d483', '#b9c1cd', '#c6b5f3']
const body = computed(() => PAINT[props.kind]!)
const dark = computed(() => SHADE[props.kind]!)
const RAINBOW = ['#e4483f', '#f59a23', '#f4cf3a', '#35ac64', '#2f7fe0', '#7c4ddb']
</script>

<template>
  <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" class="car-art">
    <rect width="400" height="260" :fill="SKY[kind]" />
    <circle cx="322" cy="52" r="25" fill="#fff" opacity=".75" />
    <path d="M0 150Q60 96 122 134T246 118T400 138V260H0Z" :fill="HILL[kind]" opacity=".6" />
    <path d="M0 176Q92 136 190 168T400 160V260H0Z" :fill="HILL[kind]" />
    <!-- 路基与铁轨 -->
    <path d="M0 222H400V260H0Z" fill="#6f6355" /><path d="M0 222H400V229H0Z" fill="#8b7d6b" />
    <path v-for="x in 14" :key="x" :d="`M${x * 30 - 26} 229h15l3 9h-21Z`" fill="#4c4136" />
    <path d="M0 219H400V225H0Z" fill="#d7dde4" /><path d="M0 225H400V227H0Z" fill="#7c8794" />

    <!-- 红：卧铺客车 -->
    <g v-if="kind === 0">
      <path d="M34 92Q36 74 56 74H344Q364 74 366 92Z" :fill="dark" /><rect x="28" y="90" width="344" height="100" rx="9" :fill="body" /><rect x="28" y="160" width="344" height="9" fill="#ffe3b0" /><rect x="28" y="172" width="344" height="18" rx="5" :fill="dark" />
      <g v-for="i in 5" :key="i"><rect :x="58 + (i - 1) * 49" y="104" width="37" height="42" rx="6" fill="#ffe9bd" /><path :d="`M${58 + (i - 1) * 49} 104h13q-1 26-13 32Z`" fill="#fff" /><path :d="`M${95 + (i - 1) * 49} 104h-13q1 26 13 32Z`" fill="#fff" /></g>
      <rect x="310" y="102" width="36" height="78" rx="5" :fill="dark" /><rect x="317" y="110" width="22" height="26" rx="4" fill="#ffe9bd" /><circle cx="318" cy="150" r="3" fill="#ffe3b0" />
    </g>
    <!-- 蓝：玻璃穹顶观景车 -->
    <g v-else-if="kind === 1">
      <path d="M96 100Q104 44 200 44T304 100Z" fill="#e8f7ff" /><path d="M96 100Q104 44 200 44T304 100" fill="none" :stroke="dark" stroke-width="6" /><path d="M148 55L140 100M200 44V100M252 55L260 100" :stroke="dark" stroke-width="4" /><path d="M116 88Q124 64 144 58" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" />
      <rect x="28" y="98" width="344" height="92" rx="12" :fill="body" /><path d="M28 150H372V162H28Z" fill="#fff" opacity=".88" /><rect x="28" y="172" width="344" height="18" rx="6" :fill="dark" />
      <rect v-for="i in 7" :key="i" :x="52 + (i - 1) * 43" y="112" width="31" height="28" rx="8" fill="#d9f0ff" />
    </g>
    <!-- 绿：邮政行李车 -->
    <g v-else-if="kind === 2">
      <path d="M40 82H360L372 94H28Z" :fill="dark" /><rect x="28" y="92" width="344" height="98" rx="5" :fill="body" /><path v-for="i in 11" :key="i" :d="`M${30 + i * 28} 94V188`" :stroke="dark" stroke-width="2" opacity=".45" />
      <rect x="140" y="98" width="120" height="88" rx="4" :fill="dark" /><rect x="146" y="104" width="51" height="76" rx="3" fill="#3cb36a" /><rect x="203" y="104" width="51" height="76" rx="3" fill="#3cb36a" /><rect x="190" y="136" width="4" height="16" fill="#e8f7ec" /><rect x="206" y="136" width="4" height="16" fill="#e8f7ec" />
      <g><rect x="54" y="118" width="58" height="40" rx="4" fill="#fdf8ea" /><path d="M56 121L83 142L110 121" fill="none" :stroke="dark" stroke-width="4" /></g><g><rect x="288" y="118" width="58" height="40" rx="4" fill="#fdf8ea" /><path d="M290 121L317 142L344 121" fill="none" :stroke="dark" stroke-width="4" /></g>
    </g>
    <!-- 黄：谷物漏斗车 -->
    <g v-else-if="kind === 3">
      <path d="M54 100Q92 62 130 84T206 70T276 82T346 100Z" fill="#d9912b" /><path d="M70 98Q100 74 130 90T206 78T270 88T330 98Z" fill="#f0b64a" />
      <path d="M28 96H372V146L332 190H68L28 146Z" :fill="body" /><path d="M28 96H372V108H28Z" fill="#ffe08a" /><path v-for="i in 5" :key="i" :d="`M${28 + i * 57} 108V188`" :stroke="dark" stroke-width="4" opacity=".5" />
      <path d="M176 128Q200 116 224 128M200 124V166M200 142Q186 140 182 130M200 142Q214 140 218 130M200 158Q184 156 180 146M200 158Q216 156 220 146" fill="none" :stroke="dark" stroke-width="5" stroke-linecap="round" />
    </g>
    <!-- 黑：油罐车 -->
    <g v-else-if="kind === 4">
      <rect x="28" y="176" width="344" height="14" rx="4" fill="#1d222b" /><rect x="172" y="68" width="56" height="26" rx="7" fill="#4b5363" /><rect x="164" y="64" width="72" height="9" rx="4" fill="#2a303b" />
      <rect x="36" y="88" width="328" height="90" rx="44" :fill="body" /><path d="M66 100H334Q348 104 354 118H46Q52 104 66 100Z" fill="#fff" opacity=".2" /><path d="M112 88V178M288 88V178" stroke="#15181f" stroke-width="7" />
      <circle cx="200" cy="134" r="23" fill="#f3b23c" /><path d="M200 118Q213 134 213 141A13 13 0 0 1 187 141Q187 134 200 118Z" fill="#2a303b" /><path d="M262 96V178M276 96V178M262 112H276M262 128H276M262 144H276M262 160H276" stroke="#8d97a8" stroke-width="3" />
    </g>
    <!-- 彩虹机车：流线型车头 -->
    <g v-else>
      <path d="M28 190V96Q28 84 42 84H230Q330 86 376 172Q380 190 364 190Z" fill="#fdfcff" /><path d="M28 190V178H378Q378 190 364 190Z" fill="#5b32b8" />
      <path v-for="(c, i) in RAINBOW" :key="c" :d="`M28 ${128 + i * 7.500}H${318 + i * 7}L${326 + i * 7} ${135.500 + i * 7.500}H28Z`" :fill="c" />
      <path d="M236 96Q296 102 322 124H236Z" fill="#33265e" /><path d="M246 101Q282 106 302 119H262Z" fill="#8fd3ff" opacity=".75" /><rect v-for="i in 4" :key="i" :x="50 + (i - 1) * 44" y="97" width="31" height="21" rx="7" fill="#33265e" />
      <circle cx="352" cy="166" r="9" fill="#fff3b0" /><circle cx="352" cy="166" r="9" fill="none" stroke="#e6b93c" stroke-width="3" /><path d="M365 160L400 148V188L365 174Z" fill="#fff3b0" opacity=".55" />
    </g>
    <!-- 轮子 -->
    <g v-for="x in [78, 122, 278, 322]" :key="x"><circle :cx="x" cy="202" r="18" fill="#2a2f38" /><circle :cx="x" cy="202" r="11" fill="#8f9aa8" /><circle :cx="x" cy="202" r="4" fill="#2a2f38" /></g>
    <path d="M10 184H28M372 184H390" stroke="#2a2f38" stroke-width="7" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.car-art { display: block; width: 100%; height: 100%; }
</style>
