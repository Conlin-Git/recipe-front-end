<script setup lang="ts">
/**
 * 输入框顶边的四季小景：积雪与雪人、樱花枝与团子、沙滩与风铃、落叶坡与南瓜。点一点都有回应，聚焦输入时积雪会抖落。
 * 用法：包住输入框，<SeasonInputCap><form class="season-paper">…</form></SeasonInputCap>。季节关闭时只剩输入框本身。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { burstSparks, echoAt } from '../../design-system/comicPop'
import { useRest } from '../../design-system/rest'
import { season } from '../../design-system/season'
import { drawLand } from '../../design-system/seasonTexture'
import { play, type SoundName } from '../../design-system/sound'

const land = ref<HTMLCanvasElement | null>(null)
const root = ref<HTMLElement | null>(null)
useRest(root)
const paint = () => { if (land.value && season.value) drawLand(land.value, season.value) }
let observer: ResizeObserver | null = null
onMounted(() => { paint(); if ('ResizeObserver' in window) { observer = new ResizeObserver(paint); observer.observe(root.value!) } })
watch(season, () => void nextTick(paint))
onBeforeUnmount(() => observer?.disconnect())

const nudged = ref('')
function tap(e: Event, id: string, sound: SoundName, text: string, color: string, spark: string) {
  play(sound)
  echoAt(e, text, color, spark)
  trackAct('season')
  nudged.value = ''
  requestAnimationFrame(() => { nudged.value = id })
}
function shake() {
  if (season.value !== 'winter' || !root.value) return
  nudged.value = ''
  requestAnimationFrame(() => { nudged.value = 'cap' })
  const r = root.value.getBoundingClientRect()
  burstSparks({ x: r.left + r.width * 0.35, y: r.top }, '#dceeff')
}
</script>

<template>
  <div ref="root" class="cap-wrap" :class="{ dressed: season }" @focusin="($event.target as HTMLElement).matches('input, textarea') && shake()">
    <template v-if="season">
      <canvas ref="land" class="land" aria-hidden="true" />
      <div class="scene" :class="{ shaking: nudged === 'cap' }">
        <template v-if="season === 'winter'">
          <button type="button" class="prop cocoa" data-silent aria-label="喝口热可可" title="喝口热可可暖暖手！" @click="tap($event, 'cocoa', 'pop', '☕ 好暖和~', '#d94a2b', '#f6d365')"><svg viewBox="0 0 36 36"><path class="steam" d="M12 11q-2-5 1-8M19 10q-2-5 1-8" stroke="#d94a2b" stroke-width="1.6" fill="none" stroke-linecap="round" /><rect x="7" y="14" width="18" height="16" rx="4" fill="#d94a2b" stroke="#211b16" stroke-width="1.8" /><path d="M25 17h3a3.500 4.500 0 0 1 0 9h-3" fill="none" stroke="#211b16" stroke-width="1.8" /><ellipse cx="16" cy="14" rx="7.500" ry="2.200" fill="#5c3822" /><circle cx="14" cy="14" r="1.600" fill="#fffdf7" /><circle cx="18" cy="14" r="1.400" fill="#fffdf7" /></svg></button>
          <button type="button" class="prop snowman" :class="{ wiggle: nudged === 'snowman' }" data-silent aria-label="点点小雪人" title="点点小雪人！" @click="tap($event, 'snowman', 'meow', '❄️ 抖抖雪~', '#4a88c7', '#d8ecff')"><svg viewBox="0 0 36 40"><circle cx="18" cy="28" r="10" fill="#fff" stroke="#5b7a99" stroke-width="1.6" /><circle cx="18" cy="14" r="7" fill="#fff" stroke="#5b7a99" stroke-width="1.6" /><path d="M12 19q6 4 12 0l-1 4q-5 3-10 0Z" fill="#d94a2b" /><path d="m21 21 4 6-4 1-3-6Z" fill="#ef6a46" /><circle cx="15.500" cy="13" r="1.200" fill="#211b16" /><circle cx="20.500" cy="13" r="1.200" fill="#211b16" /><path d="m18 14 5 1.500-5 1Z" fill="#f58a2c" /><rect x="13" y="4" width="10" height="5" rx="1.500" fill="#2d7353" /><path d="M11 9h14" stroke="#2d7353" stroke-width="2" stroke-linecap="round" /></svg></button>
        </template>
        <template v-else-if="season === 'spring'">
          <button type="button" class="prop branch" data-silent aria-label="点点樱花枝" title="点点樱花枝！" @click="tap($event, 'branch', 'pop', '🌸 绽放!', '#e66487', '#ffb8ce')"><svg viewBox="0 0 96 30"><path d="M2 24q32-14 86-2" stroke="#7a5740" stroke-width="2.4" fill="none" stroke-linecap="round" /><ellipse cx="78" cy="18" rx="7" ry="3.200" fill="#52b386" stroke="#211b16" stroke-width="1.2" transform="rotate(-18 78 18)" /><g v-for="(b, i) in [[26, 14, 1], [56, 15, .85]]" :key="i" :transform="`translate(${b[0]} ${b[1]}) scale(${b[2]})`" stroke="#b9415f" stroke-width=".7"><circle cy="-4.500" r="3.600" fill="#ffb8ce" /><circle cx="4.300" cy="-1.400" r="3.600" fill="#ffc9da" /><circle cx="2.700" cy="3.600" r="3.600" fill="#ffb8ce" /><circle cx="-2.700" cy="3.600" r="3.600" fill="#ffc9da" /><circle cx="-4.300" cy="-1.400" r="3.600" fill="#ffb8ce" /><circle r="2" fill="#ffe484" stroke="none" /></g></svg></button>
          <button type="button" class="prop dango" data-silent aria-label="花见三色团子" title="花见三色团子！" @click="tap($event, 'dango', 'pop', '🍡 好吃!', '#e66487', '#ffb8ce')"><svg viewBox="0 0 46 28"><path d="m6 22 32-14" stroke="#8c6239" stroke-width="2" stroke-linecap="round" /><g stroke="#211b16" stroke-width="1.4"><circle cx="15" cy="18" r="5" fill="#7ec99b" /><circle cx="23" cy="14.500" r="5" fill="#fffdf7" /><circle cx="31" cy="11" r="5" fill="#ffb8ce" /></g></svg></button>
        </template>
        <template v-else-if="season === 'summer'">
          <button type="button" class="prop beach" data-silent aria-label="喝口冰椰子" title="点一下喝口冰椰子！" @click="tap($event, 'beach', 'pop', '咕噜🫧 好冰!', '#2d82b9', '#7ec8f2')"><svg viewBox="0 0 110 38"><path d="m28 14-6 20" stroke="#8c6239" stroke-width="2" stroke-linecap="round" /><path d="M8 18q20-15 40 0Z" fill="#d94a2b" stroke="#211b16" stroke-width="1.6" stroke-linejoin="round" /><path d="M18 18q10-12 20 0Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.3" /><path d="m12 32 14-8 16 8" stroke="#2d82b9" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round" /><path d="m16 30-2 5M36 30l2 5" stroke="#8c6239" stroke-width="1.6" /><path d="m72 18 7-13 6 2" stroke="#d94a2b" stroke-width="2.2" fill="none" stroke-linecap="round" /><circle cx="70" cy="25" r="9.500" fill="#7c5032" stroke="#211b16" stroke-width="1.7" /><ellipse cx="70" cy="18.500" rx="7.500" ry="2.800" fill="#fffdf7" stroke="#211b16" stroke-width="1.4" /><ellipse cx="70" cy="18.500" rx="5.200" ry="1.600" fill="#bfe6f7" /><path d="M87 19h12l-2 14h-8Z" fill="#ffd166" stroke="#211b16" stroke-width="1.5" stroke-linejoin="round" /><path d="m94 19 3-8" stroke="#2d7353" stroke-width="1.8" stroke-linecap="round" /></svg></button>
          <button type="button" class="prop windchime" :class="{ ring: nudged === 'windchime' }" data-silent aria-label="听听风铃" title="点一下听风铃！" @click="tap($event, 'windchime', 'chime', 'チリン♪', '#2d82b9', '#7ec8f2')"><svg viewBox="0 0 30 44"><path d="M15 0v6" stroke="#62584c" stroke-width="1.4" /><path d="M6 18a9 11 0 0 1 18 0Z" fill="rgba(165,224,255,.72)" stroke="#2d82b9" stroke-width="1.5" /><circle cx="15" cy="18" r="2.200" fill="#e66487" /><path d="M15 20v7" stroke="#2d82b9" stroke-width="1.2" /><rect x="11" y="27" width="8" height="14" rx="1.500" fill="#fffdf7" stroke="#e66487" stroke-width="1.2" /><path d="M15 30v8" stroke="#e66487" stroke-width="1.2" /></svg></button>
        </template>
        <template v-else>
          <button type="button" class="prop leaves" data-silent aria-label="踩踩落叶" title="踩踩落叶" @click="tap($event, 'leaves', 'card', '沙沙🍁', '#c96a1c', '#e6a825')"><svg viewBox="0 0 70 20"><path d="M6 17Q12 5 22 15q-8 3-16 2Z" fill="#e6a825" stroke="#211b16" stroke-width="1.2" /><path d="m44 17 6-10 6 9-6 2Z" fill="#d94a2b" stroke="#211b16" stroke-width="1.2" stroke-linejoin="round" /></svg></button>
          <button type="button" class="prop pumpkin" data-silent aria-label="小南瓜" title="点一下小南瓜！" @click="tap($event, 'pumpkin', 'wood', '🎃 丰收!', '#c96a1c', '#e6a825')"><svg viewBox="0 0 70 34"><path d="M34 9q2-6 6-4" stroke="#2d7353" stroke-width="2.2" fill="none" stroke-linecap="round" /><g stroke="#211b16" stroke-width="1.7"><ellipse cx="26" cy="21" rx="9" ry="10" fill="#e68a2e" /><ellipse cx="42" cy="21" rx="9" ry="10" fill="#e68a2e" /><ellipse cx="34" cy="21" rx="8.500" ry="10.500" fill="#f5a638" /></g><path d="M54 27q4-13 12-4-6 5-12 4Z" fill="#f6d365" stroke="#211b16" stroke-width="1.4" /></svg></button>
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
.cocoa { left: 16px; top: -12px; width: 32px; height: 32px; } .snowman { right: 12px; top: -13px; width: 32px; height: 36px; }
.branch { left: 6px; top: -9px; width: 96px; height: 30px; } .dango { right: 16px; top: -6px; width: 46px; height: 28px; }
.beach { left: 8px; top: -14px; width: 96px; height: 34px; } .windchime { right: 14px; top: -26px; width: 28px; height: 42px; transform-origin: top center; animation: sway 3.6s ease-in-out infinite; }
.leaves { left: 16px; top: -1px; width: 70px; height: 20px; } .pumpkin { right: 14px; top: -10px; width: 64px; height: 31px; }
.wiggle { animation: wiggle .5s var(--ease-spring); } .ring { animation: ring .6s var(--ease-spring); }
.steam { animation: steam 2.2s ease-in-out infinite; }
@keyframes cap-shake { 25% { transform: translateY(2px); } 60% { transform: translateY(-1px); } }
@keyframes wiggle { 25% { transform: rotate(-14deg) scale(1.08); } 60% { transform: rotate(12deg) scale(1.05); } }
@keyframes sway { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@keyframes ring { 25% { transform: rotate(-18deg); } 60% { transform: rotate(15deg); } }
@keyframes steam { 0%, 100% { opacity: .35; transform: translateY(1px); } 50% { opacity: .9; transform: translateY(-3px); } }
</style>
