<script setup lang="ts">
/**
 * 首玩三步引导：高亮 data-tour="step-N" 的区域并配一个气泡。只挡视线不挡操作，可以边看边玩。
 * 第一次进入自动出现，看完或跳过后记在本机；规则弹窗里可以重播。
 */
import { ChevronRight } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { TourStep } from '../../games/core/registry'

const props = withDefaults(defineProps<{ id: string; steps: TourStep[]; /** 第一次进入时自动播放 */ auto?: boolean }>(), { auto: true })
const step = ref(-1)
const open = computed(() => step.value >= 0 && step.value < props.steps.length)
const spot = ref<{ x: number; y: number; w: number; h: number } | null>(null)
const bubble = ref<HTMLElement | null>(null)
const place = ref({ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' })
const key = `afu_tour_${props.id}`
let timer: ReturnType<typeof setTimeout> | undefined
let tracker: ReturnType<typeof setInterval> | undefined

const seen = () => { try { return localStorage.getItem(key) === '1' } catch { return true } }
function finish() { step.value = -1; try { localStorage.setItem(key, '1') } catch { /* 不可写时下次还会出现 */ } }
function next() { if (step.value + 1 < props.steps.length) step.value++; else finish() }
function start() { clearTimeout(timer); step.value = 0 }

/** 同一步可能有多个候选位置（手机上收在标签页里），取第一个看得见的 */
function measure() {
  if (!open.value) return
  const el = [...document.querySelectorAll(`[data-tour="step-${step.value + 1}"]`)].find((x) => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight })
  const box = bubble.value?.getBoundingClientRect()
  if (!el || !box) { spot.value = null; place.value = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }; return }
  const r = el.getBoundingClientRect(), gap = 14
  spot.value = { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }
  const height = bubble.value!.offsetHeight, width = bubble.value!.offsetWidth
  const top = r.bottom + gap + height < innerHeight - 8 ? r.bottom + gap : r.top - gap - height > 8 ? r.top - gap - height : Math.max(8, innerHeight - height - 20)
  place.value = { left: `${Math.max(12, Math.min(innerWidth - width - 12, r.left + r.width / 2 - width / 2))}px`, top: `${top}px`, transform: 'none' }
}
watch(step, () => {
  clearInterval(tracker)
  if (!open.value) { spot.value = null; return }
  void nextTick(measure)
  // 棋盘有入场动画，位置会变，持续跟随
  tracker = setInterval(measure, 200)
})
function onKey(e: KeyboardEvent) { if (open.value && e.key === 'Escape') finish() }
onMounted(() => { addEventListener('keydown', onKey); if (props.auto && props.steps.length && !seen()) timer = setTimeout(start, 900) })
onBeforeUnmount(() => { clearTimeout(timer); clearInterval(tracker); removeEventListener('keydown', onKey) })
defineExpose({ start })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="tour">
      <i v-if="spot" class="spot" :style="{ left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px`, height: `${spot.h}px` }" />
      <section ref="bubble" class="bubble" role="dialog" aria-live="polite" aria-label="新手引导" :style="place">
        <header><span class="no num">{{ step + 1 }}</span><b>{{ steps[step]!.title }}</b></header>
        <p>{{ steps[step]!.text }}</p>
        <footer><span class="dots" aria-hidden="true"><i v-for="(_, i) in steps" :key="i" :class="{ on: i === step }" /></span><button type="button" class="skip" @click="finish">跳过</button><button type="button" class="go press" @click="next">{{ step + 1 < steps.length ? '下一步' : '开始玩' }}<ChevronRight v-if="step + 1 < steps.length" :size="15" /></button></footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.tour { position: fixed; z-index: 90; inset: 0; pointer-events: none; }
.spot { position: absolute; border: 2px solid var(--accent); border-radius: 16px; box-shadow: 0 0 0 200vmax rgba(8, 12, 24, .42), 0 0 0 5px var(--accent-bg); transition: left .3s var(--ease-out), top .3s var(--ease-out), width .3s var(--ease-out), height .3s var(--ease-out); }
.bubble { position: absolute; width: min(320px, calc(100vw - 24px)); padding: 16px 18px 14px; border: 1px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-3); pointer-events: auto; animation: rise .34s var(--ease-spring); }
@keyframes rise { from { opacity: 0; scale: .94; } }
header { display: flex; align-items: center; gap: 10px; } header b { color: var(--text-h); font-size: 15.5px; }
.no { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--accent-solid); color: #fff; font-size: 13px; font-weight: 700; }
p { margin: 8px 0 14px; font-size: 14px; line-height: 1.7; }
footer { display: flex; align-items: center; gap: 6px; }
.dots { flex: 1; display: flex; gap: 6px; } .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--surface-3); transition: background-color .2s; } .dots .on { background: var(--accent); }
.skip, .go { min-height: 40px; border: 0; border-radius: 11px; font-size: 13.5px; } .skip { padding: 0 12px; background: none; color: var(--text); }
.go { display: inline-flex; align-items: center; gap: 3px; padding: 0 16px; background: var(--accent-solid); color: #fff; font-weight: 600; }
</style>
