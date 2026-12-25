<script setup lang="ts">
/**
 * 输入框顶边的四季小景：雪地温泉与雪人、樱花枝与春笋、沙滩太阳伞与风铃、刺猬与南瓜小屋；过年那几天是饺子和舞狮。点一点都有回应，聚焦输入时积雪会抖落。
 * 用法：包住输入框，<SeasonInputCap><form class="season-paper">…</form></SeasonInputCap>。季节关闭时只剩输入框本身。
 */
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { burstSparks, echoAt } from '../../design-system/comicPop'
import { useRest } from '../../design-system/rest'
import { feast, season } from '../../design-system/season'
import { drawLand } from '../../design-system/seasonTexture'
import { play, type SoundName } from '../../design-system/sound'

const land = ref<HTMLCanvasElement | null>(null)
const root = ref<HTMLElement | null>(null)
useRest(root)
const paint = () => { if (land.value && season.value) drawLand(land.value, season.value) }
let observer: ResizeObserver | null = null
onMounted(() => { paint(); if ('ResizeObserver' in window) { observer = new ResizeObserver(paint); observer.observe(root.value!) } })
watch(season, () => void nextTick(paint))
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(calming) })

/** 一年只用几天，不跟着首页一起下载 */
const SpringScene = defineAsyncComponent(() => import('./SpringScene.vue'))

/** 樱花枝上的几朵：横、纵、大小、转角 */
const BLOOMS = [[17, 26, 0.92, 8], [32, 22, 0.62, 40], [83, 19, 1, -12], [96, 17, 0.66, 30]] as const

const nudged = ref('')
function tap(e: Event, id: string, sound: SoundName, text: string, color: string, spark: string) {
  play(sound)
  echoAt(e, text, color, spark)
  trackAct('season')
  void nudge(id)
}
/** 让一件小景动一下。连点时先摘掉类名、让浏览器看见它变过，动画才会从头再放；放完摘掉，风铃接着轻轻摇 */
let calming: ReturnType<typeof setTimeout> | undefined
async function nudge(id: string) {
  clearTimeout(calming)
  nudged.value = ''
  await nextTick()
  void root.value?.offsetWidth
  nudged.value = id
  calming = setTimeout(() => { nudged.value = '' }, 1600)
}
function shake() {
  if (season.value !== 'winter' || !root.value) return
  void nudge('cap')
  const r = root.value.getBoundingClientRect()
  burstSparks({ x: r.left + r.width * 0.35, y: r.top }, '#dceeff')
}
</script>

<template>
  <div ref="root" class="cap-wrap" :class="{ dressed: season }" @focusin="($event.target as HTMLElement).matches('input, textarea') && shake()">
    <template v-if="season">
      <canvas ref="land" class="land" aria-hidden="true" />
      <div class="scene" :class="{ shaking: nudged === 'cap' }">
        <SpringScene
          v-if="feast" :nudged="nudged" @dumpling="tap($event, 'dumplings', 'pop', '🥟 烫烫烫~', '#c4821a', '#ffe0a3')" @lion="tap($event, 'lion', 'blast', '咚锵咚锵🧧', '#d94a2b', '#f6d365')"
        />
        <template v-else-if="season === 'winter'">
          <button type="button" class="prop spa" :class="{ dip: nudged === 'spa' }" data-silent aria-label="戳戳泡温泉的水豚" title="雪地温泉，水豚正泡着" @click="tap($event, 'spa', 'pop', '♨️ 咕噜噜~', '#2f7f93', '#bfe6f7')"><svg viewBox="0 0 84 36">
            <path d="M7 34q-3-9 7-10h54q11 1 8 10Z" fill="#8fd0d8" stroke="#211b16" stroke-width="1.5" stroke-linejoin="round" />
            <g class="capy" stroke="#211b16" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M23 32q-3-17 11-17h13q10 0 10 8 0 6-8 6l1 3Z" fill="#b98a5a" /><path d="M29 16q-1-4 3-4 3 0 3 3" fill="#a07445" /><path d="M40 20.500q2 1.700 4 0M55 20.500v2M50 26q3 0 5-1.500" fill="none" stroke-width="1.300" /><ellipse cx="44" cy="25" rx="2.400" ry="1.300" fill="#e66487" stroke="none" opacity=".55" /><circle cx="42" cy="10.500" r="4.300" fill="#ffd166" stroke-width="1.300" /><path d="M42 6.500q3-3 5-1-2 2-5 1Z" fill="#52b386" stroke-width="1" /></g>
            <path d="M12 33q-1-4 5-4 6 2 12 1t12 1 12-1 12-1q7 0 6 4Z" fill="#a9dfe5" /><path d="M20 31.500q4-1.500 8 0M50 31.500q4-1.500 8 0" stroke="#fffdf7" stroke-width="1.300" fill="none" stroke-linecap="round" />
            <g stroke="#211b16" stroke-width="1.400" stroke-linejoin="round"><path d="M1 35q-1-10 8-10 8 1 7 10Z" fill="#a89e90" /><path d="M67 35q0-11 8-11t8 11Z" fill="#988c7d" /></g><path d="M2 29q2-6 8-5 5 1 6 5-4-2-6 0-4-2-8 0ZM68 28q2-6 7-6t7 6q-4-2-7 0-3-2-7 0Z" fill="#fffdf7" stroke="#8fb4d4" stroke-width=".9" />
            <path class="steam" d="M21 19q-3-4 0-8M64 17q-3-5 1-10" stroke="#8fb4d4" stroke-width="1.700" fill="none" stroke-linecap="round" /></svg></button>
          <button type="button" class="prop snowman" :class="{ wiggle: nudged === 'snowman' }" data-silent aria-label="点点小雪人" title="点点小雪人！" @click="tap($event, 'snowman', 'meow', '❄️ 抖抖雪~', '#4a88c7', '#d8ecff')"><svg viewBox="0 0 48 44">
            <path d="m13 27-8-6M7 22.500 3 23M7 22.500 6 18M31 27l9-7" stroke="#6b4e38" stroke-width="1.800" fill="none" stroke-linecap="round" />
            <g fill="#fffdf7" stroke="#5b7a99" stroke-width="1.600"><path d="M10 43q-3-19 12-19t12 19Z" /><circle cx="22" cy="17.500" r="8.500" /></g><path d="M13 41q-1-6 1-10M15.500 21q-1-3 .500-6" stroke="#cfe2f3" stroke-width="2" fill="none" stroke-linecap="round" />
            <path d="M14 23q8 5 16 0l.500 4q-8.500 5-17 0Z" fill="#d94a2b" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" /><path d="m16 27 1 8 5-1-1-6" fill="#ef6a46" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" />
            <g stroke="#211b16" stroke-width="1.300" stroke-linejoin="round"><path d="m15 10 1.500-8h11L29 10Z" fill="#2d7353" /><path d="M12 10.500h20" stroke-width="2.400" stroke-linecap="round" /></g><path d="M16 7.500h12.200" stroke="#f6d365" stroke-width="1.800" />
            <circle cx="19" cy="16" r="1.300" fill="#211b16" /><circle cx="26" cy="16" r="1.300" fill="#211b16" /><path d="m22 17.500 7 1.800-7 1.400Z" fill="#f58a2c" stroke="#211b16" stroke-width=".8" stroke-linejoin="round" /><circle cx="26" cy="33" r="1.100" fill="#211b16" /><circle cx="26" cy="38" r="1.100" fill="#211b16" />
            <path d="M40 20v3" stroke="#211b16" stroke-width="1.200" /><circle class="glow" cx="40" cy="28.500" r="8.500" fill="#ffd166" opacity=".3" /><rect x="35.500" y="23.500" width="9" height="10" rx="3.600" fill="#d94a2b" stroke="#211b16" stroke-width="1.300" /><path d="M38 28.500h4" stroke="#ffe484" stroke-width="3" stroke-linecap="round" /><path d="M40 33.500V37" stroke="#f6d365" stroke-width="1.600" /></svg></button>
        </template>
        <template v-else-if="season === 'spring'">
          <button type="button" class="prop branch" :class="{ hop: nudged === 'branch' }" data-silent aria-label="逗逗樱花枝上的绣眼鸟" title="绣眼鸟来啄樱花了" @click="tap($event, 'branch', 'pop', '🌸 啾啾~', '#e66487', '#ffb8ce')"><svg viewBox="0 0 104 36">
            <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M2 33Q22 22 46 24t54-7M30 25q6-8 13-10M72 22q8 3 13 9" stroke="#211b16" stroke-width="4.600" /><path d="M2 33Q22 22 46 24t54-7M30 25q6-8 13-10M72 22q8 3 13 9" stroke="#8c6239" stroke-width="2.200" /></g>
            <g class="bird" stroke="#211b16" stroke-width="1.400" stroke-linejoin="round" stroke-linecap="round"><path d="M52 18 43 23l2-6Z" fill="#7d9a3a" /><path d="M48 16Q49 5 60 5q9 0 9 8 0 10-11 10-9 0-10-7Z" fill="#a9c34f" /><path d="M56 22.500q-2-6 3-8 6-2 9.500 1-1 7-9.500 7.500Z" fill="#fffdf7" stroke="none" /><path d="M50 14q6-2 7 5-6 2-7-5Z" fill="#7d9a3a" stroke-width="1.100" /><path d="m69 10.500 5 1.500-5 1.500" fill="#6b4e38" stroke-width="1.100" /><circle cx="64" cy="10.500" r="2.900" fill="#fffdf7" stroke="none" /><circle cx="64.300" cy="10.500" r="1.500" fill="#211b16" stroke="none" /><path d="M57 23v2.500M61 22.500V25" stroke-width="1.200" /></g>
            <g v-for="([x, y, k, a], i) in BLOOMS" :key="i" :transform="`translate(${x} ${y}) rotate(${a}) scale(${k})`"><path v-for="n in 5" :key="n" d="M0-1C-4.500-3-4-8.500-1.300-9.200L0-7.600l1.300-1.600C4-8.500 4.500-3 0-1Z" :fill="n % 2 ? '#ffb8ce' : '#ffd1e0'" stroke="#b9415f" stroke-width=".9" stroke-linejoin="round" :transform="`rotate(${n * 72})`" /><circle r="2.100" fill="#ffe484" stroke="#c4821a" stroke-width=".7" /></g>
            <g fill="#ff9dbb" stroke="#b9415f" stroke-width=".9"><ellipse cx="44" cy="14" rx="2.400" ry="3" transform="rotate(50 44 14)" /><ellipse cx="86" cy="32" rx="2.300" ry="2.900" transform="rotate(-30 86 32)" /></g></svg></button>
          <button type="button" class="prop shoots" :class="{ grow: nudged === 'shoots' }" data-silent aria-label="春笋冒尖了" title="雨后春笋，点一下长一截" @click="tap($event, 'shoots', 'wood', '噗！长高啦', '#2d7353', '#a8e0b8')"><svg viewBox="0 0 50 38">
            <g stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round"><g class="sprout small"><path d="M31 36q0-12 6-17 7 5 7 17Z" fill="#d9ae6a" /><path d="M31.500 31q6-1 7-8M44 32q-4-1-6-5" fill="none" stroke-width="1.100" /><path d="M35 21q0-3 2-5 3 2 3 5-2 1-5 0Z" fill="#7ec99b" stroke-width="1.200" /></g>
            <g class="sprout"><path d="M7 36Q6 17 17 7q12 10 12 29Z" fill="#e2b574" /><path d="M7.500 28q9 0 11-12M29 30q-7-1-10-8" fill="none" stroke="#8c6239" stroke-width="1.200" /><path d="M12.500 12Q13 6 17 2q5 4 5 10-5 2.500-9.500 0Z" fill="#7ec99b" /><path d="M13 28.500v1.500M22 28.500v1.500" stroke-width="2.200" /><path d="M16 31.500q1.500 1.500 3 0" fill="none" stroke-width="1.200" /></g></g><g fill="#e66487" opacity=".6"><ellipse cx="11" cy="32" rx="1.700" ry="1" /><ellipse cx="24.500" cy="32" rx="1.700" ry="1" /></g>
            <path d="M2 37q1-5 4-7 0 4 2 7M27 37q1-4 3-5 0 3 1 5M43 37q1-5 4-6-1 4 0 6" fill="#52b386" stroke="#2d7353" stroke-width="1" stroke-linejoin="round" /></svg></button>
        </template>
        <template v-else-if="season === 'summer'">
          <button type="button" class="prop beach" :class="{ peek: nudged === 'beach' }" data-silent aria-label="沙滩太阳伞" title="沙滩太阳伞，底下好像藏着谁" @click="tap($event, 'beach', 'pop', '🦀 路过一下~', '#2d82b9', '#7ec8f2')"><svg viewBox="0 0 96 42">
            <path d="M30 40q0-9 8-11 5-1 8 1.500 4-4 9-3 4 1 6 3.500 4-3 9-2 4 1 6 3 5-2 9 0 6 3 7 8Z" fill="#7ec8f2" stroke="#2d6699" stroke-width="1.500" stroke-linejoin="round" /><path d="M50 34q4-2.500 8 0t8 0 8 0 8 0M60 37.500q4-2 8 0t8 0" stroke="#fffdf7" stroke-width="1.500" fill="none" stroke-linecap="round" />
            <path d="M1 41q8-10 26-10 21 0 33 10Z" fill="#f3d285" stroke="#b98a3e" stroke-width="1.300" stroke-linejoin="round" /><path d="M13 37h.1M20 34.500h.1M41 37.500h.1M36 34.500h.1M26 38h.1" stroke="#b98a3e" stroke-width="1.600" stroke-linecap="round" />
            <g transform="rotate(-15 27 34)"><path d="M27 10v23.500" stroke="#211b16" stroke-width="3.800" stroke-linecap="round" /><path d="M27 10v23.500" stroke="#e2b574" stroke-width="1.700" stroke-linecap="round" />
              <g class="canopy" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round"><path d="M3 19C4 8 14 2 27 2s23 6 24 17q-4.800-3.600-9.600 0-4.800-3.600-9.600 0-4.800-3.600-9.600 0-4.800-3.600-9.600 0Q7.800 15.400 3 19Z" fill="#d94a2b" /><path d="M27 2C18 4 13 10 12.600 19q4.800-3.600 9.600 0C22 11 24 5 27 2ZM27 2c9 2 14 8 14.400 17q-4.800-3.600-9.600 0C32 11 30 5 27 2Z" fill="#fffdf7" stroke-width="1.200" /><path d="M8 13q3-6 9-8" stroke="#fffdf7" stroke-width="1.600" fill="none" stroke-linecap="round" opacity=".6" /><circle cx="27" cy="1.500" r="1.800" fill="#f6d365" stroke-width="1.200" /></g></g><path d="M20 37q3-6 8-5.500 5 .500 7 5.500Z" fill="#f3d285" /><path d="M21.500 35q2.500-3.500 6-3.500 4.500.500 6 3.500" fill="none" stroke="#b98a3e" stroke-width="1.200" stroke-linecap="round" />
            <g stroke="#211b16" stroke-width="1.300" stroke-linejoin="round"><circle cx="52" cy="34" r="5.600" fill="#fffdf7" /><path d="M52 34q-4-2-4.500-5.500A5.600 5.600 0 0 1 52.500 28.400Q53 31 52 34ZM52 34q3-1 5.400 1.500a5.600 5.600 0 0 1-3 3.700Q52 37 52 34Z" fill="#d94a2b" stroke-width="1" /><path d="M52 34q0 3-3.500 4.400a5.600 5.600 0 0 1-2-4Q49 33 52 34Z" fill="#f6d365" stroke-width="1" /></g>
            <g class="crab" stroke="#211b16" stroke-width="1.200" stroke-linejoin="round" stroke-linecap="round"><path d="m8 38-3 2M20 38l3 2M9 35l-4-2M19 35l4-2" /><circle cx="4.500" cy="31.500" r="2" fill="#ef6a46" /><circle cx="23.500" cy="31.500" r="2" fill="#ef6a46" /><path d="M7 37q0-6 7-6t7 6q-2 3-7 3t-7-3Z" fill="#ef6a46" /><path d="M12 31v-2.500M16 31v-2.500" /><path d="M12 28.200h.1M16 28.200h.1" stroke-width="2.200" /><path d="M12.500 36.500q1.500 1.200 3 0" fill="none" /></g></svg></button>
          <button type="button" class="prop windchime" :class="{ chiming: nudged === 'windchime' }" data-silent aria-label="听听风铃" title="点一下听风铃！" @click="tap($event, 'windchime', 'chime', 'チリン♪', '#2d82b9', '#7ec8f2')"><svg viewBox="0 0 32 48">
            <path d="M16 0v5" stroke="#d94a2b" stroke-width="1.500" /><path d="M7 21C2 11 8 4 16 4s14 7 9 17q-9 3.500-18 0Z" fill="#d5effb" stroke="#2d6699" stroke-width="1.500" stroke-linejoin="round" /><path d="M7 21q9-3.500 18 0-9 3.500-18 0Z" fill="#a5dcf5" stroke="#2d6699" stroke-width="1.100" />
            <path d="M10 18.500q1-3 0-5M13 18q-.500-2 .5-3.500" stroke="#52b386" stroke-width="1.200" fill="none" stroke-linecap="round" /><g transform="rotate(-14 17 11)"><path d="M14 11 9.500 8q1 3 0 6Z" fill="#ef6a46" /><ellipse cx="17" cy="11" rx="4" ry="2.500" fill="#d94a2b" /><circle cx="19.300" cy="10.500" r=".8" fill="#fffdf7" /></g><path d="M9 11q1-4 4-5" stroke="#fffdf7" stroke-width="1.500" fill="none" stroke-linecap="round" />
            <path d="M16 21v8" stroke="#2d6699" stroke-width="1.200" /><circle cx="16" cy="24.500" r="1.900" fill="#f6d365" stroke="#211b16" stroke-width="1" /><path d="M11.500 29h9v17l-4.500-2-4.500 2Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" /><path d="M13 35q1.500-2 3 0t3 0M13 38.500q1.500-2 3 0t3 0" stroke="#2d82b9" stroke-width="1.200" fill="none" stroke-linecap="round" /><circle cx="16" cy="32" r="1.100" fill="#d94a2b" /></svg></button>
        </template>
        <template v-else>
          <button type="button" class="prop hedgehog" :class="{ scurry: nudged === 'hedgehog' }" data-silent aria-label="背着枫叶的小刺猬" title="小刺猬在囤过冬的果子" @click="tap($event, 'hedgehog', 'card', '沙沙🍂 囤货中', '#c96a1c', '#e6a825')"><svg viewBox="0 0 84 36">
            <g class="walker" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round"><path d="M20 33q-5-3-3-7l-3-3 4-1-1-4 4 0 1-4 3.500 1.500L28 12l3 2.500L34.500 12l2 3 4-1 .500 4 4 0-1 4 3 2-2 2 1 7Z" fill="#8c6239" /><path d="M24 25l2-3M29 21l1.500-3M35 21.500l.500-3.500M30 28l1-3.500M37 27l0-3" stroke="#5c3822" stroke-width="1.300" fill="none" /><path d="M41 21q9 0 14 7 1.500 2-1 3-3 2-9 2H36q-1-8 5-12Z" fill="#f3d9ae" /><circle cx="55" cy="28.500" r="2" fill="#211b16" stroke="none" /><circle cx="46.500" cy="26" r="1.400" fill="#211b16" stroke="none" /><path d="M41 21q-1-3 2-3.500 2.500 0 2.500 3" fill="#d9ae6a" stroke-width="1.200" /><ellipse cx="43.500" cy="30" rx="2" ry="1.100" fill="#e66487" stroke="none" opacity=".55" /><path d="M26 33.500v1M42 33.500v1" stroke-width="2.600" />
              <path d="m27 13-3.500-4 .500-3 2.500 1L28 1.500l2 3.500 3-1-.500 3.500 3 1.500-3.500 2-.500 2Z" fill="#d94a2b" stroke-width="1.200" transform="rotate(-12 28 8)" /><path d="M35 15q-1-5 3.500-5t3.500 5Z" fill="#d94a2b" stroke-width="1.200" /><path d="M37.200 15h2.600v3h-2.600Z" fill="#fffdf7" stroke-width="1.100" /><path d="M37 12.700h.1M40 12.300h.1" stroke="#fffdf7" stroke-width="1.500" /></g>
            <g stroke="#211b16" stroke-width="1.300" stroke-linejoin="round"><path d="M64 28q0 7 4.500 7t4.500-7Z" fill="#c98f4c" /><path d="M62.500 28.500q0-4.500 6-4.500t6 4.500Z" fill="#6b4e38" /><path d="M68.500 24v-2.500" stroke-linecap="round" /><path d="M2 34Q4 24 15 28q-3 7-13 6Z" fill="#e6a825" /><path d="M75 35q0-8 8-8 1 7-8 8Z" fill="#d9532b" /></g><path d="M4 33q5-1 8-4" stroke="#8c5812" stroke-width="1" fill="none" /></svg></button>
          <button type="button" class="prop pumpkin" :class="{ lit: nudged === 'pumpkin' }" data-silent aria-label="敲敲南瓜小屋" title="敲敲南瓜小屋的门" @click="tap($event, 'pumpkin', 'wood', '🎃 谁呀？', '#c96a1c', '#e6a825')"><svg viewBox="0 0 64 44">
            <path class="steam" d="M37 6q-3-3 0-6" stroke="#b9ad9b" stroke-width="1.700" fill="none" stroke-linecap="round" />
            <g stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round"><path d="M27 14q0-5 5-6l1-1.500h6V14Z" fill="#2d7353" /><ellipse cx="17" cy="28" rx="13" ry="13.500" fill="#e68a2e" /><ellipse cx="47" cy="28" rx="13" ry="13.500" fill="#e68a2e" /><ellipse cx="32" cy="27.500" rx="15.500" ry="15" fill="#f5a638" /><path d="M39 11.500q8-6 12-1-5 5-12 1Z" fill="#52b386" stroke-width="1.200" /><path d="M39 12q9 3 14-2" fill="none" stroke="#2d7353" stroke-width="1" /></g><path d="M9 23q2-5 6-6M23 18q3-3.500 7-3.500" stroke="#ffe0a3" stroke-width="1.800" fill="none" stroke-linecap="round" />
            <g stroke="#211b16" stroke-width="1.400" stroke-linejoin="round"><path d="M26.500 42V31q0-5.500 5.500-5.500t5.500 5.500v11Z" fill="#8c6239" /><path d="M32 26v16" stroke="#5c3822" stroke-width="1" /><circle cx="35" cy="35" r=".9" fill="#f6d365" stroke-width=".7" /><circle class="window" cx="14.500" cy="29" r="4.600" fill="#ffe484" /><circle class="window" cx="49.500" cy="29" r="4.600" fill="#ffe484" /><path d="M14.500 24.500v9M10 29h9M49.500 24.500v9M45 29h9" stroke-width="1.100" /></g></svg></button>
        </template>
      </div>
    </template>
    <slot />
  </div>
</template>

<style scoped>
.cap-wrap { position: relative; }
/* 小景向上探出一截，给它让出位置，不压到上面的内容 */
.dressed { margin-top: 12px; }
.land { position: absolute; z-index: 3; left: 10px; right: 10px; top: -13px; width: calc(100% - 20px); height: 15px; pointer-events: none; }
.scene { position: absolute; z-index: 4; left: 10px; right: 10px; top: -12px; height: 16px; pointer-events: none; }
.shaking { animation: cap-shake .36s var(--ease-spring); }
.prop { position: absolute; padding: 0; border: 0; background: none; pointer-events: auto; transform-origin: bottom center; transition: transform .24s var(--ease-spring); }
.prop svg { width: 100%; height: 100%; overflow: visible; }
.prop:active { transform: scale(1.1) translateY(-2px); } @media (hover: hover) { .prop:hover { transform: scale(1.08) translateY(-2px); } }
.spa { left: 10px; bottom: 0; width: 84px; height: 36px; } .snowman { right: 12px; bottom: 1px; width: 46px; height: 42px; }
.branch { left: 4px; bottom: 0; width: 104px; height: 36px; } .shoots { right: 16px; bottom: 1px; width: 50px; height: 38px; }
.beach { left: 8px; bottom: 0; width: 96px; height: 42px; } .windchime { right: 14px; top: -28px; width: 30px; height: 45px; transform-origin: top center; animation: sway 3.6s ease-in-out infinite; }
.hedgehog { left: 10px; bottom: 0; width: 84px; height: 36px; } .pumpkin { right: 12px; bottom: 1px; width: 60px; height: 41px; }
/* 手机上桌灵卡离得近，收矮一档，不盖住「今日抽签」和桌灵的头 */
@media (max-width: 767px) { .snowman { width: 38px; height: 35px; } .shoots { width: 46px; height: 35px; } .pumpkin { width: 51px; height: 35px; } .beach { width: 82px; height: 36px; } .windchime { top: -21px; width: 26px; height: 39px; } }
/* 点一下的回应都只放一次；转轴按各自画布里的坐标定 */
.wiggle { animation: wiggle .5s var(--ease-spring); } .chiming { animation: chime .6s var(--ease-spring); }
.capy { transform-origin: 40px 34px; } .dip .capy { animation: dip .9s var(--ease-out); }
.bird { transform-origin: 58px 24px; } .hop .bird { animation: hop .55s var(--ease-out); }
.sprout { transform-origin: 18px 36px; } .sprout.small { transform-origin: 37px 36px; } .grow .sprout { animation: sprout .6s var(--ease-spring); } .grow .small { animation-delay: .08s; animation-fill-mode: backwards; }
.crab { transform-origin: 14px 40px; transform: scale(0); } .peek .crab { animation: peek 1.5s ease-in-out; } .canopy { transform-origin: 27px 10px; } .peek .canopy { animation: wiggle .5s var(--ease-spring); }
.scurry .walker { animation: scurry .8s ease-in-out; } .lit .window { animation: lamp .9s steps(2, jump-none); }
.steam { animation: steam 2.2s ease-in-out infinite; }
@keyframes cap-shake { 25% { transform: translateY(2px); } 60% { transform: translateY(-1px); } }
@keyframes wiggle { 25% { transform: rotate(-14deg) scale(1.08); } 60% { transform: rotate(12deg) scale(1.05); } }
@keyframes sway { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@keyframes chime { 25% { transform: rotate(-18deg); } 60% { transform: rotate(15deg); } }
@keyframes dip { 35% { transform: translateY(8px); } 60% { transform: translateY(6px); } }
@keyframes hop { 30% { transform: translateY(-6px) rotate(-8deg); } 60% { transform: translateY(0) rotate(4deg); } 78% { transform: translateY(-2px); } }
@keyframes sprout { from { transform: scale(1.06, .55); } }
@keyframes peek { 0%, 100% { transform: scale(0); } 18% { transform: scale(1.12); } 26%, 80% { transform: scale(1); } 45% { transform: translateX(3px); } 62% { transform: translateX(-2px); } }
@keyframes scurry { 25% { transform: translate(5px, -1px) rotate(2deg); } 50% { transform: translate(8px, 0); } 75% { transform: translate(3px, -1px) rotate(-2deg); } }
@keyframes lamp { 0%, 60% { fill: #6b4e38; } 30%, 100% { fill: #fff3b0; } }
@keyframes steam { 0%, 100% { opacity: .35; transform: translateY(1px); } 50% { opacity: .9; transform: translateY(-3px); } }
</style>
