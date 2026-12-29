<script setup lang="ts">
import { Anchor, ChevronsRight, Coins, Dices, Hammer, Minus, Plus, Ship, Store, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { hexPoints, toPixel } from '../core/hex'
import type { GameSession } from '../core/types'
import { DEPOT_SLOTS, GOODS_NAME, GRID, KIND_NAME, LANDS, PHASE_BONUS, PHASE_NAME, TILES, WORK_FOUR, describe, type Kind } from './data'
import Die from './Die.vue'
import { adjustCost, depotOf, fitReason, freeSlot, has, legalActions, seatOf, sellRate, shipLoad, type BurgundyAction, type BurgundyState, type Pending } from './engine'
import { COLORS, GOODS_COLOR, SEAT_COLOR } from './palette'
import RollNum from './RollNum.vue'
import TileArt from './TileArt.vue'

const props = defineProps<{ session: GameSession<BurgundyState, BurgundyAction> }>()
const root = ref<HTMLElement | null>(null)
const s = computed(() => props.session.state)
const me = computed(() => props.session.mySeat)
const name = (seat: number) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`

// ---------------- 视角与选择 ----------------
const watched = ref<number | null>(null)
const shown = computed(() => watched.value ?? me.value ?? s.value.order[s.value.turn] ?? 0)
const board = computed(() => s.value.players[shown.value]!)
const land = computed(() => LANDS[board.value.land]!)
const mine = computed(() => (me.value === null ? null : s.value.players[me.value]!))
const tab = ref<'market' | 'land'>('market')
const die = ref(0)
/** 用工人把骰点调到几点 */
const pip = ref(1)
const slot = ref<number | null>(null)
const info = ref<{ tile: number; from: 'depot' | 'black' | 'store' | 'land' | 'opponent' } | null>(null)
const choices = ref<Array<{ tile: number; action: BurgundyAction }>>([])
const confirmEnd = ref(false)
const confirmSalvage = ref(false)
watch([info, slot, s], () => { confirmSalvage.value = false })
const rolling = ref(false)

const acting = computed(() => props.session.isMyTurn && !props.session.busy && s.value.step === 'act' && mine.value !== null)
const top = computed<Pending | null>(() => s.value.pending.at(-1) ?? null)
const all = computed(() => (acting.value ? legalActions(s.value, me.value!) : []))
watch(() => [s.value.step, me.value, props.session.isMyTurn, mine.value?.used.join(), mine.value?.dice.join()], () => {
  if (!mine.value) return
  if (mine.value.used[die.value]) die.value = mine.value.used[0] ? 1 : 0
  pip.value = mine.value.dice[die.value]!
}, { immediate: true })
function choose(i: number) {
  if (!mine.value || mine.value.used[i]) return
  die.value = i
  pip.value = mine.value.dice[i]!
  play('tick')
}
function nudge(by: number) { pip.value = ((pip.value - 1 + by + 6) % 6) + 1; play('tick') }
const cost = computed(() => (mine.value ? adjustCost(mine.value, mine.value.dice[die.value]!, pip.value, 'sell') : 0))

/** 一个动作需要的点数；与点数无关的返回 null */
function targetOf(a: BurgundyAction): number | null {
  if (a.type === 'take') return depotOf(s.value, a.tile) + 1
  if (a.type === 'sell') return a.good + 1
  if (a.type === 'place') return land.value.dice[a.at]!
  return null
}
/** 当前骰子、当前点数能做的事；带免费 ±1 能力时把免费的也算进来 */
const options = computed(() => all.value.filter((a) => {
  if (!('die' in a) || a.die === -1) return true
  if (a.die !== die.value) return false
  const t = targetOf(a)
  if (t === null || t === pip.value) return true
  const purpose = a.type === 'take' ? 'take' : a.type === 'sell' ? 'sell' : TILES[mine.value!.store[(a as { slot: number }).slot]!]!.kind
  return adjustCost(mine.value!, mine.value!.dice[die.value]!, t, purpose) === 0
}))
const takeable = computed(() => new Set(options.value.flatMap((a) => (a.type === 'take' ? [a.tile] : []))))
const buyable = computed(() => new Set(all.value.flatMap((a) => (a.type === 'buy' ? [a.tile] : []))))
const spots = computed(() => new Set(watched.value !== null && watched.value !== me.value ? [] : options.value.flatMap((a) => (a.type === 'place' && (slot.value === null || a.slot === slot.value) ? [a.at] : []))))
/** 选中的暂存板块在领地里能放的全部格子，不管点数够不够，用虚线提示 */
const reach = computed(() => {
  const p = mine.value, tile = slot.value === null ? -1 : p?.store[slot.value] ?? -1
  return new Set(p && tile !== -1 && shown.value === me.value ? land.value.byKind[TILES[tile]!.kind].filter((at) => !fitReason(p, tile, at)) : [])
})
const fits = computed(() => new Set(options.value.flatMap((a) => (a.type === 'place' ? [a.slot] : []))))
const sellable = computed(() => new Set(options.value.flatMap((a) => (a.type === 'sell' ? [a.good] : []))))
const loadable = computed(() => new Set(options.value.flatMap((a) => (a.type === 'ship' ? [a.depot] : []))))
const salvage = computed(() => info.value?.from === 'store'
  ? all.value.find(a => a.type === 'salvage' && a.slot === slot.value) : undefined)
function dismantle() {
  if (confirmSalvage.value && salvage.value) send(salvage.value)
  else confirmSalvage.value = true
}
const hire = computed(() => options.value.find((a) => a.type === 'workers') ?? null)
const canSkip = computed(() => all.value.some((a) => a.type === 'skip'))
const canEnd = computed(() => all.value.some((a) => a.type === 'end'))

function send(action: BurgundyAction) {
  if (!props.session.isMyTurn || props.session.busy) return
  info.value = null
  choices.value = []
  slot.value = null
  confirmEnd.value = false
  props.session.dispatch(action)
}
// ---------------- 点击 ----------------
const tipOf = (tile: number) => { const d = describe(tile); return `${d.name}|${d.text}` }
/** opponent：对手暂存区的板块，只看说明 */
function tapMarket(tile: number, from: 'depot' | 'black' | 'opponent') {
  play('tick')
  choices.value = []
  info.value = info.value?.tile === tile ? null : { tile, from }
}
function tapStore(i: number) {
  const tile = mine.value?.store[i] ?? -1
  if (tile === -1) return
  play('tick')
  choices.value = []
  if (slot.value === i) { slot.value = null; info.value = null; return }
  slot.value = i
  info.value = { tile, from: 'store' }
  if (watched.value !== null) watched.value = null
  if (acting.value) tab.value = 'land'
}
const note = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
function tell(text: string) { note.value = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.value = '' }, 2600) }
function tapCell(at: number) {
  const tile = board.value.cells[at]!
  if (tile !== -1) { play('tick'); choices.value = []; slot.value = null; info.value = info.value?.tile === tile ? null : { tile, from: 'land' }; return }
  if (spots.value.has(at)) {
    const list = options.value.flatMap((a) => (a.type === 'place' && a.at === at && (slot.value === null || a.slot === slot.value) ? [a] : []))
    const kinds = new Map(list.map((a) => [mine.value!.store[a.slot]!, a]))
    if (kinds.size === 1) { send([...kinds.values()][0]!); return }
    info.value = null
    choices.value = [...kinds].map(([t, action]) => ({ tile: t, action }))
    return
  }
  play('tick')
  const need = `${KIND_NAME[land.value.kinds[at]!]} · ${land.value.dice[at]} 点`
  if (shown.value !== me.value || !acting.value) { tell(need); return }
  const tileInHand = slot.value === null ? -1 : mine.value!.store[slot.value]!
  const reason = tileInHand === -1 ? null : fitReason(mine.value!, tileInHand, at)
  if (reach.value.has(at) && !top.value) {
    // 点数不对但工人够：先把点数调过去，再点一次才真正放下
    const c = adjustCost(mine.value!, mine.value!.dice[die.value]!, land.value.dice[at]!, TILES[tileInHand]!.kind)
    if (c <= mine.value!.workers) { pip.value = land.value.dice[at]!; tell(`已调到 ${pip.value} 点，要花 ${c} 个工人，再点一次放下`) } else tell(`这格要 ${land.value.dice[at]} 点，工人不够`)
    return
  }
  tell(reason ?? `这格要 ${need}`)
}
function tapGood(good: number) {
  const a = options.value.find((x) => x.type === 'sell' && x.good === good)
  if (a) { send(a); return }
  play('tick')
  if (acting.value && mine.value?.goods[good]) tell(`卖${GOODS_NAME[good]}要用 ${good + 1} 点的骰子`)
  else tell(`${GOODS_NAME[good]}：${good + 1} 点的骰子可以卖`)
}
function end() {
  if (mine.value!.used.some((u) => !u) && !confirmEnd.value) { confirmEnd.value = true; play('tick'); return }
  send({ type: 'end' })
}
const full = computed(() => mine.value !== null && freeSlot(mine.value) === -1)
/** 说明面板上的按钮：两颗骰子都能拿就都列出来，省工人的在前 */
const offers = computed(() => {
  const tile = info.value?.tile
  if (tile === undefined || !acting.value || !mine.value) return []
  const out: Array<{ label: string; make: (drop: number | null) => BurgundyAction }> = []
  const depot = depotOf(s.value, tile)
  const takes = all.value.flatMap((a) => (a.type === 'take' && a.tile === tile ? [a] : []))
  if (takes.length) {
    if (takes[0]!.die === -1) out.push({ label: '拿这块', make: (drop) => ({ type: 'take', die: -1, tile, drop }) })
    else {
      const p = mine.value
      const ranked = [...new Set(takes.map((a) => a.die))].map((d) => ({ d, c: adjustCost(p, p.dice[d]!, depot + 1, 'take') })).sort((a, b) => a.c - b.c || Number(b.d === die.value) - Number(a.d === die.value))
      for (const { d, c } of ranked) {
        const label = `用 ${p.dice[d]} 点拿${c ? `（${c} 工人）` : ''}`
        if (!out.some((o) => o.label === label)) out.push({ label, make: (drop) => ({ type: 'take', die: d, tile, drop }) })
      }
    }
  }
  if (buyable.value.has(tile)) out.push({ label: '花 2 银买', make: (drop) => ({ type: 'buy', tile, drop }) })
  return out
})
const dropFor = ref<((drop: number | null) => BurgundyAction) | null>(null)
watch(info, () => { dropFor.value = null })
function take(make: (drop: number | null) => BurgundyAction) { if (full.value) dropFor.value = make; else send(make(null)) }
const whyNot = computed(() => {
  const i = info.value
  if (!i || offers.value.length || !acting.value) return ''
  if (i.from === 'black') return mine.value!.bought ? '这回合已经买过一块' : mine.value!.silver < 2 ? '买黑市板块需要 2 银' : ''
  if (i.from === 'depot') return top.value ? '这个效果拿不了它' : `需要 ${depotOf(s.value, i.tile) + 1} 点，工人不够调整`
  if (i.from === 'store') return fits.value.has(slot.value ?? -1) ? '点领地里亮起的格子放下' : reach.value.size ? `能放在 ${[...new Set([...reach.value].map((at) => land.value.dice[at]!))].sort().join('、')} 点的虚线格子，点它可以用工人调点数` : '领地里暂时没有能放它的格子'
  return ''
})

// ---------------- 提示 ----------------
const EFFECT: Record<Pending['type'], string> = { castle: '城堡：再做一个动作，点数随意', take: '从亮起的仓库里拿一块', sell: '货栈：点一种货物卖掉', place: '市政厅：再放一块暂存区的板块', ship: '船：点一个仓库，搬走货物' }
const prompt = computed(() => {
  if (note.value) return note.value
  if (s.value.step === 'over') return '对局结束'
  if (props.session.mode === 'replay') return `第${PHASE_NAME[s.value.phase]}阶段第 ${s.value.round + 1} 轮`
  if (s.value.step === 'roll') return props.session.isMyTurn ? '你先手，掷骰开始这一轮' : `等 ${name(s.value.order[0]!)} 掷骰`
  if (!props.session.isMyTurn) return `等 ${name(seatOf(s.value))} 行动${feed.value ? ` · ${feed.value}` : ''}`
  if (top.value) return top.value.type === 'take' ? `拿一块${top.value.kinds.map((k) => KIND_NAME[k]).join('、')}` : EFFECT[top.value.type]
  if (mine.value!.used.every(Boolean)) return '骰子用完了，可以花 2 银再买一块'
  return options.value.some((a) => a.type === 'take' || a.type === 'place' || a.type === 'sell') ? '亮起来的都能做，点它就行' : '这个点数没事可做，试试加减点数或雇工人'
})
watch(top, (t) => {
  if (!props.session.isMyTurn || !t) return
  slot.value = null
  watched.value = null
  if (t.type === 'take' || t.type === 'ship') tab.value = 'market'
  else if (t.type === 'place') tab.value = 'land'
})

// ---------------- 动效 ----------------
const feed = ref('')
interface Float { id: number; text: string; tone: string }
const floats = ref<Float[]>([])
const glow = ref<Set<number>>(new Set())
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => { timers.forEach(clearTimeout); clearTimeout(noteTimer) })
let floatId = 0
function chain(list: Array<Omit<Float, 'id'>>, delay = 0) {
  list.forEach((f, i) => later(() => {
    const id = ++floatId
    floats.value = [...floats.value, { ...f, id }].slice(-5)
    if (list.length > 1) play('combo', i)
    else play(f.tone === 'silver' ? 'coin' : 'pop')
    later(() => { floats.value = floats.value.filter((x) => x.id !== id) }, 1900)
  }, delay + i * 300))
}
const find = (selector: string) => root.value?.querySelector(selector) ?? null
const UNIT = { vp: '分', silver: '银', workers: '工人' } as const
props.session.onEvents((events) => {
  const pops: Array<Omit<Float, 'id'>> = []
  let delay = 0
  for (const e of events) {
    const own = e.seat === me.value, who = own || e.seat === undefined ? '' : `${name(e.seat)} `
    if (e.type === 'roll') { rolling.value = true; play('dice'); later(() => { rolling.value = false }, 720); if (e.good !== null) feed.value = `${GOODS_NAME[e.good]}运到 ${e.white} 号仓库` }
    if (e.type === 'take') {
      play('ceramic')
      feed.value = `拿了${describe(e.tile).name}`
      void flyTo(find(`[data-tile="${e.tile}"]`), find(own ? `[data-store="${e.slot}"]` : `[data-seat="${e.seat}"]`))
    }
    if (e.type === 'buy') play('coin')
    if (e.type === 'place') {
      delay = 220
      play('wood'); vibrate(own ? 10 : 0)
      feed.value = `放下${describe(e.tile).name}`
      if (own) void flyTo(find(`[data-store="${e.slot}"]`), find(`[data-cell="${e.at}"]`), { duration: 260 })
    }
    if (e.type === 'region') { glow.value = new Set(e.seat === shown.value ? e.cells : []); later(() => { glow.value = new Set() }, 1500) }
    if (e.type === 'sell') { feed.value = `卖出 ${e.n} 块${GOODS_NAME[e.good]}`; play('coin') }
    if (e.type === 'load') { const n = e.goods.reduce((a: number, b: number) => a + b, 0); play('slide'); pops.push({ text: `${who}搬走 ${n} 块货物`, tone: 'goods' }) }
    if (e.type === 'sail') pops.push({ text: `${who}航线前进到 ${e.pos}`, tone: 'goods' })
    if (e.type === 'gain') pops.push({ text: `${who}${e.why} +${e.n} ${UNIT[e.what as keyof typeof UNIT]}`, tone: e.what })
    if (e.type === 'pending' && own && events.some((x) => x.type === 'place')) pops.push({ text: e.effect.type === 'take' ? '再拿一块板块' : EFFECT[e.effect.type as Pending['type']], tone: 'extra' })
    if (e.type === 'fizzle') pops.push({ text: `${who}效果没有可选目标`, tone: 'goods' })
    if (e.type === 'phase') { pops.push({ text: `第${PHASE_NAME[e.phase]}阶段，填满区域 +${PHASE_BONUS[e.phase]}`, tone: 'extra' }); play('stamp') }
    if (e.type === 'final') pops.push({ text: `${name(e.seat)} 终局 +${e.goods + e.silver + e.workers + e.cloister} 分`, tone: 'vp' })
  }
  chain(pops, delay)
  if (events.some((e) => e.type === 'phase')) info.value = null
  // 面板里正在看的板块被别人拿走时收起
  void nextTick(() => { if (info.value?.from === 'depot' && depotOf(s.value, info.value.tile) === -1) info.value = null })
})
// ---------------- 绘制 ----------------
const SIZE = 31, W = 390, H = 356
const cells = GRID.hexes.map((h) => { const p = toPixel(h, SIZE); return { x: p.x + W / 2, y: p.y + H / 2 } })
const outline = cells.map((c) => hexPoints(c, SIZE, 1.2))
const pile = computed(() => s.value.piles[s.value.phase]?.slice(s.value.round + (s.value.step === 'roll' ? 0 : 1)) ?? [])
const goodsList = (goods: number[]) => goods.flatMap((n, g) => (n ? [{ g, n }] : []))
const stacked = (goods: number[]) => goodsList(goods.reduce((acc, g) => { acc[g]!++; return acc }, Array<number>(6).fill(0)))
const slotKind = (depot: number, i: number): Kind => (s.value.players.length === 3 && depot === 5 && i === 2 && s.value.phase % 2 ? 'mine' : DEPOT_SLOTS[depot]![i]!)
const marketCount = computed(() => takeable.value.size + loadable.value.size)
</script>

<template>
  <div ref="root" class="burg" :class="`tab-${tab}`">
    <nav class="tabs" aria-label="切换区域">
      <button type="button" data-tour="step-2" :aria-pressed="tab === 'market'" @click="tab = 'market'"><Store :size="16" />仓库<i v-if="acting && marketCount" class="num">{{ marketCount }}</i></button>
      <button type="button" data-tour="step-3" :aria-pressed="tab === 'land'" @click="tab = 'land'"><Hammer :size="16" />领地<i v-if="acting && spots.size" class="num">{{ spots.size }}</i></button>
    </nav>

    <section class="market" aria-label="仓库">
      <header class="phase">
        <b>第{{ PHASE_NAME[s.phase] }}阶段</b><span>第 {{ Math.min(5, s.round + 1) }} / 5 轮</span><span class="bonus">填满区域 +{{ PHASE_BONUS[s.phase] }}</span>
        <span class="pile" :aria-label="`本阶段还有 ${pile.length} 块货物`"><i v-for="(g, i) in pile" :key="i" class="good num" :style="{ background: GOODS_COLOR[g] }">{{ g + 1 }}</i></span>
        <span v-if="s.white" class="white" title="白骰决定货物放进几号仓库"><Die :value="s.white" pale :rolling="rolling" /></span>
      </header>
      <div class="depots" data-tour="step-2">
        <div v-for="(d, i) in s.depots" :key="i" class="depot" :class="{ lit: loadable.has(i), here: acting && !top && pip === i + 1 }">
          <component :is="loadable.has(i) ? 'button' : 'div'" class="head" :type="loadable.has(i) ? 'button' : undefined" @click="loadable.has(i) && send({ type: 'ship', depot: i })">
            <span class="no"><Die :value="i + 1" pale /></span>
            <b v-if="s.duty && s.white === i + 1" title="原点取板块多得一个工人">当班</b>
            <span class="goods"><i v-for="x in stacked(d.goods)" :key="x.g" class="good num" :style="{ background: GOODS_COLOR[x.g] }" :title="GOODS_NAME[x.g]">{{ x.g + 1 }}<em v-if="x.n > 1">×{{ x.n }}</em></i></span>
            <span v-if="loadable.has(i) && mine" class="load"><Ship :size="13" />{{ shipLoad(s, mine, i).reduce((a, b) => a + b, 0) }}</span>
          </component>
          <div class="tiles">
            <template v-for="(t, k) in d.tiles" :key="k">
              <button v-if="t !== -1" class="hex" :class="{ on: takeable.has(t), buy: !takeable.has(t) && buyable.has(t), sel: info?.tile === t }" type="button" :data-tile="t" :data-tip="tipOf(t)" :aria-label="`${i + 1} 号仓库，${describe(t).name}`" @click="tapMarket(t, 'depot')"><svg viewBox="-28 -32 56 64"><TileArt :id="t" /></svg></button>
              <span v-else class="hex gone"><svg viewBox="-28 -32 56 64"><polygon points="24,-14 24,14 0,28 -24,14 -24,-14 0,-28" fill="none" :stroke="COLORS[slotKind(i, k)]" stroke-width="2" stroke-dasharray="4 4" opacity=".5" /></svg></span>
            </template>
          </div>
        </div>
      </div>
      <div class="black">
        <span class="tag"><b>黑市</b><Coins :size="14" />每回合可花 2 银买一块</span>
        <template v-for="(t, k) in s.black" :key="k">
          <button v-if="t !== -1" class="hex" :class="{ buy: buyable.has(t), sel: info?.tile === t }" type="button" :data-tile="t" :data-tip="tipOf(t)" :aria-label="`黑市，${describe(t).name}`" @click="tapMarket(t, 'black')"><svg viewBox="-28 -32 56 64"><TileArt :id="t" /></svg></button>
          <span v-else class="hex gone" />
        </template>
      </div>
    </section>

    <section class="land" aria-label="领地">
      <header class="seats">
        <button v-for="(seat, i) in s.order" :key="seat" type="button" class="seat" :data-seat="seat" :class="{ on: shown === seat, now: s.step === 'act' && i === s.turn }" :style="{ '--c': SEAT_COLOR[seat] }" @click="watched = seat === me ? null : seat">
          <span class="ord num">{{ i + 1 }}</span><span class="nm">{{ seat === me ? '我' : name(seat) }}</span><span class="sail num"><Anchor :size="11" />{{ s.players[seat]!.pos }}</span>
        </button>
      </header>
      <svg class="map" data-tour="step-3" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${name(shown)} 的领地，${land.name}`">
        <g v-for="(c, at) in cells" :key="at" :data-cell="at" :data-tip="board.cells[at] === -1 ? `${KIND_NAME[land.kinds[at]!]} · ${land.dice[at]} 点|要用 ${land.dice[at]} 点的骰子放${KIND_NAME[land.kinds[at]!]}，并挨着已放好的板块` : tipOf(board.cells[at]!)" class="cell" :class="{ spot: spots.has(at), glow: glow.has(at), filled: board.cells[at] !== -1 }" @click="tapCell(at)">
          <polygon :points="outline[at]" :fill="COLORS[land.kinds[at]!]" class="ground" />
          <g v-if="board.cells[at] !== -1" :key="board.cells[at]" class="put" :style="{ transformOrigin: `${c.x}px ${c.y}px` }"><g :transform="`translate(${c.x} ${c.y}) scale(1.01)`"><TileArt :id="board.cells[at]!" /></g></g>
          <template v-else><circle :cx="c.x" :cy="c.y" r="12.500" class="disc" /><text :x="c.x" :y="c.y + 5.500" class="num">{{ land.dice[at] }}</text></template>
          <g v-if="spots.has(at)"><polygon :points="outline[at]" class="ring rim" /><polygon :points="outline[at]" class="ring" /></g>
          <polygon v-else-if="reach.has(at)" :points="outline[at]" class="ring dash" />
        </g>
      </svg>
      <dl class="facts">
        <div><dt>得分</dt><dd :key="`v${shown}`"><RollNum :value="board.vp" /></dd></div>
        <div><dt>银</dt><dd :key="`s${shown}`"><RollNum :value="board.silver" /></dd></div>
        <div><dt>工人</dt><dd :key="`w${shown}`"><RollNum :value="board.workers" /></dd></div>
        <div v-if="shown !== me" class="wide"><dt>暂存</dt><dd><template v-for="(t, k) in board.store" :key="k"><button v-if="t !== -1" class="hex mini" type="button" :data-tip="tipOf(t)" :aria-label="describe(t).name" @click="tapMarket(t, 'opponent')"><svg viewBox="-28 -32 56 64"><TileArt :id="t" /></svg></button></template><span v-if="board.store.every((t) => t === -1)">空</span></dd></div>
        <div v-if="shown !== me" class="wide"><dt>货物</dt><dd><i v-for="x in goodsList(board.goods)" :key="x.g" class="good num" :style="{ background: GOODS_COLOR[x.g] }">{{ x.g + 1 }}<em>×{{ x.n }}</em></i><span v-if="!board.goods.some(Boolean)">无</span></dd></div>
        <div v-if="board.bonus.length" class="wide"><dt>颜色奖励</dt><dd><i v-for="b in board.bonus" :key="b.kind" class="medal" :class="{ big: b.big }" :style="{ background: COLORS[b.kind] }" :title="`${KIND_NAME[b.kind]}${b.big ? '第一' : '第二'}`" /></dd></div>
      </dl>
    </section>

    <TransitionGroup name="float" tag="ul" class="floats" aria-live="polite"><li v-for="f in floats" :key="f.id" :class="`t-${f.tone}`">{{ f.text }}</li></TransitionGroup>

    <Transition name="sheet">
      <div v-if="info || choices.length" class="detail card" :class="{ up: info?.from === 'store' }">
        <template v-if="choices.length">
          <p>这格放哪一块？</p>
          <button v-for="c in choices" :key="c.tile" class="hex on" type="button" :aria-label="describe(c.tile).name" @click="send(c.action)"><svg viewBox="-28 -32 56 64"><TileArt :id="c.tile" /></svg></button>
        </template>
        <template v-else-if="info">
          <span class="hex"><svg viewBox="-28 -32 56 64"><TileArt :id="info.tile" /></svg></span>
          <div class="words"><b>{{ describe(info.tile).name }}</b><span>{{ dropFor ? '暂存区满了，点一块丢掉' : describe(info.tile).text }}</span><small v-if="whyNot">{{ whyNot }}</small></div>
          <UiButton v-if="salvage && !dropFor" size="sm" @click="dismantle">{{ confirmSalvage ? '确定拆掉换2工？' : '拆料 ×' + mine?.salvage }}</UiButton>
          <template v-if="dropFor && mine"><button v-for="(t, k) in mine.store" :key="k" class="hex buy" type="button" :aria-label="`丢掉${describe(t).name}`" @click="send(dropFor!(k))"><svg viewBox="-28 -32 56 64"><TileArt :id="t" /></svg></button></template>
          <template v-else><UiButton v-for="o in offers" :key="o.label" size="sm" variant="primary" @click="take(o.make)">{{ o.label }}</UiButton></template>
        </template>
        <button class="icon-button close" type="button" aria-label="关闭说明" @click="info = null; choices = []; slot = null"><X :size="17" /></button>
      </div>
    </Transition>

    <footer class="dock">
      <p class="prompt" :class="{ hot: session.isMyTurn && !session.result }">{{ prompt }}</p>
      <div v-if="mine" class="tray">
        <div class="group dice" data-tour="step-1">
          <button v-for="i in [0, 1]" :key="i" type="button" class="dieb" :class="{ sel: acting && !top && die === i && !mine.used[i], spent: mine.used[i] }" :disabled="mine.used[i] || !acting || !!top" :aria-label="`${mine.dice[i]} 点骰子${mine.used[i] ? '，已使用' : ''}`" @click="choose(i)"><Die :value="mine.dice[i]!" :rolling="rolling" /></button>
          <div class="step" :class="{ off: !acting || top || mine.used[die] }">
            <button type="button" aria-label="减一点" @click="nudge(-1)"><Minus :size="17" /></button>
            <span class="num"><b>{{ pip }}</b><small :class="{ over: cost > mine.workers }">{{ cost ? `${cost} 工人` : '原点' }}</small></span>
            <button type="button" aria-label="加一点" @click="nudge(1)"><Plus :size="17" /></button>
          </div>
        </div>
        <div class="group store" aria-label="暂存区">
          <button v-for="(t, i) in mine.store" :key="i" type="button" class="hex" :data-store="i" :data-tip="t === -1 ? undefined : tipOf(t)" :class="{ on: t !== -1 && fits.has(i), sel: slot === i, empty: t === -1 }" :aria-label="t === -1 ? '空的暂存格' : `暂存区，${describe(t).name}`" @click="tapStore(i)"><svg viewBox="-28 -32 56 64"><TileArt v-if="t !== -1" :id="t" /><polygon v-else points="24,-14 24,14 0,28 -24,14 -24,-14 0,-28" class="hole" /></svg></button>
        </div>
        <div class="group wares" aria-label="货物">
          <button v-for="x in goodsList(mine.goods)" :key="x.g" type="button" class="ware num" :data-good="x.g" :class="{ on: sellable.has(x.g) }" :style="{ '--g': GOODS_COLOR[x.g] }" :aria-label="`${GOODS_NAME[x.g]} ${x.n} 块${sellable.has(x.g) ? '，可以卖' : ''}`" @click="tapGood(x.g)"><i>{{ x.g + 1 }}</i>×{{ x.n }}<small v-if="sellable.has(x.g)">+{{ x.n * sellRate(s) }}分</small></button>
          <span v-if="!mine.goods.some(Boolean)" class="none">没有货物</span>
        </div>
        <div class="group purse"><span title="银"><Coins :size="15" /><RollNum :value="mine.silver" /></span><span title="工人"><Hammer :size="15" /><RollNum :value="mine.workers" /></span></div>
        <div class="group go">
          <UiButton v-if="s.step === 'roll' && session.isMyTurn" variant="primary" @click="send({ type: 'roll' })"><Dices :size="18" />掷骰</UiButton>
          <template v-else-if="acting">
            <UiButton v-if="hire" size="sm" @click="send(hire)">雇工人 +{{ has(mine, WORK_FOUR) ? 4 : 2 }}</UiButton>
            <UiButton v-if="canSkip" size="sm" variant="ghost" @click="send({ type: 'skip' })">放弃效果</UiButton>
            <UiButton v-if="canEnd" size="sm" :variant="mine.used.every(Boolean) ? 'primary' : 'ghost'" @click="end"><ChevronsRight :size="16" />{{ confirmEnd ? '骰子没用完，确定？' : '结束回合' }}</UiButton>
          </template>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.burg { --bk-black: linear-gradient(150deg, #5a4636, #3a2c21); --bk-black-line: rgba(246, 211, 101, .5); position: relative; display: grid; grid-template: 'tabs' auto 'main' minmax(0, 1fr) 'dock' auto / minmax(0, 1fr); height: 100%; container-type: size; overflow: hidden; }
.market, .land { grid-area: main; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 6px 10px; overflow-y: auto; }
.tab-market .land, .tab-land .market { display: none; }
.tabs { grid-area: tabs; display: flex; gap: 6px; padding: 4px 10px 0; }
.tabs button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); font-size: 14px; transition: box-shadow .14s, transform .2s var(--ease-spring); }
.tabs button:active, .tabs button[aria-pressed='true'] { transform: translateY(1.5px); box-shadow: 0 0 0 var(--edge-3d); }
.tabs button[aria-pressed='true'] { background: var(--text-h); border-color: var(--text-h); color: var(--surface); }
.tabs i { min-width: 19px; padding: 0 5px; border-radius: 10px; background: var(--accent-solid); color: var(--on-accent); font-size: 12px; font-style: normal; font-weight: 700; line-height: 19px; }

.phase { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: 13px; }
.phase b { color: var(--text-h); font-size: 14px; }
.phase .bonus { color: var(--accent); }
.pile { display: flex; gap: 3px; margin-left: auto; }
.white { width: 26px; height: 26px; }
.good { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 4px; border: 1.5px solid var(--ink); border-radius: 5px; color: var(--ivory); font-size: 12px; font-style: normal; font-weight: 800; line-height: 1; box-shadow: 0 1.5px 0 var(--ink); -webkit-text-stroke: 2.5px var(--ink); paint-order: stroke fill; }
.good em { margin-left: 1px; font-style: normal; font-size: 11px; }
.depots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.depot { padding: 4px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s, box-shadow .2s; }
.depot.here { border-color: var(--accent-border); }
.depot.lit { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-bg); }
.head { display: flex; align-items: center; gap: 4px; width: 100%; min-height: 28px; padding: 1px 2px; border: 0; background: none; }
.lit .head { min-height: 40px; border-radius: 10px; background: var(--accent-bg); }
.no { flex: none; width: 22px; height: 22px; }
.goods { display: flex; flex-wrap: wrap; gap: 2px; }
.load { display: inline-flex; align-items: center; gap: 3px; margin-left: auto; padding: 0 6px; border-radius: 8px; background: var(--accent-solid); color: var(--on-accent); font-size: 12px; font-weight: 700; }
.tiles { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; }
.hex { position: relative; flex: none; width: clamp(40px, 12.4cqw, 52px); aspect-ratio: 56 / 64; padding: 0; border: 0; background: none; transition: transform .34s var(--ease-spring), filter .2s, opacity .2s; }
.hex svg { width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 2px 0 rgba(33, 27, 22, .8)); }
.hex:active { transform: scale(.92); }
.hex.on svg { animation: lit 1.3s ease-in-out infinite alternate; }
@keyframes lit { from { filter: drop-shadow(0 2px 0 rgba(33, 27, 22, .8)) drop-shadow(0 0 2px #e6ae47); } to { filter: drop-shadow(0 2px 0 rgba(33, 27, 22, .8)) drop-shadow(0 0 3px #f6d365) drop-shadow(0 0 6px #d98f1f); } }
.hex.on::after, .hex.buy::after { content: ''; position: absolute; right: 2px; top: 2px; width: 13px; height: 13px; border: 1.8px solid var(--ink); border-radius: 50%; background: var(--gold); }
.hex.buy::after { background: #d9d0c2; }
.hex.sel { transform: translateY(-3px) scale(1.08); z-index: 1; }
.hex.gone { opacity: .7; }
.black { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 3px; padding: 5px 4px 6px; border: 1.5px solid var(--ink); border-radius: 14px; background: var(--bk-black); box-shadow: inset 0 0 0 2px var(--bk-black-line), 0 2.5px 0 var(--ink); }
.black .tag { flex: 1 0 100%; display: flex; align-items: center; justify-content: center; gap: 6px; background: none; color: #ecdfc8; font-size: 12px; line-height: 1.3; }
.black .tag b { padding: 1px 8px; border: 1px solid var(--bk-black-line); border-radius: 6px; color: var(--gold); font-size: 12px; letter-spacing: .1em; }
.black .hex { width: clamp(36px, 10.3cqw, 50px); }

.seats { display: flex; gap: 5px; overflow-x: auto; scrollbar-width: none; }
.seat { flex: 1 1 0; display: flex; align-items: center; gap: 5px; min-width: 76px; min-height: 40px; padding: 0 8px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: inset 0 -2.5px 0 var(--edge-3d); color: var(--text-h); font-size: 13px; }
.seat.on { border-color: var(--c); background: color-mix(in srgb, var(--c) 14%, var(--surface)); }
.seat .ord { flex: none; width: 18px; height: 18px; border-radius: 50%; background: var(--c); color: var(--ivory); font-size: 11px; font-weight: 700; line-height: 18px; }
.seat.now .ord { box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 35%, transparent); }
.nm { flex: 1; min-width: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.sail { display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-size: 12px; }
/* 领地画在一张羊皮海图上：四周是浅浪，深色下保持纸色、整体压暗 */
.map { flex: 1; min-height: 0; width: 100%; max-height: 100%; padding: 4px; border: 1.5px solid var(--ink); border-radius: 16px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='88' height='52'%3E%3Cg fill='none' stroke='%234f8a96' stroke-width='1.6' stroke-linecap='round' opacity='.38'%3E%3Cpath d='M8 15q5.500-6 11 0t11 0 11 0M50 41q5.500-6 11 0t11 0 11 0'/%3E%3Cpath d='M17 22q5-5 10 0t10 0M59 48q5-5 10 0' opacity='.6'/%3E%3C/g%3E%3C/svg%3E"), radial-gradient(ellipse 72% 76% at 50% 50%, #cfe0d6 30%, #dfe0c6 64%, #ecdcb8 96%); box-shadow: inset 0 0 22px rgba(107, 78, 56, .28), 0 2.5px 0 var(--edge-3d); }
[data-theme='dark'] .map { filter: brightness(.78); }
.cell { cursor: pointer; }
.ground { fill-opacity: .62; stroke: var(--ink); stroke-width: 1.8; stroke-linejoin: round; transition: fill-opacity .2s; }
.disc { fill: var(--ivory); stroke: var(--ink); stroke-width: 1.500; }
.cell text { fill: var(--ink); font-size: 16px; font-weight: 800; text-anchor: middle; }
.spot .ground { fill-opacity: 1; }
.ring { fill: none; stroke: var(--gold); stroke-width: 4; stroke-linejoin: round; animation: ring 1s ease-in-out infinite alternate; }
/* 金圈在浅色格子上发虚，底下垫一道墨线 */
.ring.rim { stroke: var(--ink); stroke-width: 8; animation: none; }
@keyframes ring { from { stroke-opacity: .55; } to { stroke-opacity: 1; stroke-width: 5.500; } }
.dash { stroke: var(--paint-red); stroke-width: 3; stroke-dasharray: 6 5; animation: none; }
.put { animation: put .34s var(--ease-spring) both; }
@keyframes put { from { transform: scale(1.5); opacity: 0; } }
.glow { animation: shine .5s ease-in-out 3 alternate; }
@keyframes shine { to { filter: brightness(1.3) saturate(1.25); } }
.facts { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 16px; margin: 0; font-size: 13px; }
.facts div { display: flex; align-items: center; gap: 6px; }
.facts dd { display: flex; align-items: center; gap: 4px; margin: 0; color: var(--text-h); font-size: 15px; }
.hex.mini { width: 40px; }
.medal { width: 18px; height: 18px; border: 2px solid #d9d0c2; border-radius: 50%; box-shadow: 0 0 0 1.2px var(--ink); }
.medal.big { width: 22px; height: 22px; border-color: #e6ae47; }

.floats { position: absolute; z-index: 12; left: 50%; top: 74px; display: grid; justify-items: center; gap: 6px; margin: 0; padding: 0; list-style: none; transform: translateX(-50%); pointer-events: none; }
.floats li { padding: 6px 14px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 14px; font-weight: 600; white-space: nowrap; box-shadow: var(--shadow-2); }
.floats .t-vp { border-color: transparent; background: #8f5c0d; color: var(--ivory); }
.floats .t-extra { border-color: transparent; background: #a63218; color: var(--ivory); }
.floats .t-silver { border-color: transparent; background: #63584c; color: var(--ivory); }
.float-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; }
.float-leave-active { transition: transform .3s, opacity .3s; }
.float-enter-from { opacity: 0; transform: translateY(16px) scale(.7); }
.float-leave-to { opacity: 0; transform: translateY(-14px); }

.detail { grid-area: main; z-index: 10; align-self: end; justify-self: center; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; width: min(520px, calc(100% - 16px)); margin-bottom: 6px; padding: 8px 44px 8px 10px; box-shadow: var(--shadow-3); }
.detail .hex { width: 46px; }
.words { flex: 1 1 150px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.words b { display: block; color: var(--text-h); font-size: 15px; }
.words small { display: block; color: var(--warning); font-size: 12.5px; }
.close { position: absolute; right: 4px; top: 4px; }
.detail { position: relative; }
.sheet-enter-active, .sheet-leave-active { transition: transform .34s var(--ease-spring), opacity .18s; }
.sheet-enter-from, .sheet-leave-to { opacity: 0; transform: translateY(20px); }

.dock { grid-area: dock; padding: 6px 10px max(8px, env(safe-area-inset-bottom)); border-top: 1.5px solid var(--border); background: var(--surface); }
.prompt { min-height: 24px; overflow: hidden; color: var(--text); font-size: 14px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.prompt.hot { color: var(--text-h); font-weight: 600; }
.tray { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px; margin-top: 4px; }
.group { display: flex; align-items: center; gap: 6px; }
.dieb { width: 44px; height: 44px; padding: 2px; border: 2px solid transparent; border-radius: 14px; background: none; transition: transform .34s var(--ease-spring), border-color .2s; }
.dieb.sel { border-color: var(--brass); background: var(--brass-soft); transform: translateY(-3px); }
.dieb.spent { opacity: .28; }
.step { display: flex; align-items: center; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); }
.step button:active { transform: translateY(2px); }
.step.off { visibility: hidden; }
.step button { display: grid; place-items: center; width: 40px; height: 42px; border: 0; background: none; color: var(--text-h); }
.step span { display: grid; min-width: 40px; text-align: center; line-height: 1.1; }
.step b { color: var(--text-h); font-size: 18px; }
.step small { font-size: 10.5px; white-space: nowrap; }
.step .over { color: var(--danger); }
.store .hex { width: 42px; }
.hole { fill: var(--surface-2); stroke: var(--border-strong); stroke-width: 1.5; stroke-dasharray: 4 3; }
.store .empty { cursor: default; }
.store .empty svg { filter: none; }
.wares { flex-wrap: wrap; }
.ware { position: relative; display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 8px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 14px; font-weight: 600; transition: box-shadow .14s, transform .24s var(--ease-spring); }
.ware:active { transform: translateY(2px); }
.ware i { display: grid; place-items: center; width: 22px; height: 22px; border: 1.5px solid var(--ink); border-radius: 6px; background: var(--g); color: var(--ivory); font-size: 12.5px; font-style: normal; font-weight: 800; line-height: 1; -webkit-text-stroke: 2.5px var(--ink); paint-order: stroke fill; }
.ware.on { border-color: var(--brass); box-shadow: 0 0 0 3px var(--brass-soft), 0 2px 0 var(--edge-3d); }
.ware small { position: absolute; right: -6px; top: -9px; padding: 0 5px; border-radius: 8px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; line-height: 16px; }
.none { color: var(--text-faint); font-size: 13px; }
.purse span { display: inline-flex; align-items: center; gap: 4px; color: var(--text-h); font-size: 16px; }
.purse { gap: 12px; }
.go { gap: 6px; min-height: 40px; }

[data-theme='dark'] .burg { --bk-black: linear-gradient(150deg, #35291f, #1d1611); --bk-black-line: rgba(246, 211, 101, .32); }
[data-theme='dark'] .hex:not(.empty, .on) svg { filter: brightness(.88) drop-shadow(0 2px 0 #0d0b09); }
[data-theme='dark'] :is(.dieb, .white, .no, .good, .ware i) { filter: brightness(.88); }

/* 桌面：仓库和领地并排 */
@container (min-width: 700px) and (min-height: 431px) {
  .tabs { display: none; }
  .tab-market .land, .tab-land .market { display: flex; }
  .market { grid-area: 1 / 1 / 3 / 2; width: 50%; justify-self: start; justify-content: center; padding: 10px 6px 10px 14px; }
  .land { grid-area: 1 / 1 / 3 / 2; width: 50%; justify-self: end; padding: 10px 14px 8px 6px; }
  .hex { width: clamp(38px, 6cqw, 66px); }
  .black .hex { width: clamp(36px, 4.6cqw, 54px); }
  .detail { grid-area: 1 / 1 / 3 / 2; }
  .depots { gap: 8px; }
  .tray { flex-wrap: nowrap; }
}
/* 手机横屏：高度紧张，棋盘独占左侧整列，切换与操作收到右侧 */
@container (min-width: 700px) and (max-height: 430px) {
  .market, .land, .detail { grid-area: 1 / 1 / 4 / 2; margin-right: 322px; }
  .detail { width: auto; margin-left: 8px; }
  .tabs, .dock { justify-self: end; width: 322px; }
  .dock { grid-area: 2 / 1 / 4 / 2; display: flex; flex-direction: column; justify-content: center; padding: 2px 8px 6px; border: 0; background: none; }
  .land { flex-direction: row; padding: 4px 4px 4px 8px; }
  .seats { flex: none; flex-direction: column; width: 92px; }
  .seat { flex: none; min-width: 0; padding: 0 6px; }
  .facts { display: none; }
  .market { gap: 4px; padding: 4px 4px 4px 8px; }
  .depot { padding: 1px 2px 3px; }
  .tiles { flex-wrap: nowrap; gap: 1px; }
  .hex { width: 37px; }
  .black { padding: 2px 4px 3px; }
  .black .hex { width: 38px; }
  .prompt { font-size: 13px; }
  .tray { gap: 4px 8px; }
  .purse { order: 1; }
  .store, .wares { order: 2; }
  .store { gap: 3px; }
  .store .hex { width: 40px; }
  .wares { flex-wrap: nowrap; gap: 4px; min-height: 40px; }
  .ware { padding: 0 5px; }
  .go { order: 3; flex: 1 0 100%; justify-content: center; }
}
@container (max-width: 699px) {
  /* 选中暂存板块后要点领地，说明移到上方，不挡住格子 */
  .up { align-self: start; margin-top: 2px; }
  .up .words { font-size: 12.5px; line-height: 1.35; }
  .tray { gap: 5px 10px; }
  .purse { order: 1; }
  .store, .wares { order: 2; }
  .store { gap: 4px; }
  .wares { flex-wrap: nowrap; gap: 5px; min-height: 40px; }
  .ware { padding: 0 6px; }
  .go { order: 3; flex: 1 0 100%; justify-content: center; }
}
.market { justify-content: flex-start; overflow-y: auto; }
.market .depots, .market .black { flex: none; }
</style>
