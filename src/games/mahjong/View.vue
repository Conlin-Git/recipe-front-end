<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import ActionMark from '../shared/ActionMark.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { ambient } from '../../design-system/lively'
import { covered } from '../../design-system/rest'
import { play } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import TableScene from '../shared/TableScene.vue'
import { useWin } from '../shared/moments'
import { bot, recommended } from './bot'
import { joker, tableName } from './settings'
import { visibleMeld, waitsAfter } from './preview'
import { choices, discardable, nameOf, quads, remaining, scoreText, suit, suits, wallLit, winds, winning, type Action, type Meld, type Reply, type State } from './rules'
import Tile from './Tile.vue'
import { landscapeLayout } from './landscapeLayout'

const props = defineProps<{ session: GameSession<State, Action> }>()
const s = computed(() => props.session.state)
const o = computed(() => s.value.options)
const won = useWin(() => props.session)
const me = computed(() => props.session.mySeat ?? 0)
// 全明牌复盘与实时观战同为 null 座位，只有前者允许翻看所有人的手牌。
const revealed = (seat: number | null) => seat !== null && (seat === props.session.mySeat || s.value.phase === 'end' ||
  (props.session.mode === 'replay' && props.session.mySeat === null))
const viewport = ref<HTMLElement>()
const width = ref(390), height = ref(700), turned = ref(false)
const screenW = ref(0), screenH = ref(0)
let observer: ResizeObserver
onMounted(() => {
  const measure = () => {
    const el = viewport.value
    if (!el?.clientWidth || !el.clientHeight) return
    width.value = el.clientWidth
    height.value = el.clientHeight
    screenW.value = window.visualViewport?.width || window.innerWidth
    screenH.value = window.visualViewport?.height || window.innerHeight
    if (width.value >= height.value) turned.value = false
  }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(viewport.value!)
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', hideSeal)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('keydown', key)
  document.removeEventListener('visibilitychange', hideSeal)
  hideSeal()
})
const w = computed(() => turned.value ? height.value : width.value)
const h = computed(() => turned.value ? width.value : height.value)
const wide = computed(() => w.value >= 720 || w.value >= h.value || turned.value)
const compact = computed(() => h.value < 580)
const short = computed(() => wide.value && h.value < 340)
const desktop = computed(() => w.value >= 920 && h.value >= 660)
const position = (i: number) => ['self', 'right', 'across', 'left'][(4 + i - me.value) % 4]!
const side = (i: number) => (i + me.value) % 2 === 1
const mine = computed(() => s.value.players[me.value]!)
const lit = computed(() => s.value.phase !== 'end' && wallLit(o.value, remaining(s.value)))
const wallTip = computed(() => o.value.xWallLight ? '尾灯 · 最后 ' + o.value.xWallLight + ' 张|自摸加 1 番，含杠补。预留马牌不算，每人限一次。' +
  (props.session.mySeat !== null && mine.value.usedWallLight ? '本局已用。' : '') : undefined)
const cross = computed(() => o.value.xCrossSuit && props.session.mySeat !== null ?
  mine.value.usedCrossSuit ? '换门已用' : mine.value.win ? '上次' + suits[suit(mine.value.win.tile)] : '换门' : '')
const crossTip = '换门连胡|本次和张与上次不同花色加 1 番，每人限一次。第一次胡只记花色。'
const can = computed(() => props.session.mode !== 'replay' && props.session.mySeat !== null && props.session.isMyTurn && !props.session.busy)
const swap = computed(() => s.value.phase === 'exchange')
const selected = ref<number[]>([])
const picked = computed(() => selected.value.map(i => mine.value.hand[i]!))
const focus = ref<number | null>(null)
const detail = computed(() => focus.value === null ? null : s.value.players[focus.value]!)
const name = (i: number) => props.session.players[i]?.name ?? winds[i]!
const meld = (m: Meld, own: boolean) => ({ hidden: '暗杠', added: '补杠', chi: '吃', kong: '杠', pong: '碰' }[m.kind])
  + (m.kind === 'hidden' && !own ? '' : m.kind === 'chi' ? nameOf(m.tiles[0]!) + '–' + (m.tiles[2]! % 9 + 1) : nameOf(m.tiles[0]!))
const playable = (t: number) => can.value && (swap.value
  ? !picked.value.length || suit(picked.value[0]!) === suit(t)
  : s.value.phase === 'play' && discardable(s.value, mine.value, t))
const illustrated = computed(() => w.value >= 550 && h.value >= 245)
const replies = computed(() => can.value && s.value.phase === 'reply' ? choices(s.value, me.value) : [])
const gangs = computed(() => can.value && s.value.phase === 'play' ? quads(s.value, mine.value) : [])
const hu = computed(() => can.value && s.value.phase === 'play' && winning(s.value, me.value, true))

// 摸牌、选牌、突然出现的吃碰杠胡均使用固定槽位，避免牌河随操作条跳动。
const handHeight = computed(() => Math.floor(wide.value
  ? Math.min(w.value * .087, h.value * .21, 126)
  : Math.min(w.value * .18, h.value * .115, 86)))
// 每组副露让出三个手牌位。按组数预留摸牌位，避免一摸一打时反复换行。
const slots = computed(() => revealed(me.value) ? 14 - mine.value.melds.length * 3 : 14)
// 竖桌上的手动旋转也用同一套布局，工具栏仍由宿主负责。
const panorama = computed(() => {
  if (w.value < 480 || w.value <= h.value ||
    props.session.mode === 'replay' || h.value > 500 || h.value < 260) return null
  const sw = turned.value ? screenH.value : screenW.value
  const sh = turned.value ? screenW.value : screenH.value
  const plays = s.value.phase === 'play' ? gangs.value.length + Number(!!hu.value) + Number(!!picked.value.length) : 0
  const responses = replies.value.length ? 1 + replies.value.length : 0
  return landscapeLayout(w.value, h.value, sw || w.value, sh || h.value, slots.value, plays, responses)
})
// 多个杠与自摸可同屏。只有格宽足够时才在四字按钮里加图章。
const playMarks = computed(() => panorama.value?.playMarks ?? (illustrated.value && gangs.value.length < 2))
const seats = computed(() => s.value.players.map((p, i) => panorama.value?.seat(position(i), p.melds.length, p.hand.length)))
let coached = false
const coaching = ref(false)
let coachTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(coachTimer))
watch(() => !!panorama.value && can.value && s.value.phase === 'play' && !hu.value && !gangs.value.length, active => {
  if (!active) { coaching.value = false; return }
  if (coached) return
  coached = true
  try {
    if (localStorage.getItem('afu_mahjong_discard')) return
    localStorage.setItem('afu_mahjong_discard', '1')
  } catch { /* 禁止本地存储时只在当前桌提示一次。 */ }
  coaching.value = true
  coachTimer = setTimeout(() => { coaching.value = false }, 2600)
})
const twoRows = computed(() => !wide.value && slots.value > 7)
const rackHeight = computed(() => twoRows.value ? handHeight.value * 2 + 10 : handHeight.value)
const rackStyle = computed(() => {
  const n = twoRows.value ? Math.ceil(slots.value / 2) : slots.value
  const width = Math.min(w.value - 24, Math.floor(handHeight.value * .76) * n + (n - 1) * 2)
  return { height: rackHeight.value + 'px', width: width + 'px', gridTemplateColumns: 'repeat(' + n + ', minmax(0, 1fr))' }
})
const railHeight = computed(() => wide.value ? (desktop.value ? 58 : short.value ? 50 : 48) : 78)
const railBottom = computed(() => rackHeight.value + (short.value ? 15 : 20))
const headerHeight = computed(() => wide.value ? 0 : 50)
const feltHeight = computed(() => h.value - headerHeight.value - railHeight.value - railBottom.value)
// 极矮桌把方位盘放到上下两家牌河右边，副露共用底边。按真实剩余空间排布。
const tight = computed(() => feltHeight.value < 142)
const badge = computed(() => tight.value ? 22 : desktop.value ? 46 : short.value ? 26 : compact.value ? 32 : 40)
const middleHeight = computed(() => feltHeight.value - badge.value * 2 - 6)
const lane = computed(() => {
  const span = middleHeight.value, across = wide.value && (!tight.value || w.value >= 540) ? 8 : 6
  const rows = span < 122 ? 1 : 2
  // 中路留出最新牌与方位盘，左右两路另给副露和座签各留一行。
  const center = tight.value ? span : Math.max(24, Math.min(110, span * .32))
  const band = Math.floor((span - (tight.value ? 0 : center)) / 2)
  function river(columns: number, room: number, roomWidth: number) {
    const tile = Math.max(6, Math.floor(Math.min(38, (room - 3 * rows) * .74 / rows, (roomWidth - columns) / columns)))
    const width = columns * (tile + 1) - 1
    return { limit: columns * rows, style: { width: width + 'px', gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))' } }
  }
  const tileHeight = Math.floor(Math.min(70, center * .84, w.value * (tight.value ? .085 : .12)))
  const sample = { width: Math.round(tileHeight * .74) + 'px', height: tileHeight + 'px' }
  const mid = river(across, band, w.value * (tight.value ? .245 : .35))
  const flank = river(6, span - badge.value * (tight.value ? 1 : 2), w.value * (tight.value ? .23 : .285))
  return { mid, flank, center, sample }
})
const rivers = computed(() => s.value.players.map((p, i) => {
  if (panorama.value) return { tiles: p.river, style: panorama.value.river(position(i), p.river.length) }
  const zone = side(i) ? lane.value.flank : lane.value.mid
  return { tiles: p.river.slice(-zone.limit), style: zone.style }
}))
const setsStyle = (i: number) => {
  const n = s.value.players[i]!.melds.length
  const limit = w.value * (tight.value ? .23 : side(i) ? .29 : wide.value && position(i) === 'across' ? (turned.value ? .24 : .27) : .54)
  const tile = Math.floor(Math.min((badge.value - 6) * .73, (limit - n * 4) / (n * 4), 25))
  return { width: tile + 'px', height: Math.round(tile * 1.35) + 'px' }
}
const choice = computed(() => can.value && (s.value.phase !== 'play' || gangs.value.length > 0 || !!hu.value || picked.value.length > 0))
const waits = computed(() => can.value && s.value.phase === 'play' && selected.value.length ? waitsAfter(s.value, me.value, selected.value[0]!) : [])
const showWaits = ref(false)
const preview = computed(() => {
  const list = waits.value
  if (panorama.value) return '听 ' + list.length + ' 种 · 查看余张 ›'
  const limit = desktop.value ? 5 : wide.value ? 2 : 3
  const sample = list.slice(0, limit).map(t => nameOf(t.tile) + '×' + t.unseen).join(' ')
  return '听牌上限 ' + sample + (list.length > limit ? ' 等' + list.length + '种' : '') + (list.every(t => t.selfOnly) ? ' · 仅自摸' : '') + ' ›'
})
const prompt = computed(() => {
  if (coaching.value && !picked.value.length) return '点选手牌，再点打出'
  if (s.value.phase === 'end') return s.value.horses.length ? '马牌 · ' + s.value.horses.map(nameOf).join(' ') : ''
  if (!can.value) return ''
  if (swap.value) return '同一门 · 已选 ' + selected.value.length + ' / 3'
  if (s.value.phase === 'lack') return mine.value.received.length
    ? '换入 ' + mine.value.received.map(nameOf).join('、') + ' · 定缺'
    : '选一门定缺，先打完这一门'
  if (s.value.phase === 'reply') {
    const win = winning(s.value, me.value)
    return win ? (s.value.last!.rob ? '抢杠胡' : '胡') + nameOf(s.value.last!.tile) + ' · ' + win.tags.join('·') + ' ' + scoreText(win) : '接' + nameOf(s.value.last!.tile) + '吗？'
  }
  if (hu.value) return hu.value.tags.join('·') + ' ' + scoreText(hu.value)
  return ''
})
function label(a: Reply) {
  if (a.type === 'chi') return '吃' + [0, 1, 2].map(d => (a.start + d) % 9 + 1).join('')
  return { pong: '碰', kong: '杠', pass: '过', hu: '胡' }[a.type]
}
function send(a: Action) {
  if (!can.value) return
  selected.value = []
  props.session.dispatch(a)
}
function select(j: number) {
  const tile = mine.value.hand[j]!
  if (!playable(tile)) return
  if (!swap.value && selected.value[0] === j) return send({ type: 'discard', tile })
  play('ceramic')
  if (!swap.value) selected.value = [j]
  else if (selected.value.includes(j)) selected.value = selected.value.filter(i => i !== j)
  else if (selected.value.length < 3) selected.value.push(j)
}
function suggest() {
  if (!can.value) return
  if (swap.value) selected.value = recommended(mine.value, o.value)
  else if (s.value.phase === 'play') {
    const action = bot(s.value, me.value, 'hard', () => .5)
    if (action.type !== 'discard') return
    selected.value = [mine.value.hand.indexOf(action.tile)]
  }
  play('slide')
}
function key(event: KeyboardEvent) {
  if (!can.value || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
      document.hidden || covered.value || focus.value !== null || showWaits.value || s.value.phase !== 'play') return
  const target = event.target
  if (target instanceof HTMLElement && target !== document.body && !target.closest('.mj .piece')) return
  if (event.key === 'Escape') selected.value = []
  else if (event.key === 'Enter' && selected.value.length) select(selected.value[0]!)
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const allowed = mine.value.hand.map((_, j) => j).filter(j => playable(mine.value.hand[j]!))
    if (!allowed.length) return
    const right = event.key === 'ArrowRight'
    const at = selected.value.length ? allowed.indexOf(selected.value[0]!) : right ? -1 : 0
    const index = allowed[(at + (right ? 1 : -1) + allowed.length) % allowed.length]!
    selected.value = [index]
  } else return
  event.preventDefault()
}
watch([() => s.value.phase, me, can, () => mine.value.hand.join(',')], () => { selected.value = []; showWaits.value = false })
const seal = ref('')
let timer: ReturnType<typeof setTimeout>
function hideSeal() { clearTimeout(timer); seal.value = '' }
const stopEvents = props.session.onEvents((events, state, previous) => {
  if (props.session.mode === 'replay' || document.hidden) return
  const win = events.some(e => e.type === 'win')
  play(win ? 'success' : 'ceramic')
  if (!win || !previous || !ambient()) return
  const winners = state.players.flatMap((p, j) => p.wins > (previous.players[j]?.wins ?? 0) ? [j] : [])
  const i = winners[0] ?? -1
  const r = state.players[i]?.win
  if (!r) return
  hideSeal()
  const tag = r.tags.find(t => /十三幺|九莲|清一色|清七对|杠上开花|七对|大三元|海底|抢杠/.test(t))
  const n = state.players.length
  const distance = (j: number) => (j - r.from + n) % n
  winners.sort((a, b) => distance(a) - distance(b))
  seal.value = winners.length > 1 ? winners.map(j => winds[j]).join('、') + ' · 一炮' + (winners.length === 2 ? '双' : '三') + '响' : winds[i] + ' · ' + (tag ?? (r.from === i ? '自摸' : '胡牌'))
  timer = setTimeout(hideSeal, 760)
})
onBeforeUnmount(stopEvents)
</script>

<template>
  <div ref="viewport" class="viewport">
    <div class="mj" :class="{ wide, short, compact, desktop, turned, panorama: !!panorama, tight: !panorama && tight, tiny: !panorama && middleHeight < 122 }" :style="turned ? { width: height + 'px', height: width + 'px' } : undefined">
      <TableScene :won="won">
        <g fill="none" stroke="#c98f4c" stroke-width="3" opacity=".2">
          <path v-for="y in 14" :key="y" :d="'M0 ' + y*62 + 'q240 -28 540 0t660 -12'" />
        </g>
      </TableScene>
      <div class="layout">
        <div v-if="panorama" class="ribbon" :style="{ height: panorama.header + 'px' }" aria-hidden="true" />
        <header data-tour="step-1" :class="{ snug: wide && w < 635 }" :style="{ height: (panorama?.header ?? (wide ? badge : headerHeight)) + 'px' }">
          <strong>{{ tableName(o) }}</strong>
          <span v-if="cross" class="mark" data-tip-tap :data-tip="crossTip" tabindex="0">{{ cross }}</span>
          <span v-if="o.jokerTile >= 0" class="red" :data-tip="s.indicator !== null ? '翻' + nameOf(s.indicator) + ' · 赖' + nameOf(o.jokerTile) : undefined" data-tip-tap>{{ s.indicator !== null && (!panorama || w >= 700) ? '翻' + nameOf(s.indicator) + ' · ' : '' }}赖{{ nameOf(o.jokerTile) }}</span>
          <b class="num">{{ o.multiplier }}倍 · {{ o.cap }}番{{ !panorama && wide && w < 635 ? '' : '封顶' }}</b>
        </header>
        <button v-if="turned || height > width" class="rotate-table" type="button" @click="turned = !turned">{{ turned ? '竖屏' : '横屏' }}</button>
        <section class="felt" data-tour="step-2" aria-label="牌桌和牌河" :style="panorama ? { top: 0, bottom: 0 } : { top: headerHeight + 'px', bottom: railBottom + railHeight + 'px' }">
          <svg class="cloth" viewBox="0 0 400 400" fill="none" stroke="#e8c788" aria-hidden="true">
            <circle cx="200" cy="200" r="173" stroke-width="2"/>
            <circle cx="200" cy="200" r="167" />
            <g v-for="n in 8" :key="n" :transform="'rotate(' + n*45 + ' 200 200)'">
              <path d="M200 42Q128 112 200 173Q272 112 200 42ZM200 55Q183 99 200 132Q217 99 200 55Z"/>
            </g>
          </svg>
          <template v-for="(p, i) in s.players" :key="i">
            <button type="button" class="place" :class="[position(i), { lit: s.pending.includes(i) }]"
              :style="seats[i]?.place ?? { height: (badge - 2) + 'px', ...(side(i) ? { top: (badge + 3) + 'px' } : {}) }"
              :aria-label="winds[i] + '家 ' + name(i) + '，查看副露和牌河'" @click="focus = i">
              <b class="wind">{{ winds[i] }}</b><strong>{{ name(i) }}</strong>
              <b v-if="p.win" class="mark">胡{{ p.wins }}</b>
              <b v-else-if="p.lack !== null" class="mark">缺{{ suits[p.lack] }}</b>
              <b v-else-if="(swap || s.phase === 'lack') && !s.pending.includes(i)" class="mark">已选</b>
              <span class="num">{{ p.score > 0 ? '+' : '' }}{{ p.score }}</span>
            </button>
            <button v-if="p.melds.length" type="button" class="sets" :class="position(i)"
              :style="seats[i]?.sets ?? { height: badge + 'px', ...(side(i) ? { bottom: (tight ? 0 : badge + 3) + 'px' } : {}) }"
              :aria-label="winds[i] + '家副露，' + p.melds.map(m => meld(m, revealed(i))).join('，')" @click="focus = i">
              <span v-for="(m, n) in p.melds" :key="n" class="meld">
                <span v-for="(tile, j) in visibleMeld(m, revealed(i))" :key="j" class="micro" :style="seats[i]?.micro ?? setsStyle(i)">
                  <i v-if="tile < 0" class="back" /><Tile v-else :tile="tile" />
                </span>
              </span>
            </button>
            <span v-if="i !== me && (panorama || (!tight && !p.melds.length))" class="stack" :class="position(i)" aria-hidden="true"
              :style="seats[i]?.stack ?? { height: badge + 'px', bottom: side(i) ? badge + 3 + 'px' : undefined }">
              <b v-if="panorama && side(i)" class="back-count num">{{ p.hand.length }}</b>
              <template v-else><i v-for="j in p.hand.length" :key="j" /></template>
            </span>
          </template>
          <div class="lanes" :style="panorama?.lanes ?? { top: badge + 3 + 'px', bottom: badge + 3 + 'px' }">
            <template v-for="(p, i) in s.players" :key="i">
              <button v-if="p.river.length" type="button" class="river" :class="position(i)" :style="rivers[i]!.style"
                :aria-label="winds[i] + '家牌河，' + p.river.length + '张'" @click="focus = i">
                <span v-for="(t, j) in rivers[i]!.tiles" :key="j" class="played" :class="{ recent: s.last?.seat === i && !s.last.rob && j === rivers[i]!.tiles.length - 1 }">
                  <Tile :tile="t" />
                </span>
              </button>
            </template>
            <div class="middle" :style="panorama?.middle ?? { height: lane.center + 'px' }" :data-tour="!choice && !prompt ? 'step-3' : undefined">
              <span v-if="!swap" class="compass" :class="{ marked: !!wallTip, glowing: lit }" :data-tip="wallTip" data-tip-tap :tabindex="wallTip ? 0 : undefined">
                <b v-for="(wind,i) in winds" :key="wind" :class="[position(i), { current: s.pending.includes(i) }]">{{ wind }}</b>
                <strong class="num">{{ lit ? '尾灯 ' : '' }}{{ Math.max(0, remaining(s)) }}</strong>
              </span>
              <div v-if="swap" class="trade">
                <span v-for="j in 3" :key="j" class="sample" :style="panorama?.sample ?? lane.sample"><Tile v-if="j <= picked.length" :tile="picked[j-1]!" /><i v-else class="back" /></span>
              </div>
              <span v-else-if="s.last && !panorama" class="sample" :style="lane.sample"><Tile :tile="s.last.tile" :ghost="joker(o, s.last.tile)" /></span>
              <b v-if="seal" class="seal">{{ seal }}</b>
            </div>
          </div>
        </section>
        <template v-if="panorama">
          <button v-if="waits.length" type="button" class="prompt preview" :style="panorama.prompt" aria-label="查看听牌上限" @click="showWaits = true">{{ preview }}</button>
          <strong v-else-if="prompt" class="prompt" :style="panorama.prompt" role="status">{{ prompt }}</strong>
          <span v-else-if="!can" class="news" :style="panorama.prompt">{{ s.note }}</span>
        </template>
        <div class="rail" :style="panorama?.rail ?? { bottom: railBottom + 'px', height: railHeight + 'px' }" data-table-keep>
          <div v-if="choice || (!panorama && prompt)" class="controls" :style="panorama?.controls" data-tour="step-3">
            <button v-if="!panorama && waits.length" type="button" class="prompt preview" aria-label="查看听牌上限" @click="showWaits = true">{{ preview }}</button>
            <strong v-else-if="!panorama && prompt" class="prompt" role="status">{{ prompt }}</strong>
            <div v-if="choice" class="actions" :class="{ crowded: replies.length >= 4 || gangs.length >= 2, many: panorama?.grid }" :style="panorama?.grid">
              <template v-if="swap">
                <UiButton class="suggest" @click="suggest"><ActionMark v-if="panorama || illustrated" kind="hint" />推荐</UiButton>
                <UiButton :disabled="!picked.length" @click="selected = []">重选</UiButton>
                <UiButton variant="primary" class="swap" :disabled="picked.length !== 3" @click="send({ type: 'exchange', tiles: picked })"><ActionMark v-if="panorama || illustrated" kind="swap" />换三张</UiButton>
              </template>
              <template v-else-if="s.phase === 'lack'">
                <UiButton v-for="(v, k) in suits" :key="v" class="lack" @click="send({ type: 'lack', suit: k })">缺{{ v }} · {{ mine.hand.filter(t => suit(t) === k).length }}张</UiButton>
              </template>
              <template v-else-if="s.phase === 'reply'">
                <UiButton size="sm" @click="send({ type: 'pass' })">
                  <svg v-if="panorama" class="skip" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10Q9 9 16 10M10 4L16 10L10 16" fill="none" stroke="#724427" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" /></svg>过
                </UiButton>
                <UiButton v-for="a in replies" :key="label(a)" size="sm" :variant="a.type === 'hu' ? 'primary' : 'secondary'" @click="send(a)">
                  <ActionMark v-if="a.type !== 'pass' && (panorama ? !panorama.grid || a.type !== 'chi' : illustrated && replies.length < 4)" :kind="a.type" />{{ label(a) }}
                </UiButton>
              </template>
              <template v-else>
                <UiButton v-for="t in gangs" :key="t" @click="send({ type: 'quad', tile: t })"><ActionMark v-if="playMarks" kind="kong" />{{ mine.hand.filter(v => v === t).length === 4 ? '暗杠' : '补杠' }}{{ nameOf(t) }}</UiButton>
                <UiButton v-if="hu" variant="primary" @click="send({ type: 'hu' })"><ActionMark v-if="playMarks || (!panorama && illustrated)" kind="hu" />自摸胡</UiButton>
                <UiButton v-if="picked.length" class="discard" :variant="hu ? 'secondary' : 'primary'" @click="send({ type: 'discard', tile: picked[0]! })"><ActionMark v-if="playMarks" kind="discard" />打出{{ nameOf(picked[0]!) }}</UiButton>
              </template>
            </div>
          </div>
          <div v-else-if="can && s.phase === 'play'" class="help">
            <span v-if="!panorama">{{ desktop ? '左右键选牌 · 回车打出 · Esc 取消' : '点选手牌，再点打出' }}</span>
            <UiButton class="hint" size="sm" @click="suggest"><ActionMark v-if="panorama || illustrated" kind="hint" />提示</UiButton>
          </div>
          <span v-else-if="!panorama" class="news">{{ s.note }}</span>
        </div>
        <div class="rack" data-tour="step-4" data-table-keep :style="panorama ? { ...panorama.rack, '--draw-offset': panorama.drawn, '--select-offset': panorama.lift } : rackStyle">
          <template v-if="revealed(me) && mine.hand[0] !== -1">
            <button v-for="(t, j) in mine.hand" :key="j" type="button" class="piece" data-silent
              :style="{ height: (panorama?.hand ?? handHeight) + 'px' }" :class="{ chosen: selected.includes(j), muted: can && (swap || s.phase === 'play') && !playable(t), drawn: s.drawn !== null && me === s.turn && j === mine.hand.length - 1 }"
              :disabled="!playable(t)" :aria-label="nameOf(t) + (s.drawn !== null && me === s.turn && j === mine.hand.length - 1 ? '，新摸' : '')" :aria-pressed="selected.includes(j)" @click="select(j)">
              <Tile :tile="t" :ghost="joker(o, t)" />
            </button>
          </template>
          <span v-else class="observer">观战时手牌保密</span>
        </div>
      </div>
    </div>
    <BaseDialog :open="showWaits" title="听牌小笺" @close="showWaits = false">
      <div v-if="showWaits" class="detail">
        <p>打出{{ nameOf(picked[0]!) }}后，可听 {{ waits.length }} 种。张数为扣除手牌和明牌后的上限，未必都在牌墙。</p>
        <div class="all-tiles">
          <span v-for="item in waits" :key="item.tile" class="wait">
            <span class="sample"><Tile :tile="item.tile" :ghost="joker(o,item.tile)" /></span>
            <b>{{ nameOf(item.tile) }} ×{{ item.unseen }}</b><small>{{ item.selfOnly ? '仅自摸' : '可接炮' }}</small>
          </span>
        </div>
        <p v-if="o.rob">抢杠胡另按房规判断。</p>
      </div>
    </BaseDialog>
    <BaseDialog :open="focus !== null" :title="focus === null ? '' : winds[focus] + '家 · ' + name(focus)" @close="focus = null">
      <div v-if="detail" class="detail">
        <p v-if="detail.win">胡{{ nameOf(detail.win.tile) }} · {{ detail.win.tags.join('、') }} · {{ scoreText(detail.win) }}</p>
        <p v-if="focus === session.mySeat && cross">{{ cross }} · 和张换花色加 1 番，每人一次</p>
        <div v-if="revealed(focus) && detail.hand[0] !== -1" class="all-tiles">
          <span v-for="(t,j) in detail.hand" :key="j" class="sample"><Tile :tile="t" :ghost="joker(o,t)" /></span>
        </div>
        <p>副露 · {{ detail.melds.map(m => meld(m, revealed(focus))).join(' / ') || '暂无' }}</p>
        <div v-if="detail.melds.length" class="all-tiles">
          <span v-for="(m,j) in detail.melds" :key="j" class="meld">
            <span v-for="(tile, k) in visibleMeld(m, revealed(focus))" :key="k" class="sample">
              <i v-if="tile < 0" class="back" /><Tile v-else :tile="tile" />
            </span>
          </span>
        </div>
        <p>牌河 · {{ detail.river.length }} 张</p>
        <div class="all-tiles"><span v-for="(t, j) in detail.river" :key="j" class="sample"><Tile :tile="t" /></span></div>
      </div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.viewport, .mj, .layout { position: relative; width: 100%; height: 100%; overflow: hidden; }
.mj { container-type: size; isolation: isolate; background: var(--table-felt); color: var(--text-h); }
.turned { position: absolute; left: 100%; top: 0; transform-origin: left top; transform: rotate(90deg); }
.layout { background: radial-gradient(ellipse at 50% 52%, #30836b 0%, #20694f 50%, #124836 84%, #103a31); color: var(--ivory); }
header, .place, .sets, .meld, .stack, .middle, .trade, .controls, .actions, .all-tiles, .rail, .help { display: flex; align-items: center; }
header { position: absolute; top: 0; left: 2%; right: 58px; z-index: 2; gap: 7px; font-size: 12px; color: #f0dfb1; white-space: nowrap; }
header strong { color: var(--ivory); font-size: 14px; }
header.snug { font-size: 10px; gap: 4px; }
header.snug strong { font-size: 12px; }
header b { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.red { color: #ffe295; font-weight: 800; }
.rotate-table { position: absolute; right: 1%; top: 1px; z-index: 3; height: var(--tap-min, 40px); min-width: var(--tap-min, 40px); padding: 0 9px; color: var(--ivory); background: #174732; font-size: 12px; font-weight: 700; border: 1px solid #ffebbc77; border-radius: 11px 8px 10px 7px; }
.felt { position: absolute; left: 1%; right: 1%; }
.cloth { position: absolute; width: 100%; height: 100%; left: 0; top: 0; opacity: .13; pointer-events: none; }
.place { position: absolute; justify-content: center; gap: 4px; padding: 1px 4px; color: var(--ivory); border: 1px solid #fff1c94d; border-radius: 12px 8px 11px 9px; background: #154835; font-size: 12px; width: 40%; white-space: nowrap; }
.place.lit { border-color: var(--gold); background: #20593f; }
.place:active { opacity: .8; }
.place strong, .prompt, .news { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; min-width: 0; }
.wind, .mark, .num { flex: none; }
.wind { display: grid; place-items: center; width: 21px; height: 21px; border: 1px solid #d5b878; color: var(--ivory); background: #194d3c; border-radius: 50%; }
.lit .wind { background: var(--gold); color: var(--ink); }
.mark, .place .num { color: var(--gold); font-weight: 800; }
.place.across, .place.self { left: 0; }
.place.across { top: 1px; }
.place.self { bottom: 1px; }
.place.left, .place.right, .sets.left, .sets.right, .stack.left, .stack.right { width: 30%; }
.place.left, .sets.left, .stack.left { left: 0; }
.place.right, .sets.right, .stack.right { right: 0; }
.sets, .stack { position: absolute; justify-content: center; padding: 0; border: none; background: none; }
.sets { gap: 4px; }
.sets.self, .sets.across, .stack.across { right: 1%; width: 57%; }
.sets.across, .stack.across { top: 0; }
.sets.self { bottom: 0; }
.meld { flex: none; }
.micro { display: block; }
.stack { pointer-events: none; }
.stack i { flex: 1; height: 55%; max-width: 17px; border-radius: 3px; background: linear-gradient(165deg, #9bc978, #3e8d4c 70%, #31714c); border: 1px solid #19452e; border-top: 2px solid #f3eedc; }
/* 牌河这一层铺满中央，左右两家的名牌和副露在它底下：只有牌河自己接点击 */
.lanes { position: absolute; left: 0; right: 0; pointer-events: none; }
.river { position: absolute; display: grid; gap: 3px 1px; padding: 0; border: none; background: none; pointer-events: auto; }
.river.across, .river.self { left: 50%; transform: translateX(-50%); }
.river.across { top: 0; }
.river.self { bottom: 0; }
.river.left, .river.right { top: 50%; transform: translate(-50%,-50%); }
.river.left { left: 15%; }
.river.right { left: 85%; }
.played { display: block; aspect-ratio: .74; border-radius: 3px; }
.played :deep(.tile), .micro :deep(.tile) { border: 0; box-shadow: 0 1.5px 0 #b9b092; }
.recent { outline: 2px solid var(--gold); }
.middle { position: absolute; top: 50%; left: 50%; width: 35%; transform: translate(-50%,-50%); justify-content: center; gap: 6px; pointer-events: none; }
.compass { flex: none; display: grid; place-items: center; position: relative; width: 56%; max-width: 106px; height: 96%; background: #123d32; border: 1.5px solid #d1ac69; border-radius: 20%; box-shadow: 0 2px 0 #0f352b; }
.compass b { color: #b4ccb5; font-size: clamp(10px, 2cqh, 15px); position: absolute; line-height: 1; }
.compass .current { color: #ffda72; }
.compass strong { color: var(--ivory); font-size: clamp(15px, 3.5cqh, 29px); }
.compass.marked { pointer-events: auto; }
.compass.glowing { border-color: var(--gold); }
.compass.glowing strong { color: var(--gold); font-size: clamp(10px, 3vmin, 15px); white-space: nowrap; }
.compass.glowing .left, .compass.glowing .right { display: none; }
.compass .self, .compass .across { left: 50%; transform: translateX(-50%); }
.compass .across { top: 4%; }
.compass .self { bottom: 4%; }
.compass .right, .compass .left { top: 50%; transform: translateY(-50%); }
.compass .right { right: 5%; }
.compass .left { left: 5%; }
.tiny .compass .across, .tiny .compass .self { display: none; }
.trade { gap: 3px; height: 90%; width: 100%; justify-content: center; }
.sample { display: block; width: 35px; height: 47px; }
.back { display: block; width: 100%; height: 100%; border-radius: 4px; border: 1px solid #e8dabb; background: #518554; box-shadow: 0 1px 0 var(--ivory-edge); }
.seal { position: absolute; padding: 5px 9px; border: 2px solid var(--ivory); background: var(--accent-solid); color: var(--on-accent); border-radius: 8px 5px 9px 6px; font-size: 14px; white-space: nowrap; transform: rotate(-5deg); }
.rail { position: absolute; left: 2%; right: 2%; justify-content: center; }
.controls { flex-direction: column; width: 100%; justify-content: center; gap: 3px; }
.help { gap: 10px; font-size: 13px; }
.prompt, .news { max-width: 100%; padding: 2px 8px; line-height: 1.25; font-size: 13px; color: var(--ivory); }
.preview { background: var(--ivory-2); color: var(--ink); border: 1px solid var(--wood-mid); border-radius: 8px 11px 7px 9px; padding: 4px 10px; font-weight: 700; }
.actions { gap: 6px; justify-content: center; max-width: 100%; }
.actions .ui-button, .help .ui-button { min-height: max(42px, var(--tap-min, 40px)); padding: 5px 12px; }
.actions.crowded { gap: 3px; }
.actions.crowded .ui-button { font-size: 12px; padding: 3px; }
.rack { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); display: grid; gap: 10px 2px; align-content: end; }
.piece { position: relative; padding: 0; border: 0; background: none; min-width: 0; width: 100%; border-radius: 6px; transition: transform .15s var(--ease-spring); }
.piece:active:enabled { transform: translateY(2px); }
.muted { opacity: .62; }
.drawn { left: 5px; transform: translateY(-3px); outline: 2px solid var(--gold); }
.chosen { transform: translateY(-7px); outline: 3px solid var(--gold); box-shadow: 0 0 9px 2px #ffce637d; }
.observer { grid-column: 1 / -1; padding: 15px; text-align: center; color: var(--ivory); font-weight: 700; }
.detail { display: grid; gap: 10px; line-height: 1.5; }
.all-tiles { flex-wrap: wrap; gap: 10px 3px; }
.wait { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 66px; font-size: 13px; }
.compact .actions .ui-button, .compact .help .ui-button { min-height: var(--tap-min, 40px); padding: 4px 9px; font-size: 13px; }
.compact .actions.crowded .ui-button { font-size: 12px; padding: 3px; }
.compact .controls { gap: 1px; }
.compact .prompt { font-size: 12px; padding: 3px 6px; }
.compact .place { padding: 1px 2px; gap: 2px; font-size: 11px; }
.wide header { left: 1%; width: 34%; right: auto; }
.wide .place.across { left: 36%; width: 28%; }
.wide .place.self { width: 29%; }
.wide .sets.self { width: 56%; right: 13%; }
.wide .sets.across, .wide .stack.across { width: 28%; right: 3%; }
.turned .sets.across, .turned .stack.across { right: 9%; width: 25%; }
.wide .rack { gap: 2px; }
.wide .controls { flex-direction: row; justify-content: flex-end; gap: 10px; }
.wide .actions { flex: none; }
.wide .prompt { margin-right: auto; }
.wide .actions.crowded .ui-button { padding: 4px 6px; }
.wide .help { width: 100%; justify-content: flex-end; }
.wide .actions .ui-button, .wide .help .ui-button, .wide .preview { min-height: max(42px, var(--tap-min, 40px)); padding: 4px 11px; }
.actions .ui-button, .actions.crowded .ui-button, .help .ui-button { min-width: var(--tap-min, 40px); }
.short header { font-size: 11px; gap: 5px; }
.short header strong { font-size: 13px; }
.short .wind { width: 18px; height: 18px; }
.short .rack { bottom: 5px; }
.tight .wind { width: 16px; height: 16px; }
.tight .place.left, .tight .place.right, .tight .sets.left, .tight .sets.right { width: 24%; }
.tight .place.self { left: 26%; width: 22%; }
.tight .sets.self { right: 26%; width: 24%; }
.tight .river.across, .tight .river.self { left: 38%; }
.tight .river.left, .tight .river.right { top: calc(50% + 11px); }
.tight .river.left { left: 12%; }
.tight .river.right { left: 88%; }
.tight .middle { left: 63%; width: 23%; gap: 3px; }
.tight .compass { max-height: 36px; }
.tight .trade { gap: 1px; }
.desktop header, .desktop .prompt, .desktop .place, .desktop .news, .desktop .help { font-size: 16px; }
.desktop header strong { font-size: 20px; }
.desktop .wind { width: 32px; height: 32px; font-size: 18px; }
.desktop .actions .ui-button { min-height: 48px; font-size: 17px; padding: 9px 21px; }
@media (hover: hover) {
  .piece:enabled:not(.chosen):hover { transform: translateY(-5px); }
  .place:hover, .river:hover, .sets:hover { filter: brightness(1.1); }
}
@media (prefers-reduced-motion: no-preference) {
  .seal { animation: stamp .44s var(--ease-spring) both; }
}
@keyframes stamp { from { opacity: .1; transform: scale(1.55) rotate(-18deg); } }

.wide .actions .ui-button, .wide .help .ui-button { gap: 5px; }

/* 麻将 · 手机横桌。边距和牌槽由同一份安全区几何数据驱动。 */
.panorama .ribbon { position: absolute; top: 0; left: 0; width: 100%; background: #092e29a6; border-bottom: 1px solid #e8c78847; }
.panorama header { left: 44px; width: calc(39% - 48px); gap: clamp(3px, 1.7cqh, 8px); font-size: clamp(10px, 3.15cqh, 15px); }
.panorama header strong { flex: none; font-size: clamp(12px, 3.9cqh, 18px); }
.panorama .felt { left: 0; right: 0; }
.panorama .cloth { opacity: .1; }
.panorama .place { background: #10392fc9; border-radius: 4cqh 3.6cqh 4.5cqh 3.5cqh; font-size: clamp(11px, 3.6cqh, 16px); gap: clamp(2px, 1.2cqh, 6px); }
.panorama .place.lit { border-color: var(--gold); background: #22583f; }
.panorama .wind { width: clamp(17px, 5.8cqh, 26px); height: clamp(17px, 5.8cqh, 26px); }
.panorama .sets.left, .panorama .sets.right { flex-direction: column; }
.panorama .sets .micro { flex: none; }
.panorama .stack.across i { max-width: none; height: 100%; border-radius: 1cqh; background: linear-gradient(170deg, #fcf4d7 8%, #9bc978 12%, #3e8d4c 75%, #31714c); border-top-width: .6cqh; box-shadow: 0 .5cqh 0 #113629; }
.panorama .back-count { display: grid; place-items: center; width: 100%; height: 100%; background: linear-gradient(175deg, #fff4d7 8%, #569953 12%, #256244); color: var(--ivory); font-size: clamp(12px, 3.8cqh, 17px); font-weight: 800; border: 1px solid #173d30; border-top: 1cqh solid #f8eed4; border-radius: 1.2cqh; box-shadow: 0 .65cqh 0 #194c38; }
.panorama .river, .panorama .middle, .panorama .rack { transform: none; }
.panorama .river { align-content: start; }
.panorama .recent :deep(.tile) { background: #ffdf94; box-shadow: 0 0 0 .55cqh var(--gold); }
.panorama .compass { width: 100%; height: 100%; border-radius: 3cqh 2.6cqh 3.2cqh 2.8cqh; }
.panorama .compass b { font-size: clamp(9px, 3cqh, 14px); }
.panorama .compass strong { font-size: clamp(13px, 4.5cqh, 20px); }
.panorama .compass.glowing strong { font-size: clamp(10px, 3.1cqh, 14px); }
.panorama .trade { flex: none; gap: 1cqh; }
.panorama .trade .sample { flex: none; }
.panorama .rail { justify-content: flex-end; pointer-events: none; }
.panorama .controls { width: auto; }
.panorama .rail button { pointer-events: auto; }
.panorama .prompt, .panorama .news { position: absolute; left: 0; text-align: left; white-space: normal; padding: 1cqh; font-size: clamp(11px, 3.4cqh, 16px); max-height: 12cqh; overflow: hidden; }
.panorama .actions { gap: clamp(3px, 1.25cqh, 7px); }
.panorama .actions .ui-button, .panorama .help .ui-button, .panorama .preview { height: clamp(44px, 12cqh, 50px); min-width: 44px; gap: 1cqh; padding: 0 2cqh; font-size: clamp(12px, 3.8cqh, 17px); }
.panorama .actions .ui-button.secondary, .panorama .help .ui-button { color: #412e1e; background: var(--ivory); border-color: #865b37; }
.panorama .hint { min-width: 21cqh; }
.panorama .actions.many { display: grid; width: 100%; height: 100%; grid-template-rows: repeat(2, minmax(0, 1fr)); }
.panorama .actions.many .ui-button { width: 100%; height: 100%; min-height: 40px; min-width: 40px; padding: 0; gap: .45cqh; font-size: clamp(11px, 3.1cqh, 13px); }
.panorama .skip, .panorama :deep(.action-mark) { width: clamp(14px, 5cqh, 22px); height: clamp(14px, 5cqh, 22px); }
.panorama .piece.drawn { left: 0; transform: translateX(var(--draw-offset)); }
.panorama .piece.chosen { transform: translateY(var(--select-offset)); }
.panorama .piece.drawn.chosen { transform: translate(var(--draw-offset), var(--select-offset)); }
@container (max-width: 350px) {
  .compact .actions.crowded { gap: 2px; }
  .compact .actions.crowded .ui-button { min-width: 40px; padding-inline: 1px; }
}
</style>
