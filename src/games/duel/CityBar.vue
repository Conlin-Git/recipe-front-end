<script setup lang="ts">
/** 手机上的城市摘要：金币、产出、科技种数、奇迹数。点一下展开完整面板。 */
import { computed } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { vAnchor } from '../social/anchor'
import Glyph from './Glyph.vue'
import { statsOf, symbolsOf, type City } from './rules'

const props = defineProps<{ seat: number; city: City; name: string; anchor?: string; on: boolean; open: boolean; deltas: Array<{ id: number; amount: number }> }>()
const stats = computed(() => statsOf(props.city))
const kinds = computed(() => symbolsOf(stats.value))
const built = computed(() => stats.value.built)
</script>

<template>
  <button v-anchor.main="anchor" type="button" class="bar-city" :class="{ on, open }" :data-city="seat" :aria-expanded="open" :aria-label="`${name}的城，${city.coins} 金，点开看全部`">
    <span class="line"><b>{{ name }}</b><em class="purse num" :data-purse="seat"><Glyph name="coin" /><RollingNumber :value="city.coins" /><FloatingDelta class="float" :items="deltas" /></em><em class="num" :class="{ hot: kinds >= 5 }"><Glyph name="s0" />{{ kinds }}/6</em><em class="num"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20Z" fill="currentColor" /></svg>{{ built }}</em></span>
    <span class="line goods"><i v-for="(n, r) in stats.makes" :key="r" class="num" :class="{ zero: !n }"><Glyph :name="`r${r}`" />{{ n }}</i><i v-if="stats.raw + stats.fine" class="num wild">+{{ stats.raw + stats.fine }}</i></span>
  </button>
</template>

<style scoped>
.bar-city { display: grid; gap: 0; align-content: center; min-width: 0; height: 44px; padding: 1px 8px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); text-align: left; transition: border-color .2s; }
.on { border-color: var(--accent); } .open { background: var(--accent-bg); }
.line { display: flex; align-items: center; gap: 7px; min-width: 0; height: 19px; }
b { flex: 1; min-width: 0; overflow: hidden; font-size: 12.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
em, i { flex: none; display: flex; align-items: center; gap: 2px; font-size: 12.5px; font-style: normal; font-weight: 700; }
em svg { width: 13px; height: 13px; } .purse { position: relative; } .float { top: 14px; }
.goods { justify-content: space-between; gap: 2px; } .goods i { font-size: 12px; } .goods svg { font-size: 14px; } .zero { opacity: .5; } .goods .wild { color: var(--accent); }
.hot { padding: 0 4px; border-radius: 6px; background: var(--amber-bg); color: var(--amber); }
.bar-city:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
@container du (min-width: 540px) and (max-height: 479px) { .bar-city { height: 42px; padding: 0 6px; } .line { gap: 5px; } .goods { gap: 0; } .goods i { gap: 1px; font-size: 11px; } .goods svg { font-size: 12px; } }
</style>
