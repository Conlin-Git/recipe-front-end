<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import TableScene from '../shared/TableScene.vue'
import { useWin } from '../shared/moments'
import { recommended } from './bot'
import { joker, tableName } from './settings'
import { choices, discardable, nameOf, pattern, quads, remaining, scoreText, suit, suits, winds, winning, type Action, type Meld, type Reply, type State } from './rules'
import Tile from './Tile.vue'

const props = defineProps<{ session: GameSession<State, Action> }>()
const s = computed(() => props.session.state)
const o = computed(() => s.value.options)
const won = useWin(() => props.session)
const me = computed(() => props.session.mySeat ?? 0)
const viewport = ref<HTMLElement>()
const width = ref(390), height = ref(700), turned = ref(false)
let observer: ResizeObserver
onMounted(() => {
  const measure = () => {
    width.value = viewport.value!.clientWidth
    height.value = viewport.value!.clientHeight
    if (width.value >= height.value) turned.value = false
  }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(viewport.value!)
})
onBeforeUnmount(() => observer?.disconnect())
const w = computed(() => turned.value ? height.value : width.value)
const h = computed(() => turned.value ? width.value : height.value)
const wide = computed(() => w.value >= 720 || w.value >= h.value || turned.value)
const compact = computed(() => h.value < 580)
const short = computed(() => wide.value && h.value < 510)
const desktop = computed(() => w.value >= 920 && h.value >= 660)
const position = (i: number) => ['self', 'right', 'across', 'left'][(4 + i - me.value) % 4]!
const rivers = computed(() => s.value.players.map((p, i) => {
  const columns = wide.value && (i + me.value) % 2 === 0 ? 8 : 6
  return p.river.slice(-columns * ((wide.value ? h.value < 300 : h.value < 505) ? 1 : 2))
}))
const mine = computed(() => s.value.players[me.value]!)
const can = computed(() => props.session.mode !== 'replay' && props.session.mySeat !== null && props.session.isMyTurn && !props.session.busy)
const swap = computed(() => s.value.phase === 'exchange')
const selected = ref<number[]>([])
const picked = computed(() => selected.value.map(i => mine.value.hand[i]!))
const focus = ref<number | null>(null)
const detail = computed(() => focus.value === null ? null : s.value.players[focus.value]!)
const name = (i: number) => props.session.players[i]?.name ?? winds[i]!
const meld = (m: Meld) => ({ hidden: '暗杠', added: '补杠', chi: '吃', kong: '杠', pong: '碰' }[m.kind])
  + (m.tiles[0] === -1 ? '' : m.kind === 'chi' ? nameOf(m.tiles[0]!) + '–' + (m.tiles[2]! % 9 + 1) : nameOf(m.tiles[0]!))
const playable = (t: number) => can.value && (swap.value
  ? !picked.value.length || suit(picked.value[0]!) === suit(t)
  : s.value.phase === 'play' && discardable(s.value, mine.value, t))
const replies = computed(() => can.value && s.value.phase === 'reply' ? choices(s.value, me.value) : [])
const gangs = computed(() => can.value && s.value.phase === 'play' ? quads(s.value, mine.value) : [])
const hu = computed(() => can.value && s.value.phase === 'play' && winning(s.value, me.value, true))
// 操作浮在绒面上。来牌、听牌和可胡时只改变浮层，不挤压牌河或手牌。
const handHeight = computed(() => Math.round(wide.value
  ? Math.min(w.value * .08, h.value * .205, 130)
  : Math.min(w.value * .18, h.value * .105, 84)))
const rackHeight = computed(() => wide.value ? handHeight.value : handHeight.value * 2 + 10)
const rackStyle = computed(() => ({
  height: rackHeight.value + 'px',
  width: Math.min(w.value - 18, handHeight.value * (wide.value ? 10.8 : 5.6) + 20) + 'px',
}))
const choice = computed(() => can.value && (s.value.phase !== 'play' || gangs.value.length > 0 || !!hu.value || (!wide.value && picked.value.length > 0)))
const waits = computed(() => {
  if (s.value.phase !== 'play' || !can.value || !picked.value.length) return ''
  const hand = [...mine.value.hand]
  hand.splice(selected.value[0]!, 1)
  const tiles: string[] = []
  const sc = o.value.region === 'sichuan'
  for (let t = !sc && o.value.style === 'short' ? 9 : 0; t < (sc ? 27 : 34); t++) {
    if (pattern({ ...mine.value, hand }, o.value, t, me.value, false)) tiles.push(nameOf(t))
  }
  return tiles.length ? '听 ' + tiles.slice(0, 6).join('、') + (tiles.length > 6 ? ' 等' + tiles.length + '种' : '') : ''
})
const prompt = computed(() => {
  if (s.value.phase === 'end') return s.value.horses.length ? '马牌 · ' + s.value.horses.map(nameOf).join(' ') : ''
  if (!can.value) return ''
  if (swap.value) return '选同一门的三张牌 · 已选 ' + selected.value.length + ' / 3'
  if (s.value.phase === 'lack') return mine.value.received.length
    ? '换入 ' + mine.value.received.map(nameOf).join('、') + ' · 选一门定缺'
    : '选一门定缺，先打完这一门'
  if (s.value.phase === 'reply') {
    const win = winning(s.value, me.value)
    return win ? '胡' + nameOf(s.value.last!.tile) + ' · ' + win.tags.join('·') + ' ' + scoreText(win) : '要接这张' + nameOf(s.value.last!.tile) + '吗？'
  }
  if (hu.value) return (wide.value ? '可以胡牌 · ' : '') + hu.value.tags.join('·') + ' ' + scoreText(hu.value)
  if (waits.value) return waits.value
  return ''
})
function label(a: Reply) {
  if (a.type === 'chi') return '吃 ' + [0, 1, 2].map(d => (a.start + d) % 9 + 1).join('')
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
  selected.value = recommended(mine.value, o.value)
  play('slide')
}
watch([() => s.value.phase, me, can], () => { selected.value = [] })
props.session.onEvents(events => {
  if (props.session.mode !== 'replay') play(events.some(e => e.type === 'win') ? 'success' : 'ceramic')
})
</script>

<template>
  <div ref="viewport" class="viewport">
    <div class="mj" :class="{ wide, short, compact, desktop, turned, tiny: h < 315, narrow: !wide && h < 625 }" :style="turned ? { width: height + 'px', height: width + 'px' } : undefined">
      <TableScene :won="won">
        <g fill="none" stroke="#c98f4c" stroke-width="3" opacity=".2">
          <path v-for="y in 14" :key="y" :d="'M0 ' + y*62 + 'q240 -28 540 0t660 -12'" />
        </g>
      </TableScene>
      <div class="layout">
        <header data-tour="step-1">
          <strong>{{ tableName(o) }}</strong>
          <span v-if="o.jokerTile >= 0" class="red">{{ s.indicator !== null ? '翻' + nameOf(s.indicator) + ' · ' : '' }}赖 {{ nameOf(o.jokerTile) }}</span>
          <span v-else>{{ o.region === 'sichuan' ? (o.ding ? '定缺' : '缺一门') : '东风圈' }}</span>
          <b class="num">{{ o.multiplier }} 倍 · {{ o.cap }} 番封顶</b>
          <button v-if="turned || height > width" class="rotate-table" type="button" @click="turned = !turned">{{ turned ? '竖屏' : '横屏' }}</button>
        </header>
        <section class="felt" data-tour="step-2" aria-label="牌桌和牌河" :style="{ bottom: rackHeight + 22 + 'px' }">
          <div v-if="wide" class="inlay" />
          <svg class="cloth" viewBox="0 0 400 400" fill="none" stroke="#e8c788" aria-hidden="true">
            <circle cx="200" cy="200" r="173" stroke-width="2"/>
            <circle cx="200" cy="200" r="167" />
            <g v-for="n in 8" :key="n" :transform="'rotate(' + n*45 + ' 200 200)'">
              <path d="M200 42Q128 112 200 173Q272 112 200 42ZM200 55Q183 99 200 132Q217 99 200 55Z"/>
            </g>
          </svg>
          <template v-for="(p, i) in s.players" :key="i">
            <button type="button" class="place" :class="[position(i), { lit: s.pending.includes(i) }]" @click="focus = i">
              <span class="who">
                <b class="wind">{{ winds[i] }}</b><strong>{{ name(i) }}</strong>
                <span class="num">{{ p.score > 0 ? '+' : '' }}{{ p.score }}</span>
              </span>
              <span class="status">
                <b v-if="p.win" class="mark">胡{{ p.wins }}</b>
                <b v-else-if="p.lack !== null" class="mark">缺{{ suits[p.lack] }}</b>
                <b v-else-if="(swap || s.phase === 'lack') && !s.pending.includes(i)" class="mark">已选</b>
                <span v-if="p.melds.length" class="sets">{{ p.melds.map(meld).join(' ') }}</span>
                <small v-else>{{ p.hand.length }} 张</small>
              </span>
            </button>
            <span v-if="wide && i !== me" class="stack" :class="position(i)" aria-hidden="true">
              <i v-for="j in p.hand.length" :key="j" />
            </span>
            <button v-if="p.river.length" type="button" class="river" :class="position(i)" :aria-label="winds[i] + '家牌河，' + p.river.length + '张'" @click="focus = i">
              <span v-for="(t,j) in rivers[i]!" :key="j" class="played" :class="{ recent: s.last?.seat === i && !s.last.rob && j === rivers[i]!.length - 1 }">
                <Tile :tile="t" />
              </span>
            </button>
          </template>
          <div class="middle" :data-tour="!choice && !prompt ? 'step-3' : undefined">
            <span v-if="wide && !swap" class="compass">
              <b v-for="(wind,i) in winds" :key="wind" :class="[position(i), { current: s.pending.includes(i) }]">{{ wind }}</b>
              <strong class="num">{{ remaining(s) }}</strong>
            </span>
            <span v-else class="count">余 <b class="num">{{ remaining(s) }}</b></span>
            <div v-if="swap" class="trade">
              <span v-for="j in 3" :key="j" class="sample"><Tile v-if="j <= picked.length" :tile="picked[j-1]!" /><i v-else class="back" /></span>
            </div>
            <span v-else-if="s.last" class="sample"><Tile :tile="s.last.tile" :ghost="joker(o, s.last.tile)" /></span>
            <b v-else-if="!wide" class="seal" :class="{ won }">{{ s.phase === 'lack' ? '定缺' : won ? '胜' : winds[s.turn] }}</b>
            <span v-if="!wide || !s.last" class="news">{{ swap ? '换三张' : s.note }}</span>
          </div>
        </section>
        <div v-if="choice || prompt" class="controls" data-tour="step-3" :class="{ opening: swap || s.phase === 'lack', many: replies.length > 3 || gangs.length >= 2 }"
          :style="{ bottom: rackHeight + 24 + 'px' }">
          <strong v-if="prompt" class="prompt" role="status">{{ prompt }}</strong>
          <div v-if="choice" class="actions" :class="{ crowded: replies.length >= 4 || gangs.length >= 3 }">
            <template v-if="swap">
              <UiButton class="suggest" @click="suggest">推荐</UiButton>
              <UiButton :disabled="!picked.length" @click="selected = []">重选</UiButton>
              <UiButton variant="primary" class="swap" :disabled="picked.length !== 3" @click="send({ type: 'exchange', tiles: picked })">换三张</UiButton>
            </template>
            <template v-else-if="s.phase === 'lack'">
              <UiButton v-for="(v, k) in suits" :key="v" class="lack" @click="send({ type: 'lack', suit: k })">缺{{ v }} · {{ mine.hand.filter(t => suit(t) === k).length }}张</UiButton>
            </template>
            <template v-else-if="s.phase === 'reply'">
              <UiButton size="sm" @click="send({ type: 'pass' })">过</UiButton>
              <UiButton v-for="a in replies" :key="label(a)" size="sm" :variant="a.type === 'hu' ? 'primary' : 'secondary'" @click="send(a)">{{ label(a) }}</UiButton>
            </template>
            <template v-else>
              <UiButton v-for="t in gangs" :key="t" @click="send({ type: 'quad', tile: t })">{{ mine.hand.filter(v => v === t).length === 4 ? '暗杠' : '补杠' }}{{ nameOf(t) }}</UiButton>
              <UiButton v-if="hu" variant="primary" @click="send({ type: 'hu' })">自摸胡</UiButton>
              <UiButton v-if="!wide && picked.length" class="discard" :variant="hu ? 'secondary' : 'primary'" :disabled="!picked.length" @click="send({ type: 'discard', tile: picked[0]! })">打出{{ picked.length ? nameOf(picked[0]!) : '' }}</UiButton>
            </template>
          </div>
        </div>
        <div class="rack" data-tour="step-4" :style="rackStyle">
          <template v-if="mine.hand[0] !== -1">
            <button v-for="(t, j) in mine.hand" :key="j" type="button" class="piece" data-silent
              :style="{ height: handHeight + 'px' }" :class="{ chosen: selected.includes(j), muted: can && (swap || s.phase === 'play') && !playable(t), drawn: s.drawn !== null && me === s.turn && j === mine.hand.length - 1 }"
              :disabled="!playable(t)" :aria-label="nameOf(t)" :aria-pressed="selected.includes(j)" @click="select(j)">
              <Tile :tile="t" :ghost="joker(o, t)" />
            </button>
          </template>
          <span v-else class="observer">观战时手牌保密</span>
        </div>
      </div>
    </div>
    <BaseDialog :open="focus !== null" :title="focus === null ? '' : winds[focus] + '家 · ' + name(focus)" @close="focus = null">
      <div v-if="detail" class="detail">
        <p v-if="detail.win">胡{{ nameOf(detail.win.tile) }} · {{ detail.win.tags.join('、') }} · {{ scoreText(detail.win) }}</p>
        <div v-if="detail.hand[0] !== -1" class="all-tiles">
          <span v-for="(t,j) in detail.hand" :key="j" class="sample"><Tile :tile="t" :ghost="joker(o,t)" /></span>
        </div>
        <p>副露 · {{ detail.melds.map(meld).join(' / ') || '暂无' }}</p>
        <p>牌河 · {{ detail.river.length }} 张</p>
        <div class="all-tiles"><span v-for="(t, j) in detail.river" :key="j" class="sample"><Tile :tile="t" /></span></div>
      </div>
    </BaseDialog>
  </div>
</template>
<style scoped>
.viewport, .mj { position: relative; width: 100%; height: 100%; overflow: hidden; }
.mj { container-type: size; isolation: isolate; background: var(--table-felt); color: var(--text-h); }
.turned { position: absolute; left: 100%; top: 0; transform-origin: left top; transform: rotate(90deg); }
.layout { position: relative; width: 100%; height: 100%; }
header { position: absolute; left: 8px; right: 8px; height: 32px; top: 1px; z-index: 3; }
header, .who, .stack, .middle, .trade, .actions, .all-tiles, .status { display: flex; align-items: center; }
header { padding: 0 2px; gap: 9px; font-size: 12px; color: var(--text); }
header strong { color: var(--text-h); font-size: 16px; }
header b, .who .num { margin-left: auto; }
.red { color: var(--accent); font-weight: 800; }
.rotate-table { flex: none; padding: 4px 8px; background: var(--surface); color: var(--text-h); font-weight: 700; border: 1px solid var(--border-strong); border-radius: 8px; }
.felt { position: absolute; left: 6px; right: 6px; top: 36px; border-radius: 20px; background: radial-gradient(ellipse at 50% 45%, #328364, #206347 74%, #144b39); border: 2px solid var(--ink); box-shadow: 0 3px 0 var(--wood-mid); color: var(--ivory); overflow: hidden; }
.cloth { position: absolute; width: 100%; height: 100%; top: 0; left: 0; opacity: .14; pointer-events: none; }
.place { position: absolute; display: flex; flex-direction: column; justify-content: center; align-items: stretch; gap: 3px; padding: 4px 6px; color: var(--ivory); border: 1px solid #fff1c960; border-radius: 10px; box-shadow: 0 2px 0 #12412e; background: #154835; text-align: left; width: 30%; max-width: 168px; }
.lit { border: 2px solid var(--gold); background: #20593f; }
.place:active { opacity: .8; }
.who { gap: 4px; font-size: 12px; }
.who strong, .sets, .prompt, .news { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; min-width: 0; }
.wind, .mark { flex: none; }
.wind { display: grid; place-items: center; width: 21px; height: 21px; border: 1px solid var(--ink); background: var(--ivory-2); color: var(--ink); border-radius: 50%; }
.lit .wind { background: var(--gold); }
.status { justify-content: center; gap: 5px; font-size: 11px; }
.status small { font-size: 11px; }
.mark, .sets, .who .num { color: var(--gold); font-weight: 800; }
.place.across, .place.self { left: 50%; transform: translateX(-50%); width: 34%; }
.place.across { top: 2%; }
.place.self { bottom: 2%; left: 1.5%; transform: none; width: 31%; }
.place.left, .place.right { top: 18%; }
.place.left { left: 1.5%; }
.place.right { right: 1.5%; }
.river { position: absolute; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 3px 1px; padding: 0; border: none; background: none; width: min(32%, 16cqh); }
.river.across, .river.self { left: 50%; transform: translateX(-50%); }
.river.across { top: 18%; }
.river.self { bottom: 18%; }
.river.left, .river.right { top: 50%; transform: translateY(-50%); }
.river.left { left: 2%; }
.river.right { right: 2%; }
.played { display: block; aspect-ratio: .74; border-radius: 3px; }
.played :deep(.tile) { border: 0; box-shadow: 0 1.5px 0 #b9b092; }
.recent { outline: 2px solid var(--gold); }
.middle { position: absolute; top: 50%; left: 50%; width: 30%; transform: translate(-50%,-50%); flex-direction: column; justify-content: center; gap: 6px; pointer-events: none; }
.count, .news { max-width: 100%; text-align: center; font-size: 12px; font-weight: 700; }
.count b { color: var(--gold); font-size: 18px; }
.seal { display: grid; place-items: center; width: 46px; height: 46px; border: 2px solid var(--gold); background: #164733; color: var(--ivory); font-size: 16px; border-radius: 14px; }
.trade { gap: 3px; }
.sample { display: block; width: 35px; height: 47px; }
.trade .sample { width: 29px; height: 40px; }
.back { display: block; width: 100%; height: 100%; border-radius: 5px; border: 2px solid #e8dabb; background: #518554; box-shadow: 0 2px 0 var(--ivory-edge); }
.controls { position: absolute; z-index: 4; right: 13px; display: flex; flex-direction: column; align-items: flex-end; gap: 5px; max-width: 60%; pointer-events: none; }
.prompt { font-size: 12px; color: var(--ivory); background: #103c30ed; border-radius: 10px; padding: 5px 10px; line-height: 1.25; max-width: 100%; }
.actions { display: flex; justify-content: flex-end; gap: 6px; pointer-events: auto; max-width: 100%; }
.actions .ui-button { min-height: 38px; padding: 6px 13px; }
.actions.crowded { gap: 3px; }
.actions.crowded .ui-button { min-width: 0; font-size: 12px; padding: 4px; }
.opening { right: 3%; width: 94%; align-items: center; }
.rack { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px 2px; }
.piece { position: relative; padding: 0; border: 0; background: none; min-width: 0; width: 100%; border-radius: 6px; transition: transform .15s var(--ease-spring); }
.piece:active:enabled { transform: translateY(3px); }
.muted { opacity: .64; }
.drawn { transform: translateY(-4px); outline: 3px solid var(--paint-green); }
.chosen { transform: translateY(-8px); outline: 3px solid var(--gold); box-shadow: 0 0 12px 3px var(--gold); }
.observer { grid-column: 1 / -1; padding: 15px; text-align: center; color: var(--ink); font-weight: 700; }
.detail { display: grid; gap: 12px; line-height: 1.65; }
.all-tiles { flex-wrap: wrap; gap: 10px 3px; }
.compact .place { padding: 2px 4px; gap: 1px; }
.compact .news, .compact .count { font-size: 11px; }
.compact .middle { gap: 3px; }
.compact .sample, .compact .trade .sample { width: 25px; height: 34px; }
.compact .seal { width: 34px; height: 34px; font-size: 13px; }
.compact .actions .ui-button { min-height: 34px; padding: 4px 9px; font-size: 13px; }
.narrow .river.across { top: 21%; }
.narrow .river.self { bottom: 21%; }
.narrow .river { width: min(32%, 16cqh); }
.narrow .place.left, .narrow .place.right { top: 13%; }
.narrow .middle { gap: 2px; }
.narrow .count b { font-size: 14px; }
.narrow .place { padding: 2px 4px; }
.wide .layout { background: radial-gradient(ellipse at 50% 52%, #30836b 0%, #20694f 50%, #124836 84%, #103a31); }
.wide .felt { background: none; top: 0; left: 0; right: 0; box-shadow: none; border: none; border-radius: 0; overflow: visible; }
.wide .cloth { opacity: .1; height: 96%; top: 2%; }
.inlay { position: absolute; top: 1.5%; left: 13%; width: 74%; height: 100%; border: 1px solid #f2d8994d; border-radius: 40px; pointer-events: none; }
.wide header { flex-wrap: wrap; align-content: flex-start; height: auto; width: 31%; top: 3%; left: 2%; gap: 5px 12px; padding: 0; color: #f0dfb1; font-size: 12px; }
.wide header strong { color: var(--ivory); font-size: 16px; }
.wide header b { margin-left: 0; width: 100%; font-weight: 500; }
.wide header .red { color: #ffe295; }
.wide .rotate-table { position: absolute; top: 0; left: 284%; color: var(--ivory); border: 1px solid #ffebbc77; background: #174732; font-size: 13px; padding: 6px 9px; white-space: nowrap; }
.wide .place { background: none; width: 12%; max-width: 165px; border: none; padding: 3px; gap: 4px; border-radius: 0; box-shadow: none; }
.wide .place.across { left: 72%; transform: none; top: 2%; }
.wide .place.self { left: 1%; transform: none; bottom: 0; }
.wide .place.left, .wide .place.right { top: 50%; transform: translateY(-50%); }
.wide .place.left { left: .5%; }
.wide .place.right { right: .5%; }
.wide .who { flex-wrap: wrap; justify-content: center; font-size: 14px; }
.wide .who .num { font-size: 14px; width: 100%; margin: 0; text-align: center; }
.wide .wind { width: 30px; height: 30px; border: 2px solid #d5b878; border-radius: 50%; color: var(--ivory); background: #194d3c; }
.wide .lit .wind { color: var(--ink); border-color: #ffe4a2; background: var(--gold); box-shadow: 0 0 9px 2px #ffce637d; }
.wide .status small { display: none; }
.wide .stack { display: flex; align-items: stretch; position: absolute; justify-content: center; pointer-events: none; }
.wide .stack.across { width: 32%; left: 34%; top: 3%; height: 9%; }
.wide .stack.left, .wide .stack.right { top: 21%; height: 58%; width: 2.8%; flex-direction: column; }
.wide .stack.left { left: 15%; }
.wide .stack.right { right: 15%; }
.wide .stack i { flex: 1; min-height: 0; border-radius: 3px; background: linear-gradient(165deg, #9bc978, #3e8d4c 70%, #31714c); border: 1px solid #19452e; }
.wide .stack.across i { max-width: 25px; border-top: 3px solid #f3eedc; }
.wide .stack.left i { border-right: 3px solid #f3eedc; }
.wide .stack.right i { border-left: 3px solid #f3eedc; }
.wide .river { width: min(19%, 33cqh); gap: 3px 2px; }
.wide .river.left { left: 20%; }
.wide .river.right { right: 20%; }
.wide .river.across, .wide .river.self { grid-template-columns: repeat(8,minmax(0,1fr)); width: min(27%, 47cqh); }
.wide .river.across { top: 16%; }
.wide .river.self { bottom: 4%; }
.wide .middle { width: 20%; top: 55%; flex-direction: row; gap: 8px; }
.compass { flex: none; display: grid; place-items: center; position: relative; width: clamp(60px, 18cqh, 112px); height: clamp(52px, 16cqh, 96px); background: #123d32; border: 2px solid #d1ac69; border-radius: 20%; box-shadow: 0 3px 0 #0f352b; }
.compass b { color: #98b8a1; font-size: clamp(10px, 2.4cqh, 15px); position: absolute; line-height: 1; }
.compass .current { color: #ffda72; }
.compass strong { color: var(--ivory); font-size: clamp(16px, 4cqh, 29px); }
.compass .self, .compass .across { left: 50%; transform: translateX(-50%); }
.compass .across { top: 5%; }
.compass .self { bottom: 5%; }
.compass .right, .compass .left { top: 50%; transform: translateY(-50%); }
.compass .right { right: 6%; }
.compass .left { left: 6%; }
.wide .news { position: absolute; top: 110%; width: 100%; color: #f4e5bc; }
.wide .rack { grid-template-columns: repeat(14,minmax(0,1fr)); gap: 2px; }
.wide .controls { right: 2.5%; max-width: 34%; }
.wide .prompt { font-size: 13px; white-space: normal; text-align: right; }
.wide .opening { right: 3%; max-width: 94%; }
.wide .controls.many { max-width: 75%; }
.wide .actions .ui-button { min-height: 40px; padding: 7px 16px; }
.wide .drawn { outline-color: var(--gold); }
.short .place { width: 13%; gap: 1px; padding: 1px; }
.short .who { font-size: 12px; gap: 2px; }
.short .wind { width: 24px; height: 24px; }
.short .who .num { font-size: 12px; }
.short .rotate-table { left: 282%; }
.short .actions .ui-button { min-height: 33px; padding: 4px 10px; }
.short .prompt { font-size: 11px; padding: 4px 7px; }
.short .middle { gap: 4px; }
.short .stack.across i { border-top-width: 2px; }
.short .stack.left i { border-right-width: 2px; }
.short .stack.right i { border-left-width: 2px; }
.tiny .river.across { top: 20%; }
.tiny .river.self { bottom: 6%; }
.tiny .prompt { padding: 3px 6px; }
.desktop header, .desktop .prompt, .desktop .who, .desktop .news { font-size: 16px; }
.desktop header strong { font-size: 22px; }
.desktop .mark, .desktop .sets, .desktop .who .num { font-size: 16px; }
.desktop .wind { width: 42px; height: 42px; font-size: 20px; }
.desktop .middle { gap: 14px; }
.desktop .sample { width: 46px; height: 62px; }
.desktop .actions .ui-button { min-height: 50px; font-size: 17px; padding: 10px 22px; }
.desktop .stack.across i { border-top-width: 5px; }
.desktop .stack.left i { border-right-width: 5px; }
.desktop .stack.right i { border-left-width: 5px; }
.controls.opening, .controls.many { max-width: 94%; }
.compact .controls { gap: 3px; }
.compact .prompt { font-size: 11px; padding: 3px 7px; }
.narrow .river.self { bottom: 28%; }
.narrow .controls { right: 9px; }

@media (prefers-reduced-motion: no-preference) {
  .won { animation: stamp .6s var(--ease-spring) both; }

}
@keyframes stamp { from { opacity: .1; transform: scale(2) rotate(-18deg); } }

</style>
