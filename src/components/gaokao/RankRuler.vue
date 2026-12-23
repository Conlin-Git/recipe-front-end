<script setup lang="ts">
/** 位次标尺：把「冲稳保是怎么划的」画出来。横轴为位次，越靠左越难。 */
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
.track { position: relative; height: 40px; border-radius: 14px; background: repeating-linear-gradient(90deg, var(--border) 0 1px, transparent 1px 5%) , var(--surface-3); }
.zone { position: absolute; inset-block: 0; display: grid; place-items: center; background: var(--tier-soft); color: var(--tier); font-size: 15px; transition: left .34s var(--ease-spring), width .34s var(--ease-spring); }
.zone:first-child { border-radius: 14px 0 0 14px; }
.zone:nth-child(3) { border-radius: 0 14px 14px 0; }
.mark { position: absolute; bottom: 5px; width: 2px; height: 9px; border-radius: 2px; background: var(--text-h); opacity: .35; }
.me { position: absolute; top: -8px; bottom: -8px; width: 2px; border-radius: 2px; background: var(--text-h); transition: left .34s var(--ease-spring); }
.me em { position: absolute; bottom: calc(100% + 2px); left: 0; padding: 2px 9px; border-radius: 8px; background: var(--text-h); color: var(--surface); font-size: 12px; font-style: normal; font-weight: 600; white-space: nowrap; transform: translateX(-50%); font-variant-numeric: tabular-nums; }
figcaption { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-top: 18px; font-size: 13px; }
figcaption b { margin-right: 8px; color: var(--tier); }
.blank { padding-top: 4px; } .blank .track { opacity: .7; }
</style>
