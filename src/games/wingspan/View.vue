<script setup lang="ts">
import { Bug, Dices, Egg, Flag, Layers, RotateCw, ScrollText, SquareStack } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { vAnchor } from '../social/anchor'
import CardBack from '../shared/CardBack.vue'
import { useAlive } from '../shared/moments'
import BirdCard from './BirdCard.vue'
import BirdDetail from './BirdDetail.vue'
import { ACTIONS, birdOf, BONUSES, COLS, EGG_COST, FOODS, GOAL_POINTS, GOALS, HABITATS, ROUNDS, TRAY, TURNS } from './data'
import EggIcon from './EggIcon.vue'
import FoodDie from './FoodDie.vue'
import FoodIcon from './FoodIcon.vue'
import HabitatArt from './HabitatArt.vue'
import Opening from './Opening.vue'
import PlayPanel from './PlayPanel.vue'
import {
  bonusCount, bonusPoints, canPlay, clone, fits, goalCount, offers, perchAt, playProblem, roomOf, sameFaces, slotOf, tally, tierOf,
  type At, type Perch, type WingAction, type WingState,
} from './rules'
import { opShort } from './text'

const props = defineProps<{ session: GameSession<WingState, WingAction>; conn: unknown }>()
const SEAT_COLORS = ['#2d6699', '#d94a2b', '#3f8f63', '#8a5a7c']
const UNITS = ['个', '颗', '张']
/** 等别人走的时候，自己的栖息地里才有小动静 */
const idle = useAlive(() => props.session)

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<WingState>(props.session.state)
const animating = ref(false)
const news = ref('')
const roll = ref(0)
const pulse = ref('')
const root = ref<HTMLElement | null>(null)
interface Pop { id: number; seat: Seat; slot: number; n: number; kind: 'egg' | 'tuck' | 'food' | 'card'; food: number }
const pops = ref<Pop[]>([])
/** 捕猎翻出来的牌、额外掷的骰子，在棋盘中间亮一下 */
const flash = ref<{ kind: 'hunt'; card: number; hit: boolean } | { kind: 'cast'; faces: number[]; food: number; hit: number } | { kind: 'goal'; round: number; counts: number[]; points: number[] } | null>(null)
const queue: Array<{ events: GameEvent[]; state: WingState }> = []
let alive = true
let serial = 0
onBeforeUnmount(() => { alive = false })
const pace = () => (queue.length > 4 ? 0.35 : queue.length > 1 ? 0.6 : 1)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms * pace()))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number, content?: string) => Promise.race([flyTo(from, to, { duration: duration * pace(), content }), wait(duration + 200)])
const find = (selector: string) => root.value?.querySelector(selector) ?? null

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })
async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 切到后台或积压太多时直接追上，不再逐个播放
    if (!document.hidden && queue.length < 8) for (const e of events) { if (!alive) return; if (document.hidden) break; await perform(e) }
    pulse.value = ''
    flash.value = null
    shown.value = state
  }
  animating.value = false
  news.value = ''
  shown.value = props.session.state
}
function edit(change: (s: WingState) => void) { const s = clone(shown.value); change(s); shown.value = s }
function pop(seat: Seat, at: At | null, kind: Pop['kind'], n: number, food = 0) {
  if (!at) return
  const id = ++serial
  pops.value = [...pops.value, { id, seat, slot: slotOf(at.row, at.col), kind, n, food }]
  setTimeout(() => { pops.value = pops.value.filter((x) => x.id !== id) }, 1150)
}
const popsAt = (slot: number) => pops.value.filter((x) => x.seat === main.value && x.slot === slot)
/** 正看着这个人时落到格子上，否则落到他的名牌上 */
const slotEl = (seat: Seat, at: At | null) => (at && seat === main.value ? find(`[data-slot="${slotOf(at.row, at.col)}"]`) : null) ?? find(`[data-seat="${seat}"]`)
const foodEl = (seat: Seat, food: number) => (seat === main.value ? find(`[data-stock="${food}"]`) : null) ?? find(`[data-seat="${seat}"]`)
/** 从手里飞出去的只是一张牌：自己的取第一张，别人的取名牌上的手牌图标 */
const cardEl = (seat: Seat) => (seat === props.session.mySeat ? find('[data-hand]') : null) ?? find(`[data-seat="${seat}"] small`)
const handEl = (seat: Seat) => (seat === props.session.mySeat ? find('[data-hand-zone]') : null) ?? find(`[data-seat="${seat}"]`)

async function perform(e: GameEvent) {
  const mine = e.seat === props.session.mySeat, who = typeof e.seat === 'number' ? nameOf(e.seat) : ''
  switch (e.type) {
    case 'begin': news.value = `${nameOf(e.first)}先手`; play('success'); await wait(500); break
    case 'act':
      news.value = `${who}在${HABITATS[e.row]}${ACTIONS[e.row]}`
      edit((s) => { s.spot = null; s.sides[e.seat]!.left-- })
      play('step', e.row)
      if (mine) vibrate(10)
      await wait(mine ? 160 : 420)
      break
    case 'roll':
      edit((s) => { s.tower = e.faces })
      roll.value++
      play('dice')
      await wait(720)
      break
    case 'food': {
      const foods = e.foods as number[], dice = e.dice as number[] | null
      play('pop')
      // 从骰塔拿的才飞；鸟自己产出的只在卡上弹出数字
      if (dice) await Promise.all(foods.map((f, i) => wait(i * 70).then(() => fly(find(`[data-die="${dice[i]}"]`), foodEl(e.seat, f), 420))))
      edit((s) => { for (const f of foods) s.sides[e.seat]!.food[f]!++; if (dice) s.tower = s.tower.filter((_, i) => !dice.includes(i)) })
      pop(e.seat, e.at, 'food', foods.length, foods[0])
      await wait(120)
      break
    }
    case 'pay': edit((s) => { for (const f of e.foods as number[]) s.sides[e.seat]!.food[f]!-- }); play('tick'); await wait(120); break
    case 'eggs':
      for (const slot of [...new Set(e.slots as number[])]) {
        const n = (e.slots as number[]).filter((x) => x === slot).length
        edit((s) => { const p = perchAt(s.sides[e.seat]!, slot); if (p) p.eggs += n })
        pop(e.seat, { row: Math.floor(slot / COLS), col: slot % COLS }, 'egg', n)
        play('ceramic', slot % 5)
        await wait(150)
      }
      await wait(200)
      break
    case 'reverse':
      news.value = who + '弃 1 蛋，逆风从左到右激活'
      edit(s => {
        const side = s.sides[e.seat]!
        perchAt(side, e.slot)!.eggs--
        side.flights!--
      })
      play('tick')
      await wait(200)
      break
    case 'spend': edit((s) => { const p = perchAt(s.sides[e.seat]!, e.slot); if (p) p.eggs-- }); play('tick'); await wait(150); break
    case 'draw': {
      const from = find(e.from === TRAY ? '[data-deck]' : `[data-tray="${e.from}"]`)
      play('card')
      await fly(from, handEl(e.seat), 440)
      edit((s) => { s.sides[e.seat]!.hand.push(...(e.cards as number[])); if (e.from === TRAY) s.deck.splice(-(e.cards as number[]).length); else s.tray[e.from] = 0 })
      await wait(120)
      break
    }
    case 'tuck':
      play('slide')
      if (e.from !== 'hunt') await fly(e.from === 'hand' ? cardEl(e.seat) : find('[data-deck]'), slotEl(e.seat, e.at), 380)
      edit((s) => { s.sides[e.seat]!.rows[e.at.row]![e.at.col]!.tucked += e.n })
      pop(e.seat, e.at, 'tuck', e.n)
      await wait(200)
      break
    case 'store':
      play('gem', 2)
      if (e.die !== null) await fly(find(`[data-die="${e.die}"]`), slotEl(e.seat, e.at), 420)
      edit((s) => { s.sides[e.seat]!.rows[e.at.row]![e.at.col]!.stored += e.n; if (e.die !== null) s.tower.splice(e.die, 1) })
      pop(e.seat, e.at, 'food', e.n, e.food)
      await wait(240)
      break
    case 'cast': flash.value = { kind: 'cast', faces: e.faces, food: e.food, hit: e.hit }; play('dice'); await wait(1100); flash.value = null; break
    case 'hunt': flash.value = { kind: 'hunt', card: e.card, hit: e.hit }; play('card'); await wait(420); play(e.hit ? 'success' : 'tick'); await wait(720); flash.value = null; break
    case 'power': {
      const p = shown.value.sides[e.seat]?.rows[e.at.row]?.[e.at.col]
      if (p) news.value = `${who}的${birdOf(p.card).name}：${opShort(birdOf(p.card).op)}`
      edit((s) => { s.spot = e.at })
      pulse.value = `${e.seat}-${slotOf(e.at.row, e.at.col)}`
      play('combo', COLS - 1 - e.at.col)
      await wait(420)
      break
    }
    case 'react': {
      const p = shown.value.sides[e.seat]?.rows[e.at.row]?.[e.at.col]
      if (p) news.value = `${who}的${birdOf(p.card).name}被触发：${opShort(birdOf(p.card).op)}`
      edit((s) => { s.sides[e.seat]!.rows[e.at.row]![e.at.col]!.used = true })
      pulse.value = `${e.seat}-${slotOf(e.at.row, e.at.col)}`
      play('sparkle')
      await wait(460)
      break
    }
    case 'none': await wait(140); break
    case 'play': {
      news.value = `${who}把${birdOf(e.card).name}放进${HABITATS[e.row]}`
      play('card')
      await fly((mine ? find(`[data-hand="${e.card}"]`) : null) ?? cardEl(e.seat), (e.seat === main.value ? find(`[data-slot="${slotOf(e.row, e.col)}"]`) : null) ?? find(`[data-seat="${e.seat}"]`), 480)
      edit((s) => {
        const side = s.sides[e.seat]!
        if (s.supplyRow === e.row) s.supplyRow = -1
        if (e.supply !== undefined) side.food[e.supply]!--
        ;(e.food as number[]).forEach((n, f) => { side.food[f]! -= n })
        for (const slot of e.eggs as number[]) { const p = perchAt(side, slot); if (p) p.eggs-- }
        const i = side.hand.indexOf(e.card)
        side.hand.splice(i < 0 ? 0 : i, 1)
        side.rows[e.row]!.push({ card: e.card, eggs: 0, tucked: 0, stored: 0, used: false })
        s.spot = null
      })
      pulse.value = `${e.seat}-${slotOf(e.row, e.col)}`
      play('stamp')
      if (mine) vibrate(10)
      await wait(420)
      break
    }
    case 'tray': edit((s) => { s.tray = e.cards; s.spot = null }); play('slide'); await wait(180); break
    case 'shuffle': news.value = '弃牌洗回牌堆'; play('slide'); await wait(300); break
    case 'bonus': news.value = `${who}留下一张奖励卡`; play('card'); await wait(300); break
    case 'goal': flash.value = { kind: 'goal', round: e.round, counts: e.counts, points: e.points }; play('combo', 4); edit((s) => { s.spot = null }); await wait(2000); flash.value = null; break
    case 'round': news.value = `第 ${e.round + 1} 轮，${nameOf(e.first)}先手`; await wait(500); break
    case 'over': news.value = '四轮结束，清点得分'; await wait(500); break
  }
}

// ---------------- 看谁的栖息地 ----------------
const me = computed<Seat | null>(() => props.session.mySeat)
const replaying = computed(() => props.session.mode === 'replay')
const actor = computed<Seat>(() => shown.value.wait?.seat ?? shown.value.turn)
const pinned = ref<Seat | null>(null)
/** 有自己的座位就看自己；观战和复盘默认跟着行动的人 */
const main = computed<Seat>(() => pinned.value ?? me.value ?? actor.value)
const side = computed(() => shown.value.sides[main.value]!)
const mySide = computed(() => (me.value === null ? null : shown.value.sides[me.value]!))
const nameOf = (seat: Seat) => (seat === me.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const order = computed(() => shown.value.sides.map((_, i) => ((me.value ?? 0) + i) % shown.value.sides.length))
watch(() => props.session.isMyTurn, (mine) => { if (mine) pinned.value = null })
const points = (seat: Seat) => { const t = tally(shown.value.sides[seat]!); return shown.value.phase === 'over' ? t.total : t.total - t.bonus }

// ---------------- 我现在能做什么 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && !replaying.value && shown.value.phase === 'play')
const w = computed(() => (ready.value ? shown.value.wait : null))
const free = computed(() => ready.value && !shown.value.wait)
const home = computed(() => main.value === me.value)
/** 歪头张望的那一只在第几格：每轮换一只，等的时候不换。看别人的栖息地时不动 */
const lookout = computed(() => {
  if (!idle.value || !home.value) return -1
  const all = side.value.rows.flatMap((r, row) => r.map((_, col) => slotOf(row, col)))
  return all.length ? all[shown.value.round % all.length]! : -1
})
const act = (a: WingAction) => { if (ready.value) { play('tap'); props.session.dispatch(a) } }
const draft = ref<number[]>([])
const chosen = ref<number | null>(null)
const either = ref<number | null>(null)
const skips = ref<number[]>([])
const flight = ref<number | null>(null)
const paySlots = (row: number) => mySide.value?.flights ? mySide.value.rows[row]!.flatMap((p, col) => p.eggs ? [{ name: birdOf(p.card).name, slot: slotOf(row, col) }] : []) : []
const powerOrder = computed(() => {
  const row = flight.value
  return row === null ? [] : mySide.value?.rows[row]!.flatMap((p, col) => birdOf(p.card).tint === 'brown' && !skips.value.includes(slotOf(row, col)) ? [birdOf(p.card).name] : []) ?? []
})
const dialog = ref<{ kind: 'card'; card: number; slot: number | null; from: 'hand' | 'tray' | 'field' } | { kind: 'goals' } | { kind: 'bonus' } | null>(null)
watch(() => [shown.value.wait?.kind, shown.value.wait && 'left' in shown.value.wait ? shown.value.wait.left : 0, ready.value], () => { draft.value = []; chosen.value = null; either.value = null })
watch(free, (on) => { if (!on) { skips.value = []; flight.value = null } })

const extraAt = (slot: number) => draft.value.filter((x) => x === slot).length
/** 这一格现在能不能点来完成选择 */
function slotOpen(slot: number): boolean {
  const x = w.value, p = perchAt(side.value, slot)
  if (!x || !p || !home.value) return false
  if (x.kind === 'eggs') return fits(birdOf(p.card), x.nest) && roomOf(p) > extraAt(slot) && draft.value.length < x.left
  if (x.kind === 'spend') return p.eggs > 0
  return x.kind === 'echo' && Math.floor(slot / COLS) === x.at.row && x.cols.includes(slot % COLS)
}
function tapSlot(slot: number) {
  const p = perchAt(side.value, slot)
  if (!p) return
  if (slotOpen(slot)) {
    const x = w.value!
    if (x.kind === 'eggs') { draft.value = [...draft.value, slot]; play('ceramic', slot % 5) } else if (x.kind === 'spend') act({ type: 'spend', at: slot })
    else act({ type: 'echo', col: slot % COLS })
  } else dialog.value = { kind: 'card', card: p.card, slot, from: 'field' }
}
const canSkip = (slot: number | null) => { const p = slot === null ? null : perchAt(side.value, slot); return !!p && home.value && free.value && birdOf(p.card).tint === 'brown' }
function toggleSkip(slot: number) { skips.value = skips.value.includes(slot) ? skips.value.filter((x) => x !== slot) : [...skips.value, slot]; play('toggle', !skips.value.includes(slot)) }

const dieOpen = (i: number) => w.value?.kind === 'dice' && offers(shown.value.tower[i]!, w.value.only).length > 0
function tapDie(i: number) {
  if (!dieOpen(i)) return
  const foods = offers(shown.value.tower[i]!, w.value!.kind === 'dice' ? (w.value as { only: number[] | null }).only : null)
  if (foods.length > 1) { either.value = i; play('tick') } else act({ type: 'dice', take: [{ die: i, food: foods[0]! }] })
}
const canReroll = computed(() => w.value?.kind === 'dice' && sameFaces(shown.value))
function tapTray(i: number) {
  if (w.value?.kind === 'cards' && (i === TRAY ? shown.value.deck.length + shown.value.discard.length : shown.value.tray[i])) { act({ type: 'card', from: i }); return }
  if (i < TRAY && shown.value.tray[i]) dialog.value = { kind: 'card', card: shown.value.tray[i]!, slot: null, from: 'tray' }
}
const rowReason = (row: number) => {
  if (!free.value || !mySide.value) return ''
  if (row === 1 && !mySide.value.rows.flat().some((p) => roomOf(p) > 0) && !mySide.value.rows[1]!.some((p) => birdOf(p.card).tint === 'brown')) return mySide.value.rows.flat().length ? '所有鸟的窝都满了' : '还没有鸟可以下蛋，先打出一只'
  return ''
}
const rowOpen = (row: number) => home.value && free.value && (!rowReason(row) || paySlots(row).length > 0)
function activate(row: number) {
  if (!rowOpen(row)) return
  if (paySlots(row).length) flight.value = row
  else activateRow(row)
}
function activateRow(row: number, reverseEgg?: number) {
  flight.value = null
  act({ type: 'act', row, skip: skips.value.filter(x => Math.floor(x / COLS) === row).map(x => x % COLS), ...(reverseEgg !== undefined ? { reverseEgg } : {}) })
}
const gainOf = (row: number) => tierOf(row, side.value.rows[row]!.length)

/** 矮屏上骰塔和明牌共用一格：要拿哪样就自动切到哪样，平时可以手动切 */
const shelf = ref<'tower' | 'market'>('tower')
watch(() => shown.value.wait?.kind, (kind) => { if (kind === 'dice') shelf.value = 'tower'; else if (kind === 'cards') shelf.value = 'market' })

// ---- 手牌 ----
/** 有座位就是自己的手牌；全明牌复盘时看当前这个人的 */
const hand = computed(() => (me.value !== null ? mySide.value!.hand : side.value.hand).filter(Boolean))
const picking = computed(() => w.value?.kind === 'tuck' || w.value?.kind === 'drop')
const lit = (card: number) => {
  if (!mySide.value) return false
  if (picking.value) return true
  if (w.value?.kind === 'again') return !playProblem(mySide.value, card, w.value.row)
  return free.value && canPlay(mySide.value, card)
}
const lackOf = (card: number) => { if (!mySide.value || !(free.value || w.value?.kind === 'again') || lit(card)) return ''; const list = birdOf(card).homes.map((r) => playProblem(mySide.value!, card, r)!); return (list.find((x) => x.startsWith('差')) ?? list[0] ?? '').replace(' 个食物', ' 食物') }
function tapHand(card: number) {
  if (picking.value) { chosen.value = chosen.value === card ? null : card; play('tick'); return }
  dialog.value = { kind: 'card', card, slot: null, from: 'hand' }
}
const blocked = computed(() => (props.session.result ? '对局已经结束' : !props.session.isMyTurn ? '还没轮到你，先看看也行' : animating.value ? '稍等，正在结算' : w.value && w.value.kind !== 'again' ? '先完成眼前的选择' : ''))
function submitPlay(a: WingAction) { dialog.value = null; act(a) }

// ---- 提示 ----
const srcName = computed(() => { const at = shown.value.wait?.at, p = at ? shown.value.sides[shown.value.wait!.seat]!.rows[at.row]?.[at.col] : null; return p ? `${birdOf(p.card).name}：` : '' })
const tip = computed(() => {
  const s = shown.value, x = s.wait
  if ((props.session.result || s.phase === 'over') && !animating.value) return '对局结束'
  if (animating.value && news.value) return news.value
  if (s.phase === 'open') return '大家正在选开局的鸟卡和食物'
  if (!ready.value) return replaying.value ? `第 ${s.round + 1} 轮，${nameOf(actor.value)}行动` : animating.value ? '结算中' : `等${nameOf(props.session.active[0] ?? s.turn)}${x ? '做选择' : '行动'}`
  if (!x) return hand.value.some(lit) ? '轮到你：点左侧按钮激活一排，或者打出一张亮起的鸟卡' : '轮到你：点左侧按钮激活一排'
  switch (x.kind) {
    case 'dice': return !s.tower.some((_, i) => dieOpen(i)) ? `${srcName.value}骰塔里没有${x.only?.map((f) => FOODS[f]).join('或')}，剩下的全都一样，可以先重掷` : either.value !== null ? '这颗骰子当成哪一种？' : `${srcName.value}从骰塔${x.stash ? '取 1 个存到鸟身上' : `再拿 ${x.left} 个${x.only ? x.only.map((f) => FOODS[f]).join('或') : ''}`}`
    case 'food': return `${srcName.value}选 1 个食物`
    case 'eggs': return `${srcName.value}点鸟下蛋，已放 ${draft.value.length} / ${x.left} 颗`
    case 'cards': return `${srcName.value}再抽 ${x.left} 张，点明牌或牌堆`
    case 'tuck': return `${srcName.value}${chosen.value ? `把${birdOf(chosen.value).name}垫下去？` : '点 1 张手牌垫到下面'}`
    case 'drop': return `${srcName.value}${chosen.value ? `弃掉${birdOf(chosen.value).name}？` : '点 1 张手牌弃掉'}`
    case 'spend': return `${srcName.value}点一只有蛋的鸟，用 1 颗蛋换 ${x.n} ${x.get === 'dice' ? '个食物' : '张鸟卡'}`
    case 'use': return x.op.do === 'sweep' ? `${srcName.value}骰塔里没有${FOODS[x.op.food]}，剩下的全都一样，要先重掷再收吗？` : `${srcName.value}${opShort(x.op)}，要用吗？`
    case 'echo': return `${srcName.value}点同排另一只亮起的鸟，把它的技能再用一次`
    case 'bonus': return `${srcName.value}留下 1 张奖励卡`
    case 'again': return `${srcName.value}可以再往${HABITATS[x.row]}打出 1 只鸟`
  }
  return ''
})
const goalNow = (seat: Seat, r: number) => shown.value.counts[r]?.[seat] ?? goalCount(shown.value.sides[seat]!, GOALS[shown.value.goals[r]!]!.goal)
const goalRows = computed(() => shown.value.goals.map((id, r) => ({ r, ...GOALS[id]!, done: r < shown.value.counts.length, now: r === shown.value.round && shown.value.phase === 'play' })))
const myBonus = computed(() => side.value.bonus.filter(Boolean))
const cubes = computed(() => (shown.value.phase === 'open' ? 0 : side.value.left))
/** 行动标记停在哪一格的中间 */
const token = computed(() => { const at = shown.value.spot; return at && shown.value.turn === main.value && shown.value.phase === 'play' ? at : null })
const perch = (row: number, col: number): Perch | null => side.value.rows[row]![col] ?? null
</script>

<template>
  <div ref="root" class="wing" :class="{ review: replaying }">
    <div v-if="shown.phase === 'open' && mySide && session.isMyTurn && !replaying" class="cover"><Opening :side="mySide" :busy="session.busy" @keep="session.dispatch($event)" @look="dialog = { kind: 'card', card: $event, slot: null, from: 'tray' }" /></div>
    <div v-else class="layout">
      <nav class="seats" aria-label="切换查看谁的栖息地">
        <button v-for="seat in order" :key="seat" v-anchor.main="session.players[seat]?.id" type="button" class="seat" :class="{ on: main === seat, active: actor === seat && !session.result && shown.phase === 'play' }" :style="{ '--seat': SEAT_COLORS[seat] }" :data-seat="seat" :aria-pressed="main === seat" @click="pinned = seat === me ? null : seat; play('tick')">
          <i /><b>{{ nameOf(seat) }}</b><span class="score num"><RollingNumber :value="points(seat)" /><FloatingDelta class="delta" :value="points(seat)" /></span><small class="num" :aria-label="`手牌 ${shown.sides[seat]!.hand.length} 张`"><SquareStack :size="12" />{{ shown.sides[seat]!.hand.length }}</small>
        </button>
      </nav>

      <section class="supply" :class="`at-${shelf}`" data-tour="step-2" aria-label="骰塔与明牌">
        <div class="tower" :class="{ lit: w?.kind === 'dice' }">
          <span class="cap">骰塔</span>
          <span class="dice"><button v-for="(face, i) in shown.tower" :key="i" type="button" class="die-btn" :class="{ open: dieOpen(i), picked: either === i, shut: w?.kind === 'dice' && !dieOpen(i) }" :data-die="i" :aria-label="face === 5 ? '虫或种子' : FOODS[face]" :data-tip="face === 5 ? '虫 / 种子|拿的时候二选一' : FOODS[face]" @click="tapDie(i)"><FoodDie :face="face" :roll="roll" :index="i" /></button></span>
        </div>
        <div class="market" :class="{ lit: w?.kind === 'cards' }">
          <button v-for="(card, i) in shown.tray" :key="i" type="button" class="tray" :class="{ open: w?.kind === 'cards' && card }" :data-tray="i" :aria-label="card ? `明牌${birdOf(card).name}` : '空位'" @click="tapTray(i)"><BirdCard v-if="card" :key="card" class="deal" :card="card" /></button>
          <button type="button" class="deck" :class="{ open: w?.kind === 'cards' && (shown.deck.length || shown.discard.length) }" data-deck :aria-label="`牌堆 ${shown.deck.length} 张`" :data-tip="`牌堆|还有 ${shown.deck.length} 张，弃牌 ${shown.discard.length} 张。抽完会把弃牌洗回来`" @click="tapTray(TRAY)"><CardBack class="rear" seal="羽" tone="#2d7353" /><b class="num">{{ shown.deck.length }}</b></button>
        </div>
        <button type="button" class="flip" @click="shelf = shelf === 'tower' ? 'market' : 'tower'; play('tick')"><component :is="shelf === 'tower' ? Layers : Dices" :size="17" /><b>{{ shelf === 'tower' ? '明牌' : '骰塔' }}</b></button>
      </section>

      <button type="button" class="goals" aria-label="查看轮次目标" @click="dialog = { kind: 'goals' }">
        <span v-for="g in goalRows" :key="g.r" class="goal" :class="{ now: g.now, past: g.done }"><small>第 {{ g.r + 1 }} 轮</small><b>{{ g.name }}</b><span class="tallies num"><i v-for="seat in order" :key="seat" :style="{ '--seat': SEAT_COLORS[seat] }">{{ goalNow(seat, g.r) }}</i></span></span>
      </button>

      <section class="board" data-tour="step-1" :aria-label="`${nameOf(main)}的栖息地`">
        <div v-for="row in 3" :key="row" class="row" :class="[`r${row - 1}`, { again: w?.kind === 'again' && w.row === row - 1 && home }]" :data-row="row - 1">
          <HabitatArt :row="row - 1" />
          <button type="button" class="go" :class="{ open: rowOpen(row - 1) }" :data-act="row - 1" :aria-disabled="!rowOpen(row - 1)" :aria-label="`${HABITATS[row - 1]}，${ACTIONS[row - 1]}，得 ${gainOf(row - 1)} ${UNITS[row - 1]}`" :data-tip="rowReason(row - 1) || `${HABITATS[row - 1]} · ${ACTIONS[row - 1]}|现在得 ${gainOf(row - 1)} ${UNITS[row - 1]}，然后从右到左触发这一排的棕色技能`" :data-tip-tap="rowReason(row - 1) ? '' : undefined" @click="activate(row - 1)">
            <small v-if="shown.supplyRow === row - 1">补给</small><component v-else :is="[Bug, Egg, Layers][row - 1]" :size="17" /><b>{{ ['食物', '下蛋', '抽卡'][row - 1] }}</b><span class="num">{{ gainOf(row - 1) }}<small>{{ UNITS[row - 1] }}</small></span>
          </button>
          <div class="cells">
            <template v-for="col in COLS" :key="col">
              <button v-if="perch(row - 1, col - 1)" type="button" class="slot" :class="{ open: slotOpen(slotOf(row - 1, col - 1)), source: w?.at && home && w.at.row === row - 1 && w.at.col === col - 1, bloom: pulse === `${main}-${slotOf(row - 1, col - 1)}` }" :data-slot="slotOf(row - 1, col - 1)" @click="tapSlot(slotOf(row - 1, col - 1))">
                <BirdCard :card="perch(row - 1, col - 1)!.card" :perch="perch(row - 1, col - 1)" :extra="home ? extraAt(slotOf(row - 1, col - 1)) : 0" :skip="home && skips.includes(slotOf(row - 1, col - 1))" :cock="lookout === slotOf(row - 1, col - 1)" />
                <span class="pops" aria-hidden="true"><i v-for="x in popsAt(slotOf(row - 1, col - 1))" :key="x.id">+{{ x.n }}<EggIcon v-if="x.kind === 'egg'" /><FoodIcon v-else-if="x.kind === 'food'" :food="x.food" /><Layers v-else :size="14" /></i></span>
              </button>
              <span v-else class="slot vacant" :data-slot="slotOf(row - 1, col - 1)"><span v-if="EGG_COST[col - 1]" class="toll"><EggIcon v-for="n in EGG_COST[col - 1]" :key="n" /></span></span>
            </template>
            <i v-if="token && token.row === row - 1" class="token" :style="{ '--col': token.col }" aria-hidden="true" />
          </div>
        </div>
        <Transition name="flash">
          <div v-if="flash" class="flash">
            <template v-if="flash.kind === 'hunt'"><span class="prey"><BirdCard :card="flash.card" /></span><b :class="{ hit: flash.hit }">{{ flash.hit ? '捕到了' : '太大，放走' }}</b></template>
            <template v-else-if="flash.kind === 'cast'"><span class="cast"><FoodDie v-for="(f, i) in flash.faces" :key="i" :face="f" :roll="1" :index="i" /></span><b :class="{ hit: flash.hit }">{{ flash.hit ? `找到 ${flash.hit} 个${FOODS[flash.food]}` : '一无所获' }}</b></template>
            <template v-else><b class="hit">第 {{ flash.round + 1 }} 轮目标：{{ GOALS[shown.goals[flash.round]!]!.name }}</b><span class="ranks"><i v-for="seat in order" :key="seat" :style="{ '--seat': SEAT_COLORS[seat] }"><u />{{ nameOf(seat) }}<em class="num">{{ flash.counts[seat] }}</em><strong class="num">+{{ flash.points[seat] }}</strong></i></span></template>
          </div>
        </Transition>
      </section>

      <section class="stock" :aria-label="`${nameOf(main)}的食物`">
        <span v-for="(n, f) in side.food" :key="f" class="food-chip num" :class="{ zero: !n }" :data-stock="f" :data-tip="FOODS[f]"><FoodIcon :food="f" /><RollingNumber :key="main" :value="n" /></span>
        <span class="cubes num" :data-tip="`剩余行动|第 ${shown.round + 1} 轮每人 ${TURNS[shown.round]} 次`"><span class="far">第 {{ shown.round + 1 }}/{{ ROUNDS }} 轮，</span>剩 <b>{{ cubes }}</b><span class="far"> 次</span></span>
        <button type="button" class="aim" :disabled="!side.bonus.length" @click="dialog = { kind: 'bonus' }"><ScrollText :size="15" /><span>奖励卡</span><b class="num">{{ side.bonus.length }}</b></button>
      </section>

      <footer class="say" :class="{ mine: ready }">
        <p aria-live="polite">{{ tip }}</p>
        <div v-if="ready && w" class="btns">
          <template v-if="w.kind === 'dice' && either !== null"><UiButton v-for="f in 2" :key="f" size="sm" variant="primary" @click="act({ type: 'dice', take: [{ die: either!, food: f - 1 }] })"><FoodIcon :food="f - 1" />{{ FOODS[f - 1] }}</UiButton></template>
          <UiButton v-if="canReroll" size="sm" data-reroll @click="act({ type: 'reroll' })"><RotateCw :size="15" />重掷</UiButton>
          <template v-if="w.kind === 'food'"><UiButton v-for="f in w.from" :key="f" size="sm" variant="primary" :data-food-pick="f" @click="act({ type: 'food', food: f })"><FoodIcon :food="f" />{{ FOODS[f] }}</UiButton></template>
          <template v-if="w.kind === 'eggs'"><UiButton v-if="draft.length" size="sm" @click="draft = []">重放</UiButton><UiButton size="sm" variant="primary" data-eggs-go :disabled="!draft.length" @click="act({ type: 'eggs', at: draft })">下 {{ draft.length }} 颗</UiButton></template>
          <UiButton v-if="picking && chosen" size="sm" variant="primary" data-cards-go @click="act({ type: 'cards', cards: [chosen!] })">{{ w.kind === 'drop' ? '弃掉' : '垫下去' }}</UiButton>
          <UiButton v-if="w.kind === 'use'" size="sm" variant="primary" data-use @click="act({ type: 'use' })">使用</UiButton>
          <UiButton v-if="w.kind !== 'drop' && w.kind !== 'bonus'" size="sm" data-pass @click="act({ type: 'pass' })">{{ w.at ? '不用' : '不拿了' }}</UiButton>
        </div>
      </footer>

      <section class="hand" data-tour="step-3" data-hand-zone aria-label="手牌">
        <button v-for="card in hand" :key="card" type="button" class="held" :class="{ lit: lit(card), chosen: chosen === card }" :data-hand="card" @click="tapHand(card)"><BirdCard :card="card" :note="lackOf(card)" :dim="(free || w?.kind === 'again') && !lit(card)" /></button>
        <p v-if="!hand.length" class="empty">{{ me === null && side.hand.length ? `手里有 ${side.hand.length} 张鸟卡` : '手里没有鸟卡，去湿地抽几张' }}</p>
      </section>

      <div v-if="w?.kind === 'bonus' && mySide" class="offer"><h3>留下 1 张奖励卡</h3><button v-for="b in mySide.offer" :key="b" type="button" class="bonus-card" :data-bonus="b" @click="act({ type: 'bonus', card: b })"><b>{{ BONUSES[b - 1]!.name }}</b><span>{{ BONUSES[b - 1]!.text }}</span><small class="num">现在达成 {{ bonusCount(mySide, b) }}，值 {{ bonusPoints(mySide, b) }} 分</small></button></div>
    </div>

    <BaseDialog :open="flight !== null" title="选择激活顺序" @close="flight = null">
      <div v-if="flight !== null" class="flight">
        <UiButton :disabled="!!rowReason(flight)" @click="activateRow(flight)">正常 ← {{ powerOrder.slice().reverse().join('、') || '只有基础收获' }}</UiButton>
        <p>逆风 → {{ powerOrder.join('、') || '只有基础收获' }} · 余 {{ mySide?.flights }} 次</p>
        <UiButton v-for="p in paySlots(flight)" :key="p.slot" @click="activateRow(flight!, p.slot)">从第 {{ p.slot % COLS + 1 }} 格{{ p.name }}弃 1 蛋</UiButton>
      </div>
    </BaseDialog>
    <BaseDialog :open="dialog?.kind === 'card'" :title="dialog?.kind === 'card' ? birdOf(dialog.card).name : ''" wide @close="dialog = null">
      <template v-if="dialog?.kind === 'card'">
        <PlayPanel v-if="dialog.from === 'hand' && mySide" :card="dialog.card" :supply-row="shown.supplyRow" :side="mySide" :blocked="blocked" :only="w?.kind === 'again' ? w.row : null" @play="submitPlay" />
        <template v-else>
          <BirdDetail :card="dialog.card" :perch="dialog.slot === null ? null : perchAt(side, dialog.slot)" />
          <div v-if="canSkip(dialog.slot)" class="skip-line"><p>激活这一排时，它的技能会自动用上。</p><UiButton :variant="skips.includes(dialog.slot!) ? 'primary' : 'secondary'" @click="toggleSkip(dialog.slot!)">{{ skips.includes(dialog.slot!) ? '恢复使用' : '下次激活跳过它' }}</UiButton></div>
        </template>
      </template>
    </BaseDialog>
    <BaseDialog :open="dialog?.kind === 'goals'" title="轮次目标" wide @close="dialog = null">
      <ol class="goal-list"><li v-for="g in goalRows" :key="g.r" :class="{ now: g.now }"><header><Flag :size="15" /><b>第 {{ g.r + 1 }} 轮：{{ g.name }}</b><small>{{ g.done ? '已结算' : g.now ? '本轮比这个' : '' }}</small></header><p>{{ g.text }}。{{ shown.options.goals === 'count' ? '每个 1 分，最多 5 分' : `第一、二、三名得 ${GOAL_POINTS[g.r]!.slice(0, 3).join(' / ')} 分，${shown.options.goals === 'average' ? '并列取平均向下取整' : '方桌并列同分'}` }}。</p><div class="lines num"><span v-for="seat in order" :key="seat" :style="{ '--seat': SEAT_COLORS[seat] }"><u />{{ nameOf(seat) }}<b>{{ goalNow(seat, g.r) }}</b><em v-if="g.done">+{{ shown.sides[seat]!.goals[g.r] }} 分</em></span></div></li></ol>
    </BaseDialog>
    <BaseDialog :open="dialog?.kind === 'bonus'" :title="`${nameOf(main)}的奖励卡`" @close="dialog = null">
      <ul v-if="myBonus.length" class="bonus-list"><li v-for="b in myBonus" :key="b"><b>{{ BONUSES[b - 1]!.name }}</b><p>{{ BONUSES[b - 1]!.text }}</p><small class="num">现在达成 {{ bonusCount(side, b) }}，值 {{ bonusPoints(side, b) }} 分</small></li></ul>
      <p v-else class="secret">有 {{ side.bonus.length }} 张，内容要到终局才公开。</p>
    </BaseDialog>
  </div>
</template>

<style scoped>
.wing { height: 100%; container-type: size; overflow: hidden; }
.cover { display: grid; height: 100%; padding: 6px 8px max(8px, env(safe-area-inset-bottom)); }
/* 手机竖屏：自上而下 */
.layout { position: relative; display: grid; grid-template: "seats goals" auto "supply supply" auto "board board" minmax(0, 1fr) "stock stock" auto "say say" auto "hand hand" auto / minmax(0, 1fr) auto; gap: 5px 8px; height: 100%; padding: 2px 8px max(5px, env(safe-area-inset-bottom)); }
.seats { grid-area: seats; display: flex; gap: 5px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.seat { position: relative; flex: 0 0 62px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; align-content: center; gap: 0 4px; height: 42px; padding: 0 7px 2px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); }
.seat > i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--seat); }
.seat b { grid-column: 2 / -1; min-width: 0; overflow: hidden; font-size: 11.5px; font-weight: 600; line-height: 1.3; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.seat.on { border-color: var(--seat); background: color-mix(in srgb, var(--seat) 14%, var(--surface)); }
.seat.active::after { content: ''; position: absolute; left: 10px; right: 10px; bottom: 2px; height: 3px; border-radius: 3px; background: var(--seat); }
.seat small { display: flex; align-items: center; gap: 2px; font-size: 11.5px; color: var(--text); }
.score { position: relative; grid-column: 1 / 3; font-size: 14.5px; font-weight: 750; line-height: 1.15; text-align: left; }
.delta { top: 26px; }
.goals { grid-area: goals; display: flex; gap: 5px; min-width: 0; padding: 0; border: 0; background: none; color: var(--text-h); text-align: left; }
.goal { display: none; align-content: center; gap: 1px; min-width: 0; height: 42px; padding: 0 9px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); }
.goal.now, .goals:not(:has(.now)) .goal:last-child { display: grid; border-color: var(--accent-border); background: var(--accent-bg); }
.goal small { display: none; font-size: 11px; line-height: 1.2; color: var(--text); }
.goal b { overflow: hidden; font-size: 12px; font-weight: 650; line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
.tallies { display: flex; gap: 5px; font-size: 11.5px; font-weight: 700; line-height: 1.2; }
.tallies i { display: inline-flex; align-items: center; gap: 2px; font-style: normal; } .tallies i::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--seat); }

.supply { grid-area: supply; display: grid; gap: 5px; min-width: 0; }
.tower { position: relative; display: flex; align-items: center; gap: 9px; min-width: 0; padding: 3px 8px; border: 1.5px solid var(--ink); border-radius: 13px; background: repeating-linear-gradient(180deg, transparent 0 9px, #8c623940 9px 10.5px), linear-gradient(#e9c186, #d29a58); box-shadow: 0 2.5px 0 #8c6239; --die: 34px; }
.tower.lit, .market.lit { box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--accent-border); }
[data-theme='dark'] .tower { filter: brightness(.86); }
.cap { flex: none; padding: 1px 6px; border: 1.2px solid var(--ink); border-radius: 6px; background: #fdf5e0; color: var(--ink); font-size: 12px; font-weight: 700; }
.dice { display: flex; gap: 3px; }
.die-btn { display: grid; place-items: center; width: 41px; height: 40px; padding: 0; border: 0; border-radius: 12px; background: none; transition: transform .28s var(--ease-spring), opacity .2s; }
.die-btn.open { animation: beckon 1.1s ease-in-out infinite alternate; }
.die-btn.picked { box-shadow: 0 0 0 3px var(--accent); }
.die-btn.shut { opacity: .4; }
@keyframes beckon { from { box-shadow: 0 0 0 0 #fff6dc; } to { box-shadow: 0 0 0 3px #fff6dc, 0 0 12px #f6d365; } }
.market { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 44px; gap: 6px; min-width: 0; border-radius: 11px; }
.tray, .deck { height: 54px; min-width: 0; padding: 0; border: 0; border-radius: 10px; background: var(--surface-3); }
.tray.open, .deck.open { outline: 2.5px solid var(--accent); outline-offset: 1px; }
.deal { animation: deal .36s var(--ease-spring) backwards; }
@keyframes deal { from { opacity: 0; transform: translateY(-14px) rotateY(70deg); } }
.deck { position: relative; display: grid; place-items: end center; background: #2d7353; box-shadow: 0 0 0 1.5px var(--ink), 0 4px 0 1px var(--ivory-edge); }
.rear { position: absolute; inset: 0; border-radius: inherit; }
.deck b { position: relative; margin-bottom: 4px; padding: 1px 7px; border-radius: 99px; background: var(--ivory); box-shadow: 0 0 0 1.2px var(--ink); color: var(--ink); font-size: 12px; line-height: 1.2; }

.flip { display: none; justify-items: center; align-content: center; gap: 2px; width: 46px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); } .flip:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .flip b { font-size: 11.5px; font-weight: 600; }

.board { grid-area: board; position: relative; display: grid; grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 5px; min-height: 0; }
.row { position: relative; display: grid; grid-template-columns: 50px minmax(0, 1fr); gap: 5px; min-height: 0; padding: 3.5px; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 13px; box-shadow: 0 2px 0 var(--edge-3d); }
.r0 { --shell: #cfe5ea; } .r1 { --shell: #fbeac4; } .r2 { --shell: #f7d2da; }
.row.again { box-shadow: 0 0 0 2.5px var(--accent); }
.go { --tone: #2d7353; --deep: #1c4f38; position: relative; display: grid; place-content: center; justify-items: center; gap: 0; min-width: 0; padding: 0; border: 1.5px solid var(--ink); border-radius: 10px; background: var(--tone); box-shadow: 0 2.5px 0 var(--deep); color: var(--ivory); transition: transform .28s var(--ease-spring), box-shadow .2s, filter .2s; }
.r1 .go { --tone: #a87414; --deep: #6e4a08; } .r2 .go { --tone: #336f8c; --deep: #1f4a60; }
[data-theme='dark'] .go { filter: brightness(.88); }
.go.open:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--deep); }
.go b { font-size: 12px; font-weight: 650; line-height: 1.25; }
.go span { font-size: 17px; font-weight: 800; line-height: 1.1; } .go small { margin-left: 1px; font-size: 11px; font-weight: 600; }
.go[aria-disabled='true'] { filter: saturate(.6) brightness(.92); cursor: default; }
.go.open { outline: 2px solid #fdf0c4; outline-offset: -4px; animation: invite 1.5s ease-in-out infinite alternate; }
@keyframes invite { to { box-shadow: 0 0 0 3px #f6d365b3, 0 2.5px 0 3px var(--deep); } }
.cells { position: relative; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; min-width: 0; min-height: 0; }
.slot { position: relative; min-width: 0; min-height: 0; padding: 0; border: 0; border-radius: 9px; background: none; transition: transform .3s var(--ease-spring); }
.slot.vacant { display: grid; place-items: center; border: 1.5px dashed #211b1673; background: #fffdf766; }
[data-theme='dark'] .slot.vacant { border-color: #fff2de66; background: #211b1640; }
.toll { display: flex; gap: 1px; opacity: .8; --egg: 15px; }
.slot.open { outline: 3px solid var(--ivory); outline-offset: -1px; box-shadow: 0 0 0 4px var(--accent-solid), 0 0 12px #f6d365; z-index: 1; }
.slot.source { box-shadow: 0 0 0 3px #ecb94f; }
/* 不叫 pulse：全局有同名的呼吸圆点，会把这一格缩成 6px */
.slot.bloom { animation: bloom .52s var(--ease-out); z-index: 2; }
@keyframes bloom { 0% { box-shadow: 0 0 0 0 #ecb94f; } 40% { transform: scale(1.07); box-shadow: 0 0 0 5px #ecb94f, 0 0 26px #ecb94f; } }
.pops { position: absolute; inset: 0; z-index: 4; pointer-events: none; --egg: 17px; --food: 18px; }
.pops i { position: absolute; left: 50%; top: 34%; display: flex; align-items: center; gap: 3px; padding: 2px 8px; border-radius: 99px; background: var(--ivory); color: var(--ink); font-size: 13.5px; font-style: normal; font-weight: 800; box-shadow: 0 0 0 1.5px var(--ink), 0 3.5px 0 #211b1640; translate: -50% 0; animation: rise 1.1s var(--ease-out) both; }
@keyframes rise { 0% { opacity: 0; transform: translateY(16px) scale(.6); } 22% { opacity: 1; transform: translateY(0) scale(1.12); } 70% { opacity: 1; transform: translateY(-6px); } 100% { opacity: 0; transform: translateY(-20px); } }
/* 行动标记：一枚羽毛形的小牌，从右往左滑过每只被激活的鸟 */
.token { position: absolute; z-index: 3; left: calc((100% + 4px) / 5 * (var(--col) + .5) - 2px); top: -3px; width: 18px; height: 18px; border: 1.5px solid var(--ink); border-radius: 50% 50% 50% 4px; background: radial-gradient(circle, #fdf0c4 24%, #d94a2b 28%); box-shadow: 0 0 0 1.5px var(--ivory), -1px 2px 0 1.5px #211b1659; translate: -50% 0; rotate: -45deg; transition: left .36s var(--ease-slide); pointer-events: none; }
.flash { position: absolute; z-index: 6; left: 50%; top: 50%; display: grid; justify-items: center; gap: 10px; max-width: calc(100% - 20px); padding: 14px 20px; border: 1.5px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-3); translate: -50% -50%; }
.flash b { font-size: 15px; color: var(--text); } .flash b.hit { color: var(--emerald); }
.prey { width: 122px; height: 128px; animation: deal .4s var(--ease-spring) backwards; }
.cast { display: flex; gap: 7px; }
.ranks { display: grid; gap: 5px; min-width: 180px; } .ranks i { display: flex; align-items: center; gap: 8px; font-style: normal; font-size: 14px; color: var(--text-h); } .ranks em { margin-left: auto; font-style: normal; color: var(--text); } .ranks strong { min-width: 32px; text-align: right; }
.ranks u, .lines u { flex: none; width: 9px; height: 9px; border-radius: 50%; background: var(--seat); }
.flash-enter-active, .flash-leave-active { transition: opacity .18s, transform .3s var(--ease-spring); } .flash-enter-from { opacity: 0; transform: scale(.86); } .flash-leave-to { opacity: 0; }

.stock { grid-area: stock; display: flex; align-items: center; gap: 4px; min-width: 0; }
.food-chip { display: flex; align-items: center; gap: 2px; height: 28px; padding: 0 5px 0 3px; border-radius: 9px; background: var(--surface-2); color: var(--text-h); font-size: 13.5px; font-weight: 750; --food: 19px; }
.food-chip.zero { opacity: .45; }
.cubes { flex: 1; min-width: 0; overflow: hidden; padding-left: 2px; font-size: 11.5px; color: var(--text); text-align: center; white-space: nowrap; } .cubes b { font-size: 13px; color: var(--text-h); }
.aim { flex: none; display: flex; align-items: center; gap: 4px; min-width: 40px; height: 40px; margin-block: -6px; padding: 0 9px; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 12.5px; } .aim:active:enabled { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .aim span { display: none; } .aim:disabled { opacity: .5; }
.say { grid-area: say; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; padding: 2px 4px 2px 12px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface); }
.say.mine { border-color: var(--accent-border); background: color-mix(in srgb, var(--accent) 9%, var(--surface)); }
.say p { min-width: 0; font-size: 13px; line-height: 1.35; color: var(--text-h); }
.btns { flex: none; display: flex; gap: 6px; --food: 18px; } .btns :deep(.ui-button) { min-height: 40px; padding: 0 12px; }
.hand { grid-area: hand; display: flex; gap: 7px; min-width: 0; height: 100px; padding: 8px 4px 3px; overflow: auto hidden; scrollbar-width: none; }
.held { flex: 0 0 74px; padding: 0; border: 0; border-radius: 10px; background: none; outline: 2.5px solid transparent; outline-offset: 1px; transition: transform .28s var(--ease-spring), outline-color .2s; }
.held.lit { outline-color: var(--accent); }
.held.chosen { outline-color: #ecb94f; transform: translateY(-6px); }
@media (hover: hover) { .held:hover { transform: translateY(-4px); } .go.open:hover { transform: scale(1.04); } .die-btn.open:hover { transform: translateY(-3px); } }
.empty { align-self: center; padding: 0 10px; font-size: 13px; color: var(--text); }
.offer { position: absolute; z-index: 8; left: 8px; right: 8px; bottom: 8px; display: grid; gap: 9px; padding: 14px; border: 1.5px solid var(--accent-border); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-3); }
.offer h3 { font-size: 15px; color: var(--text-h); }
.bonus-card { display: grid; gap: 2px; min-height: 58px; padding: 10px 14px; border: 2px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); text-align: left; } .bonus-card:hover { border-color: var(--accent); } .bonus-card span { font-size: 13.5px; } .bonus-card small { font-size: 12.5px; color: var(--text); }

.skip-line { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-top: 16px; font-size: 14px; }
.goal-list, .bonus-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.goal-list li, .bonus-list li { padding: 12px 15px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface-2); } .goal-list .now { border-color: var(--accent-border); }
.goal-list header { display: flex; align-items: center; gap: 7px; color: var(--text-h); font-size: 14.5px; } .goal-list small { margin-left: auto; font-size: 12.5px; color: var(--text); }
.goal-list p, .bonus-list p { margin: 4px 0 7px; font-size: 13px; line-height: 1.55; }
.lines { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13.5px; color: var(--text-h); } .lines span { display: flex; align-items: center; gap: 6px; } .lines em { font-style: normal; color: var(--emerald); }
.bonus-list b { color: var(--text-h); font-size: 15px; } .bonus-list small { font-size: 12.5px; }
.secret { font-size: 14px; }

/* 手机：高度不够把骰塔和明牌同时摆出来 */
@container (max-width: 499px) and (max-height: 575px) {
  .supply { grid-template-columns: minmax(0, 1fr) auto; } .flip { display: grid; } .at-tower .market, .at-market .tower { display: none; }
  .tower { min-height: 60px; justify-content: center; padding: 1px 5px; } .cap { display: none; } .dice { gap: 0; }
  .market { grid-template-columns: repeat(3, minmax(0, 1fr)) 40px; gap: 5px; } .tray, .deck { height: 60px; }
  .go svg { display: none; } .hand { height: 90px; padding-top: 5px; } .say { min-height: 42px; }
}
/* 桌面与平板 */
@container (min-width: 700px) and (min-height: 460px) {
  .layout { grid-template: "seats goals" auto "supply supply" auto "board board" minmax(0, 1fr) "stock say" auto "hand hand" auto / minmax(0, auto) minmax(0, 1fr); gap: 9px 14px; max-width: 1240px; margin: 0 auto; padding: 4px 18px 12px; }
  .seat { display: flex; flex: 0 1 auto; height: 48px; padding: 0 13px; gap: 8px; } .seat b { max-width: 96px; font-size: 14px; } .score { font-size: 18px; } .seat small { font-size: 13px; } .delta { top: 30px; }
  .goals { justify-self: end; gap: 7px; } .goal { display: grid; height: 48px; padding: 0 12px; } .goal small { display: none; } .goal b { font-size: 13px; } .goal.past { opacity: .6; } .tallies { font-size: 12.5px; }
  .supply { grid-template-columns: auto minmax(0, 1fr); gap: 14px; }
  .tower { display: grid; align-content: center; justify-items: center; gap: 5px; padding: 8px 16px 10px; border-radius: 10px 10px 16px 16px; --die: 44px; }
  /* 喂鸟器的小屋顶，刚好占满上一行的行距 */
  .tower::before { content: ''; position: absolute; left: -7px; right: -7px; top: -8px; height: 13px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 16' preserveAspectRatio='none'%3E%3Cpath d='M18 1.500h264L298 14.500H2Z' fill='%23c9452a' stroke='%23211b16' stroke-width='2.400' stroke-linejoin='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
  .cap { font-size: 13px; } .dice { gap: 5px; min-width: 260px; justify-content: center; } .die-btn { width: 48px; height: 48px; }
  .market { grid-template-columns: repeat(3, minmax(0, 1fr)) 74px; gap: 10px; } .tray, .deck { height: 84px; } .deck b { font-size: 17px; }
  .board { gap: 7px; } .row { grid-template-columns: 92px minmax(0, 1fr); gap: 8px; padding: 7px; border-radius: 16px; } .cells { gap: 8px; } .token { left: calc((100% + 8px) / 5 * (var(--col) + .5) - 4px); width: 22px; height: 22px; }
  .go { gap: 2px; border-radius: 12px; } .go b { font-size: 14px; } .go span { font-size: 23px; } .go small { font-size: 13px; } .toll { --egg: 22px; }
  .stock { gap: 7px; } .food-chip { height: 38px; padding: 0 10px 0 7px; font-size: 16px; --food: 24px; } .cubes { flex: none; padding: 0 6px; font-size: 13px; } .cubes b { font-size: 15px; } .aim { margin: 0; padding: 0 13px; } .aim span { display: inline; }
  .say { min-height: 48px; padding: 3px 6px 3px 16px; } .say p { font-size: 14.5px; }
  .hand { height: 128px; gap: 10px; justify-content: safe center; } .held { flex: 0 0 122px; }
  .offer { left: 50%; right: auto; bottom: 150px; grid-template-columns: repeat(2, minmax(0, 260px)); translate: -50% 0; } .offer h3 { grid-column: 1 / -1; }
}
@container (min-width: 700px) and (min-height: 720px) { .tray, .deck { height: 96px; } .hand { height: 146px; } .held { flex-basis: 132px; } }
/* 平板坐三四人：四个目标排开会盖住后两位玩家，只留本轮的，点开看全部 */
@container (min-width: 700px) and (max-width: 939.98px) and (min-height: 460px) {
  .layout:has(.seat:nth-child(3)) .goal:not(.now) { display: none; }
  .layout:has(.seat:nth-child(3)) .goals:not(:has(.now)) .goal:last-child { display: grid; }
}
/* 食物、次数和奖励卡挤一行：窄的时候只说还剩几次，第几轮看目标牌 */
@container (max-width: 389.98px) { .far { display: none; } }
@container (max-width: 699.98px) and (max-height: 459px) { .far { display: none; } }
/* 手机横屏：左边棋盘，右边一栏 */
@container (min-width: 500px) and (max-height: 459px) {
  /* 五枚骰子和切换键各占一个独立触区，另留塔边框、内边距及栏间隙。 */
  .layout { --shelf-width: calc(6 * var(--tap-min, 44px) + 20px); grid-template: "board seats" 42px "board supply" 60px "stock hand" 30px "say hand" 42px / minmax(0, 1fr) var(--shelf-width); grid-template-rows: 42px minmax(60px, 1fr) 30px 42px; gap: 4px 8px; padding: 1px 8px 4px; }
  .goals { display: none; } .seat { flex: 1 1 0; }
  .supply { grid-template-columns: minmax(0, 1fr) auto; gap: 5px; align-content: start; } .flip { display: grid; width: 42px; } .at-tower .market, .at-market .tower { display: none; }
  .tower { justify-content: center; padding: 1px 5px; min-height: 60px; --die: 33px; } .cap { display: none; } .dice { gap: 0; } .die-btn { width: 39px; }
  .market { grid-template-columns: repeat(3, minmax(0, 1fr)) 36px; gap: 4px; } .tray, .deck { height: 60px; }
  .row { grid-template-columns: 48px minmax(0, 1fr); gap: 4px; padding: 3px; } .board { gap: 3px; } .go svg { display: none; }
  .say { min-height: 0; padding-left: 10px; } .say p { font-size: 12.5px; } .aim { height: 30px; margin: 0; }
  .hand { align-self: stretch; height: auto; padding: 5px 3px 2px; } .held { flex-basis: 70px; }
  .prey { width: 92px; height: 92px; } .flash { grid-auto-flow: column; align-items: center; padding: 8px 14px; } .ranks { min-width: 150px; gap: 2px; }
  .offer { left: 50%; right: auto; width: min(560px, 96%); grid-template-columns: 1fr 1fr; translate: -50% 0; } .offer h3 { grid-column: 1 / -1; }
}
/* 横屏复盘：高度只剩一百多像素，只留三排与食物 */
@container (min-width: 500px) and (max-height: 190px) {
  .layout { grid-template: "board" minmax(0, 1fr) "stock" 24px / minmax(0, 1fr); gap: 3px; } .seats, .supply, .say, .hand, .goals { display: none; } .aim, .food-chip { height: 24px; } .row { padding: 2px; } .token { width: 11px; height: 11px; border-width: 2px; } .go { grid-auto-flow: column; align-items: center; gap: 4px; } .go b { display: none; }
}
/* 复盘时底部有控制条：解说已经在那里，收起提示条和手牌，把高度让给三排 */
@container (max-height: 640px) {
  .review .hand { display: none; } .review .layout { grid-template-rows: auto auto minmax(0, 1fr) auto; }
}
@container (max-width: 699px) and (max-height: 640px) { .review .say { display: none; } }
@container (min-width: 500px) and (max-height: 459px) { .review .layout { grid-template: "board seats" 42px "board supply" minmax(0, 1fr) "stock supply" 30px / minmax(0, 1fr) var(--shelf-width); } }
@container (min-width: 500px) and (max-height: 190px) { .review .layout { grid-template: "board" minmax(0, 1fr) "stock" 24px / minmax(0, 1fr); } }
.flight { display: grid; gap: .6rem; }
.die-btn, .flip { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
