<script setup lang="ts">
/**
 * 一座赌场：霓虹横幅、钞票和押在这里的骰子。
 * 每张钞票下面写着照现在的骰子数归谁；同数的各方圈在一起标出「抵消」。预押的骰子一起算进预览。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import BankNote from './BankNote.vue'
import CasinoArt from './CasinoArt.vue'
import FlatDie from './FlatDie.vue'
import { standing, type CasinoState, type Hand } from './rules'
import { casinoName, CASINO_THEMES, diceVars } from './theme'

const props = defineProps<{
  face: number
  casino: CasinoState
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
const counts = computed(() => props.casino.dice.map((d, i) => d + (props.pending ? (i === props.pending.seat ? props.pending.own : 0) + (i === props.n ? props.pending.neutral : 0) : 0)))
const now = computed(() => standing(counts.value, props.casino.bills))
/** 拿钱的按名次排在前面，抵消的按数量成组排在后面 */
const ties = computed(() => [...new Set(now.value.tied.map((i) => counts.value[i]!))].sort((a, b) => b - a).map((count) => ({ count, parties: now.value.tied.filter((i) => counts.value[i] === count) })))
/** 骰子行要占多宽（按大卡片的字号估算）：放不下就每方只画一颗，人多或抵消多时再缩小一档 */
const crowd = computed(() => { const parties = now.value.order.length + now.value.tied.length; return parties > 4 || (parties === 4 && ties.value.length > 0) })
const width = computed(() => { const inside = [...now.value.order, ...now.value.tied]; return inside.reduce((w, i) => w + 28 + counts.value[i]! * 17, 0) + (inside.length - 1) * 10 + ties.value.length * 44 })
const isPending = (party: number) => !!props.pending && ((party === props.pending.seat && props.pending.own > 0) || (party === props.n && props.pending.neutral > 0))
const push = (i: number, total: number) => (i === 0 ? '9px' : i === total - 1 ? '-9px' : '0px')
const summary = computed(() => {
  const { order, takes } = now.value
  const money = props.casino.bills.map((b, k) => `${b} 万${takes[k] === null ? '还没人拿' : `归${props.nameOf(takes[k]!)}`}`)
  const inside = order.map((i) => `${props.nameOf(i)} ${counts.value[i]} 颗`)
  const off = ties.value.map((t) => `${t.parties.map((i) => props.nameOf(i)).join('、')}同为 ${t.count} 颗，抵消`)
  return [money.join('，'), [...inside, ...off].join('；') || '还没有人押骰子'].filter(Boolean).join('。')
})
const title = computed(() => `${props.face} 号 · ${casinoName(props.face)}`)
</script>

<template>
  <button
    type="button" class="casino" :class="{ 'card-lift': can, can, picked, lit, dim, clash, returning }" :style="{ '--neon': theme.neon, '--glow': theme.glow, '--sky': theme.sky[1] }"
    :data-casino="face" :data-tip="blocked || `${title}|${summary}`" :data-tip-tap="blocked ? '' : undefined" :aria-label="`${title}。${summary}${can ? `。可以押 ${can} 颗` : ''}`" :aria-pressed="can ? picked : undefined" @click="can && emit('choose')"
  >
    <span class="front">
      <AssetImage class="shot" :src="`lasvegas/casinos/c${face}`"><template #fallback><CasinoArt class="shot" :face="face" /></template></AssetImage>
      <span class="sign"><i><FlatDie :value="face" /></i><b>{{ casinoName(face) }}</b><em v-if="can" class="num"><span>{{ picked ? '已选' : '可押' }}</span>{{ can }} 颗</em></span>
    </span>
    <span class="bills" :class="`c${casino.bills.length}`">
      <span v-for="(bill, k) in casino.bills" :key="`${round}-${k}`" class="slot" :class="{ gone: gone.includes(k), idle: now.takes[k] === null && now.order.length + ties.length > 0 }" :data-bill="k" :style="{ '--i': k + face }">
        <BankNote :value="bill" />
        <small v-if="now.takes[k] != null" class="owner" :class="{ mine: now.takes[k] === me }" :style="diceVars(now.takes[k]!, n)">{{ now.takes[k] === n ? '搅局' : nameOf(now.takes[k]!) }}</small>
        <small v-else class="owner nobody" aria-hidden="true" />
      </span>
    </span>
    <span class="pit" :class="{ crowd, long: crowd || width > 205, longer: crowd || width > 262 }" data-pit>
      <span v-for="party in now.order" :key="party" class="party win" :class="{ mine: party === me, pending: isPending(party) }" :style="diceVars(party, n)"><FlatDie v-for="i in counts[party]" :key="i" :value="face" /><b class="num">{{ counts[party] }}</b></span>
      <span v-for="t in ties" :key="`t${t.count}`" class="tie">
        <span v-for="(party, i) in t.parties" :key="party" class="party" :class="{ mine: party === me, pending: isPending(party) }" :style="{ ...diceVars(party, n), '--push': push(i, t.parties.length) }"><FlatDie v-for="d in counts[party]" :key="d" :value="face" /><b class="num">{{ counts[party] }}</b></span>
        <em>抵消</em>
      </span>
      <small v-if="!now.order.length && !ties.length && casino.bills.length" class="vacant">还没人押</small>
    </span>
  </button>
</template>

<style scoped>
/* 赌场是桌上的道具：明暗主题都用夜色底，文字固定浅色 */
.casino {
  container: pit / size; position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 0; border: 1.5px solid color-mix(in srgb, var(--neon) 42%, #1b1f2e); border-radius: 13px; overflow: hidden; color: #eef1fa; text-align: left; cursor: default;
  background: radial-gradient(120% 80% at 50% 0, color-mix(in srgb, var(--glow) 26%, transparent), transparent 70%), var(--sky); box-shadow: 0 4px 12px -6px #0009, var(--lift-shadow, 0 0 #0000); transition: transform .32s var(--ease-spring), border-color .2s, box-shadow .28s, opacity .25s, filter .25s;
}
.can { cursor: pointer; border-color: var(--neon); box-shadow: 0 0 0 1px var(--neon), 0 0 14px -3px var(--neon), var(--lift-shadow, 0 0 #0000); }
.picked, .lit { border-color: var(--neon); box-shadow: 0 0 0 2.5px var(--neon), 0 0 24px -2px var(--neon), var(--lift-shadow, 0 0 #0000); }
/* 压暗而不是变透明：浅色桌面上也不会发灰，上面的字仍然读得清 */
.dim { filter: saturate(.6) brightness(.66); }

.front { flex: 1 1 0; position: relative; display: block; min-height: 34px; overflow: hidden; border-bottom: 1px solid color-mix(in srgb, var(--neon) 38%, transparent); }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.sign { position: absolute; inset: auto 0 0; display: flex; align-items: center; gap: 6px; padding: 4px 8px; background: linear-gradient(90deg, #05070ed9, #05070e73 45%, transparent 78%); }
.sign i { --fill: #0b0e18; --edge: var(--neon); --pip: var(--neon); display: block; font-size: 20px; filter: drop-shadow(0 0 4px var(--neon)); }
.sign b { flex: 1; min-width: 0; overflow: hidden; font-size: 13px; font-weight: 700; line-height: 1.4; color: #fff; text-overflow: ellipsis; text-shadow: 0 0 9px var(--neon), 0 1px 2px #000; white-space: nowrap; }
.sign em { flex: none; padding: 0 6px; border-radius: 99px; background: var(--neon); color: #0c0f18; font-size: 11px; font-style: normal; font-weight: 750; line-height: 18px; }

.sign em span { margin-right: 4px; }

/* 钞票发完后仍占着位置，横幅不会忽高忽低 */
.bills { flex: none; display: flex; justify-content: center; gap: 4px; min-height: 43px; padding: 6px 6px 0; font-size: 13.5px; }
.c4 { font-size: 12px; }
.c5 { gap: 3px; font-size: 10.6px; }
/* 归属标签和钞票同宽，昵称再长也不会把钞票挤开 */
.slot { flex: none; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 2px; width: 2.7em; transition: opacity .2s; }
.gone { opacity: 0; transition: none; }
.idle :deep(.note) { filter: saturate(.45) brightness(.72); }
.owner { width: 100%; height: 15px; padding: 0 2px; overflow: hidden; border-radius: 4px; background: var(--fill); color: var(--pip); font-size: 11px; font-weight: 700; line-height: 15px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.owner.mine { box-shadow: 0 0 0 1.5px #fff; }
.nobody { background: none; box-shadow: inset 0 0 0 1px #ffffff2e; }

.pit { flex: none; display: flex; align-items: center; justify-content: center; gap: 5px; height: 28px; padding: 0 6px 2px; font-size: 15px; }
.party { display: inline-flex; align-items: center; border-radius: 6px; }
.party b { margin-left: 3px; font-size: 13px; font-weight: 750; line-height: 1; color: #fff; }
.party .flat-die + .flat-die { display: none; }
.party.mine { box-shadow: 0 1.5px 0 #fff; border-radius: 0; }
.party.pending { padding: 2px 4px; border-radius: 6px; box-shadow: 0 0 0 1.5px #fff; animation: await 1s ease-in-out infinite alternate; }
@keyframes await { to { box-shadow: 0 0 0 1.5px #fff, 0 0 10px 1px var(--neon); } }
.tie { position: relative; display: inline-flex; align-items: center; gap: 5px; padding: 2px 4px 2px 5px; border: 1px dashed #fb7185; border-radius: 8px; background: #f43f5e2b; }
/* 抵消的骰子划掉：人多时放不下「抵消」两个字，靠红圈和斜线也看得懂 */
.tie .party { position: relative; }
.tie .flat-die { opacity: .72; }
.tie .party::before { content: ''; position: absolute; z-index: 1; left: -.1em; top: 50%; width: 1.2em; height: 2px; border-radius: 2px; background: #ff5c77; box-shadow: 0 0 0 .5px #3b0714; transform: rotate(-42deg); }
.crowd { gap: 4px; font-size: 13px; }
.crowd .party b { margin-left: 2px; font-size: 12px; }
.crowd .tie { gap: 4px; padding-inline: 3px; }
.crowd em { display: none; }
.tie em { color: #ffb3c0; font-size: 11px; font-style: normal; font-weight: 700; line-height: 14px; white-space: nowrap; }
.vacant { color: #a5aec4; font-size: 11.5px; }

@media (prefers-reduced-motion: no-preference) {
  .slot { animation: deal .42s var(--ease-out) backwards; animation-delay: calc(var(--i) * 45ms); }
  .returning .slot { opacity: 0; transform: translateY(26px) scale(.7); transition: transform .24s ease-in, opacity .24s; }
  /* 同数相撞：各退半步、迎面撞上、泛红，再碎成小块消散 */
  .clash .tie .party { animation: clash var(--clash, .76s) cubic-bezier(.22, 1, .36, 1) both; }
  .clash .tie { animation: jolt var(--clash, .76s) both; }
  .clash .tie::after { content: ''; position: absolute; left: 50%; top: 50%; width: 54px; height: 54px; border-radius: 50%; translate: -50% -50%; pointer-events: none; background: radial-gradient(circle, #fff 0 6%, #fb7185 14%, #f43f5e88 34%, transparent 66%); animation: burst var(--clash, .76s) ease-out both; }
  .clash .win { animation: bump .36s var(--ease-spring) .4s backwards; }
}
@keyframes deal { from { opacity: 0; transform: translateY(-22px) rotate(-7deg) scale(.8); } }
@keyframes clash {
  0% { transform: none; }
  16% { transform: translateX(calc(var(--push) * -.7)); }
  38% { transform: translateX(var(--push)) scale(1.2) rotate(-8deg); background: #f43f5e; box-shadow: 0 0 18px #f43f5e; }
  56% { transform: translateX(calc(var(--push) * -.3)) scale(1.08) rotate(5deg); background: #f43f5e; box-shadow: 0 0 22px #f43f5e; opacity: 1; }
  100% { transform: translateX(calc(var(--push) * -1.4)) scale(.35) rotate(18deg); background: #f43f5e; opacity: 0; }
}
@keyframes jolt { 0%, 30% { border-color: #fb7185; } 38% { transform: scale(1.06); background: #f43f5e80; } 70% { transform: none; opacity: 1; } 100% { opacity: 0; } }
@keyframes burst { 0%, 30% { opacity: 0; scale: .2; } 42% { opacity: 1; scale: 1; } 100% { opacity: 0; scale: 1.7; } }
@keyframes bump { 50% { transform: scale(1.28); } }

/* 横屏手机等矮卡片：让出横幅高度 */
@container pit (max-height: 104px) {
  .front { min-height: 28px; }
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
  .sign i { font-size: 28px; }
  .sign b { font-size: 17px; }
  .sign em { padding: 0 10px; font-size: 13px; line-height: 24px; }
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
</style>
