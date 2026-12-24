<script setup lang="ts">
/**
 * 剪报：拖着小剪刀沿虚线走一圈，咔嚓咔嚓剪过的地方变成毛边、掉几片纸屑；剪满一圈，纸片弹起来，贴上两段和纸胶带，就能存图。
 * 手一离纸边太远剪刀就停下，回到剪刀上接着剪。键盘用右方向键往前剪，也可以让它自己剪完。
 */
import { Download } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { saveBlob } from '../../api/gaokao'
import { trackAct } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { holdToSave } from '../../design-system/wechat'
import { freshSeed } from '../../games/core/rng'
import { layClipping, MARGIN, pasteClipping, ragged, SNIP, track, type Clipping } from '../../utils/clipping'
import BaseDialog from '../common/BaseDialog.vue'
import '../ui/handIconsMore'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ clipping: Clipping; name: string }>()
const emit = defineEmits<{ close: [] }>()
const calm = reducedMotion(), seed = freshSeed()
const stage = ref<HTMLElement | null>(null)
const paper = ref<HTMLElement | null>(null)
const failed = ref('')
const sheet = ref<HTMLCanvasElement | null>(null)
/** 剪刀走的那个框，坐标和画布一致，由 SVG 的 viewBox 缩放 */
const box = computed(() => ({ w: (sheet.value?.width ?? 1) - MARGIN * 2, h: (sheet.value?.height ?? 1) - MARGIN * 2 }))
const road = computed(() => track(box.value.w, box.value.h))
const cut = ref(0)
const done = computed(() => cut.value >= road.value.long)
const blade = computed(() => road.value.at(cut.value))
/** 合一下、张一下 */
const open = computed(() => (done.value ? 0 : Math.abs(((cut.value / SNIP) % 1) - 0.5) * 2))
const line = (points: Array<[number, number]>) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const rest = computed(() => { const { w, h } = box.value; return [cut.value, w, w + h, 2 * w + h, road.value.long].filter((d, i) => !i || d > cut.value).map((d) => { const p = road.value.at(d); return `${p.x},${p.y}` }).join(' ') })
const torn = computed(() => line(ragged(box.value.w, box.value.h, seed, 0, cut.value)))
/** 剪下来以后，外面那圈纸边不要了 */
const shape = computed(() => {
  if (!done.value || !sheet.value) return undefined
  const { width, height } = sheet.value
  return `polygon(${ragged(box.value.w, box.value.h, seed).map(([x, y]) => `${(((x + MARGIN) / width) * 100).toFixed(2)}% ${(((y + MARGIN) / height) * 100).toFixed(2)}%`).join(', ')})`
})

let gone = false
onMounted(async () => {
  try {
    const next = await layClipping(props.clipping)
    if (!gone) sheet.value = next
  } catch (e) { failed.value = e instanceof Error ? e.message : '剪报没有排出来' }
})
const vSheet = { mounted: (el: HTMLElement) => { if (sheet.value) el.append(sheet.value) } }

// ---- 剪 ----
let holding = false
function toPaper(e: PointerEvent) { const r = paper.value!.getBoundingClientRect(), k = sheet.value!.width / r.width; return { x: (e.clientX - r.left) * k - MARGIN, y: (e.clientY - r.top) * k - MARGIN, k } }
function grab(e: PointerEvent) { if (done.value || e.button > 0) return; stopAuto(); holding = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); vibrate(5) }
function drag(e: PointerEvent) { if (!holding || done.value) return; const p = toPaper(e); advance(road.value.follow(cut.value, p.x, p.y, 90 * p.k, 56 * p.k)) }
const drop = () => { holding = false }
function advance(to: number) {
  if (to <= cut.value) return
  const before = Math.floor(cut.value / SNIP), end = to >= road.value.long - 14
  cut.value = end ? road.value.long : to
  if (Math.floor(cut.value / SNIP) > before) { play('snip'); if (before % 2) scrap() }
  if (end) finish()
}
function finish() {
  holding = false
  stopAuto()
  play('pop')
  vibrate([10, 30, 16])
  trackAct('clip')
  // 剪刀和「帮我剪完」这时都没了：焦点交给保存，不然弹窗收不到 Esc
  void nextTick(() => (keep.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true }))
}
const keep = ref<InstanceType<typeof UiButton> | null>(null)
/** 掉两片三角纸屑 */
function scrap() {
  if (calm || document.hidden || !stage.value || !paper.value || !sheet.value) return
  const r = paper.value.getBoundingClientRect(), s = stage.value.getBoundingClientRect(), k = r.width / sheet.value.width, p = blade.value
  for (let i = 0; i < 2; i++) {
    const bit = document.createElement('i'), size = 5 + Math.random() * 6
    bit.className = 'scrap'
    Object.assign(bit.style, { left: `${r.left - s.left + (p.x + MARGIN) * k}px`, top: `${r.top - s.top + (p.y + MARGIN) * k}px`, width: `${size}px`, height: `${size}px` })
    stage.value.append(bit)
    const dx = (Math.random() - 0.5) * 60
    bit.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${70 + Math.random() * 60}px) rotate(${dx * 6}deg)`, opacity: 0 }], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.3,.2,.7,1)' }).finished.then(() => bit.remove(), () => bit.remove())
  }
}
let frame = 0
function stopAuto() { cancelAnimationFrame(frame); frame = 0 }
function auto() {
  if (frame || done.value) return
  if (calm) return advance(road.value.long)
  let last = performance.now()
  const step = (now: number) => { frame = requestAnimationFrame(step); advance(cut.value + ((now - last) / 1600) * road.value.long); last = now }
  frame = requestAnimationFrame(step)
}
function key(e: KeyboardEvent) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown') return; e.preventDefault(); advance(cut.value + SNIP * 1.5) }
onBeforeUnmount(() => { gone = true; stopAuto() })

const saving = ref(false)
async function save() {
  if (!sheet.value || saving.value) return
  saving.value = true
  try { const blob = await pasteClipping(sheet.value, seed); if (!(await holdToSave(blob, props.name))) saveBlob(blob, `${props.name}.png`); play('seal', 0.6) } catch (e) { toast.error(e instanceof Error ? e.message : '没有存成，请重试') } finally { saving.value = false }
}
</script>

<template>
  <BaseDialog open icon="scissors" title="剪报" @close="emit('close')">
    <p v-if="failed" class="tip">{{ failed }}</p>
    <div v-else-if="!sheet" class="skeleton wait" role="status" aria-label="正在排版" />
    <div v-else ref="stage" class="clip-stage" :class="{ done }">
      <div ref="paper" class="clip-paper" :style="{ '--ratio': sheet.width / sheet.height, aspectRatio: `${sheet.width} / ${sheet.height}` }">
        <div v-sheet class="clip-sheet" :style="{ clipPath: shape }" />
        <svg v-if="!done" class="clip-track" :viewBox="`${-MARGIN} ${-MARGIN} ${sheet.width} ${sheet.height}`" aria-hidden="true"><polyline class="dash" :points="rest" /><polyline class="torn" :points="torn" /></svg>
        <button v-if="!done" type="button" class="scissors" data-silent :style="{ left: `${((blade.x + MARGIN) / sheet.width) * 100}%`, top: `${((blade.y + MARGIN) / sheet.height) * 100}%`, '--turn': `${blade.angle}deg`, '--open': `${6 + open * 17}deg` }" role="slider" aria-label="剪刀，拖着沿虚线剪一圈" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round((cut / road.long) * 100)" @pointerdown="grab" @pointermove="drag" @pointerup="drop" @pointercancel="drop" @keydown="key">
          <svg viewBox="-22 -22 44 44" aria-hidden="true" stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><g class="arm up"><path d="M-4 0 18-3.500 19-1.500-2 2.500Z" fill="#e7decb" /><circle cx="-11" cy="5.500" r="5" fill="none" stroke="#d94a2b" stroke-width="3.400" /><path d="m-7 3 4-2" /></g><g class="arm down"><path d="M-4 0 18 3.500 19 1.500-2-2.500Z" fill="#fffdf7" /><circle cx="-11" cy="-5.500" r="5" fill="none" stroke="#d94a2b" stroke-width="3.400" /><path d="m-7-3 4 2" /></g><circle r="1.800" fill="#c4821a" /></svg>
        </button>
        <template v-if="done"><i class="tape a" aria-hidden="true" /><i class="tape b" aria-hidden="true" /></template>
      </div>
    </div>
    <template #footer><div class="clip-foot"><span class="said" role="status">{{ done ? '剪好啦' : '' }}</span><p>{{ done ? '剪好啦，已经贴上和纸胶带' : cut ? `剪了 ${Math.round((cut / road.long) * 100)}%` : '拖着剪刀沿虚线走一圈' }}</p><UiButton v-if="!done" size="sm" :disabled="!sheet" @click="auto">帮我剪完</UiButton><UiButton v-else ref="keep" variant="primary" :loading="saving" @click="save"><Download :size="16" />保存剪报</UiButton></div></template>
  </BaseDialog>
</template>

<style scoped>
.wait { height: 340px; }
.clip-stage { position: relative; display: grid; place-items: center; padding: 14px 10px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.clip-paper { position: relative; width: min(100%, 330px, calc(56dvh * var(--ratio))); filter: drop-shadow(0 4px 8px rgba(38, 28, 16, .22)); transition: transform .42s var(--ease-spring), filter .3s; } .clip-stage.done .clip-paper { filter: drop-shadow(0 14px 18px rgba(38, 28, 16, .34)); transform: rotate(-1.6deg) scale(1.03); }
.clip-sheet :deep(canvas) { width: 100%; height: auto; }
.clip-track { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } .dash { fill: none; stroke: #c23c20; stroke-width: 2.6; stroke-dasharray: 11 8; } .torn { fill: none; stroke: #8a7a66; stroke-width: 2.4; stroke-linejoin: bevel; }
.scissors { position: absolute; width: 52px; height: 52px; margin: -26px; padding: 0; border: 0; border-radius: 50%; background: radial-gradient(closest-side, #fffdf7e6 62%, transparent); cursor: grab; touch-action: none; } .scissors:active { cursor: grabbing; } .scissors svg { width: 44px; height: 44px; margin: 4px; transform: rotate(var(--turn)); transition: transform .16s; overflow: visible; }
.up { transform: rotate(calc(var(--open) * -1)); } .down { transform: rotate(var(--open)); }
.clip-stage :deep(.scrap) { position: absolute; background: #fffaf0; clip-path: polygon(0 20%, 100% 0, 55% 100%); filter: drop-shadow(0 1px 1px #0004); pointer-events: none; }
.tape { position: absolute; width: 27%; height: 21px; top: 0; animation: tape-on .32s var(--ease-spring) both; } .tape.a { left: -5%; --t: -34deg; background: repeating-linear-gradient(90deg, #fffdf73d 0 4px, transparent 4px 10px), #d94a2b75; } .tape.b { right: -5%; --t: 33deg; background: repeating-linear-gradient(90deg, #fffdf73d 0 4px, transparent 4px 10px), #e6ae4785; animation-delay: .13s; } @keyframes tape-on { from { opacity: 0; transform: rotate(var(--t)) scale(1.5); } to { transform: rotate(var(--t)); } }
.said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.clip-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; } .clip-foot p, .tip { font-size: 13.5px; }
</style>
