<script setup lang="ts">
/** 地契卡：租金表与当前归属。compact 用两列，给手机下半屏用。 */
import { computed } from 'vue'
import { GROUPS, lotAt, STATION, UTILITY } from './data'
import { hasSet, mortgageValue, redeemCost, type MonopolyState } from './rules'
import { GROUP_COLORS, GROUP_INK, money, SEAT_COLORS } from './ui'

const props = defineProps<{ at: number; s: MonopolyState; names: string[]; compact?: boolean }>()
const lot = computed(() => lotAt(props.at))
const owner = computed(() => props.s.owner[props.at] ?? null)
const count = computed(() => GROUPS[lot.value.group]!.filter((at) => owner.value !== null && props.s.owner[at] === owner.value).length)
const rows = computed(() => {
  const { rent, group } = lot.value, level = props.s.houses[props.at]!, live = owner.value !== null && !props.s.mortgaged[props.at]
  if (group === STATION) return rent.map((r, i) => ({ label: `持有 ${i + 1} 站`, value: money(r), on: live && count.value === i + 1 }))
  if (group === UTILITY) return [{ label: '持有 1 个', value: '点数 ×4', on: live && count.value === 1 }, { label: '持有 2 个', value: '点数 ×10', on: live && count.value === 2 }]
  const set = hasSet(props.s, props.at)
  return [
    { label: '空地', value: money(rent[0]!), on: live && !level && !set }, { label: '集齐同色', value: money(rent[0]! * 2), on: live && !level && set },
    ...[1, 2, 3, 4].map((n) => ({ label: `${n} 栋房`, value: money(rent[n]!), on: live && level === n })), { label: '酒店', value: money(rent[5]!), on: live && level === 5 },
  ]
})
</script>

<template>
  <article class="deed" :class="{ compact }">
    <header :style="{ background: GROUP_COLORS[lot.group], color: GROUP_INK[lot.group] }"><b>{{ lot.name }}</b><span class="num">{{ money(lot.price) }}</span></header>
    <dl><div v-for="r in rows" :key="r.label" :class="{ on: r.on }"><dt>{{ r.label }}</dt><dd class="num">{{ r.value }}</dd></div></dl>
    <p>
      <span v-if="lot.house">盖房每栋 {{ money(lot.house) }}</span><span>{{ s.mortgaged[at] ? `抵押中，赎回 ${money(redeemCost(at))}` : `抵押得 ${money(mortgageValue(at))}` }}</span>
      <span v-if="owner !== null" class="owner"><i :style="{ background: SEAT_COLORS[owner] }" />{{ names[owner] }}</span>
    </p>
    <slot />
  </article>
</template>

<style scoped>
.deed { width: 100%; border: 1px solid #b9b3a3; border-radius: 14px; background: #fffdf6; color: #26282d; overflow: hidden; box-shadow: 0 4px 14px #0003; text-align: left; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding: 7px 14px; font-size: 18px; }
header span { font-size: 15px; font-weight: 650; }
dl { margin: 0; padding: 6px 8px 2px; font-size: 13.5px; }
dl div { display: flex; justify-content: space-between; padding: 1.5px 7px; border-radius: 6px; }
dl .on { background: #ffe3b8; font-weight: 700; }
dd { margin: 0; }
p { display: flex; flex-wrap: wrap; gap: 2px 14px; padding: 4px 15px 9px; font-size: 12.5px; color: #64666c; }
.owner { display: inline-flex; align-items: center; gap: 5px; color: #26282d; font-weight: 600; }
.owner i { width: 10px; height: 10px; border-radius: 50%; }
.compact header { padding-block: 5px; font-size: 16px; }
.compact dl { display: grid; grid-template-columns: 1fr 1fr; gap: 0 4px; padding-inline: 4px; font-size: 12.5px; }
.compact dl div { padding-inline: 5px; }
.compact p { padding-bottom: 6px; }
</style>
