<script setup lang="ts">
/**
 * 桌灵「方糖」：全站唯一的看板角色，原创矢量。平时自己眨眼、呼吸、抖耳朵。
 *
 * 换装由四季、节日、深夜自动决定（plain 关掉）；wear 是在某款游戏里客串时的配件，level 决定解锁了哪些小配饰。
 * crumb 是嘴角沾着的碎屑颜色，见 crumb.ts。look 是眼睛看哪儿：'pointer' 跟着光标，或者直接给一个元素；不传就和从前一样平视。
 */
import { computed, ref } from 'vue'
import { feast, festival, night, season } from '../../design-system/season'
import { useGaze, type Look } from './gaze'
import type { Mood, Wear } from './wear'

const props = withDefaults(defineProps<{ size?: number; mood?: Mood; wear?: Wear; plain?: boolean; level?: number; crumb?: string; still?: boolean; look?: Look }>(), { size: 46, mood: 'calm', level: 0 })
const INK = '#211b16'
/** 戴着游戏配件时不再叠季节的帽子；深夜的睡帽优先于季节 */
const cap = computed(() => (props.plain ? null : props.wear && ['straw', 'crown', 'chef', 'feather', 'headset', 'train'].includes(props.wear) ? null : night.value ? 'night' : season.value))
const scarf = computed(() => !props.plain && season.value === 'winter')
const treat = computed(() => (props.plain || props.wear || props.mood !== 'calm' && props.mood !== 'happy' ? null : festival.value ?? (night.value ? 'milk' : null)))
const shut = computed(() => props.mood === 'sleepy')
const smile = computed(() => props.mood === 'happy' || props.mood === 'cheer')
const svg = ref<SVGSVGElement | null>(null)
const gaze = useGaze(() => props.look, svg)
/** 没有朝向时是 undefined，标签上不多一个字 */
const eyes = computed(() => (gaze.value ? { class: 'look', style: { transform: `translate(${gaze.value.x}px, ${gaze.value.y}px)` } } : undefined))
</script>

<template>
  <svg ref="svg" class="mascot" :class="{ still }" viewBox="0 0 64 68" :width="size" :height="size * 68 / 64" aria-hidden="true">
    <g class="ear"><path d="M14 26 12 9l14 8Z" fill="#f7d7b5" :stroke="INK" stroke-width="2.4" stroke-linejoin="round" /><path d="M15.500 22 15 13l8 5Z" fill="#f497b0" /></g>
    <path d="M50 26 52 9 38 17Z" fill="#f7d7b5" :stroke="INK" stroke-width="2.4" stroke-linejoin="round" /><path d="M48.500 22 49 13l-8 5Z" fill="#f497b0" />
    <circle cx="32" cy="36" r="21" fill="#fff3e0" :stroke="INK" stroke-width="2.4" />
    <rect x="29" y="21" width="6" height="6" rx="1.500" fill="#d94a2b" transform="rotate(-6 32 24)" />
    <g fill="#f497b0" opacity=".65"><ellipse cx="20" cy="40" rx="4" ry="2.300" /><ellipse cx="44" cy="40" rx="4" ry="2.300" /></g>

    <g v-if="shut" class="eyes-shut" :stroke="INK" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M20.500 34q3.500 3.500 7 0M36.500 34q3.500 3.500 7 0" /></g>
    <template v-else>
      <g class="eyes" :class="{ gone: smile }"><g :fill="INK" v-bind="eyes"><circle cx="24" cy="35" r="3" /><circle cx="40" cy="35" :r="mood === 'puzzled' ? 2.2 : 3" /></g><g fill="#fff" v-bind="eyes"><circle cx="25" cy="34" r="1" /><circle cx="41" cy="34" r="1" /></g></g>
      <g class="joy" :class="{ shown: smile }" :stroke="INK" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M20 35q4-4 8 0M36 35q4-4 8 0" /></g>
    </template>
    <path v-if="mood === 'sleepy'" d="M30 43q2 2.500 4 0" :stroke="INK" stroke-width="2" fill="none" stroke-linecap="round" />
    <path v-else-if="mood === 'puzzled'" d="M29 43.500q3-2 6 .5" :stroke="INK" stroke-width="2" fill="none" stroke-linecap="round" />
    <path v-else d="M28 42q2 3 4 0 2 3 4 0" :stroke="INK" stroke-width="2" fill="none" stroke-linecap="round" />

    <!-- 刚偷吃完，嘴角没擦干净 -->
    <g v-if="crumb" class="crumb" :style="{ fill: crumb }" :stroke="INK" stroke-width=".8"><circle cx="39" cy="44.500" r="1.700" /><circle cx="41.800" cy="41.800" r="1.100" /><circle cx="37.400" cy="47.300" r="1.200" /></g>

    <!-- 季节换装 -->
    <g v-if="scarf"><path d="M16 50q16 8 32 0l-2 7q-14 6-28 0Z" fill="#d94a2b" :stroke="INK" stroke-width="1.8" /><path d="m38 54 6 8-7 1-4-7Z" fill="#ef6a46" :stroke="INK" stroke-width="1.6" /><path d="M22 53v5M30 55v5" stroke="#ffe484" stroke-width="1.6" /></g>
    <g v-if="cap === 'spring'" transform="translate(42 15)" :stroke="INK" stroke-width="1.2" fill="#ffb8ce"><circle cy="-4" r="3.500" /><circle cx="4" r="3.500" /><circle cy="4" r="3.500" /><circle cx="-4" r="3.500" /><circle r="2.200" fill="#ffe484" stroke="none" /></g>
    <g v-else-if="cap === 'summer'" :stroke="INK" stroke-width="1.8"><ellipse cx="32" cy="17" rx="19" ry="4.500" fill="#f3d285" /><path d="M21 16q11-10 22 0Z" fill="#f3d285" /><path d="M22 15q10-2 20 0" stroke="#2d82b9" stroke-width="2.5" fill="none" /></g>
    <g v-else-if="cap === 'autumn'" :stroke="INK"><path d="M16 19q16-12 31-1-15 3-31 1Z" fill="#b85a26" stroke-width="1.8" /><path d="m32 11 2-4" stroke-width="2" stroke-linecap="round" /></g>
    <!-- 过年：红绸带扎着一对羊角。2027 是羊年，下一年换档期时换成那一年的生肖 -->
    <g v-else-if="feast && cap === 'winter'" :stroke="INK" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
      <g v-for="side in [1, -1]" :key="side" :transform="side < 0 ? 'matrix(-1 0 0 1 64 0)' : undefined"><path d="M19 17Q14 5 5 8-3 12 1 21 5 28 11 24 14 20 10 17 7 16 7 19" fill="none" stroke-width="7.400" /><path d="M19 17Q14 5 5 8-3 12 1 21 5 28 11 24 14 20 10 17 7 16 7 19" fill="none" stroke="#f3d9ae" stroke-width="4.200" /><path d="M13.500 8.500l-1.800 3M6.500 6.500l.300 3.600M.500 12l3.300 1.300M1 19.500l3.300-1.400" fill="none" stroke="#b98a5a" stroke-width="1.300" /></g>
      <path d="M16 19q16-9 32 0l-1 4q-15-8-30 0Z" fill="#d43c22" /><path d="M19 19.200q13-6 26 0" fill="none" stroke="#f6d365" stroke-width="1.200" />
    </g>
    <!-- 深夜：蓝白条纹小睡帽 -->
    <g v-else-if="cap === 'night'" :stroke="INK" stroke-width="1.8" stroke-linejoin="round"><path d="M17 21Q26 3 50 8q-5 2-4 11-14-5-29 2Z" fill="#6ea5d8" /><path d="M24 15q10-4 22-2M20 19q12-5 26-3" stroke="#fffdf7" stroke-width="2.2" fill="none" /><circle cx="51" cy="9" r="3.400" fill="#fffdf7" /></g>

    <!-- 全站一起投喂解锁的小配饰 -->
    <g v-if="level >= 3 && !scarf && wear !== 'bowtie'" :stroke="INK" stroke-width="1.5"><path d="M20 53q12 6 24 0" fill="none" stroke="#d94a2b" stroke-width="3" /><circle cx="32" cy="58" r="3.400" fill="#f6d365" /><path d="M32 58v2" /></g>
    <g v-if="level >= 5 && !wear" :stroke="INK" stroke-width="1.4">
      <path v-if="season === 'winter'" d="M12 9 8 2M12 9 5 7M52 9l4-7M52 9l7-2" stroke="#8c6239" stroke-width="2.4" stroke-linecap="round" fill="none" />
      <g v-else-if="season === 'summer'"><rect x="17" y="31" width="13" height="8" rx="3" :fill="INK" /><rect x="34" y="31" width="13" height="8" rx="3" :fill="INK" /><path d="M30 33h4" /></g>
      <path v-else-if="season === 'spring'" d="M15 22q17-9 34 0" stroke="#52b386" stroke-width="2.600" fill="none" stroke-dasharray="4 3" />
      <g v-else-if="season === 'autumn'" transform="translate(47 52)"><ellipse rx="3.500" ry="4.500" fill="#c4821a" /><path d="M-4-2q4-5 8 0Z" fill="#6b4e38" /></g>
    </g>

    <!-- 游戏里客串的配件 -->
    <g v-if="wear === 'bowtie'" :stroke="INK" stroke-width="1.700" stroke-linejoin="round"><path d="m32 56-9-5v10Zm0 0 9-5v10Z" fill="#d94a2b" /><circle cx="32" cy="56" r="2.600" fill="#f6d365" /></g>
    <g v-else-if="wear === 'straw'" :stroke="INK" stroke-width="1.8"><ellipse cx="32" cy="17" rx="19" ry="4.500" fill="#f3d285" /><path d="M21 16q11-10 22 0Z" fill="#f3d285" /><path d="M22 15q10-2 20 0" stroke="#2d7353" stroke-width="2.5" fill="none" /></g>
    <g v-else-if="wear === 'sword'" :stroke="INK" stroke-width="1.700" stroke-linejoin="round" transform="rotate(24 54 46)"><path d="M52 28h4l0 20h-4Z" fill="#e2c08c" /><path d="M48 48h12v3.500H48Z" fill="#c4821a" /><path d="M52.500 51.500h3v7h-3Z" fill="#6b4e38" /></g>
    <path v-else-if="wear === 'crown'" d="M21 17 19 6l7 5 6-8 6 8 7-5-2 11Z" fill="#f6d365" :stroke="INK" stroke-width="1.8" stroke-linejoin="round" />
    <g v-else-if="wear === 'feather'" :stroke="INK" stroke-width="1.6"><path d="M16 19q16-11 32 0-16 3-32 0Z" fill="#2d7353" /><path d="M42 15q1-12 11-13-1 11-11 13Z" fill="#ef7e46" /></g>
    <g v-else-if="wear === 'pad'" :stroke="INK" stroke-width="1.6"><rect x="17" y="53" width="30" height="13" rx="4" fill="#fffdf7" /><path d="M22 59.500h6M25 56.500v6" stroke-width="2.200" /><circle cx="37" cy="59.500" r="2" fill="#d94a2b" /><circle cx="42.500" cy="59.500" r="2" fill="#d94a2b" /></g>
    <g v-else-if="wear === 'chef'" :stroke="INK" stroke-width="1.8" stroke-linejoin="round"><path d="M21 18V11a6 6 0 0 1 5-8 7 7 0 0 1 12 0 6 6 0 0 1 5 8v7Z" fill="#fffdf7" /><path d="M21 14.500h22" /></g>
    <g v-else-if="wear === 'glasses'" :stroke="INK" stroke-width="1.8" fill="#bfe6f755"><circle cx="24" cy="35" r="6.200" /><circle cx="40" cy="35" r="6.200" /><path d="M30.200 35h3.600" /></g>
    <path v-else-if="wear === 'bolt'" d="m47 8 9-6-3 8h6L48 24l3-9h-6Z" fill="#f6d365" :stroke="INK" stroke-width="1.6" stroke-linejoin="round" />
    <g v-else-if="wear === 'headset'" :stroke="INK" stroke-width="1.8" fill="none"><path d="M12 36a20 22 0 0 1 40 0" stroke="#2d6699" stroke-width="3.400" /><rect x="8" y="33" width="7" height="12" rx="3" fill="#6ea5d8" /><rect x="49" y="33" width="7" height="12" rx="3" fill="#6ea5d8" /></g>
    <g v-else-if="wear === 'brush'" :stroke="INK" stroke-width="1.6" transform="rotate(28 54 50)"><rect x="52" y="36" width="4" height="17" rx="1.500" fill="#e2c08c" /><path d="M51 53h6l-1 8q-2 3-4 0Z" fill="#d94a2b" /></g>
    <g v-else-if="wear === 'train'" :stroke="INK" stroke-width="1.8" stroke-linejoin="round"><path d="M20 17q0-9 12-9t12 9Z" fill="#2d6699" /><path d="M18 17q14 5 28 0" fill="#1f486e" /><circle cx="32" cy="12.500" r="2" fill="#f6d365" /></g>

    <!-- 节日与深夜手里捧着的东西 -->
    <g v-if="treat === 'midautumn'" :stroke="INK" stroke-width="1.6"><circle cx="32" cy="59" r="6.500" fill="#e0a04a" /><circle cx="32" cy="59" r="4" fill="none" stroke="#a5661e" stroke-dasharray="2 1.500" /></g>
    <g v-else-if="treat === 'solstice'" :stroke="INK" stroke-width="1.6"><path d="M20 57h24q-1 9-12 9t-12-9Z" fill="#fffdf7" /><path d="M20 57h24" /><g fill="#fff"><circle cx="27" cy="56" r="3" /><circle cx="33" cy="55.500" r="3" /><circle cx="38.500" cy="56" r="2.800" /></g><path class="steam" d="M27 49q-2-3 0-5M36 49q2-3 0-5" stroke="#988c7d" fill="none" stroke-linecap="round" /></g>
    <g v-else-if="treat === 'eve' || treat === 'newyear'" :stroke="INK" stroke-width="1.6"><rect x="24" y="53" width="16" height="13" rx="2" fill="#d94a2b" /><path d="M24 58q8 5 16 0" stroke="#f6d365" fill="none" /><circle cx="32" cy="60" r="2.200" fill="#f6d365" stroke="none" /></g>
    <g v-else-if="treat === 'milk'" :stroke="INK" stroke-width="1.6"><rect x="25" y="54" width="13" height="12" rx="3" fill="#fffdf7" /><path d="M38 57h2.500a3 3 0 0 1 0 6H38" fill="none" /><path class="steam" d="M29 51q-2-3 0-5M34 51q-2-3 0-5" stroke="#988c7d" fill="none" stroke-linecap="round" /></g>

    <!-- 表情道具 -->
    <text v-if="mood === 'puzzled'" class="float" x="51" y="17" font-size="16" font-weight="900" fill="#d94a2b" stroke="#fffdf7" stroke-width="3" paint-order="stroke">?</text>
    <text v-else-if="mood === 'sleepy'" class="float" x="48" y="16" font-size="12" font-weight="900" fill="#2d6699" stroke="#fffdf7" stroke-width="3" paint-order="stroke">zZ</text>
    <g v-else-if="mood === 'cheer'" class="wave" :stroke="INK" stroke-width="1.6" stroke-linejoin="round"><path d="M55 60 53 38" stroke="#8c6239" stroke-width="2.200" stroke-linecap="round" /><path d="m53 38-13 3 5 4-3 5 12-2Z" fill="#d94a2b" transform="matrix(-1 0 0 1 106 -2)" /></g>
    <g v-else-if="mood === 'search'" class="wave" :stroke="INK" stroke-width="2"><circle cx="48" cy="45" r="8" fill="#bfe6f788" /><path d="m54 51 6 8" stroke="#8c6239" stroke-width="3.600" stroke-linecap="round" /></g>
    <g v-else-if="mood === 'mend'" stroke="#d94a2b" stroke-width="2.400" fill="none" stroke-linecap="round"><path class="yarn" d="M4 58q9-7 16 0 5 5 9 0" /><path class="yarn b" d="M60 58q-9-7-16 0-5 5-9 0" /></g>
    <g v-else-if="mood === 'write'"><path d="M10 62h34" stroke="#988c7d" stroke-width="1.600" stroke-dasharray="7 3" stroke-linecap="round" /><g class="pencil" :stroke="INK" stroke-width="1.500" stroke-linejoin="round"><path d="m44 61 2-6 9-12 4 3-9 12Z" fill="#f6d365" /><path d="m44 61 2-6 4 3Z" fill="#fffdf7" /></g></g>
  </svg>
</template>

<style scoped>
.mascot { overflow: visible; animation: breathe-float 3.2s ease-in-out infinite; }
.eyes { transform-origin: 32px 35px; animation: auto-blink 4.2s infinite; transition: opacity .15s; } .eyes.gone { opacity: 0; }
.look { transition: transform .16s ease-out; }
.joy { opacity: 0; transition: opacity .15s; } .joy.shown { opacity: 1; }
.ear { transform-origin: 20px 22px; animation: ear-twitch 5.8s infinite; }
.float { animation: float-up 2.4s ease-in-out infinite; } .wave { transform-origin: 54px 60px; animation: wave 1.1s ease-in-out infinite; }
.steam { animation: steam 2.2s ease-in-out infinite; } .yarn { stroke-dasharray: 34; animation: yarn 2.4s ease-in-out infinite; } .yarn.b { animation-delay: -.3s; }
/* 两帧手绘感：铅笔在纸上来回划 */
.pencil { animation: scribble .5s steps(2) infinite; }
.still, .still * { animation: none; }
@keyframes breathe-float { 50% { transform: translateY(-2.5px); } }
@keyframes auto-blink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
@keyframes ear-twitch { 0%, 88%, 100% { transform: rotate(0); } 92% { transform: rotate(-10deg); } 96% { transform: rotate(4deg); } }
@keyframes float-up { 50% { transform: translateY(-3px); opacity: .6; } }
@keyframes wave { 50% { transform: rotate(9deg); } }
@keyframes steam { 0%, 100% { opacity: .35; transform: translateY(1px); } 50% { opacity: .9; transform: translateY(-3px); } }
@keyframes yarn { 0% { stroke-dashoffset: 34; } 60%, 100% { stroke-dashoffset: 0; } }
@keyframes scribble { 50% { transform: translate(-9px, 1px); } }
</style>
