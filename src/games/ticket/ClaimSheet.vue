<script setup lang="ts">
/** 点中一条线路：能占就选颜色和机车张数，不能占就说明原因。 */
import { CircleAlert, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { COLOR_NAME, COLORS, LOCO, POINTS, trackLabel, TRACKS } from './data'
import { GREY, MARK_INK, MARKS, PAINT } from './palette'
import { payments, payText, type Payment } from './rules'

const props = defineProps<{ interline?: number; bonus?: number; track: number; hand: number[] | null; reason: string | null; ready: boolean }>()
const emit = defineEmits<{ claim: [pay: Payment]; close: []; swap: [track: number] }>()
const info = computed(() => TRACKS[props.track]!)
const ways = computed(() => (props.reason || !props.hand ? [] : payments(props.hand, props.track, props.interline)))
/** 颜色选项；LOCO 表示全用机车 */
const paints = computed(() => [...COLORS.filter((c) => ways.value.some((w) => w.color === c)), ...(ways.value.some((w) => w.color === null) ? [LOCO] : [])])
const paint = ref<number | null>(null)
const locos = ref(0)
const pair = ref<Payment['pair']>()
const pairs = computed(() => ways.value.filter(w => w.color === paint.value && w.pair !== undefined))
const counts = computed(() => ways.value.filter(w => w.color === paint.value && w.pair === undefined).map(w => w.locos))
/** 默认：机车用得最少，同样少时用手里最多的那种颜色 */
function reset() {
  const first = [...ways.value].sort((a, b) => a.locos - b.locos || (props.hand![b.color ?? LOCO]! - props.hand![a.color ?? LOCO]!))[0]
  paint.value = first ? first.color ?? LOCO : null
  locos.value = first?.locos ?? 0
  pair.value = first?.pair
}
watch(() => [props.track, props.hand, props.reason], reset, { immediate: true })
function choose(c: number) {
  paint.value = c
  locos.value = c === LOCO ? info.value.len : counts.value[0] ?? 0
  pair.value = counts.value.length ? undefined : pairs.value[0]?.pair
}
const pay = computed<Payment | null>(() => (paint.value === null ? null : { color: paint.value === LOCO ? null : (paint.value as Payment['color']), locos: pair.value === undefined ? locos.value : 0, ...(pair.value !== undefined ? {pair:pair.value} : {}) }))
const mark = computed(() => info.value.color)
</script>

<template>
  <section class="claim" aria-label="占线路">
    <header>
      <svg viewBox="-9 -9 18 18" aria-hidden="true"><rect x="-9" y="-9" width="18" height="18" rx="5" :fill="mark === null ? GREY : PAINT[mark]" /><path v-if="mark !== null" :d="MARKS[mark]" :fill="MARK_INK[mark]" /></svg>
      <p><b>{{ trackLabel(track) }}</b><small>{{ mark === null ? '灰色，任意一种颜色' : `${COLOR_NAME[mark]}色` }} · {{ info.len }} 节 · {{ POINTS[info.len] }} 分</small></p>
      <button v-if="info.twin !== null" type="button" class="twin" @click="emit('swap', info.twin)">看另一条轨</button>
      <button type="button" class="icon-button" aria-label="关闭" @click="emit('close')"><X :size="19" /></button>
    </header>
    <p v-if="reason" class="why"><CircleAlert :size="17" />{{ reason }}</p>
    <template v-else>
      <div v-if="paints.length > 1" class="row" role="radiogroup" aria-label="用哪种颜色">
        <button v-for="c in paints" :key="c" type="button" role="radio" class="paint" :aria-checked="paint === c" :style="{ '--c': PAINT[c], '--ink': MARK_INK[c] }" @click="choose(c)"><svg viewBox="-6 -6 12 12" aria-hidden="true"><path :d="MARKS[c]" :fill="MARK_INK[c]" /></svg>{{ c === LOCO ? '全用机车' : COLOR_NAME[c] }}</button>
      </div>
      <div v-if="counts.length > 1 || (counts.length && pairs.length)" class="row" role="radiogroup" aria-label="用几张机车">
        <span class="cap">机车</span><button v-for="n in counts" :key="n" type="button" role="radio" class="count num" :aria-checked="pair === undefined && locos === n" @click="pair = undefined; locos = n">{{ n }} 张</button>
      </div>
      <div v-if="pairs.length" class="row" role="radiogroup" aria-label="临时联运">
        <span class="cap" data-tip-tap tabindex="0" data-tip="临时联运|两张同色的其他普通牌抵一张主色牌，不混用机车，按线路长度扣车厢。">联运 ×{{ interline }}</span>
        <button v-for="p in pairs" :key="p.pair" type="button" role="radio" class="count" :aria-checked="pair === p.pair" @click="pair = p.pair">{{ COLOR_NAME[p.pair!] }} ×2</button>
      </div>
      <UiButton v-if="pay" class="go" variant="primary" :disabled="!ready" data-claim @click="emit('claim', pay)">打出 {{ payText(track, pay) }}，走 {{ info.len }} 节，得 {{ POINTS[info.len]! + (bonus ?? 0) }} 分</UiButton>
    </template>
  </section>
</template>

<style scoped>
.claim { display: flex; flex-direction: column; gap: 9px; min-height: 0; padding: 10px 12px 12px; overflow-y: auto; border: 1.5px solid var(--accent-border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-3); }
header { display: flex; align-items: center; gap: 9px; } header > svg { flex: none; width: 26px; height: 26px; }
header p { flex: 1; min-width: 0; } header b { display: block; color: var(--text-h); font-size: 15px; line-height: 20px; } small { display: block; color: var(--text); font-size: 12px; line-height: 17px; }
.twin { flex: none; min-height: 40px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--accent); font-size: 12.5px; }
.why { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 11px; background: var(--amber-bg); color: var(--amber); font-size: 13.5px; line-height: 1.45; } .why svg { flex: none; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; } .cap { color: var(--text); font-size: 12.5px; }
.paint { display: inline-flex; align-items: center; gap: 5px; min-width: 52px; min-height: 40px; padding: 0 11px; border: 1.5px solid #211b16; border-radius: 11px; background: var(--c); box-shadow: 0 2.5px 0 #211b16; color: var(--ink); font-size: 13.5px; font-weight: 700; } .paint svg { width: 13px; height: 13px; }
.paint[aria-checked='true'] { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4.500px var(--accent); }
.count { min-width: 52px; min-height: 40px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 13.5px; }
:is(.twin, .paint, .count):active { transform: translateY(2px); }
.count[aria-checked='true'] { border-color: var(--accent); background: var(--accent-bg); color: var(--accent); font-weight: 700; }
.go { width: 100%; flex: none; }
@container ttr ((max-width: 859px) or (max-height: 519px)) { .claim { gap: 7px; padding: 6px 10px 9px; } .go { min-height: 42px; } .paint { min-width: 46px; padding: 0 9px; } }
</style>
