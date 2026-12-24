<script setup lang="ts">
/** 木质位次标尺：把「冲稳保是怎么划的」画在一把尺子上。横轴为位次，越靠左越难。 */
import { computed } from 'vue'
import { fmt, tierRange } from '../../utils/gaokao'

const props = defineProps<{ rank?: number | null; marks?: Array<{ rank: number; label: string }> }>()
const view = computed(() => {
  if (!props.rank || props.rank < 1) return null
  const r = tierRange(props.rank)
  const lo = r.from * 0.9, hi = r.safe * 1.06
  // 对数刻度：前段名次更密，视觉上与实际竞争强度一致
  const x = (v: number) => Math.min(100, Math.max(0, ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * 100))
  return {
    me: x(props.rank),
    zones: [
      { key: '冲', from: x(r.from), to: x(props.rank), a: r.from, b: props.rank },
      { key: '稳', from: x(props.rank), to: x(r.steady), a: props.rank, b: r.steady },
      { key: '保', from: x(r.steady), to: x(r.safe), a: r.steady, b: r.safe },
    ],
    marks: (props.marks ?? []).filter((m) => m.rank >= lo && m.rank <= hi).slice(0, 40).map((m) => ({ ...m, x: x(m.rank) })),
  }
})
</script>

<template>
  <figure class="ruler" :class="{ blank: !view }">
    <div class="track">
      <template v-if="view">
        <span v-for="z in view.zones" :key="z.key" class="zone" :class="`tier-${z.key}`" :style="{ left: `${z.from}%`, width: `${z.to - z.from}%` }"><b>{{ z.key }}</b></span>
        <i v-for="m in view.marks" :key="m.label + m.rank" class="mark" :style="{ left: `${m.x}%` }" :title="`${m.label} ${fmt(m.rank)}`" />
        <span class="me" :style="{ left: `${view.me}%` }"><em>你 {{ fmt(rank) }}</em></span>
      </template>
    </div>
    <figcaption v-if="view">
      <span v-for="z in view.zones" :key="z.key" :class="`tier-${z.key}`"><b>{{ z.key }}</b><span class="num">{{ fmt(z.a) }} – {{ fmt(z.b) }}</span></span>
    </figcaption>
    <figcaption v-else>填写位次后，这里会画出你的冲、稳、保区间</figcaption>
  </figure>
</template>

<style scoped>
.ruler { margin: 0; padding-top: 48px; }
.track { position: relative; height: 44px; overflow: visible; border: 1.8px solid var(--ink); border-radius: 7px; background: repeating-linear-gradient(90deg, rgba(33, 27, 22, .55) 0 1.2px, transparent 1.2px 10%) 0 0 / 100% 12px no-repeat, repeating-linear-gradient(90deg, rgba(33, 27, 22, .4) 0 1px, transparent 1px 2%) 0 0 / 100% 7px no-repeat, repeating-linear-gradient(2deg, transparent 0 7px, rgba(140, 98, 57, .16) 7px 8px), var(--wood); box-shadow: 0 3px 0 var(--wood-dark); }
[data-theme='dark'] .track { filter: brightness(.86); }
.zone { position: absolute; inset-block: 0; display: grid; place-items: end center; padding-bottom: 8px; border-right: 1.5px dashed rgba(33, 27, 22, .45); background: color-mix(in srgb, var(--tier-solid) 34%, transparent); color: #211b16; font-size: 14px; font-weight: 900; line-height: 1.2; transition: left .34s var(--ease-spring), width .34s var(--ease-spring); }
.zone:first-child { border-radius: 5px 0 0 5px; }
.zone:nth-child(3) { border-right: 0; border-radius: 0 5px 5px 0; }
.mark { position: absolute; bottom: 0; width: 2px; height: 6px; border-radius: 2px; background: #211b16; opacity: .4; }
.me { position: absolute; z-index: 1; top: -8px; bottom: -8px; width: 9px; margin-left: -4.5px; border: 1.6px solid #211b16; border-radius: 4px; background: linear-gradient(180deg, #f6d365, #c4821a); box-shadow: 0 2px 0 #8f5c0d; transition: left .34s var(--ease-spring); }
.me em { position: absolute; bottom: calc(100% + 3px); left: 50%; padding: 2px 9px; border-radius: 8px; background: #211b16; color: #fffdf7; font-size: 12px; font-style: normal; font-weight: 600; white-space: nowrap; transform: translateX(-50%); font-variant-numeric: tabular-nums; }
figcaption { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-top: 18px; font-size: 13px; }
figcaption b { margin-right: 8px; color: var(--tier); }
.blank { padding-top: 4px; } .blank .track { opacity: .7; }
</style>
