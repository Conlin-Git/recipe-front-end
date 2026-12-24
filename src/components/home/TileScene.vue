<script setup lang="ts">
/**
 * 首页四块磁贴里的小场景，画面跟着真实数据变：上次玩的那款、菜谜猜没猜、志愿表里冲稳保各几所。
 * 平时不动，指过来、按下去才动一下，首页上循环的东西已经够多了。
 */
import { computed, ref, watch } from 'vue'
import type { RoomKind } from '../../games/catalog'

const props = defineProps<{
  scene: 'games' | 'kitchen' | 'gaokao' | 'chat'
  /** 上次玩的游戏，没有就画一把牌 */
  game?: RoomKind | null
  /** 今天的菜谜猜完了：锅盖掀开 */
  solved?: boolean
  /** 冲、稳、保各几所 */
  tiers?: readonly [number, number, number]
}>()
/** 封面的地址表用到才下载，没下完先画牌 */
const cover = ref('')
watch(() => props.game, async (kind) => {
  if (!kind) { cover.value = ''; return }
  const art = await import('../games/GameArt.vue').catch(() => null)
  if (kind === props.game) cover.value = art?.coverUrl(kind) ?? ''
}, { immediate: true })
/** 柱子按数量长高，最多的那根顶格；一所都没填时三根一样矮 */
const bars = computed(() => {
  const n = props.tiers ?? [0, 0, 0], top = Math.max(1, ...n)
  return n.map((count, i) => ({ h: 24 + (count / top) * 52, x: 46 + i * 38, fill: ['#c4821a', '#2d7353', '#2d6699'][i], label: '冲稳保'[i] }))
})
const INK = '#211b16'
</script>

<template>
  <span class="scene" :class="[scene, { covered: cover && scene === 'games' }]" aria-hidden="true">
    <img v-if="scene === 'games' && cover" :src="cover" alt="" draggable="false" decoding="async" />
    <svg v-else viewBox="0 0 240 158" preserveAspectRatio="xMidYMax slice" :stroke="INK" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <template v-if="scene === 'games'">
        <ellipse cx="120" cy="132" rx="104" ry="30" fill="#2d7353" stroke-width="1.600" /><ellipse cx="120" cy="130" rx="90" ry="23" fill="none" stroke="#f6d365" stroke-width="1.300" stroke-dasharray="5 5" />
        <g class="lift"><rect x="70" y="44" width="46" height="66" rx="6" fill="#2d6699" transform="rotate(-16 93 110)" /><rect x="97" y="38" width="46" height="66" rx="6" fill="#fffdf7" /><rect x="124" y="44" width="46" height="66" rx="6" fill="#d94a2b" transform="rotate(16 147 110)" /><path d="m120 58 9 13-9 13-9-13Z" fill="#d94a2b" stroke-width="1.500" /></g>
        <rect x="164" y="104" width="25" height="25" rx="6" fill="#e2b574" transform="rotate(-10 176 116)" /><g fill="#211b16" stroke="none"><circle cx="171" cy="112" r="2.200" /><circle cx="177" cy="117" r="2.200" /><circle cx="183" cy="122" r="2.200" /></g>
      </template>
      <template v-else-if="scene === 'kitchen'">
        <path d="M-4 126h248v36H-4Z" fill="#e2b574" /><path d="M20 140h46M96 147h64M190 139h34" stroke="#c98f4c" stroke-width="1.600" />
        <path class="puff" d="M98 34q-7-8 0-15t0-13M120 32q-7-8 0-15t0-13M142 34q-7-8 0-15t0-13" fill="none" stroke="#b9ad9b" stroke-width="3" />
        <path d="M58 80H44v13h15M182 80h14v13h-15" fill="none" stroke-width="4" /><path d="M66 70h108l-7 48q-1 7-9 7H82q-8 0-9-7Z" fill="#2d7353" />
        <template v-if="solved"><ellipse cx="120" cy="70" rx="54" ry="9" fill="#a63218" /><g stroke-width="1.500"><circle cx="100" cy="68" r="6" fill="#ef8f4a" /><circle cx="122" cy="66" r="6.500" fill="#fffdf7" /><path d="M134 70q8-9 15-2-6 7-15 2Z" fill="#52b386" /></g><g transform="rotate(24 176 44)"><path d="M126 60q0-11 11-11h78q11 0 11 11Z" fill="#52b386" /><path d="M169 49q0-7 7-7t7 7" fill="#f6d365" /></g></template>
        <g v-else class="lift"><path d="M58 69q0-11 11-11h102q11 0 11 11Z" fill="#52b386" /><path d="M112 58q0-8 8-8t8 8" fill="#f6d365" /></g>
        <path v-if="!solved" d="M111 88q1-9 10-9 10 0 10 8 0 6-9 9v5M122 109h.1" fill="none" stroke="#fffdf7" stroke-width="4.500" />
        <path v-else d="m106 95 10 10 18-20" fill="none" stroke="#fffdf7" stroke-width="5" />
      </template>
      <template v-else-if="scene === 'gaokao'">
        <path d="M-4 128h248v34H-4Z" fill="#cfe0ee" /><path d="M24 128h134" />
        <g v-for="(b, i) in bars" :key="i"><rect class="bar" :x="b.x" :y="128 - b.h" width="34" :height="b.h" rx="3" :fill="b.fill" :style="{ '--i': i }" /><text :x="b.x + 17" y="121" text-anchor="middle" font-size="15" font-weight="900" fill="#fffdf7" stroke="none">{{ b.label }}</text></g>
        <g class="flag"><path d="M186 128V66" stroke-width="3" /><path d="M187 67q18-9 33 0v22q-15-9-33 0Z" fill="#f6d365" /></g>
        <g class="gown" stroke-width="1.600"><path d="m22 46 24-10 24 10-24 10Z" fill="#4a4037" /><path d="M34 52v9q12 7 24 0v-9" fill="#4a4037" /><path d="M66 48v13" /><circle cx="66" cy="63" r="2.600" fill="#f6d365" /></g>
      </template>
      <template v-else>
        <path d="M-4 130h248v32H-4Z" fill="#f3d3dc" />
        <g class="lift"><path d="m84 68 5-27 21 16M140 68l-5-27-21 16" fill="#f7d7b5" /><circle cx="112" cy="92" r="40" fill="#fff3e0" /><rect x="106" y="58" width="12" height="12" rx="2.500" fill="#d94a2b" stroke="none" transform="rotate(-6 112 64)" /><g fill="#f497b0" stroke="none" opacity=".65"><ellipse cx="88" cy="101" rx="7" ry="4" /><ellipse cx="136" cy="101" rx="7" ry="4" /></g><g :fill="INK" stroke="none"><circle cx="97" cy="90" r="5" /><circle cx="127" cy="90" r="5" /></g><g fill="#fffdf7" stroke="none"><circle cx="99" cy="88" r="1.700" /><circle cx="129" cy="88" r="1.700" /></g><path d="M105 103q3.500 5 7 0 3.500 5 7 0" fill="none" /></g>
        <path d="M168 30h46q9 0 9 9v17q0 9-9 9h-31l-13 11 3-11h-5q-9 0-9-9V39q0-9 9-9Z" fill="#fffdf7" /><path d="M170 43h40M170 53h25" stroke="#d6cab4" stroke-width="3.400" />
      </template>
    </svg>
  </span>
</template>

<style scoped>
.scene { position: absolute; inset: 0 0 auto; height: 64%; overflow: hidden; pointer-events: none; } .scene img, .scene svg { display: block; width: 100%; height: 100%; } .scene img { object-fit: cover; object-position: 50% 55%; }
/* 垫一层淡淡的主题色：深色下墨线直接落在黑底上会看不见 */
.scene { background: color-mix(in srgb, var(--tile-color) 8%, var(--surface)); }
[data-theme='dark'] .scene { background: color-mix(in srgb, var(--tile-color) 34%, #6b6054); filter: brightness(.72) saturate(.9); }
/* 收掉底边：画面往下化进纸里，不留一条硬线 */
.scene { mask-image: linear-gradient(#000 82%, transparent); }
.lift, .flag, .puff, .bar { transition: transform .38s var(--ease-spring), opacity .3s; } .flag { transform-origin: 186px 128px; } .bar { transform-origin: 50% 128px; } .puff { opacity: .55; }
@media (hover: hover) { button:hover > .scene .lift { transform: translateY(-6px); } button:hover > .scene .flag { transform: rotate(5deg); } button:hover > .scene .puff { opacity: 1; transform: translateY(-4px); } button:hover > .scene .bar { transform: scaleY(1.06); transition-delay: calc(var(--i) * 50ms); } }
button:active > .scene .lift { transform: translateY(-6px); } button:active > .scene .flag { transform: rotate(5deg); }
/* 手机和平板的磁贴矮：画面缩在右上角，往左、往下化进卡片里，不压标题；游戏封面本身是一幅完整的画，照旧带边框 */
@media (max-width: 1023px) {
  .scene { inset: 0 0 auto auto; width: 112px; height: 74px; mask-image: linear-gradient(90deg, transparent, #000 46%), linear-gradient(#000 66%, transparent); mask-composite: intersect; }
  .covered { inset: 7px 7px auto auto; width: 78px; height: 50px; border: 1.5px solid var(--border-strong); border-radius: 9px; mask-image: none; }
}
/* 手机上角标正好压着学士帽，收起来 */
@media (max-width: 767px) { .gown { display: none; } }
@media (min-width: 768px) and (max-width: 1023px) { .scene { width: 168px; height: 92px; } .covered { width: 112px; height: 70px; } }
</style>
