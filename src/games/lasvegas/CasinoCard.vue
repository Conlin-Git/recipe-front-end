<script setup lang="ts">
/**
 * 一座赌场：木招牌、钞票和押在这里的骰子，整块是压在绒布上的象牙卡纸。
 * 每张钞票下面写着照现在的骰子数归谁；同数的各方圈在一起标出「抵消」。预押的骰子一起算进预览。
 */
import { computed } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import AssetImage from '../../components/games/AssetImage.vue'
import BankNote from './BankNote.vue'
import CasinoArt from './CasinoArt.vue'
import FlatDie from './FlatDie.vue'
import { force, standing, type CasinoState, type Hand } from './rules'
import { casinoName, CASINO_THEMES, diceVars } from './theme'

const props = defineProps<{
  face: number
  casino: CasinoState
  projected?: number[]
  n: number
  round: number
  me: number | null
  nameOf: (party: number) => string
  /** 我这次能押几颗，0 表示不能押 */
  can: number
  picked: boolean
  /** 选中后还没押下的骰子 */
  pending: (Hand & { seat: number }) | null
  lit: boolean
  dim: boolean
  clash: boolean
  /** 正在飞走或已经飞走的钞票 */
  gone: readonly number[]
  returning: boolean
  /** 点了没反应时说明原因 */
  blocked: string
}>()
const emit = defineEmits<{ choose: [] }>()

const theme = computed(() => CASINO_THEMES[props.face - 1]!)
const counts = computed(() => props.casino.dice.map((d, i) => d + (props.pending ? (i === props.pending.seat ? force(props.pending) : 0) + (i === props.n ? props.pending.neutral : 0) : 0)))
const bills = computed(() => props.projected ?? props.casino.bills)
const now = computed(() => standing(counts.value, bills.value, props.casino.smallFirst))
const mark = computed(() => {
  const c = props.casino
  if (c.smallFirst) return { label: '少先', tip: '小队先领|同数抵消后，从少到多领钱。大骰子算两颗，白骰也参与。' }
  if (c.swapWith) return {
    label: c.swapped ? '已换' : `换→${c.swapWith}`,
    tip: `换票夜|${props.face} 号与 ${c.swapWith} 号${c.swapped ? '已换过头钞' : '在第 3 次押下后互换头钞，跳过不计'}。${props.projected ? '当前预览为换票后的金额。' : ''}`,
  }
  return null
})
/** 拿钱的按名次排在前面，抵消的按数量成组排在后面 */
const ties = computed(() => [...new Set(now.value.tied.map((i) => counts.value[i]!))].sort((a, b) => b - a).map((count) => ({ count, parties: now.value.tied.filter((i) => counts.value[i] === count) })))
/** 骰子行要占多宽（按大卡片的字号估算）：放不下就每方只画一颗，人多或抵消多时再缩小一档 */
const crowd = computed(() => { const parties = now.value.order.length + now.value.tied.length; return parties > 4 || (parties === 4 && ties.value.length > 0) })
const width = computed(() => { const inside = [...now.value.order, ...now.value.tied]; return inside.reduce((w, i) => w + 28 + counts.value[i]! * 17, 0) + (inside.length - 1) * 10 + ties.value.length * 44 })
/** 大骰子押在这里的人，包括正准备押的 */
const huge = computed(() => new Set([...(props.casino.big ?? []), ...(props.pending?.big ? [props.pending.seat] : [])]))
/** 逐颗画出来：大骰子顶两颗，排在最前面 */
const diceOf = (party: number) => { const n = counts.value[party]!, big = n > 1 && huge.value.has(party); return Array.from({ length: big ? n - 1 : n }, (_, i) => big && !i) }
const isPending = (party: number) => !!props.pending && ((party === props.pending.seat && props.pending.own > 0) || (party === props.n && props.pending.neutral > 0))
const push = (i: number, total: number) => (i === 0 ? '9px' : i === total - 1 ? '-9px' : '0px')
const summary = computed(() => {
  const { order, takes } = now.value
  const money = bills.value.map((b, k) => `${b} 万${takes[k] === null ? '还没人拿' : `归${props.nameOf(takes[k]!)}`}`)
  const inside = order.map((i) => `${props.nameOf(i)} ${counts.value[i]} 颗${huge.value.has(i) ? '（大骰子算 2 颗）' : ''}`)
  const off = ties.value.map((t) => `${t.parties.map((i) => props.nameOf(i)).join('、')}${props.casino.big ? '都算' : '同为'} ${t.count} 颗，抵消`)
  return [money.join('，'), [...inside, ...off].join('；') || '还没有人押骰子'].filter(Boolean).join('。')
})
const title = computed(() => `${props.face} 号 · ${casinoName(props.face)}`)
</script>

<template>
  <div class="casino-cell">
  <button
    type="button" class="casino" :class="{ 'card-lift': can, can, picked, lit, dim, clash, returning, marked: mark }" :style="{ '--tone': theme.tone }"
    :data-casino="face" :data-tip="blocked || `${title}|${summary}`" :data-tip-tap="blocked ? '' : undefined" :aria-label="`${title}。${summary}${can ? `。可以押 ${can} 颗` : ''}`" :aria-pressed="can ? picked : undefined" @click="can && emit('choose')"
  >
    <span class="front">
      <AssetImage class="shot" :src="`lasvegas/casinos/c${face}`"><template #fallback><CasinoArt class="shot" :face="face" /></template></AssetImage>
      <span class="sign"><i><FlatDie :value="face" /></i><b>{{ casinoName(face) }}</b><em v-if="can" class="num"><span>{{ picked ? '已选' : '可押' }}</span>{{ can }} 颗</em></span>
    </span>
    <span class="bills" :class="`c${casino.bills.length}`" :style="{ '--c': casino.bills.length }">
      <span v-for="(bill, k) in bills" :key="`${round}-${k}`" class="slot" :class="{ gone: gone.includes(k), idle: now.takes[k] === null && now.order.length + ties.length > 0 }" :data-bill="k" :style="{ '--i': k + face, '--k': k }">
        <BankNote :value="bill" />
        <small v-if="now.takes[k] != null" class="owner" :class="{ mine: now.takes[k] === me }" :style="diceVars(now.takes[k]!, n)">{{ now.takes[k] === n ? '搅局' : nameOf(now.takes[k]!) }}</small>
        <small v-else class="owner nobody" aria-hidden="true" />
      </span>
    </span>
    <span class="pit" :class="{ crowd, long: crowd || width > 205, longer: crowd || width > 262 }" data-pit>
      <span v-for="party in now.order" :key="party" class="party win" :class="{ mine: party === me, pending: isPending(party) }" :style="diceVars(party, n)"><FlatDie v-for="(big, i) in diceOf(party)" :key="i" :value="face" :big="big" /><b class="num">{{ counts[party] }}</b></span>
      <span v-for="t in ties" :key="`t${t.count}`" class="tie">
        <span v-for="(party, i) in t.parties" :key="party" class="party" :class="{ mine: party === me, pending: isPending(party) }" :style="{ ...diceVars(party, n), '--push': push(i, t.parties.length) }"><FlatDie v-for="(big, d) in diceOf(party)" :key="d" :value="face" :big="big" /><b class="num">{{ counts[party] }}</b></span>
        <em>抵消</em>
      </span>
      <small v-if="!now.order.length && !ties.length && casino.bills.length" class="vacant">还没人押</small>
    </span>
  </button>
  <UiButton v-if="mark" size="sm" class="lv-mark" :data-mark="face" data-table-keep data-tip-tap :data-tip="mark.tip" :aria-label="mark.tip.replace('|', '，')" @click.stop>{{ mark.label }}</UiButton>
  </div>
</template>

<style scoped>
/* 赌场是桌上的道具：明暗主题都是象牙卡纸加木招牌，文字固定墨色，深色下整体压暗 */
.casino {
  container: pit / size; position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 0; border: 1.5px solid var(--ink); border-radius: 13px; overflow: hidden; color: #211b16; text-align: left; cursor: default;
  background: radial-gradient(90% 60% at 50% 70%, #fffdf7, transparent 80%), #f6ecd6; box-shadow: 0 2.5px 0 var(--ivory-edge), 0 6px 9px -3px #14301f73, var(--lift-shadow, 0 0 #0000); transition: transform .32s var(--ease-spring), border-color .2s, box-shadow .28s, opacity .25s, filter .25s;
}
.can { cursor: pointer; box-shadow: 0 0 0 2px var(--gold), 0 0 13px -1px #f6d365cc, var(--lift-shadow, 0 0 #0000); }
.picked, .lit { box-shadow: 0 0 0 3px #d94a2b, 0 0 20px 1px #f6d365, var(--lift-shadow, 0 0 #0000); }
[data-theme='dark'] .casino { filter: brightness(.86); }
/* 压暗而不是变透明：绒布上也不会发灰，上面的字仍然读得清 */
.dim { filter: saturate(.55) brightness(.78); }
[data-theme='dark'] .casino.dim { filter: saturate(.55) brightness(.58); }

.front { flex: 1 1 0; position: relative; display: block; min-height: 34px; overflow: hidden; border-bottom: 1.5px solid var(--ink); }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
/* 招牌的木框：上沿一排黄铜灯泡，轮到这座时亮起来 */
.front::before { content: ''; position: absolute; z-index: 1; inset: 0 0 auto; height: 10px; border-bottom: 1.5px solid var(--ink); background: radial-gradient(circle at 50% 45%, #fff6d8 0 1.2px, var(--bulb, #e2ae45) 1.6px 2.5px, #211b16 2.700px 3.200px, transparent 3.500px) 1px 0 / 12px 100%, linear-gradient(#b27b43, #8c6239); }
.can, .picked, .lit { --bulb: #ffdf7e; }
.sign { position: absolute; z-index: 1; inset: auto 0 0; display: flex; align-items: center; gap: 6px; padding: 4px 6px; }
.sign i { --fill: #fffaf0; --edge: #cdbfa5; --pip: #211b16; display: block; font-size: 20px; }
/* 名字写在一块小木牌上，只占名字那么宽，右边的画还露着 */
.sign b { flex: 0 1 auto; min-width: 0; padding: 0 8px; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 6px; background: linear-gradient(#edc88c, #d9a662); box-shadow: 0 2px 0 var(--wood-dark); font-size: 13px; font-weight: 750; line-height: 1.45; color: #211b16; text-overflow: ellipsis; white-space: nowrap; }
.sign em { flex: none; margin-left: auto; padding: 0 6px; border: 1.5px solid var(--ink); border-radius: 99px; background: var(--tone); color: #fffdf7; font-size: 11px; font-style: normal; font-weight: 750; line-height: 16px; }
.picked .sign em { background: #d94a2b; }

.sign em span { margin-right: 4px; }

/* 钞票发完后仍占着位置，横幅不会忽高忽低 */
.bills { flex: none; display: flex; justify-content: center; gap: 4px; min-height: 43px; padding: 6px 6px 0; font-size: 13.5px; }
.c4 { font-size: 12px; }
.c5 { gap: 3px; font-size: 10.6px; }
/* 归属标签和钞票同宽，昵称再长也不会把钞票挤开 */
.slot { flex: none; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 2px; width: 2.7em; transition: opacity .2s; }
.gone { opacity: 0; transition: none; }
/* 像手里捻开的一叠钱：越靠边越歪 */
.slot :deep(.note) { rotate: calc((var(--k) - (var(--c) - 1) / 2) * 3.5deg); }
.idle :deep(.note) { filter: saturate(.4) opacity(.6); }
.owner { width: 100%; height: 15px; padding: 0 2px; overflow: hidden; border-radius: 4px; background: var(--fill); box-shadow: inset 0 0 0 1px #211b1680; color: var(--pip); font-size: 11px; font-weight: 700; line-height: 15px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.owner.mine { box-shadow: 0 0 0 1.5px var(--ink); }
.nobody { background: none; box-shadow: inset 0 0 0 1px #211b162e; }

.pit { flex: none; display: flex; align-items: center; justify-content: center; gap: 5px; height: 28px; padding: 0 6px 2px; font-size: 15px; }
.party { display: inline-flex; align-items: center; border-radius: 6px; }
.party b { margin-left: 3px; font-size: 13px; font-weight: 750; line-height: 1; color: #211b16; }
.party .flat-die + .flat-die { display: none; }
.party.mine { box-shadow: 0 2px 0 var(--fill); border-radius: 0; }
.party.pending { padding: 2px 4px; border-radius: 6px; box-shadow: 0 0 0 1.5px #c4821a; animation: await 1s ease-in-out infinite alternate; }
@keyframes await { to { box-shadow: 0 0 0 1.5px #c4821a, 0 0 9px 2px #f6d365; } }
.tie { position: relative; display: inline-flex; align-items: center; gap: 5px; padding: 2px 4px 2px 5px; border: 1.5px dashed #d94a2b; border-radius: 8px; background: #d94a2b1f; }
/* 抵消的骰子划掉：人多时放不下「抵消」两个字，靠红圈和斜线也看得懂 */
.tie .party { position: relative; }
.tie .flat-die { opacity: .72; }
.tie .party::before { content: ''; position: absolute; z-index: 1; left: -.1em; top: 50%; width: 1.2em; height: 2px; border-radius: 2px; background: #c22d17; box-shadow: 0 0 0 .8px #fffdf7; transform: rotate(-42deg); }
.crowd { gap: 4px; font-size: 13px; }
.crowd .party b { margin-left: 2px; font-size: 12px; }
.crowd .tie { gap: 4px; padding-inline: 3px; }
.crowd em { display: none; }
.tie em { color: #a63218; font-size: 11px; font-style: normal; font-weight: 700; line-height: 14px; white-space: nowrap; }
.vacant { color: #7a6c5c; font-size: 11.5px; }

@media (prefers-reduced-motion: no-preference) {
  .slot { animation: deal .42s var(--ease-out) backwards; animation-delay: calc(var(--i) * 45ms); }
  .returning .slot { opacity: 0; transform: translateY(26px) scale(.7); transition: transform .24s ease-in, opacity .24s; }
  /* 同数相撞：各退半步、迎面撞上、泛红，再碎成小块消散 */
  .clash .tie .party { animation: clash var(--clash, .76s) cubic-bezier(.22, 1, .36, 1) both; }
  .clash .tie { animation: jolt var(--clash, .76s) both; }
  .clash .tie::after { content: ''; position: absolute; left: 50%; top: 50%; width: 54px; height: 54px; border-radius: 50%; translate: -50% -50%; pointer-events: none; background: radial-gradient(circle, #fffaf0 0 6%, #f6d365 16%, #ef6a4699 36%, transparent 66%); animation: burst var(--clash, .76s) ease-out both; }
  .clash .win { animation: bump .36s var(--ease-spring) .4s backwards; }
}
@keyframes deal { from { opacity: 0; transform: translateY(-22px) rotate(-7deg) scale(.8); } }
@keyframes clash {
  0% { transform: none; }
  16% { transform: translateX(calc(var(--push) * -.7)); }
  38% { transform: translateX(var(--push)) scale(1.2) rotate(-8deg); background: #ef7e46; box-shadow: 0 0 16px #f6b45a; }
  56% { transform: translateX(calc(var(--push) * -.3)) scale(1.08) rotate(5deg); background: #ef7e46; box-shadow: 0 0 20px #f6b45a; opacity: 1; }
  100% { transform: translateX(calc(var(--push) * -1.4)) scale(.35) rotate(18deg); background: #ef7e46; opacity: 0; }
}
@keyframes jolt { 0%, 30% { border-color: #d94a2b; } 38% { transform: scale(1.06); background: #ef7e4680; } 70% { transform: none; opacity: 1; } 100% { opacity: 0; } }
@keyframes burst { 0%, 30% { opacity: 0; scale: .2; } 42% { opacity: 1; scale: 1; } 100% { opacity: 0; scale: 1.7; } }
@keyframes bump { 50% { transform: scale(1.28); } }

/* 横屏手机等矮卡片：让出横幅高度 */
@container pit (max-height: 104px) {
  .front { min-height: 28px; }
  .front::before { display: none; }
  .sign { padding-block: 2px; }
  .bills { min-height: 41px; padding-top: 4px; }
  .pit { height: 25px; }
}
/* 竖屏复盘的卡片更矮，仍要看得到钞票归谁、各押几颗 */
@container pit (max-height: 92px) {
  .front { min-height: 22px; }
  .sign { padding-block: 0 1px; }
  .sign i { font-size: 16px; }
  .sign b { font-size: 12px; }
  .bills { min-height: 36px; padding-top: 3px; font-size: 12px; }
  .slot { gap: 1px; }
  .pit { height: 23px; padding-bottom: 1px; }
  .tie { padding-block: 0; }
}
/* 横屏手机的卡片只有 130 多宽 */
@container pit (max-width: 150px) {
  .sign { gap: 4px; padding-inline: 5px; }
  .sign i { font-size: 18px; }
  .sign b { font-size: 12px; }
  .sign em { padding: 0 5px; }
  .sign em span { display: none; }
  .bills { font-size: 12.5px; }
  .pit { gap: 4px; font-size: 14px; }
  .tie { gap: 3px; padding-inline: 3px; }
  .c4 { gap: 2px; font-size: 10.6px; }
  .c5 { gap: 1px; font-size: 9.2px; }
  .crowd { gap: 2px; font-size: 12px; }
  .crowd .party b { margin-left: 1px; font-size: 11px; }
  .crowd .tie { gap: 2px; padding-inline: 2px; }
}
/* 横屏复盘六座排一行：宽度更紧，骰子可以折成两排 */
@container pit (max-width: 118px) {
  .front { min-height: 17px; }
  .sign i { display: none; }
  .bills { gap: 2px; padding-inline: 3px; font-size: 11px; }
  .c4, .c5 { flex-wrap: wrap; font-size: 11px; }
  .pit { flex-wrap: wrap; align-content: center; height: auto; min-height: 24px; padding: 0 2px; row-gap: 0; }
  .pit em { display: none; }
}
/* 大卡片：骰子逐颗摊开，钞票放大 */
@container pit (min-width: 225px) and (min-height: 150px) {
  .sign { gap: 9px; padding: 7px 12px; }
  .front::before { height: 14px; background-size: 18px 100%, auto; background-position: 3px 0, 0 0; background-image: radial-gradient(circle at 50% 46%, #fff6d8 0 2px, var(--bulb, #e2ae45) 2.500px 3.800px, #211b16 4px 4.800px, transparent 5.200px), linear-gradient(#b27b43, #8c6239); }
  .sign i { font-size: 28px; }
  .sign b { font-size: 17px; }
  .sign b { padding: 0 12px; border-radius: 8px; line-height: 1.6; }
  .sign em { padding: 0 10px; font-size: 13px; line-height: 22px; }
  .bills { gap: 8px; min-height: 58px; padding: 9px 12px 0; font-size: 18px; }
  .c5 { gap: 5px; font-size: 15px; }
  .slot { gap: 4px; }
  .owner { height: 18px; font-size: 12px; line-height: 18px; }
  .pit { gap: 10px; height: 38px; padding: 0 10px 3px; font-size: 19px; }
  .party b { margin-left: 5px; font-size: 15px; }
  .party .flat-die + .flat-die { display: block; margin-left: -4px; }
  .long .flat-die + .flat-die { display: none; }
  .crowd { gap: 7px; font-size: 16px; }
  .crowd .party b { margin-left: 4px; font-size: 14px; }
  .tie { gap: 8px; padding: 3px 7px; }
  .tie em, .vacant { font-size: 12.5px; }
}
@container pit (min-width: 290px) and (min-height: 200px) {
  .bills { min-height: 68px; padding-top: 12px; font-size: 21px; }
  .c4 { font-size: 20px; }
  .c5 { font-size: 18px; }
  .owner { height: 20px; font-size: 12.5px; line-height: 20px; }
  .pit { height: 44px; font-size: 21px; }
  .crowd { font-size: 18px; }
}
/* 够宽时逐颗摊开，抵消的字样也放得下 */
@container pit (min-width: 285px) and (min-height: 150px) {
  .long .flat-die + .flat-die { display: block; }
  .longer .flat-die + .flat-die { display: none; }
  .crowd em { display: inline; }
}

.casino-cell { position: relative; min-width: 0; min-height: 0; }
.casino-cell .casino { width: 100%; height: 100%; }
.casino-cell .lv-mark { position: absolute; z-index: 2; top: 4px; right: 4px; min-height: 25px; padding: 0 5px; font-size: 12px; color: var(--accent); }
@container lv (max-height: 515px) {
  .casino-cell .lv-mark { top: 1px; right: 2px; min-height: 18px; font-size: clamp(10px, 3.5vmin, 12px); padding-inline: 3px; border-radius: 6px; }
}
@container pit (max-height: 125px) {
  .marked .sign { padding-right: 42px; }
  .marked .sign em { display: none; }
}
@container pit (max-width: 118px) {
  .sign i { display: block; font-size: 15px; }
  .sign b { display: none; }
  .sign em { white-space: nowrap; }
  .bills { flex-wrap: nowrap; gap: 1px; padding-inline: 1px; font-size: 10px; }
  .c4, .c5 { font-size: 8px; }
  .c4 .slot :deep(small), .c5 .slot :deep(small) { font-size: 9px; }
  .c4 .slot :deep(.note small), .c5 .slot :deep(.note small) { display: none; }
  .pit .party b { font-size: 10px; margin-left: 1px; }
  .pit .party { font-size: 10px; }
  .pit .tie { padding: 0; gap: 1px; }
}
@container pit (max-height: 83px) {
  .front { min-height: 19px; }
  .sign { padding: 0 4px 1px; }
  .sign b { font-size: 10px; line-height: 1.2; }
  .sign i { font-size: 15px; }
  .bills { min-height: 27px; padding-top: 1px; font-size: 10px; }
  .owner { height: 11px; line-height: 11px; font-size: 10px; }
  .pit { min-height: 15px; height: 17px; gap: 2px; padding: 0 1px 1px; font-size: 11px; flex-wrap: nowrap; }
  .party b { font-size: 11px; }
  .party.pending, .tie { padding: 0; }
  .tie em { display: none; }
}
@container pit (max-height: 67px) {
  .front { min-height: 18px; }
  .bills { min-height: 18px; }
  .slot .owner { display: none; }
  .pit { min-height: 14px; }
  .vacant { font-size: 10px; }
}
</style>
