<script setup lang="ts">
/**
 * 旧地契票据：象牙纸、墨线双框、票根虚线；城市插画横幅、租金阶梯、归属与抵押，可选的快捷操作。
 * compact 压低横幅、租金分两列，用在棋盘中央和手机上。
 */
import { ArrowRightLeft } from 'lucide-vue-next'
import { computed } from 'vue'
import { GROUPS, lotAt, STATION, UTILITY } from './data'
import DeedArt from './DeedArt.vue'
import type { Op } from './ops'
import { renewalGroup, renewalRefund, hasSet, mortgageValue, redeemCost, type MonopolyState } from './rules'
import { GROUP_COLORS, levelText, money, SEAT_COLORS, TOKENS } from './ui'

const props = defineProps<{ at: number; s: MonopolyState; names: string[]; compact?: boolean; ops?: Op[]; trade?: boolean; busy?: boolean }>()
const emit = defineEmits<{ op: [type: Op['type']]; trade: [] }>()
const lot = computed(() => lotAt(props.at))
const owner = computed(() => props.s.owner[props.at] ?? null)
const level = computed(() => props.s.houses[props.at]!)
const count = computed(() => GROUPS[lot.value.group]!.filter((at) => owner.value !== null && props.s.owner[at] === owner.value).length)
const rows = computed(() => {
  const { rent, group } = lot.value, live = owner.value !== null && !props.s.mortgaged[props.at]
  if (group === STATION) return rent.map((r, i) => ({ label: `持有 ${i + 1} 站`, value: money(r), on: live && count.value === i + 1 }))
  if (group === UTILITY) return [{ label: '持有 1 个', value: '点数 ×4', on: live && count.value === 1 }, { label: '持有 2 个', value: '点数 ×10', on: live && count.value === 2 }]
  const set = hasSet(props.s, props.at)
  return [
    { label: '空地', value: money(rent[0]!), on: live && !level.value && !set }, { label: '集齐同色', value: money(rent[0]! * 2), on: live && !level.value && set },
    ...[1, 2, 3, 4].map((n) => ({ label: `${n} 栋房`, value: money(rent[n]!), on: live && level.value === n })), { label: '酒店', value: money(rent[5]!), on: live && level.value === 5 },
  ]
})
</script>

<template>
  <article class="deed card-lift" :class="{ compact }" :style="{ '--g': GROUP_COLORS[lot.group] }">
    <header>
      <DeedArt :at="at" />
      <span class="shade" />
      <b><i />{{ lot.name }}</b><span class="price num">{{ money(lot.price) }}</span>
      <span v-if="level" class="built" role="img" :aria-label="levelText(level)">
        <svg v-if="level === 5" viewBox="0 0 30 20"><path d="M3 18V9l5-6h14l5 6v9z" fill="#f0c455" stroke="#211b16" stroke-width="1.600" stroke-linejoin="round" /><path d="M9 11h2v3H9zM14 11h2v3h-2zM19 11h2v3h-2z" fill="#6b4e38" /></svg>
        <svg v-for="i in level === 5 ? 0 : level" v-else :key="i" viewBox="0 0 16 16"><path d="M2.500 14V7.500L8 2.500l5.500 5V14z" fill="#6fc08d" stroke="#211b16" stroke-width="1.500" stroke-linejoin="round" /></svg>
      </span>
    </header>
    <dl><div v-for="r in rows" :key="r.label" :class="{ on: r.on }"><dt>{{ r.label }}</dt><dd class="num">{{ r.value }}</dd></div></dl>
    <p class="state">
      <span v-if="owner !== null" class="owner"><i :style="{ background: SEAT_COLORS[owner] }"><component :is="TOKENS[owner]" :size="11" /></i>{{ names[owner] }}</span><span v-else>无主</span>
      <span>{{ s.mortgaged[at] ? `抵押中，赎回 ${money(redeemCost(at))}` : `抵押得 ${money(mortgageValue(at))}` }}</span>
      <span v-if="lot.house">每栋房 {{ money(lot.house) }}</span>
      <b v-if="lot.group === renewalGroup(s)" data-tip-tap data-table-keep tabindex="0" data-tip="街区翻修|本轮本组首次增建普通房屋，先付全价再返款。升级酒店不计。">翻修{{ renewalRefund(s, at) ? `返 ${money(renewalRefund(s, at))}` : level >= 4 ? '限普通房' : '已返' }}</b>
    </p>
    <div v-if="ops?.length || trade" class="ops">
      <button v-for="o in ops" :key="o.type" type="button" class="press" :class="{ up: o.type === 'build' }" :disabled="!!o.problem || busy" :title="o.problem ?? undefined" @click="emit('op', o.type)">{{ o.label }}<small class="num">{{ o.amount > 0 ? '+' : '−' }}{{ Math.abs(o.amount) }}</small></button>
      <button v-if="trade" type="button" class="press" :disabled="busy" @click="emit('trade')"><ArrowRightLeft :size="14" />交易</button>
    </div>
  </article>
</template>

<style scoped>
/* 票据是象牙纸，两种主题下都用墨色字；深色时整张压暗 */
.deed { --paper: #fffaf0; --stripe: #f3e8d2; --deed-ink: #211b16; --deed-ink-2: #6f6152; width: 100%; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 14px; background: var(--paper); color: var(--deed-ink); box-shadow: 0 3px 0 var(--ivory-edge), 0 14px 28px -10px rgba(38, 28, 16, .5), var(--lift-shadow); text-align: left; }
[data-theme='dark'] .deed { filter: brightness(.88); }
header { position: relative; height: 120px; border-bottom: 1.5px solid var(--ink); color: var(--ivory); }
header::after { content: ''; position: absolute; inset: 4px; border: 1px solid #fffdf7a6; border-radius: 9px 9px 3px 3px; pointer-events: none; }
.shade { position: absolute; inset: 26% 0 0; background: linear-gradient(transparent, rgba(33, 27, 22, .84)); }
header b { position: absolute; left: 14px; bottom: 9px; display: flex; align-items: center; gap: 9px; font-size: 21px; letter-spacing: .04em; line-height: 1.3; text-shadow: 0 1px 3px rgba(33, 27, 22, .8); }
header b i { width: 7px; height: 22px; border-radius: 3px; background: var(--g); box-shadow: 0 0 0 1.5px var(--ivory); }
.price { position: absolute; right: 14px; bottom: 11px; font-size: 16px; font-weight: 700; text-shadow: 0 1px 3px rgba(33, 27, 22, .8); }
.built { position: absolute; right: 10px; top: 9px; display: flex; gap: 2px; padding: 3px 5px; border: 1px solid var(--ink); border-radius: 9px; background: #fffaf0e6; } .built svg { width: 16px; height: 16px; } .built svg:only-child { width: auto; min-width: 16px; }
dl { margin: 3px 0 0; padding: 7px 8px 5px; border-top: 1.5px dashed #b9a582; border-bottom: 1.5px dashed #b9a582; font-size: 13.5px; }
dl div { position: relative; display: flex; align-items: center; justify-content: space-between; padding: 2.5px 10px 2.5px 18px; border-radius: 7px; }
dl div:nth-child(odd) { background: var(--stripe); }
dl .on { background: #d0452a !important; color: var(--ivory); font-weight: 700; }
dl .on::before { content: ''; position: absolute; left: 7px; width: 6px; height: 6px; border-radius: 50%; background: var(--ivory); }
dd { margin: 0; }
.state { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 13px; padding: 6px 15px 11px; font-size: 12.5px; color: var(--deed-ink-2); }
.owner { display: inline-flex; align-items: center; gap: 6px; color: var(--deed-ink); font-weight: 600; }
.owner i { display: grid; place-items: center; width: 20px; height: 20px; border: 1.2px solid var(--ink); border-radius: 50%; color: var(--ivory); }
.ops { display: flex; gap: 7px; padding: 0 12px 12px; }
.ops button { flex: 1 1 0; display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 5px; min-height: 40px; padding: 2px 6px; border: 1.5px solid #cdbd9d; border-radius: 11px; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge); color: var(--deed-ink); font-size: 13px; font-weight: 600; line-height: 1.25; }
.ops button:active:enabled { box-shadow: 0 0 0 var(--ivory-edge); }
.ops small { font-size: 11.5px; font-weight: 500; color: var(--deed-ink-2); }
.ops .up:enabled { border-color: transparent; background: #2d7353; box-shadow: 0 2.5px 0 #1c4f38; color: var(--ivory); } .ops .up:enabled small { color: #e2f0dc; }
.ops button:disabled { opacity: .42; }
.compact { border-radius: 13px; }
.compact header { height: 62px; } .compact header b { left: 11px; bottom: 5px; font-size: 16px; } .compact header b i { height: 17px; width: 5px; } .compact .price { right: 11px; bottom: 6px; font-size: 14px; } .compact .built { top: 5px; right: 7px; }
.compact dl { display: grid; grid-template-columns: 1fr 1fr; gap: 1px 4px; margin-top: 2px; padding: 3px 5px; font-size: 12.5px; }
.compact header::after { inset: 3px; }
.compact dl div { padding: 1px 7px 1px 15px; } .compact dl .on::before { left: 5px; } .compact dl div:nth-child(odd) { background: none; } .compact dl div:nth-child(4n + 1), .compact dl div:nth-child(4n + 2) { background: var(--stripe); }
.compact .state { padding: 4px 11px 7px; font-size: 12px; gap: 1px 10px; }
</style>
