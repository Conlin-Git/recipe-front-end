<script setup lang="ts">
/**
 * 八音盒纸带：把一局棋放成一小段曲子。结算和桌子抽屉共用，只需要一条 Tape，不依赖牌桌。
 * 声音开关关着时只走纸带；默认插槽放「收进抽屉」这类外面的按钮。
 */
import { Download, Play, Square, Volume2, VolumeX } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { reducedMotion } from '../../design-system/motion'
import { play, soundOn } from '../../design-system/sound'
import { gameById } from '../../games/catalog'
import type { Tape } from '../../utils/keepsakes'
import { MusicBox } from '../../utils/musicBox'
import { inkOf, PITCHES, punch } from '../../utils/tape'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ tape: Tape; /** 打开就开始放 */ autoplay?: boolean }>()
const H = 132, GAP = 11
const song = computed(() => punch(props.tape))
/** 纸带多长：平时一秒 84 像素，步子密的局放宽一点，孔不叠在一起 */
const width = computed(() => Math.round(Math.max(song.value.total * 84, song.value.holes.length * 9)))
const y = (row: number) => H - 16 - row * GAP
const dots = computed(() => song.value.holes.map((h) => ({ x: (h.at / song.value.total) * width.value, seat: h.seat, key: h.key, rows: h.rows })))
const name = computed(() => gameById(props.tape.game)?.name ?? '这一局')
const crowd = computed(() => props.tape.names.map((who, seat) => ({ who, seat })).filter(({ seat }) => props.tape.notes.some(([s]) => s === seat)))
const marked = computed(() => props.tape.notes.some(([, , key]) => key))

const view = ref<HTMLElement | null>(null), strip = ref<SVGSVGElement | null>(null)
const playing = ref(false)
/** 减弱动态效果时纸带不滚，用这个标出放到哪一步 */
const step = ref(-1)
let box: MusicBox | null = null
let roll: Animation | null = null

function stop() {
  box?.stop()
  box = null
  roll?.cancel()
  roll = null
  playing.value = false
  step.value = -1
  if (strip.value) strip.value.style.transform = ''
}
function start() {
  stop()
  const { holes, total } = song.value, el = strip.value
  if (!holes.length || !el) return
  const still = reducedMotion()
  box = new MusicBox(holes, total, (index, delay) => {
    if (still) {
      step.value = index
      // 不滚动，只在快走出画面时翻一页
      const x = dots.value[index]!.x, w = view.value?.clientWidth ?? 320, page = Math.floor(x / (w * 0.6)) * w * 0.6
      el.style.transform = `translateX(${-page}px)`
      return
    }
    el.querySelector(`[data-i="${index}"]`)?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.75)', offset: 0.18 }, { transform: 'scale(1)' }], { duration: 380, delay, easing: 'ease-out' })
  }, stop)
  playing.value = true
  if (!still) roll = el.animate?.([{ transform: 'translateX(0)' }, { transform: `translateX(${-width.value}px)` }], { duration: total * 1000, fill: 'forwards' }) ?? null
  box.start()
}
function toggle() { if (playing.value) stop(); else start() }
watch(() => props.tape, stop)
onMounted(() => { if (props.autoplay) start() })
onBeforeUnmount(stop)

const saving = ref(false)
async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const { shareTape } = await import('../../utils/tapeImage')
    await shareTape(props.tape, name.value)
    play('stamp')
  } catch (e) { toast.error(e instanceof Error ? e.message : '图片没有做出来，再试一次') } finally { saving.value = false }
}
defineExpose({ start, stop, playing })
</script>

<template>
  <div class="tape-player" :class="{ playing }">
    <div ref="view" class="view" role="img" :aria-label="`《${name}》这一局的八音盒纸带，${tape.notes.length} 个孔，放完约 ${Math.round(song.total)} 秒`">
      <svg ref="strip" class="strip" :width="width" :height="H" :viewBox="`0 0 ${width} ${H}`" aria-hidden="true">
        <rect x=".75" y=".75" :width="width - 1.5" :height="H - 1.5" rx="4" fill="#fffdf7" stroke="#211b16" stroke-width="1.5" />
        <path :d="PITCHES.map((_, i) => `M0 ${y(i)}H${width}`).join('')" stroke="#211b16" opacity=".09" />
        <g v-for="(d, i) in dots" :key="i" :data-i="i" class="hole" :class="{ now: step === i }" stroke="#211b16" stroke-width="1.3"><circle v-for="r in d.rows" :key="r" :cx="d.x" :cy="y(r)" :r="d.key ? 5.6 : 4.4" :fill="inkOf(d.seat)" /></g>
      </svg>
      <!-- 木匣子：纸带从右边喂进来，走过梳齿就响 -->
      <svg class="case" viewBox="0 0 96 168" preserveAspectRatio="none" aria-hidden="true"><path d="M-4 3h84q9 0 9 9v144q0 9-9 9H-4Z" fill="#e2b574" stroke="#211b16" stroke-width="2.2" /><path d="M0 30q34 8 86-2M0 74q40-9 86 3M0 122q38 9 86-3" fill="none" stroke="#c98f4c" stroke-width="1.6" stroke-linecap="round" opacity=".7" /><path d="M80 5q7 0 7 8v142q0 8-7 8" fill="none" stroke="#8c6239" stroke-width="3" /></svg>
      <svg class="crank" viewBox="0 0 48 48" aria-hidden="true" stroke="#211b16" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="9" fill="#c4821a" /><path d="M24 24 39 13" stroke-width="7" /><path d="M24 24 39 13" stroke="#f6d365" stroke-width="3" /><circle cx="39" cy="13" r="5.5" fill="#d94a2b" /></svg>
      <i class="comb" aria-hidden="true" />
    </div>
    <p class="who"><span v-for="c in crowd" :key="c.seat"><i :style="{ background: inkOf(c.seat) }" />{{ c.who }}</span><span v-if="marked" class="chord"><i /><i /><i />关键一步</span></p>
    <p v-if="!soundOn" class="quiet"><VolumeX :size="14" />声音关着，只走纸带</p>
    <div class="acts">
      <UiButton :variant="playing ? 'secondary' : 'primary'" data-silent @click="toggle"><Square v-if="playing" :size="15" /><Play v-else :size="16" />{{ playing ? '停下' : '放一遍' }}</UiButton>
      <UiButton v-if="!soundOn" data-silent @click="soundOn = true"><Volume2 :size="16" />打开声音</UiButton>
      <UiButton :loading="saving" @click="save"><Download v-if="!saving" :size="16" />存成图片</UiButton>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.tape-player { --comb: 30%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.view { position: relative; height: 168px; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface-3); box-shadow: inset 0 2px 5px rgba(38, 28, 16, .16); contain: paint; }
.strip { position: absolute; left: var(--comb); top: 18px; max-width: none; } .playing .strip { will-change: transform; }
.hole { transform-box: fill-box; transform-origin: center; } .now { stroke-width: 3.4; }
.case { position: absolute; left: 0; top: 0; width: calc(var(--comb) - 7px); height: 100%; }
.crank { position: absolute; left: calc(var(--comb) / 2 - 27px); top: 60px; width: 48px; height: 48px; }
.comb { position: absolute; left: var(--comb); top: 9px; bottom: 9px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--accent); }
@media (prefers-reduced-motion: no-preference) { .playing .crank { animation: wind 1.5s linear infinite; } } @keyframes wind { to { transform: rotate(1turn); } }
.who { display: flex; flex-wrap: wrap; gap: 5px 14px; font-size: 12.5px; line-height: 1.5; } .who span { display: inline-flex; align-items: center; max-width: 100%; overflow: hidden; color: var(--text-h); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.who i { flex: none; width: 10px; height: 10px; margin-right: 6px; border: 1.2px solid var(--ink); border-radius: 50%; } .chord { color: var(--text) !important; } .chord i { width: 7px; height: 7px; margin-right: 2px; background: var(--ivory); } .chord i:last-of-type { margin-right: 6px; }
[data-theme='dark'] .who i { border-color: var(--text-faint); }
.quiet { display: flex; align-items: center; gap: 6px; font-size: 12.5px; }
.acts { display: flex; flex-wrap: wrap; gap: 9px; }
</style>
