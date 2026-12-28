<script setup lang="ts">
import { CloudRain, Coffee, Flame, Keyboard, Pause, Play, RotateCcw, SkipForward, Trees, TreePalm, Waves } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ambience, flushMix, PRESETS, setPlaying, setTrack, TRACKS, usePreset, type TrackId } from '../../components/toys/ambience'
import { LENGTHS, pause, pomodoro, reset, setMinutes, start, total } from '../../components/toys/pomodoro'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'

const ICONS = { rain: CloudRain, fire: Flame, cafe: Coffee, wave: Waves, keys: Keyboard, wind: Trees, cicada: TreePalm }
const HUES: Record<TrackId, string> = { rain: '#2d6699', fire: '#d94a2b', cafe: '#8c6239', wave: '#4d86ba', keys: '#988c7d', wind: '#2d7353', cicada: '#c4821a' }
const active = (mix: Partial<Record<TrackId, number>>) => ambience.playing && TRACKS.every((t) => Math.abs(ambience.mix[t.id] - (mix[t.id] ?? 0)) < 0.01)
const silent = computed(() => TRACKS.every((t) => ambience.mix[t.id] === 0))

let last = -1
function drag(id: TrackId, event: PointerEvent) {
  const el = event.currentTarget as HTMLElement
  if (event.type === 'pointerdown') el.setPointerCapture(event.pointerId)
  else if (!el.hasPointerCapture(event.pointerId)) return
  const r = el.getBoundingClientRect()
  // 桌面竖推子，手机横推子
  const wide = r.width > r.height
  const raw = wide ? (event.clientX - r.left) / r.width : 1 - (event.clientY - r.top) / r.height
  set(id, raw < 0.04 ? 0 : raw)
}
function set(id: TrackId, raw: number) {
  const value = Math.round(Math.min(1, Math.max(0, raw)) * 100) / 100
  setTrack(id, value)
  // 每过一格“咔”一下，像真的推子
  const notch = Math.round(value * 10)
  if (notch !== last) { last = notch; play('tick') }
}
function onKey(id: TrackId, e: KeyboardEvent) {
  const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.2, PageDown: -0.2, Home: -1, End: 1 }[e.key]
  if (step === undefined) return
  e.preventDefault()
  set(id, ambience.mix[id] + step)
}
const clock = computed(() => { const s = Math.ceil(pomodoro.left / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` })
const part = computed(() => 1 - pomodoro.left / total.value)
const stop = watch([clock, () => pomodoro.running, () => pomodoro.phase] as const, ([text]) => { document.title = pomodoro.running ? `${text} ${pomodoro.phase === 'focus' ? '专注中' : '休息中'}` : '白噪音调音台 · 方桌' })
document.addEventListener('visibilitychange', flushMix)
onBeforeUnmount(() => { stop(); document.removeEventListener('visibilitychange', flushMix); flushMix() })
/** 只有又窄又矮的屏幕推子是横着的，和样式里的条件一致 */
const media = matchMedia('(max-width: 640px) and (max-height: 599px), (orientation: landscape) and (max-height: 500px)')
const flat = ref(media.matches)
const syncTrack = () => { flat.value = media.matches }
media.addEventListener('change', syncTrack)
onBeforeUnmount(() => media.removeEventListener('change', syncTrack))
</script>

<template>
  <div class="page fit-page">
    <header><h1 class="page-title">白噪音调音台</h1><p class="page-lead">推几条喜欢的声音，开一个番茄钟。离开这个页面也会继续响。</p></header>
    <div class="cols">
      <section class="card mixer" aria-label="调音台">
        <div class="presets"><button v-for="p in PRESETS" :key="p.name" type="button" class="chip" :aria-pressed="active(p.mix)" data-silent @click="usePreset(p.mix); play('stamp')">{{ p.name }}</button></div>
        <div class="tracks">
          <div v-for="t in TRACKS" :key="t.id" class="track" :style="{ '--v': ambience.mix[t.id], '--c': HUES[t.id] }" :class="{ live: ambience.playing && ambience.mix[t.id] > 0 }">
            <div class="fader" :title="t.name + ' · ' + Math.round(ambience.mix[t.id] * 100) + '%'" role="slider" tabindex="0" :aria-label="t.name" :aria-orientation="flat ? 'horizontal' : 'vertical'" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(ambience.mix[t.id] * 100)" @pointerdown="drag(t.id, $event)" @pointermove="drag(t.id, $event)" @lostpointercapture="flushMix" @keydown="onKey(t.id, $event)"><i class="fill" /><component :is="ICONS[t.id]" class="icon" :size="24" :stroke-width="1.8" /></div>
            <b>{{ t.name }}</b>
          </div>
        </div>
        <UiButton variant="primary" size="lg" block :disabled="silent" @click="setPlaying(!ambience.playing)"><component :is="ambience.playing ? Pause : Play" :size="18" />{{ silent ? '先推上去一条声音' : ambience.playing ? '全部暂停' : '继续播放' }}</UiButton>
      </section>

      <section class="card timer" aria-label="番茄钟">
        <SegmentedControl :model-value="pomodoro.minutes" small label="专注时长" :options="LENGTHS.map((n) => ({ value: n, label: `${n} 分钟` }))" @update:model-value="setMinutes($event)" />
        <div class="dial" :class="pomodoro.phase"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" class="base" /><circle cx="100" cy="100" r="88" class="run" pathLength="1" :stroke-dasharray="`${1 - part} 1`" transform="rotate(-90 100 100)" /></svg><div><strong class="num">{{ clock }}</strong><small>{{ pomodoro.phase === 'focus' ? '专注' : '休息' }}</small></div></div>
        <div class="ctl"><button class="icon-button" type="button" aria-label="重置" @click="reset(pomodoro.phase)"><RotateCcw :size="19" /></button><UiButton size="lg" variant="primary" @click="pomodoro.running ? pause() : start()"><component :is="pomodoro.running ? Pause : Play" :size="18" />{{ pomodoro.running ? '暂停' : '开始' }}</UiButton><button class="icon-button" type="button" :aria-label="pomodoro.phase === 'focus' ? '直接休息' : '直接开始专注'" @click="reset(pomodoro.phase === 'focus' ? 'rest' : 'focus')"><SkipForward :size="19" /></button></div>
        <p class="done">{{ pomodoro.done ? `今天完成了 ${pomodoro.done} 个` : '今天还没有完成的番茄' }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
header { margin-bottom: 18px; }
.cols { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 14px; }
.mixer, .timer { padding: 20px; }
.mixer { display: grid; gap: 28px; }
.presets { display: flex; flex-wrap: wrap; gap: 11px; }
.tracks { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 12px; }
.track { display: grid; justify-items: center; gap: 14px; } .track b { font-size: 14px; font-weight: 550; color: var(--text); } .live b { color: var(--text-h); }
.fader { position: relative; overflow: hidden; width: 100%; max-width: 84px; height: 250px; border: 2px solid var(--wood-dark); border-radius: 22px; background: var(--surface-3); box-shadow: inset 0 3px 6px rgba(38, 28, 16, .18), 0 3px 0 var(--edge-3d); cursor: ns-resize; touch-action: none; }
.fill { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(255, 253, 247, .2), transparent 40%), var(--c); transform: scaleY(var(--v)); transform-origin: bottom; opacity: .5; transition: transform .12s ease-out, opacity .3s; } .live .fill { opacity: 1; }
.icon { position: absolute; left: 50%; bottom: 18px; color: var(--text); transform: translateX(-50%); transition: color .2s; } .track[style*='--v: 0;'] .icon, .track[style*='--v:0;'] .icon { color: var(--text-faint); }
.live .icon { color: #fff; }
.timer { display: grid; justify-items: center; align-content: space-between; gap: 24px; }
.dial { position: relative; width: min(250px, 72%); aspect-ratio: 1; } .dial svg { width: 100%; height: 100%; }
circle { fill: none; stroke-width: 12; } .base { stroke: var(--surface-3); } .run { stroke: var(--accent); stroke-linecap: round; transition: stroke-dasharray .3s linear; } .rest .run { stroke: var(--success); }
.dial div { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; } .dial strong { font-size: clamp(38px, 5vw, 52px); line-height: 1; letter-spacing: -.03em; color: var(--text-h); } .dial small { margin-top: 6px; font-size: 15px; }
.ctl { display: flex; align-items: center; gap: 17px; } .done { font-size: 14px; }
@media (max-width: 860px) { .cols { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) and (max-height: 599px), (orientation: landscape) and (max-height: 500px) {
  .mixer, .timer { padding: 15px; } .mixer { gap: 18px; }
  .presets { flex-wrap: nowrap; margin-inline: -15px; padding: 0 15px 3px; overflow-x: auto; scrollbar-width: none; } .presets .chip { flex: none; }
  .tracks { grid-template-columns: minmax(0, 1fr); gap: 13px; } .track { grid-template-columns: 62px minmax(0, 1fr); align-items: center; } .track b { order: -1; justify-self: start; }
  .fader { max-width: none; height: 52px; border-radius: 17px; cursor: ew-resize; touch-action: pan-y; } .fill { transform: scaleX(var(--v)); transform-origin: left; } .icon { left: 16px; bottom: 50%; transform: translateY(50%); }
}
/* 手机一屏：和电脑一样是七根竖推子，推子吃掉剩下的高度；番茄钟收成一条，表盘在左 */
@media (max-width: 767px) and (min-height: 600px) {
  header { flex: none; margin-bottom: 10px; }
  .cols { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 11px; }
  .mixer { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 11px; padding: 12px 13px; }
  .presets { flex: none; flex-wrap: nowrap; gap: 8px; margin-inline: -13px; padding: 0 13px 3px; overflow-x: auto; scrollbar-width: none; } .presets .chip { flex: none; }
  .tracks { flex: 1; min-height: 0; gap: 6px; } .track { grid-template-rows: minmax(0, 1fr) auto; justify-items: stretch; gap: 6px; } .track b { font-size: 10.5px; text-align: center; white-space: nowrap; }
  .fader { height: 100%; max-width: none; border-width: 1.5px; border-radius: 14px; } .icon { bottom: 10px; width: 20px; }
  .timer { flex: none; grid-template: 'dial len' auto 'dial ctl' auto 'dial done' auto / 108px minmax(0, 1fr); align-content: center; gap: 7px 14px; padding: 11px 13px; }
  .timer > :first-child { grid-area: len; } .timer :deep(.segmented button) { padding: 0 8px; } .dial { grid-area: dial; align-self: center; width: 108px; } .dial strong { font-size: 27px; } .dial small { margin-top: 3px; font-size: 12px; }
  .ctl { grid-area: ctl; gap: 8px; } .done { grid-area: done; font-size: 12.5px; }
}
.fit-page { max-width: 72rem; margin-inline: auto; }
@media (orientation: landscape) and (max-height: 500px) {
  .fit-page { overflow: auto; }
  .page-lead { display: none; }
  .cols { grid-template-columns: minmax(0, 1fr) minmax(12rem, 38%); gap: 2vmin; align-items: start; }
  .mixer, .timer { padding: 2vmin; gap: 2vmin; min-width: 0; max-height: 76dvh; overflow: auto; }
  .presets { margin: 0; padding-inline: 0; }
  .dial { width: min(45vmin, 80%); } .dial strong { font-size: clamp(1.2rem, 7vmin, 2rem); }
  .ctl, .tracks { gap: 1vmin; } .fader { height: clamp(2rem, 9vmin, 3rem); }
}
@media (hover: hover) { .fader:hover { border-color: var(--accent); } }
</style>
