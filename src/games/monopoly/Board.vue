<script setup lang="ts">
/** 环形棋盘：地块、房屋、棋子。中间留给插槽。文字一律正向，不跟着边旋转。 */
import { ArrowBigLeft, CircleParking, Droplets, Gem, Receipt, Siren, Sparkles, TrainFront, Zap } from 'lucide-vue-next'
import { computed } from 'vue'
import { BOARD, isLot, JAIL } from './data'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { renewalGroup, type MonopolyState } from './rules'
import { CORNER, DECK_BACKS, GROUP_COLORS, rectOf, SEAT_COLORS, TOKENS } from './ui'

const props = defineProps<{ s: MonopolyState; positions: number[]; names: string[]; focus: number | null; turn: number; hop: number; tips: string[] }>()
const emit = defineEmits<{ inspect: [at: number] }>()
const BAR = 27
const cells = BOARD.map((space, at) => {
  const r = rectOf(at)
  const flat = r.side === 'top' || r.side === 'bottom'
  // 色带靠棋盘内侧，所有者条靠外侧
  const bar = r.side === 'bottom' ? { x: r.x, y: r.y, w: r.w, h: BAR } : r.side === 'top' ? { x: r.x, y: r.h - BAR, w: r.w, h: BAR } : r.side === 'left' ? { x: r.w - BAR, y: r.y, w: BAR, h: r.h } : { x: r.x, y: r.y, w: BAR, h: r.h }
  const edge = r.side === 'bottom' ? { x: r.x + 3, y: r.y + r.h - 13, w: r.w - 6, h: 10 } : r.side === 'top' ? { x: r.x + 3, y: 3, w: r.w - 6, h: 10 } : r.side === 'left' ? { x: 3, y: r.y + 3, w: 10, h: r.h - 6 } : { x: r.x + r.w - 13, y: r.y + 3, w: 10, h: r.h - 6 }
  const lot = isLot(space) ? space : null
  const cx = r.side === 'left' ? r.x + 57 : r.side === 'right' ? r.x + r.w - 57 : r.x + r.w / 2
  const cy = r.side === 'bottom' ? r.y + 72 : r.side === 'top' ? r.y + (isLot(space) && space.kind === 'lot' ? 58 : 68) : r.y + r.h / 2
  return { at, space, lot, r, flat, bar, edge, cx, cy, color: lot ? GROUP_COLORS[lot.group] : '' }
})
const icon = (at: number) => {
  const space = BOARD[at]!
  if (space.kind === 'station') return TrainFront
  if (space.kind === 'utility') return at === 12 ? Zap : Droplets
  if (space.kind === 'fate') return Sparkles
  if (space.kind === 'tax') return at === 4 ? Receipt : Gem
  return null
}
const houses = (at: number) => {
  const { bar, flat } = cells[at]!, n = props.s.houses[at]!
  if (n === 5) return [{ x: bar.x + bar.w / 2, y: bar.y + bar.h / 2, hotel: true }]
  return Array.from({ length: n }, (_, i) => { const d = (i - (n - 1) / 2) * 18.5; return { x: bar.x + bar.w / 2 + (flat ? d : 0), y: bar.y + bar.h / 2 + (flat ? 0 : d), hotel: false } })
}
/** 房子和酒店的轮廓，竖边上的酒店立着放 */
function roof(h: { x: number; y: number; hotel: boolean }, flat: boolean) {
  if (!h.hotel) return `M${h.x - 7.5} ${h.y + 8}v-9l7.5-7 7.5 7v9z`
  return flat ? `M${h.x - 18} ${h.y + 9}v-11l7-8h22l7 8v11z` : `M${h.x - 10} ${h.y + 15}v-22l10-9 10 9v22z`
}
const tokens = computed(() => props.s.players.flatMap((p, seat) => {
  if (p.out) return []
  const at = props.positions[seat]!, r = rectOf(at)
  const jailed = at === JAIL && p.jail > 0
  const same = props.s.players.map((q, i) => ({ q, i })).filter(({ q, i }) => !q.out && props.positions[i] === at && (at !== JAIL || q.jail > 0 === jailed)).map(({ i }) => i)
  const i = same.indexOf(seat), n = same.length
  const cols = r.side === 'left' || r.side === 'right' || r.side === 'corner' ? 3 : 2
  const rows = Math.ceil(n / cols), row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols)
  const gap = 38
  const base = jailed ? { x: r.x + 82, y: r.y + 46 } : at === JAIL ? { x: r.x + 60, y: r.y + 106 } : { x: cells[at]!.cx, y: r.side === 'corner' ? r.y + 44 : r.y + r.h / 2 + (r.side === 'bottom' ? 34 : 22) }
  return [{ seat, at, x: base.x + ((i % cols) - (inRow - 1) / 2) * gap, y: base.y + (row - (rows - 1) / 2) * gap }]
}))
</script>

<template>
  <div class="mb">
    <svg viewBox="0 0 1000 1000" role="group" aria-label="棋盘">
      <defs>
        <pattern id="mp-hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="var(--mp-hatch-a)" fill-opacity=".72" /><path d="M0 0V14" stroke="var(--mp-hatch-b)" stroke-width="5" stroke-opacity=".55" /></pattern>
        <linearGradient id="mp-felt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--mp-felt-a)" /><stop offset="1" stop-color="var(--mp-felt-b)" /></linearGradient>
        <radialGradient v-for="(c, i) in SEAT_COLORS" :id="`mp-token-${i}`" :key="i" cx=".38" cy=".3" r=".9"><stop offset="0" :stop-color="`color-mix(in srgb, ${c} 80%, #fffdf7)`" /><stop offset="1" :stop-color="c" /></radialGradient>
        <clipPath id="mp-map"><rect :x="CORNER" :y="CORNER" :width="1000 - CORNER * 2" :height="1000 - CORNER * 2" /></clipPath>
      </defs>
      <rect width="1000" height="1000" rx="20" fill="var(--mp-board-bg)" />
      <rect x="5" y="5" width="990" height="990" rx="16" fill="var(--mp-tile-bg)" />
      <rect :x="CORNER" :y="CORNER" :width="1000 - CORNER * 2" :height="1000 - CORNER * 2" fill="url(#mp-felt)" />
      <!-- 手账城市地图：河、公园、街区和马路，压得很淡，只给中央垫个底 -->
      <g clip-path="url(#mp-map)" opacity=".62" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <g fill="var(--mp-park)"><path d="M150 610q60-50 130-20t90 90-60 110-130 30-70-90 40-120Z" /><path d="M620 170q90-40 170 10t60 110-120 50-130-60 20-110Z" /></g>
        <path d="M110 380q130-60 220 30t210 60 170 110 180 40" stroke="var(--mp-river)" stroke-width="58" />
        <g fill="var(--mp-block)"><rect x="196" y="196" width="92" height="66" rx="8" /><rect x="430" y="180" width="110" height="80" rx="8" /><rect x="700" y="430" width="120" height="78" rx="8" /><rect x="440" y="700" width="96" height="88" rx="8" /><rect x="680" y="730" width="130" height="76" rx="8" /><rect x="190" y="470" width="80" height="60" rx="8" /></g>
        <g stroke="var(--mp-road-edge)" stroke-width="26"><path d="M340 110v320q0 60 60 90t60 110v260M590 110v230q0 70-60 110T400 520M890 370H660q-60 0-90 50M890 660H640q-80 0-180-20M110 310h230" /></g>
        <g stroke="var(--mp-road)" stroke-width="21"><path d="M340 110v320q0 60 60 90t60 110v260M590 110v230q0 70-60 110T400 520M890 370H660q-60 0-90 50M890 660H640q-80 0-180-20M110 310h230" /></g>
        <g stroke="var(--mp-road-edge)" stroke-width="2.4" stroke-dasharray="11 11"><path d="M340 110v320q0 60 60 90t60 110v260M890 370H660q-60 0-90 50M890 660H640q-80 0-180-20" /></g>
      </g>
      <rect :x="CORNER" :y="CORNER" :width="1000 - CORNER * 2" :height="1000 - CORNER * 2" fill="none" stroke="var(--mp-line)" stroke-width="2.4" />
      <rect :x="CORNER + 10" :y="CORNER + 10" :width="980 - CORNER * 2" :height="980 - CORNER * 2" rx="12" fill="none" stroke="var(--mp-gold)" stroke-opacity=".6" stroke-width="2" />
      <g
        v-for="c in cells" :key="c.at" v-memo="[s.owner[c.at], s.houses[c.at], s.mortgaged[c.at], focus === c.at, tips[c.at], renewalGroup(s), s.renewal?.paidRound]" class="cell" :data-at="c.at" :data-tip="tips[c.at]" :class="{ lot: c.lot }"
        :role="c.lot ? 'button' : undefined" :aria-label="c.lot ? `${c.lot.name}${s.owner[c.at] === null ? '，无主' : `，${names[s.owner[c.at]!]}`}` : undefined" @click="c.lot && emit('inspect', c.at)"
      >
        <rect :x="c.r.x" :y="c.r.y" :width="c.r.w" :height="c.r.h" class="tile" fill="transparent" stroke="var(--mp-line)" stroke-width="2.4" />
        <template v-if="c.lot">
          <rect v-if="s.owner[c.at] !== null" :x="c.r.x + 1" :y="c.r.y + 1" :width="c.r.w - 2" :height="c.r.h - 2" :fill="SEAT_COLORS[s.owner[c.at]!]" fill-opacity=".17" />
          <rect v-if="s.mortgaged[c.at]" :x="c.r.x + 1" :y="c.r.y + 1" :width="c.r.w - 2" :height="c.r.h - 2" fill="url(#mp-hatch)" />
          <rect v-if="c.lot.kind === 'lot'" :x="c.bar.x + 1" :y="c.bar.y + 1" :width="c.bar.w - 2" :height="c.bar.h - 2" :fill="c.color" stroke="#211b16" stroke-width="2" />
          <component :is="icon(c.at)" v-if="icon(c.at)" :x="c.cx - 19" :y="c.flat ? c.cy - 52 : c.cy - 38" :size="38" color="var(--mp-icon)" :stroke-width="1.9" />
          <text :x="c.cx" :y="c.lot.kind === 'lot' ? (c.flat ? c.cy + 2 : c.cy + 1) : c.flat ? c.cy + 14 : c.cy + 22" class="name" :class="{ long: c.lot.name.length > 2, wide: c.lot.name.length > 3 && c.flat }">{{ c.lot.name }}</text>
          <text v-if="c.lot.kind === 'lot' || c.flat" :x="c.cx" :y="c.flat ? c.cy + (c.lot.kind === 'lot' ? 32 : 38) : c.cy + 29" class="price">{{ s.renewal && c.lot.group === renewalGroup(s) && s.renewal.paidRound !== s.round ? '翻修' : c.lot.price }}</text>
          <rect v-if="s.owner[c.at] !== null" :x="c.edge.x" :y="c.edge.y" :width="c.edge.w" :height="c.edge.h" rx="4" :fill="SEAT_COLORS[s.owner[c.at]!]" stroke="#211b16" stroke-width="1.6" />
          <template v-if="s.mortgaged[c.at]"><circle :cx="c.bar.x + c.bar.w / 2" :cy="c.bar.y + c.bar.h / 2" r="17" fill="#40362e" stroke="#fffdf7" stroke-width="2" /><text :x="c.bar.x + c.bar.w / 2" :y="c.bar.y + c.bar.h / 2 + 7.5" class="pawned">押</text></template>
          <g v-for="(h, i) in houses(c.at)" :key="`${h.hotel}${i}`" class="house" :style="{ transformOrigin: `${h.x}px ${h.y}px` }">
            <path :d="roof(h, c.flat)" class="lining" /><path :d="roof(h, c.flat)" :class="h.hotel ? 'hotel' : 'hut'" />
          </g>
        </template>
        <template v-else-if="c.space.kind === 'chance' || c.space.kind === 'fate' || c.space.kind === 'tax'">
          <text v-if="c.space.kind === 'chance'" :x="c.cx" :y="c.flat ? c.cy - 6 : c.cy + 2" class="mark">?</text>
          <component :is="icon(c.at)" v-else :x="c.cx - 21" :y="c.flat ? c.cy - 48 : c.cy - 36" :size="42" :color="c.space.kind === 'fate' ? 'var(--mp-blue)' : 'var(--mp-tan)'" :stroke-width="1.8" />
          <text :x="c.cx" :y="c.flat ? c.cy + 28 : c.cy + 30" class="name" :class="{ long: c.space.name.length > 2 }">{{ c.space.name }}</text>
          <text v-if="c.space.amount && c.flat" :x="c.cx" :y="c.cy + 50" class="price">付 {{ c.space.amount }}</text>
        </template>
        <template v-else-if="c.space.kind === 'go'"><AssetImage svg src="monopoly/corners/go" :x="c.r.x + 30" :y="c.r.y + 4" width="70" height="70"><template #fallback><ArrowBigLeft :x="c.r.x + 34" :y="c.r.y + 8" :size="62" color="var(--mp-red)" fill="var(--mp-red)" /></template></AssetImage><text :x="c.r.x + 65" :y="c.r.y + 98" class="name">起点</text><text :x="c.r.x + 65" :y="c.r.y + 121" class="price">领 200</text></template>
        <template v-else-if="c.space.kind === 'jail'">
          <rect :x="c.r.x + 36" :y="c.r.y + 2" width="92" height="90" fill="var(--mp-cell)" stroke="var(--mp-line)" stroke-width="2" /><AssetImage svg src="monopoly/corners/jail" :x="c.r.x + 37" :y="c.r.y + 3" width="90" height="88"><template #fallback><path v-for="i in 5" :key="i" :d="`M${c.r.x + 36 + i * 15.3} ${c.r.y + 3}v88`" stroke="var(--mp-bars)" stroke-width="3.5" stroke-opacity=".5" /></template></AssetImage>
          <text :x="c.r.x + 82" :y="c.r.y + 85" class="tiny">监狱</text><text :x="c.r.x + 18" :y="c.r.y + 40" class="tiny">探</text><text :x="c.r.x + 18" :y="c.r.y + 64" class="tiny">监</text>
        </template>
        <template v-else-if="c.space.kind === 'parking'"><AssetImage svg src="monopoly/corners/parking" :x="c.r.x + 28" :y="c.r.y + 8" width="74" height="74"><template #fallback><CircleParking :x="c.r.x + 34" :y="c.r.y + 14" :size="62" color="var(--mp-blue)" :stroke-width="1.8" /></template></AssetImage><text :x="c.r.x + 65" :y="c.r.y + 106" class="name long">免费停车</text></template>
        <template v-else><AssetImage svg src="monopoly/corners/gotojail" :x="c.r.x + 28" :y="c.r.y + 8" width="74" height="74"><template #fallback><Siren :x="c.r.x + 34" :y="c.r.y + 14" :size="62" color="var(--mp-red)" :stroke-width="1.8" /></template></AssetImage><text :x="c.r.x + 65" :y="c.r.y + 106" class="name long">进监狱</text></template>
        <rect v-if="focus === c.at" class="focus" :x="c.r.x + 2" :y="c.r.y + 2" :width="c.r.w - 4" :height="c.r.h - 4" rx="6" />
      </g>
      <g v-for="t in tokens" :key="t.seat" class="token" :class="{ now: t.seat === turn }" :data-token="t.seat" :style="{ transform: `translate(${t.x}px, ${t.y}px)` }">
        <g :key="t.seat === turn ? hop : 0" :class="{ hop: t.seat === turn && hop }">
          <ellipse cx="0" cy="24" rx="20" ry="6" fill="#261c10" opacity=".34" /><circle v-if="t.seat === turn && hop" class="ripple" cy="18" r="20" fill="none" :stroke="SEAT_COLORS[t.seat]" stroke-width="3" />
          <circle cy="4" r="21" :fill="`color-mix(in srgb, ${SEAT_COLORS[t.seat]} 58%, #211b16)`" stroke="#211b16" stroke-width="2.4" /><circle class="face" r="21" :fill="`url(#mp-token-${t.seat})`" stroke="#211b16" stroke-width="2.4" /><circle class="ring" r="17.6" fill="none" stroke="#fffdf7" stroke-width="2" />
          <component :is="TOKENS[t.seat]" x="-12" y="-12" :size="24" color="#fffdf7" :stroke-width="2.4" />
        </g>
      </g>
    </svg>
    <div class="middle">
      <div class="emblem" aria-hidden="true"><AssetImage src="monopoly/center-emblem"><template #fallback>
        <svg viewBox="0 0 400 400"><g fill="none" stroke="currentColor"><circle cx="200" cy="200" r="178" stroke-width="3" /><circle cx="200" cy="200" r="168" stroke-width="1" stroke-dasharray="2 7" /><path d="M46 246H354" stroke-width="2" /></g>
          <path fill="currentColor" d="M70 246V206h20v-28h22v20h14v-58h10l6-16 6 16h10v72h12v-38h26v-46l14-24 14 24v46h22v30h14v-60h24v44h16v-22h18v50h16v30ZM62 262h276l-10 14H72ZM92 286h216l-12 14H104ZM130 310h140l-20 14H150Z" /></svg>
      </template></AssetImage></div>
      <div v-for="(n, d) in s.left" :key="d" class="deck" :class="`k${d}`" aria-hidden="true"><i /><i /><span><CardBack :seal="d ? '命' : '机'" :tone="DECK_BACKS[d]" /></span><b>{{ d ? '命运' : '机会' }}<small class="num">{{ n }}</small></b></div>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.mb { position: relative; width: 1000px; height: 1000px; }
svg { max-width: none; }
.mb > svg { width: 1000px; height: 1000px; border-radius: 20px; overflow: hidden; }
.middle { position: absolute; inset: 132px; }
.middle > :slotted(*) { position: relative; }
.emblem { position: absolute; inset: 12%; color: var(--mp-emblem); opacity: .11; pointer-events: none; } .emblem :deep(img), .emblem svg { width: 100%; height: 100%; object-fit: contain; } .emblem:has(img) { opacity: .5; }
/* 两叠牌放在台面对角，只作展示 */
.deck { position: absolute; width: 124px; height: 84px; pointer-events: none; } .deck.k0 { left: 26px; top: 26px; rotate: -8deg; } .deck.k1 { right: 26px; bottom: 26px; rotate: -8deg; }
.deck > :is(i, span) { position: absolute; inset: 0; overflow: hidden; border: 2.4px solid var(--ink); border-radius: 11px; background: var(--ivory-2); } .deck i:first-child { box-shadow: 0 4px 6px rgba(38, 28, 16, .3); }
.deck i:first-child { transform: translate(6px, 6px); } .deck i:nth-child(2) { transform: translate(3px, 3px); }
.deck b { position: absolute; left: 50%; bottom: -13px; display: flex; align-items: baseline; gap: 6px; padding: 0 11px; border: 2.4px solid var(--ink); border-radius: 9px; background: var(--ivory); color: var(--ink); font-size: 21px; line-height: 28px; white-space: nowrap; transform: translateX(-50%); } .deck small { font-size: 18px; font-weight: 600; opacity: .8; }
[data-theme='dark'] .deck :is(i, b) { filter: brightness(.86); }
text { text-anchor: middle; fill: var(--mp-ink); font-weight: 600; pointer-events: none; }
.name { font-size: 29px; font-weight: 700; }
.name.long { font-size: 20px; }
.name.wide { font-size: 18.5px; }
.price { font-size: 21px; fill: var(--mp-ink-2); }
.mark { font-size: 56px; font-weight: 800; fill: var(--mp-orange); }
.tiny { font-size: 20px; font-weight: 700; }
.pawned { font-size: 21px; fill: var(--ivory); }
/* 木作小屋：外墨线、里象牙边，压在同色色带上也看得见 */
.hut, .hotel { stroke: var(--ink); stroke-width: 2.2; stroke-linejoin: round; }
.lining { fill: none; stroke: var(--ivory); stroke-width: 6; stroke-linejoin: round; }
.hut { fill: #6fc08d; } .hotel { fill: #f0c455; }
.cell.lot { cursor: pointer; }
.cell.lot:hover > .tile { fill: var(--mp-hover); }
.focus { fill: none; stroke: var(--accent); stroke-width: 6; animation: pulse .7s ease-in-out infinite alternate; }
@keyframes pulse { from { stroke-opacity: .45; } }
.token { transition: transform .13s ease-out; pointer-events: none; }
.token.now .ring { stroke: #f6d365; stroke-width: 3; }
.ripple { transform-origin: 0 18px; animation: ripple .5s ease-out both; }
@keyframes ripple { from { transform: scale(.5, .16); opacity: .9; } to { transform: scale(1.9, .6); opacity: 0; } }
.hop { animation: hop .13s ease-out; }
@keyframes hop { 50% { transform: translateY(-13px) scale(1.12); } }
.house { animation: drop .34s var(--ease-spring) both; }
@keyframes drop { from { transform: translateY(-46px) scale(1.5); opacity: 0; } }
</style>
