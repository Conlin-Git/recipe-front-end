<script setup lang="ts">
/** 牌面效果图标。mini 只画最主要的一项，用在城市里叠放的小牌上。 */
import { Crown } from 'lucide-vue-next'
import { computed } from 'vue'
import type { Card, Color, GuildId } from './data'
import Glyph from './Glyph.vue'
import { INK } from './icons'

const props = defineProps<{ card: Card; mini?: boolean }>()
const GUILD_INK: Record<GuildId, Array<Color | 'wonder' | 'coin'>> = { trade: ['yellow'], ships: ['brown', 'gray'], judges: ['blue'], science: ['green'], tactics: ['red'], builders: ['wonder'], lenders: ['coin'] }
type Part = { kind: 'glyph'; name: string; n?: number } | { kind: 'any'; list: string[] } | { kind: 'fixed'; list: string[] } | { kind: 'sci'; name: string } | { kind: 'gold'; n: number } | { kind: 'per'; n: number; ink: string } | { kind: 'guild'; inks: string[]; coin: boolean } | { kind: 'points'; n: number }
const inkOf = (c: Color | 'wonder' | 'coin') => (c === 'wonder' ? '#e8d6a8' : c === 'coin' ? '#ecb94f' : INK[c])
const parts = computed<Part[]>(() => {
  const c = props.card, list: Part[] = []
  if (c.guild) list.push({ kind: 'guild', inks: GUILD_INK[c.guild].map(inkOf), coin: false })
  c.makes?.forEach((n, r) => { if (n) list.push(...(props.mini ? [{ kind: 'glyph' as const, name: `r${r}`, n }] : Array.from({ length: n }, () => ({ kind: 'glyph' as const, name: `r${r}` })))) })
  if (c.any) list.push({ kind: 'any', list: c.any === 'raw' ? ['r0', 'r1', 'r2'] : ['r3', 'r4'] })
  if (c.fixed.length) list.push({ kind: 'fixed', list: c.fixed.map((r) => `r${r}`) })
  if (c.shield) list.push(...(props.mini ? [{ kind: 'glyph' as const, name: 'shield', n: c.shield }] : Array.from({ length: c.shield }, () => ({ kind: 'glyph' as const, name: 'shield' }))))
  if (c.sci !== null) list.push({ kind: 'sci', name: `s${c.sci}` })
  if (c.gain) list.push({ kind: 'gold', n: c.gain })
  if (c.per) list.push({ kind: 'per', n: c.per.coins, ink: inkOf(c.per.of) })
  if (c.points) list.push({ kind: 'points', n: c.points })
  return props.mini ? list.slice(0, 1) : list
})
</script>

<template>
  <span class="fx" :class="{ mini }">
    <template v-for="(p, i) in parts" :key="i">
      <span v-if="p.kind === 'glyph'" class="one"><Glyph :name="p.name" /><b v-if="p.n && p.n > 1">{{ p.n }}</b></span>
      <span v-else-if="p.kind === 'any'" class="any"><Glyph v-for="g in p.list" :key="g" :name="g" /></span>
      <span v-else-if="p.kind === 'fixed'" class="fix"><Glyph v-for="g in p.list" :key="g" :name="g" /><i v-if="!mini">1</i></span>
      <span v-else-if="p.kind === 'sci'" class="sci"><Glyph :name="p.name" /></span>
      <span v-else-if="p.kind === 'gold'" class="gold"><Glyph name="coin" /><b>{{ p.n }}</b></span>
      <span v-else-if="p.kind === 'per'" class="gold"><Glyph name="coin" /><b>{{ p.n }}</b><i class="dot" :style="{ background: p.ink }" /></span>
      <span v-else-if="p.kind === 'guild'" class="guild"><Crown :stroke-width="2.4" /><i v-for="ink in p.inks" :key="ink" class="dot" :style="{ background: ink }" /></span>
      <span v-else class="vp">{{ p.n }}</span>
    </template>
  </span>
</template>

<style scoped>
.fx { display: inline-flex; align-items: center; justify-content: center; gap: .14em; font-style: normal; line-height: 1; }
.fx > * { display: inline-flex; align-items: center; }
.one b, .gold b { margin-left: .06em; color: var(--ivory); font-size: max(11px, .72em); font-weight: 800; text-shadow: 0 1px 1.5px #211b16b3; }
.any { padding: .06em .12em; border-radius: .3em; background: #fff3da59; font-size: .74em; }
.any > * + * { margin-left: -.12em; }
.fix i { display: grid; place-items: center; width: 1em; height: 1em; margin-left: -.18em; border-radius: 50%; background: #ecb94f; color: #3a2606; box-shadow: 0 0 0 1px var(--ink); font-size: max(11px, .66em); font-style: normal; font-weight: 800; }
.sci { justify-content: center; width: 1.24em; height: 1.24em; border-radius: 50%; background: radial-gradient(circle, #f3cf7d 62%, #d39a34 64%); color: var(--ink); font-size: .9em; box-shadow: 0 0 0 .07em var(--ink); }
.sci :deep(svg) { width: .88em; height: .88em; }
.dot { width: .5em; height: .62em; margin-left: .12em; border-radius: .14em; box-shadow: 0 0 0 .08em var(--ivory), 0 0 0 .14em var(--ink); }
.guild { color: #fbe3a2; } .guild :deep(svg) { width: .95em; height: .95em; }
.vp { justify-content: center; min-width: 1.18em; height: 1.18em; padding: 0 .16em; border-radius: .34em .34em .6em .6em; background: #fdf3d6; color: #3a2606; font-size: max(11px, .82em); font-weight: 800; box-shadow: 0 0 0 .07em var(--ink), inset 0 0 0 .1em #d9a94a; }
.mini .any :deep(svg):nth-child(n + 3) { display: none; }
</style>
