<script setup lang="ts">
/**
 * 盖着火漆的邀请函：朋友第一次点开链接时看到的样子。按一下，火漆裂开、封口翻起、信纸抽出来，再交给加入界面。
 * 只动 transform 和 opacity；系统开了「减弱动态效果」就直接打开。
 */
import { onBeforeUnmount, ref } from 'vue'
import type { RoomPreview } from '../../api/rooms'
import { burstSparks, pointOf } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import UiButton from '../ui/UiButton.vue'
import GameArt from './GameArt.vue'
import WaxSeal from './WaxSeal.vue'

defineProps<{ preview: RoomPreview; meta: GameMeta }>()
const emit = defineEmits<{ open: [] }>()
const breaking = ref(false)
const timers: Array<ReturnType<typeof setTimeout>> = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
function unseal(e: Event) {
  if (breaking.value) return
  play('crack')
  vibrate([14, 40, 8])
  if (reducedMotion()) { emit('open'); return }
  breaking.value = true
  burstSparks(pointOf(e), '#c8401f', 9)
  later(300, () => play('card'))
  later(560, () => play('whoosh'))
  later(1320, () => emit('open'))
}
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="sealed" :class="{ breaking }">
    <p class="from"><b>{{ preview.host || '朋友' }}</b>寄来一封邀请函</p>
    <div class="envelope">
      <svg class="back" viewBox="0 0 340 220" aria-hidden="true"><rect x="2" y="2" width="336" height="216" rx="13" fill="#d9c08f" stroke="#211b16" stroke-width="2.4" /></svg>
      <div class="paper" aria-hidden="true"><GameArt :kind="meta.id" /><span><small>邀你来玩</small><strong>{{ meta.name }}</strong><em>{{ preview.capacity }} 人桌</em></span></div>
      <svg class="front" viewBox="0 0 340 220" aria-hidden="true" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M2 8 158 122q12 9 24 0L338 8v197a13 13 0 0 1-13 13H15a13 13 0 0 1-13-13Z" fill="#f3e3c3" /><path d="M6 214 128 103M334 214 212 103" fill="none" stroke="#8c6239" stroke-width="1.8" opacity=".7" /></svg>
      <svg class="flap" viewBox="0 0 340 142" aria-hidden="true"><path d="M9 2h322q10 2 3 10L184 132q-14 11-28 0L6 12Q-1 4 9 2Z" fill="#ead2a3" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" /><path d="M22 11 160 121q10 8 20 0L318 11" fill="none" stroke="#fffdf7" stroke-width="2.2" stroke-linecap="round" opacity=".6" /></svg>
      <button class="seal" type="button" data-silent :aria-label="`拆开${preview.host || '朋友'}的邀请函，来玩${meta.name}`" :disabled="breaking" @click="unseal"><WaxSeal class="half left" /><WaxSeal class="half right" /></button>
    </div>
    <p class="hint">按一下火漆，拆开看看</p>
    <UiButton class="skip" size="sm" variant="ghost" @click="emit('open')">不拆了，直接加入</UiButton>
  </div>
</template>

<style scoped>
.sealed { display: grid; justify-items: center; align-content: safe center; gap: 14px; height: 100%; padding: 90px 20px 24px; overflow: hidden auto; }
/* 手机横过来：信封缩小，下面的按钮也够得到 */
@media (max-height: 520px) { .sealed { gap: 8px; padding-block: 34px 14px; } .sealed .envelope { width: min(220px, 40vw); } .sealed .seal { width: 64px; height: 64px; margin: -32px 0 0 -32px; } }
.from { font-size: 14.5px; } .from b { margin-right: 6px; color: var(--text-h); font-size: 17px; font-weight: 800; }
.envelope { position: relative; width: min(340px, 84vw); aspect-ratio: 340 / 220; perspective: 900px; transform: rotate(-1.5deg); }
.envelope > * { position: absolute; }
.back, .front { inset: 0; width: 100%; height: 100%; }
.paper { inset: 7% 6% 8%; display: flex; align-items: center; gap: 14px; padding: 0 16px 26%; border: 2px solid #211b16; border-radius: 10px; background: #fffdf7; color: #211b16; }
.paper :deep(.art) { width: 38%; border: 1.5px solid #211b16; border-radius: 8px; filter: none; }
.paper span { display: grid; gap: 2px; min-width: 0; } .paper small { color: #63584c; font-size: 12px; } .paper strong { font-size: 18px; font-weight: 800; line-height: 1.25; color: inherit; } .paper em { color: #a63218; font-size: 12px; font-style: normal; font-weight: 700; }
.flap { inset: 0 0 auto; width: 100%; transform-origin: 50% 0; }
/* 火漆分成左右两半，拼缝就是裂开的那道口子 */
.seal { z-index: 2; left: 50%; top: 55%; width: 92px; height: 92px; margin: -46px 0 0 -46px; padding: 0; border: 0; background: none; cursor: pointer; transition: transform .18s var(--ease-spring); -webkit-tap-highlight-color: transparent; }
.seal:active:enabled { transform: scale(.93); } .seal:focus-visible { outline: 3px solid var(--accent); outline-offset: 5px; border-radius: 50%; }
.half { position: absolute; inset: 0; width: 100%; height: 100%; }
.left { clip-path: polygon(-10% -10%, 54% -10%, 45% 22%, 57% 40%, 42% 58%, 55% 76%, 47% 112%, -10% 112%); }
.right { clip-path: polygon(54% -10%, 110% -10%, 110% 112%, 47% 112%, 55% 76%, 42% 58%, 57% 40%, 45% 22%); }
.hint { color: var(--text-h); font-size: 14px; font-weight: 700; } .skip { margin-top: -4px; }
@media (hover: hover) { .seal:hover:enabled:not(:active) { transform: scale(1.05); } }
@media (prefers-reduced-motion: no-preference) {
  .envelope { animation: arrive .6s var(--ease-spring) backwards; }
  /* 提示能按：到位后轻轻鼓两下就停 */
  .seal { animation: nudge .5s 1.1s ease-in-out 2; }
  .breaking .seal { animation: none; }
  .breaking .left { animation: left .42s ease-in forwards; } .breaking .right { animation: right .42s ease-in forwards; }
  .breaking .flap { animation: flip .42s .24s ease-in-out forwards, under 0s .45s forwards; }
  .breaking .paper { animation: draw .56s .52s var(--ease-out) forwards; }
  .breaking .hint, .breaking .skip, .breaking .from { opacity: 0; transition: opacity .2s; }
  .breaking .envelope { animation: leave .26s 1.08s ease-in forwards; }
}
@keyframes arrive { from { opacity: 0; transform: translateY(46px) rotate(5deg) scale(.94); } }
@keyframes nudge { 50% { transform: scale(1.08) rotate(-3deg); } }
@keyframes left { 25% { transform: translate(-3px, 0) rotate(-3deg); opacity: 1; } to { transform: translate(-34px, 40px) rotate(-38deg); opacity: 0; } }
@keyframes right { 25% { transform: translate(3px, 0) rotate(3deg); opacity: 1; } to { transform: translate(32px, 46px) rotate(34deg); opacity: 0; } }
@keyframes flip { to { transform: rotateX(180deg); } }
/* 封口翻过去以后要让到信纸后面 */
@keyframes under { to { z-index: -1; } }
@keyframes draw { to { transform: translateY(-44%); } }
@keyframes leave { to { opacity: 0; transform: translateY(-14px) rotate(-1.5deg) scale(1.03); } }
</style>
