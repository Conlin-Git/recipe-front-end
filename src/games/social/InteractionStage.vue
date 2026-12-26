<script setup lang="ts">
/** 全屏互动舞台：道具在画布上飞，表情和话术气泡贴着头像冒出来，连击出徽章和横幅。完全不接收点击，也不触发页面排版。 */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { vTableBubble } from '../../components/games/tableBubbles'
import { comicPop } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, playAt, vibrate } from '../../design-system/sound'
import { playPhrase, releasePacks, stopPhrases, voicePref } from '../../design-system/voicePack'
import { anchorOf } from './anchor'
import { emoteByGlyph, emoteById } from './emotes'
import LottieEmote from './LottieEmote.vue'
import { phraseText, type PackId, type PhraseId } from './phrases'
import { propById, type PropDef } from './props'
import type { Interaction, SocialRoom } from './social'
import { Stage, type Point } from './stage'

const props = defineProps<{ social: SocialRoom }>()
interface Bubble { key: string; from: string; kind: 'emote' | 'prop' | 'say'; id: string; text: string; x: number; y: number; below: boolean }
interface Badge { key: string; x: number; y: number; combo: number }
const canvas = ref<HTMLCanvasElement | null>(null)
const bubbles = ref<Bubble[]>([])
const badges = ref<Badge[]>([])
const banner = ref<{ key: string; text: string } | null>(null)
const announce = ref('')
let stage: Stage | null = null
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }

const centerOf = (id: string | null, fallback: Point): Point => { const r = anchorOf(id)?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : fallback }
/** 找不到头像（观战、手机上收起）时：从屏幕底边起，落到顶部中间 */
const bottom = (): Point => ({ x: innerWidth / 2, y: innerHeight + 20 }), top = (): Point => ({ x: innerWidth / 2, y: Math.min(150, innerHeight * 0.22) })
const panOf = (x: number) => (x / innerWidth) * 2 - 1
const nameOf = (id: string | null) => (id === props.social.me ? '你' : props.social.people.find((p) => p.id === id)?.name ?? '大家')

const images = new Map<string, Promise<HTMLImageElement | null>>()
function imageOf(def: PropDef) {
  let image = images.get(def.id)
  if (!image) {
    const img = new Image()
    img.src = def.image
    image = img.decode().then(() => img, () => { images.delete(def.id); return null })
    images.set(def.id, image)
  }
  return image
}

/** 气泡留在屏幕里：靠边时往里收，顶上放不下就放到头像下面 */
function bubble(e: Interaction, kind: Bubble['kind'], id: string, text: string, ms: number) {
  const r = anchorOf(e.from)?.getBoundingClientRect(), half = kind === 'say' ? Math.min(140, innerWidth / 2 - 10) : 70
  const x = r ? r.left + r.width / 2 : innerWidth / 2, below = !!r && r.top < (kind === 'say' ? 180 : 110) // 话术让开顶部的连击横幅
  const y = r ? (below ? r.bottom + 6 : r.top - 6) : innerHeight * 0.72
  // 同一个人连着发，后一个顶掉前一个
  bubbles.value = [...bubbles.value.filter((b) => !b.key.startsWith(`${e.from}|`)), { key: `${e.from}|${e.key}`, from: e.from, kind, id, text, x: Math.min(innerWidth - half, Math.max(half, x)), y, below }].slice(-6)
  later(ms, () => { bubbles.value = bubbles.value.filter((b) => b.key !== `${e.from}|${e.key}`) })
}

async function throwProp(e: Interaction) {
  const def = propById(e.id)
  if (!def) return
  announce.value = `${e.from === props.social.me ? '你' : e.name}对${nameOf(e.to)}${def.name}${e.combo > 1 ? `，${e.combo} 连击` : ''}`
  if (reducedMotion() || document.hidden || !stage) { if (!document.hidden) bubble({ ...e, from: e.to ?? e.from }, 'prop', def.image, e.combo > 1 ? `×${e.combo}` : '', 1800); return }
  const image = await imageOf(def)
  if (!image || !stage) return
  const from = centerOf(e.from, bottom()), size = Math.min(76, Math.max(54, innerWidth * 0.06))
  const source = anchorOf(e.from)
  source?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)' }, { transform: 'scale(1)' }], { duration: 200, composite: 'add' })
  play('whoosh')
  stage.fly(def, image, from, () => centerOf(e.to, top()), size, (at) => land(e, def, image, at, size))
}
function land(e: Interaction, def: PropDef, image: HTMLImageElement, at: Point, size: number) {
  const level = Math.min(9, e.combo - 1), el = anchorOf(e.to)
  stage?.hit(def.hit, at, def.colors, size, e.combo > 1 ? 1.5 : 1)
  if (def.hit === 'bonk') stage?.bounce(image, at, size)
  playAt(panOf(at.x), def.sfx, level)
  comicPop({ x: at.x, y: at.y - size * 0.55 }, def.word, def.kind ? '#c4821a' : '#d94a2b')
  if (e.to === props.social.me) vibrate(def.vibrate)
  // 受击：衰减的来回晃；善意的道具只轻轻一弹。叠加在原有位移上，不影响排版
  if (el) {
    const push = def.kind ? 0 : Math.min(9, 5 + level)
    const frames = push ? [0, 1, -0.8, 0.55, -0.35, 0.15, 0].map((k) => ({ transform: `translateX(${k * push}px) rotate(${k * push * 0.35}deg)` })) : [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }]
    el.animate(frames, { duration: push ? 460 : 260, easing: 'ease-out', composite: 'add' })
    if (def.hit === 'zap') el.animate([{ filter: 'invert(1) brightness(1.6)' }, { filter: 'invert(0) brightness(.35) grayscale(1)', offset: 0.12 }, { filter: 'brightness(.4) grayscale(1)', offset: 0.7 }, { filter: 'none' }], { duration: 800 })
  }
  if (e.combo >= 2) {
    const r = el?.getBoundingClientRect()
    const badge = { key: e.key, combo: e.combo, x: Math.min(innerWidth - 34, (r?.right ?? at.x + size) - 4), y: Math.max(26, (r?.top ?? at.y) + 4) }
    badges.value = [...badges.value.slice(-4), badge]
    later(1100, () => { badges.value = badges.value.filter((b) => b.key !== e.key) })
  }
  if (e.combo >= 5) ultimate(e, def)
  if (def.cry && e.to && e.combo % 5 === 0) say({ ...e, key: `${e.key}-cry`, from: e.to }, voicePref.pack, def.cry)
}
/** 说一句方言：气泡先出来，声音能放就放；全部换成我的方言时，文字也跟着换 */
function say(e: Interaction, pack: PackId, id: PhraseId) {
  const heard = voicePref.mode === 'mine' ? voicePref.pack : pack, text = phraseText(heard, id)
  if (!text || document.hidden) return
  bubble(e, 'say', id, text, 3200)
  void playPhrase({ pack, id, from: e.from, pan: panOf(centerOf(e.from, bottom()).x) })
}
/** 五连以上：全屏轻震，顶部横幅 */
function ultimate(e: Interaction, def: PropDef) {
  document.querySelector('#app')?.animate([0, 2, -2, 1.5, -1, 0].map((x) => ({ transform: `translate(${x}px, ${-x / 2}px)` })), { duration: 180 })
  banner.value = { key: e.key, text: `${e.from === props.social.me ? '你' : e.name}对${nameOf(e.to)}触发 ${e.combo} 连${def.combo}` }
  later(2600, () => { if (banner.value?.key === e.key) banner.value = null })
}
const off = props.social.onEvent((e) => {
  if (e.kind === 'prop') void throwProp(e)
  if (e.kind === 'phrase') return say(e, e.pack as PackId, e.id as PhraseId)
  if (e.kind !== 'emote' || document.hidden) return
  // 有人掀桌：只在他头像上冒一句。演出放在他自己屏幕上，我这边不放
  if (e.id === 'flip-table') { if (e.from !== props.social.me) { announce.value = `${e.name}掀桌了`; bubble(e, 'say', '', '哗啦——掀桌了！', 2600); play('pop') } return }
  const emote = emoteById(e.id) ?? emoteByGlyph(e.id)
  if (emote) { bubble(e, 'emote', emote.id, '', 2300); if (e.from !== props.social.me) play('pop') }
})
onMounted(async () => { await nextTick(); if (canvas.value) stage = new Stage(canvas.value) })
onBeforeUnmount(() => { off(); stopPhrases(); releasePacks(); timers.forEach(clearTimeout); stage?.dispose(); stage = null })
defineExpose({ bubble })
</script>

<template>
  <Teleport to="body">
    <div class="social-stage">
      <canvas ref="canvas" aria-hidden="true" />
      <TransitionGroup name="bub"><span v-for="b in bubbles" v-table-bubble="b.from" :key="b.key" class="bub" :class="[b.kind, { below: b.below }]" :style="{ left: `${b.x}px`, top: `${b.y}px` }"><LottieEmote v-if="b.kind === 'emote'" :id="b.id" :size="72" /><template v-else><img v-if="b.kind === 'prop'" :src="b.id" alt="" />{{ b.text }}</template></span></TransitionGroup>
      <b v-for="b in badges" :key="b.key" class="combo num" :class="{ hot: b.combo >= 5 }" :style="{ left: `${b.x}px`, top: `${b.y}px` }">×{{ b.combo }}</b>
      <Transition name="banner"><p v-if="banner" :key="banner.key" class="banner">{{ banner.text }}</p></Transition>
      <p class="sr" aria-live="polite">{{ announce }}</p>
    </div>
  </Teleport>
</template>

<style scoped>
.social-stage { position: fixed; z-index: 950; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.bub { position: absolute; display: inline-flex; align-items: center; gap: 6px; translate: -50% -100%; } .below { translate: -50% 0; }
.say { width: max-content; max-width: min(280px, calc(100vw - 20px)); padding: 9px 15px; border: 2px solid var(--ink); border-radius: 16px; background: #fffdf7; color: #211b16; font-size: 14px; font-weight: 700; line-height: 1.5; box-shadow: 0 3px 0 rgba(33, 27, 22, .28); }
.prop { padding: 7px 13px; border: 2px solid var(--ink); border-radius: 14px; background: #fffdf7; color: #211b16; font-size: 15px; font-weight: 700; box-shadow: var(--shadow-2); } .prop img { width: 34px; height: 34px; }
.emote { filter: drop-shadow(0 6px 10px #0005); }
.bub-enter-active { transition: transform .34s var(--ease-spring), opacity .15s; } .bub-leave-active { transition: transform .4s ease-in, opacity .4s; }
.bub-enter-from { opacity: 0; transform: translateY(18px) scale(.4); } .bub-leave-to { opacity: 0; transform: translateY(-26px) scale(.9); }
.combo { position: absolute; translate: -50% -50%; color: #f6d365; font-size: 25px; font-style: italic; font-weight: 900; -webkit-text-stroke: 5px #7c1d12; paint-order: stroke fill; animation: combo 1.1s var(--ease-spring) both; } .hot { color: #fff; font-size: 34px; -webkit-text-stroke-color: #d94a2b; }
@keyframes combo { 0% { opacity: 0; transform: scale(2.4) rotate(-14deg); } 22%, 70% { opacity: 1; transform: scale(1) rotate(-6deg); } 100% { opacity: 0; transform: translateY(-18px) scale(.9) rotate(-6deg); } }
.banner { position: absolute; left: 50%; width: max-content; top: calc(var(--nav-h) + var(--safe-t) + 18px); max-width: calc(100vw - 28px); padding: 11px 24px; border-radius: 99px; border: 2px solid var(--ink); background: linear-gradient(100deg, #d94a2b, #e07a35 55%, #c4821a); color: #fffdf7; font-size: clamp(14px, 3.6vw, 18px); font-weight: 750; text-align: center; box-shadow: 0 3.5px 0 #7c2412; translate: -50% 0; }
.banner-enter-active { transition: transform .4s var(--ease-spring), opacity .2s; } .banner-leave-active { transition: transform .3s ease-in, opacity .3s; } .banner-enter-from { opacity: 0; transform: translateX(60vw) skewX(-12deg); } .banner-leave-to { opacity: 0; transform: translateX(-50vw); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
