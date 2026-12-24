<script setup lang="ts">
/**
 * 木质游标直尺：换算分数用的滑块。滑过批次线、特控线时有轻微的磁吸停顿和一声清脆的滴答。
 * 刻度只画接口给的真实分数线，没有的不标。
 */
import { computed } from 'vue'
import { play, vibrate } from '../../design-system/sound'

const props = defineProps<{ min: number; max: number; label: string; marks: Array<{ value: number; name: string }> }>()
const model = defineModel<number>({ required: true })
const at = (v: number) => ((v - props.min) / Math.max(1, props.max - props.min)) * 100
const ticks = computed(() => { const step = props.max - props.min > 400 ? 50 : 20, first = Math.ceil(props.min / step) * step; return Array.from({ length: Math.max(0, Math.floor((props.max - first) / step) + 1) }, (_, i) => first + i * step).filter((v) => at(v) > 2.5 && at(v) < 97.5) })
const lines = computed(() => props.marks.filter((m) => m.value > props.min && m.value < props.max))
/** 刚停在哪条线上：得先离开它才会再次吸住，否则永远拖不走 */
let held: number | null = null
function slide(e: Event) {
  const el = e.target as HTMLInputElement, raw = Number(el.value)
  const near = lines.value.find((m) => Math.abs(m.value - raw) <= 2)
  if (held !== null && Math.abs(raw - held) > 3) held = null
  if (near && held === null) {
    held = near.value
    model.value = near.value
    el.value = String(near.value)
    play('ceramic', 2)
    vibrate(12)
    return
  }
  if (raw === model.value) return
  model.value = raw
  play('tick', (raw - props.min) % 10 === 0 ? 5 : 1)
}
</script>

<template>
  <div class="ruler">
    <div class="wood" aria-hidden="true">
      <i v-for="t in ticks" :key="t" class="tick" :style="{ left: `${at(t)}%` }"><small class="num">{{ t }}</small></i>
      <b v-for="(m, i) in lines" :key="m.name" class="mark" :class="{ low: i % 2 }" :style="{ left: `${at(m.value)}%` }"><small>{{ m.name }}</small></b>
    </div>
    <input type="range" :min="min" :max="max" :value="model" :aria-label="label" :aria-valuetext="`${model} 分`" @input="slide" />
  </div>
</template>

<style scoped>
.ruler { position: relative; margin: 26px 0 18px; padding-bottom: 8px; }
.wood { position: relative; height: 46px; margin: 0 11px; border: 1.8px solid var(--ink); border-radius: 6px; background: repeating-linear-gradient(90deg, rgba(33, 27, 22, .5) 0 1px, transparent 1px 2%) 0 0 / 100% 8px no-repeat, linear-gradient(180deg, transparent 60%, rgba(140, 98, 57, .3)), repeating-linear-gradient(2deg, transparent 0 7px, rgba(140, 98, 57, .16) 7px 8px), var(--wood); box-shadow: 0 3px 0 var(--wood-dark); }
[data-theme='dark'] .wood { filter: brightness(.84); }
.tick { position: absolute; top: 0; width: 1.5px; height: 15px; background: var(--ink); font-style: normal; } .tick small { position: absolute; top: 15px; left: 50%; color: #4a3520; font-size: 10px; font-weight: 700; transform: translateX(-50%); }
.mark { position: absolute; top: -9px; bottom: -3px; width: 2px; background: #d94a2b; } .mark small { position: absolute; bottom: calc(100% - 1px); left: 50%; padding: 1px 6px; border-radius: 5px; background: #d94a2b; color: #fffdf7; font-size: 10px; font-weight: 700; line-height: 1.4; white-space: nowrap; transform: translateX(-50%); } /* 两条线挨得近时一上一下，名字不打架 */
.mark.low { top: -3px; bottom: -9px; background: #2d6699; } .mark.low small { top: calc(100% - 1px); bottom: auto; background: #2d6699; }
input { position: absolute; inset: 0 0 8px; width: 100%; height: 46px; margin: 0; background: none; appearance: none; -webkit-appearance: none; touch-action: pan-y; cursor: grab; } input:active { cursor: grabbing; }
/* 黄铜游标 */
input::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 58px; border: 2px solid var(--ink); border-radius: 6px; background: linear-gradient(90deg, transparent 9px, #d94a2b 9px 11px, transparent 11px), linear-gradient(180deg, #f6d365, #c4821a); box-shadow: 0 3px 0 #8f5c0d, 0 6px 10px -3px rgba(38, 28, 16, .5); } input::-moz-range-thumb { width: 18px; height: 54px; border: 2px solid var(--ink); border-radius: 6px; background: linear-gradient(90deg, transparent 7px, #d94a2b 7px 9px, transparent 9px), linear-gradient(180deg, #f6d365, #c4821a); }
</style>
