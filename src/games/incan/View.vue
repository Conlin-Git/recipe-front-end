<script setup lang="ts">
import { Check, Footprints, Lock, Mountain, Tent, Timer } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { CAMP_ART, FLAME_ART, RELIC_ART, TORCH_ART, TRAP_ART } from './art'
import CaveTile from './CaveTile.vue'
import Gem from './Gem.vue'
import Meeple from './Meeple.vue'
import { bridgeSupply, canPouch, endText, gemsLeft, goneBefore, insiders, pending, percent, RELIC_NAME, relicPrize, relicScore, relicsLeft, relicsTaken, relicValue, risk, ROUNDS, seatsOf, seen, TRAP_COPIES, TRAP_NAME, trapLeft, TRAPS, type Choice, type IncanAction, type IncanState, type Trap } from './rules'

const props = defineProps<{ session: GameSession<IncanState, IncanAction>; conn: RoomConnection | null }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
interface Batch { events: GameEvent[]; state: IncanState; before: IncanState | null }
interface Sign { tone: 'boom' | 'calm'; title: string; text: string }
const live = computed(() => props.session.state)
const shown = shallowRef<IncanState>(props.session.state)
const animating = ref(false)
/** 刚翻开的那张、正在平分的那张 */
const fresh = ref(-1)
const dealing = ref(-1)
/** 揭晓的一瞬间，每个人选了什么 */
const verdict = ref<Record<Seat, Choice>>({})
const quake = ref(false)
const sign = ref<Sign | null>(null)
const news = ref('')
const floats = ref<Array<{ id: number; seat: Seat; at: 'hand' | 'camp'; amount: number }>>([])
const root = ref<HTMLElement | null>(null)
const scroller = ref<HTMLElement | null>(null)
const queue: Batch[] = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true
let serial = 0

/** 我回营之后 AI 走得很快，积压时加快演出；整局已经结束时再快一点，赶在结算弹出之前放完 */
const pace = () => (props.session.result ? (queue.length ? 0.35 : 0.65) : queue.length > 3 ? 0.35 : queue.length > 1 ? 0.55 : queue.length ? 0.8 : 1)
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const wait = (ms: number) => new Promise<void>((done) => later(done, ms * pace()))
/** 动画迟迟不结束时超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, ms: number) => Promise.race([flyTo(from, to, { duration: ms * pace(), catcher: to?.closest('[data-purse]') }), new Promise<void>((done) => later(done, ms * pace() + 250))])
const find = (selector: string) => root.value?.querySelector(selector) ?? null
function edit(change: (s: IncanState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as IncanState; change(s); shown.value = s }
function float(seat: Seat, at: 'hand' | 'camp', amount: number) {
  if (!amount || document.hidden || reducedMotion()) return
  const id = ++serial
  floats.value = [...floats.value, { id, seat, at, amount }]
  later(() => { floats.value = floats.value.filter((f) => f.id !== id) }, 1100)
}
const floatsOf = (seat: Seat, at: 'hand' | 'camp') => floats.value.filter((f) => f.seat === seat && f.at === at)

props.session.onEvents((events, state, before) => {
  // 只是有人选好了：状态灯直接看真实局面，不进队列，免得和翻牌动画抢时间
  if (events.every((e) => e.type === 'pick')) { if (!animating.value) play('tick'); return }
  queue.push({ events, state, before })
  if (!animating.value) void run()
})
watch(live, (state) => { if (!animating.value) shown.value = state })
function settle() { fresh.value = dealing.value = -1; verdict.value = {}; quake.value = false; sign.value = null }
async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state, before } = queue.shift()!
    // 从事件发生前的局面演起：断线重连跳过几步之后，也不会对着旧画面演
    if (before) shown.value = before
    // 页面在后台或积压太多：直接追上，不补放
    for (const e of events) { if (!alive) return; if (!before || document.hidden || queue.length > (props.session.result ? 2 : 5)) break; await perform(e, state) }
    settle()
    shown.value = state
  }
  if (!alive) return
  news.value = ''
  animating.value = false
  shown.value = props.session.state
}

async function perform(e: GameEvent, state: IncanState) {
  const me = props.session.mySeat
  switch (e.type) {
    case 'reveal':
      verdict.value = Object.fromEntries([...e.back.map((s: Seat) => [s, 'back']), ...e.go.map((s: Seat) => [s, 'go'])])
      news.value = e.back.length ? `${namesOf(e.back)}回营地` : e.go.length > 1 ? '所有人都继续深入' : `${nameOf(e.go[0])}独自继续深入`
      play('slide')
      await wait(700)
      break
    case 'pouch': {
      news.value = `${namesOf(e.seats)}封袋，交 2 颗保住 1 颗`
      edit(s => {
        for (const seat of e.seats) {
          s.hand[seat]! -= 2
          s.camp[seat]!++
          s.log.at(-1)!.gains[seat]!++
          s.pouches![seat] = false
        }
      })
      for (const seat of e.seats) { float(seat, 'hand', -2); float(seat, 'camp', 1) }
      await wait(420)
      break
    }
    case 'home': {
      if (e.bridge) { news.value = `双人绳桥，各领 ${e.bridge} 颗补给，残留留在原地`; edit(s => { s.bridgeUsed = true }) }
      const seats = e.seats as Seat[], bits = (e.from as Array<{ at: number }>).flatMap(({ at }) => [...(root.value?.querySelectorAll(`[data-tile="${at}"] [data-rest]`) ?? [])])
      const loot = [
        ...bits.slice(0, 24).map((bit, i) => fly(bit, find(`[data-hand="${seats[i % seats.length]}"]`), 420 + i * 22)),
        ...(e.relics as Array<{ at: number }>).map(({ at }) => fly(find(`[data-tile="${at}"] .pic`), find(`[data-camp-of="${seats[0]}"]`), 640)),
      ]
      if (e.relics.length) { news.value = `${nameOf(seats[0]!)}独自回营，带走${e.relics.map((r: { id: number }) => RELIC_NAME[r.id]).join('、')}`; play('success') }
      edit((s) => { for (const { at, count } of e.from) s.path[at]!.left -= count; for (const { at } of e.relics) s.path[at]!.left = 0 })
      if (loot.length) { play('gem', 2); await Promise.all(loot) }
      if (e.each) { edit((s) => { for (const seat of seats) s.hand[seat]! += e.each }); for (const seat of seats) float(seat, 'hand', e.each) }
      await Promise.all([...seats.map((seat) => fly(find(`[data-walker="${seat}"]`), find('[data-camp]'), 560)), wait(e.each ? 380 : 120)])
      edit((s) => {
        for (const seat of seats) { s.inside[seat] = false; s.hand[seat] = 0; s.camp[seat]! += e.bank[seat]; s.log.at(-1)!.gains[seat]! += e.bank[seat]; for (const { id, points } of e.relics) s.relics[seat]!.push({ id, points }) }
      })
      for (const seat of seats) float(seat, 'camp', e.bank[seat])
      play('coin')
      await wait(420)
      break
    }
    case 'flip': {
      const { tile, at, each } = e
      fresh.value = at
      if (tile.kind === 'gem') dealing.value = at
      // 凑成一对的那张当场移除，张数才对得上
      edit((s) => { s.path.push(tile); s.deckLeft--; if (tile.kind === 'trap' && seen(s.path, tile.trap) > 1) s.removed.push(tile.trap) })
      news.value = tile.kind === 'gem' ? `翻到 ${tile.value} 颗宝石` : tile.kind === 'relic' ? `发现遗物「${RELIC_NAME[tile.id]}」，值 ${relicAt(at)} 分` : TRAP_NAME[tile.trap as Trap]
      play('card')
      await nextTick()
      toEnd()
      await wait(560)
      if (tile.kind === 'gem') {
        const seed = find(`[data-tile="${at}"] [data-seed]`)
        if (each) {
          news.value = `${tile.value} 颗宝石，每人分到 ${each} 颗${tile.left ? `，剩 ${tile.left} 颗留在路上` : ''}`
          play('gem', Math.min(each, 9))
          await Promise.all((e.seats as Seat[]).flatMap((seat) => Array.from({ length: Math.min(each, 3) }, (_, i) => fly(seed, find(`[data-hand="${seat}"]`), 430 + i * 90))))
          edit((s) => { for (const seat of e.seats) s.hand[seat]! += each })
          for (const seat of e.seats) float(seat, 'hand', each)
        } else { news.value = `${tile.value} 颗不够分，全部留在路上`; await wait(260) }
        dealing.value = -1
        await wait(240)
      } else if (tile.kind === 'relic') { play('success'); await wait(620) }
      else if (seen(shown.value.path, tile.trap) < 2) { news.value = `${TRAP_NAME[tile.trap as Trap]}出现了，再来一张就塌方`; play('stamp'); await wait(620) }
      break
    }
    case 'collapse': {
      const lost = (e.lost as number[]).reduce((a, b) => a + b, 0), trapped = e.seats as Seat[]
      quake.value = true
      sign.value = { tone: 'boom', title: '塌方！', text: `第 2 张${TRAP_NAME[e.trap as Trap]}，${namesOf(trapped)}丢掉 ${lost} 颗宝石` }
      news.value = `${TRAP_NAME[e.trap as Trap]}引发塌方`
      play('alarm')
      if (me !== null && trapped.includes(me)) vibrate([60, 40, 120])
      for (const seat of trapped) float(seat, 'hand', -e.lost[seat])
      edit((s) => { s.hand = s.hand.map(() => 0) })
      await wait(1900)
      break
    }
    case 'end':
      edit((s) => { s.log = state.log.slice(0, e.round) })
      if (e.end !== 'collapse') { sign.value = { tone: 'calm', title: e.end === 'home' ? '全员回营' : '走出山洞', text: `第 ${e.round} 轮${endText(state.log[e.round - 1]!)}` }; await wait(1300) }
      sign.value = null
      break
    case 'round':
      settle()
      edit((s) => { s.round = e.round; if (s.options.xRopeBridge) s.bridgeUsed = false; s.path = []; s.deckLeft = e.cards; s.inside = s.inside.map(() => true); s.hand = s.hand.map(() => 0); s.log = state.log.slice(0, e.round) })
      news.value = `第 ${e.round} 轮开始，所有人重新进洞`
      sign.value = { tone: 'calm', title: `第 ${e.round} 轮`, text: e.round === ROUNDS ? '最后一轮，所有人重新进洞' : '重新洗牌，所有人进洞' }
      play('step', e.round)
      await wait(1000)
      sign.value = null
      break
    case 'over': play('combo', 6); break
  }
}

// ---------------- 路径横滑：翻到新牌就滚到最深处 ----------------
function toEnd(smooth = true) { const el = scroller.value; el?.scrollTo({ left: el.scrollWidth, behavior: smooth && !reducedMotion() ? 'smooth' : 'instant' }) }
let observer: ResizeObserver | null = null
onMounted(() => { observer = new ResizeObserver(() => toEnd(false)); observer.observe(scroller.value!) })
watch(() => shown.value.path.length, () => void nextTick(() => { if (!animating.value) toEnd() }))

// ---------------- 倒计时 ----------------
const clock = ref(0)
const beat = () => { clock.value = tableNow(props.session, props.conn) }
const ticker = props.session.state.options.limit && props.session.mode !== 'replay' ? setInterval(beat, 250) : undefined
beat()
const countdown = computed(() => {
  const { dueAt, options } = live.value
  return dueAt === null || animating.value || props.session.mode === 'replay' || props.session.result ? null : Math.min(options.limit, Math.max(0, Math.ceil((dueAt - clock.value) / 1000)))
})
onBeforeUnmount(() => { alive = false; clearInterval(ticker); observer?.disconnect(); timers.forEach(clearTimeout) })

// ---------------- 局面 ----------------
const me = computed(() => props.session.mySeat)
const over = computed(() => shown.value.phase === 'over')
const others = computed(() => { const n = shown.value.inside.length, from = me.value ?? -1; return Array.from({ length: n }, (_, i) => (from + 1 + i + n) % n).filter((seat) => seat !== me.value) })
const nameOf = (seat: Seat) => (seat === me.value && props.session.mode !== 'replay' ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const namesOf = (seats: Seat[]) => (seats.length > 3 ? `${seats.slice(0, 2).map(nameOf).join('、')}等 ${seats.length} 人` : seats.map(nameOf).join('、'))
const crew = computed(() => insiders(shown.value))
const resting = computed(() => seatsOf(shown.value).filter((seat) => !shown.value.inside[seat]))
const danger = computed(() => risk(shown.value))
/** 凑成一对的牌还摆在路上：已经塌方 */
const fallen = computed(() => TRAPS.some((t) => seen(shown.value.path, t) > 1))
const heat = computed(() => (fallen.value ? 'hot' : danger.value.chance === 0 ? 'cool' : danger.value.chance < 0.2 ? 'warm' : 'hot'))
const riskTip = computed(() => fallen.value ? '本轮塌方|同一种陷阱出现了第 2 张' : `再翻一张的塌方概率|${danger.value.bad ? `牌堆还剩 ${shown.value.deckLeft} 张，其中${danger.value.threats.map((t) => `${TRAP_NAME[t.trap]} ${t.count} 张`).join('、')}会引发塌方` : '还没有陷阱能凑成一对，下一张不会塌方'}`)
/** 越往里走火把越暗，离队伍越远的牌越暗 */
const torch = computed(() => Math.max(0.4, 1 - shown.value.path.length * 0.05))
const dim = (at: number) => Math.max(0.62, 1 - (shown.value.path.length - 1 - at) * (0.03 + shown.value.path.length * 0.003))
const nth = (at: number) => { const t = shown.value.path[at]!; return t.kind === 'trap' ? seen(shown.value.path.slice(0, at + 1), t.trap) : 1 }
/** 路上第 i 张是遗物时，带走值几分：从洞口往里依次计件 */
const relicAt = (i: number) => { const t = shown.value.path[i]!; return t.kind === 'relic' ? relicValue(shown.value, t.id, relicsTaken(shown.value) + relicsLeft(shown.value.path.slice(0, i)) + 1) : 0 }
/** 三个小点从左到右：已永久移除、本轮已翻开、还在牌堆里 */
const pips = (trap: Trap) => Array.from({ length: TRAP_COPIES }, (_, i) => { const lost = goneBefore(shown.value, trap); return i < lost ? 'lost' : i < lost + seen(shown.value.path, trap) ? 'lit' : '' })
const trapTip = (trap: Trap) => `${TRAP_NAME[trap]}|本轮翻出 ${seen(shown.value.path, trap)} 张，牌堆里还剩 ${trapLeft(shown.value, trap)} 张${goneBefore(shown.value, trap) ? `，已永久移除 ${goneBefore(shown.value, trap)} 张` : ''}`
/** 第 n 轮的结果；进行中和没开始的没有结果 */
const past = (n: number) => (n < shown.value.round || over.value ? shown.value.log[n - 1] ?? null : null)
const roundTip = (n: number) => {
  const log = past(n)
  if (!log) return `第 ${n} 轮|${n === shown.value.round ? '正在进行' : '还没开始'}`
  const seat = me.value
  return `第 ${n} 轮|${endText(log)}${seat === null ? '' : log.lost[seat] ? `。我丢掉 ${log.lost[seat]} 颗` : `。我落袋 ${log.gains[seat]} 颗`}`
}

// ---------------- 操作 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
/** 我已经锁定的选择；揭晓之前别人看不到 */
const mine = computed(() => (me.value === null ? null : verdict.value[me.value] ?? (animating.value ? null : live.value.picks.value[me.value] ?? null)))
/** 复盘全明牌时能看到每个人的暗选，对局中只会有自己的 */
const pickOf = (seat: Seat) => verdict.value[seat] ?? (animating.value ? null : live.value.picks.value[seat] ?? null)
const lockedIn = (seat: Seat) => !animating.value && !!live.value.picks.done[seat]
function choose(type: Choice) {
  if (!ready.value) return
  play('pop')
  vibrate(10)
  props.session.dispatch({ type })
}
const myHand = computed(() => (me.value === null ? 0 : shown.value.hand[me.value]!))
const inCave = computed(() => me.value !== null && shown.value.inside[me.value]!)
const goNote = computed(() => (fallen.value ? '本轮结束' : danger.value.chance ? `塌方概率 ${percent(danger.value.chance)}` : '下一张不会塌方'))
const backNote = computed(() => {
  const rest = gemsLeft(shown.value.path), prize = relicPrize(shown.value), alone = crew.value.length === 1, sure = alone ? myHand.value + rest : myHand.value
  if (fallen.value) return '本轮结束'
  if (!alone && bridgeSupply(shown.value)) return `独 ${sure + rest + prize} · 双 ${sure + bridgeSupply(shown.value)}`
  if (prize) return `落袋 ${sure} 颗，${alone ? '带走遗物' : '独自得遗物'}`
  return rest && !alone ? `落袋 ${sure} 颗，再分 ${rest} 颗` : `落袋 ${sure} 颗`
})
/** 我这一轮已经结束时，按钮的位置换成结果 */
const restNote = computed(() => {
  if (me.value === null || inCave.value) return null
  const gains = shown.value.log.at(-1)?.gains[me.value] ?? 0
  return { title: '已经回到营地', text: gains ? `本轮落袋 ${gains} 颗，不会再丢` : '这一轮空手而归' }
})

const tip = computed(() => {
  const s = shown.value, last = s.path.at(-1), left = pending(live.value).length
  if (animating.value) return news.value || '正在揭晓'
  if (over.value) return `对局结束。${endText(s.log.at(-1)!)}`
  if (props.session.mode === 'replay') return s.path.length === 1 && s.round > 1 && !s.picks.done.some(Boolean) ? `上一轮${endText(s.log[s.round - 2]!)}。第 ${s.round} 轮开始` : `第 ${s.round} 轮，走到第 ${s.path.length} 张`
  if (me.value === null) return `等洞里的 ${s.picks.who.length} 人做决定，还差 ${left} 人`
  if (mine.value) return `已锁定「${mine.value === 'go' ? '继续深入' : mine.value === 'pouch' ? '封袋深入' : '回营地'}」，还差 ${left} 人`
  if (!inCave.value) return `你在营地休息，洞里还有 ${crew.value.length} 人`
  if (props.session.busy) return '正在提交'
  const what = !last ? '' : last.kind === 'gem' ? `翻到 ${last.value} 颗宝石` : last.kind === 'relic' ? '路上有遗物' : `${TRAP_NAME[last.trap]}出现了`
  return `${what}。继续深入，还是回营地？`
})
</script>

<template>
  <div ref="root" class="incan">
    <div class="layout" :class="{ watching: me === null }">
      <header class="head" data-tour="step-2">
        <ol class="rounds" aria-label="轮次">
          <li v-for="n in ROUNDS" :key="n" :class="{ now: n === shown.round && !over, past: past(n), boom: past(n)?.end === 'collapse' }" :data-tip="roundTip(n)" :aria-label="roundTip(n).replace('|', '，')"><Mountain v-if="past(n)?.end === 'collapse'" :size="14" /><Tent v-else-if="past(n)" :size="14" /><template v-else>{{ n }}</template></li>
        </ol>
        <div class="traps">
          <span v-for="t in TRAPS" :key="t" class="trap-cell" :class="{ hot: seen(shown.path, t) === 1 && trapLeft(shown, t), boom: seen(shown.path, t) > 1 }" :data-tip="trapTip(t)">
            <span class="mini"><AssetImage class="mini-pic" :src="`incan/hazards/${t}`"><template #fallback><svg class="mini-pic" viewBox="0 0 64 64" aria-hidden="true" v-html="TRAP_ART[t]" /></template></AssetImage></span>
            <span class="pips"><i v-for="(p, i) in pips(t)" :key="i" :class="p" /></span>
          </span>
        </div>
        <p v-if="!over || fallen" class="risk" :class="heat" :data-tip="riskTip"><small>{{ fallen ? '本轮' : '塌方概率' }}</small><b class="num">{{ fallen ? '塌方' : percent(danger.chance) }}</b></p>
      </header>

      <section class="cave" :class="{ shaking: quake }" :style="{ '--torch': torch }" aria-label="探险路径">
        <div class="camp" data-camp>
          <svg class="tent" viewBox="0 0 80 56" aria-hidden="true" v-html="CAMP_ART" />
          <TransitionGroup tag="span" name="rest" class="resting"><Meeple v-for="seat in resting" :key="seat" :seat="seat" :data-tip="`${nameOf(seat)}|已经回营`" /></TransitionGroup>
          <small v-if="shown.options.xRopeBridge" data-tip-tap data-table-keep tabindex="0" :data-tip="`双人绳桥|每轮首对主动同回者各得 ${shown.options.xRopeBridge} 颗补给，不取残留或遗物。独自回营另得 ${gemsLeft(shown.path) + relicPrize(shown)} 分。`">{{ shown.bridgeUsed ? '桥已用' : `桥 +${bridgeSupply(shown)}` }}</small>
          <small v-else>营地</small>
        </div>
        <div ref="scroller" class="path" data-tour="step-1">
          <div class="trail">
            <div v-for="(tile, i) in shown.path" :key="`${shown.round}-${i}`" class="stone" :data-tile="i" :style="{ '--dim': dim(i) }">
              <CaveTile :tile="tile" :nth="nth(i)" :points="relicAt(i)" :fresh="fresh === i" :dealing="dealing === i" />
            </div>
            <div v-if="!over" class="next">
              <i class="glow" />
              <svg class="torch" viewBox="0 0 24 48" aria-hidden="true"><g v-html="TORCH_ART" /><g class="flame" v-html="FLAME_ART" /></svg>
              <span class="walkers"><Meeple v-for="seat in crew" :key="seat" :seat="seat" :data-walker="seat" :data-tip="`${nameOf(seat)}|还在洞里`" /></span>
              <small class="num">未翻 {{ shown.deckLeft }} 张</small>
            </div>
          </div>
        </div>
        <div v-if="quake" class="rocks" aria-hidden="true"><i v-for="n in 14" :key="n" :style="{ '--n': n, left: `${(n * 37) % 97}%` }" /></div>
        <Transition name="sign"><div v-if="sign" class="sign" :class="sign.tone" role="status"><p><b>{{ sign.title }}</b><span>{{ sign.text }}</span></p></div></Transition>
      </section>

      <section class="folk" :class="{ pairs: others.length === 2 || others.length === 4, crowd: others.length > 4 }" aria-label="其他队员">
        <div v-for="seat in others" :key="seat" class="mate" :class="{ out: !shown.inside[seat] }" data-purse>
          <span class="who"><Meeple :seat="seat" /><b>{{ nameOf(seat) }}</b></span>
          <span class="state" :class="pickOf(seat) ?? { set: lockedIn(seat) }">
            <template v-if="pickOf(seat)">{{ pickOf(seat) === 'go' ? '深入' : pickOf(seat) === 'pouch' ? '封袋' : '回营' }}</template>
            <template v-else-if="!shown.inside[seat]"><Tent :size="13" /><i>在营地</i></template>
            <template v-else-if="over"><i>没出来</i></template>
            <template v-else-if="lockedIn(seat)"><Check :size="13" /><i>选好了</i></template>
            <template v-else><i>在洞里</i></template>
          </span>
          <span class="sum num" :data-hand="seat" :data-tip="`${nameOf(seat)}本轮未落袋|塌方就会全部丢掉`"><Gem /><RollingNumber :value="shown.hand[seat]!" /><FloatingDelta class="puff" :items="floatsOf(seat, 'hand')" /></span>
          <span class="sum safe num" :data-camp-of="seat" :data-tip="`${nameOf(seat)}营地里的宝石|已经落袋，不会再丢${shown.relics[seat]!.length ? `。另有遗物 ${relicScore(shown, seat)} 分` : ''}`"><Tent :size="14" /><RollingNumber v-if="shown.phase === 'over' || shown.options.openCamp || seat === me" :value="shown.camp[seat]!" /><span v-else aria-label="营地保密">?</span><em v-if="shown.relics[seat]!.length">+{{ relicScore(shown, seat) }}</em><FloatingDelta v-if="shown.options.openCamp || seat === me" class="puff" :items="floatsOf(seat, 'camp')" /></span>
        </div>
      </section>

      <section v-if="me !== null" class="mine" data-purse>
        <p class="pile" :class="{ risky: myHand && inCave }" :data-hand="me" data-tip="本轮未落袋|回到营地才算数，塌方就会全部丢掉"><Gem /><span><small v-if="shown.pouches" data-tip-tap data-table-keep tabindex="0" data-tip="险地封袋|本轮见两种陷阱且持有两颗宝石时，深入可交两颗保住一颗。每人整场一次">{{ !shown.pouches[me] ? '袋已用' : canPouch(shown, me) && !mine ? '可封袋' : '封袋未用' }} · 未落袋</small><small v-else>本轮未落袋</small><b class="num"><RollingNumber :value="myHand" /></b></span><FloatingDelta class="puff" :items="floatsOf(me, 'hand')" /></p>
        <p class="pile" :data-camp-of="me" data-tip="营地已落袋|已经安全，不会再丢"><Tent :size="22" /><span><small>营地已落袋</small><b class="num"><RollingNumber :value="shown.camp[me]!" /></b></span>
          <span v-if="shown.relics[me]!.length" class="idols" :data-tip="`我的遗物|${shown.relics[me]!.map((r) => `${RELIC_NAME[r.id]} ${r.points} 分`).join('、')}`"><svg v-for="r in shown.relics[me]" :key="r.id" viewBox="0 0 64 64" aria-hidden="true" v-html="RELIC_ART[r.id]" /><em class="num">+{{ relicScore(shown, me) }}</em></span>
          <FloatingDelta class="puff" :items="floatsOf(me, 'camp')" />
        </p>
      </section>

      <footer class="act" data-tour="step-3">
        <div class="say"><p aria-live="polite">{{ tip }}</p><span v-if="countdown !== null" class="clock num" :class="{ late: countdown <= 5 }"><Timer :size="14" />{{ countdown }} 秒</span></div>
        <template v-if="me !== null && !over">
          <div v-if="restNote" class="snug"><Tent :size="22" /><span><b>{{ restNote.title }}</b><small>{{ restNote.text }}</small></span></div>
          <div v-else class="picks" :class="{ three: me !== null && canPouch(shown, me) }">
            <button type="button" class="pick go" data-act="go" :class="{ chosen: mine === 'go', dropped: mine === 'back' || mine === 'pouch' }" :disabled="!ready" @click="choose('go')"><Lock v-if="mine === 'go'" :size="20" /><Footprints v-else :size="22" /><span><b>{{ mine === 'go' ? '已锁定：深入' : '继续深入' }}</b><small>{{ goNote }}</small></span></button>
            <button v-if="me !== null && canPouch(shown, me)" type="button" class="pick go" data-act="pouch" :class="{ chosen: mine === 'pouch', dropped: mine && mine !== 'pouch' }" :disabled="!ready" @click="choose('pouch')"><span><b>封袋深入</b><small>交 2 保 1</small></span></button>
            <button type="button" class="pick back" data-act="back" :class="{ chosen: mine === 'back', dropped: mine === 'go' || mine === 'pouch' }" :disabled="!ready" @click="choose('back')"><Lock v-if="mine === 'back'" :size="20" /><Tent v-else :size="22" /><span><b>{{ mine === 'back' ? '已锁定：回营' : '回营地' }}</b><small>{{ backNote }}</small></span></button>
          </div>
        </template>
      </footer>
    </div>
  </div>
</template>

<style scoped>
/* 山洞自己也是容器，查询整块界面尺寸时要指名 */
.incan { height: 100%; container: incan / size; overflow: hidden; }
.layout { display: grid; grid-template: "head" auto "cave" minmax(0, 1fr) "folk" auto "mine" auto "act" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 4px 10px max(10px, env(safe-area-inset-bottom)); }
.layout p { margin: 0; }

/* ---------- 顶栏：轮次、陷阱、塌方概率 ---------- */
.head { grid-area: head; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 6px 12px; min-width: 0; }
.rounds { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
.rounds li { display: grid; place-items: center; width: 26px; height: 26px; border: 1.5px solid var(--border-strong); border-radius: 50%; background: var(--surface); color: var(--text); font-size: 12.5px; font-weight: 650; }
.rounds .past { border-color: transparent; background: var(--emerald-bg); color: var(--emerald); }
.rounds .boom { background: var(--rose-bg); color: var(--rose); }
.rounds .now { border-color: #8f2c12; background: #c9451f; color: var(--ivory); box-shadow: 0 0 0 3px var(--accent-soft); }
.traps { grid-row: 2; grid-column: 1 / -1; display: flex; gap: 6px; }
.trap-cell { flex: 1 1 0; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; height: 34px; padding: 0 6px; border: 1.5px solid var(--border); border-radius: 10px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .25s, background-color .25s; }
.trap-cell.hot { border-color: var(--brass); background: var(--amber-bg); }
.trap-cell.boom { border-color: var(--rose); background: var(--rose-bg); }
.mini { flex: none; width: 26px; height: 26px; overflow: hidden; border-radius: 7px; background: linear-gradient(#f6dcc8, #dba383); box-shadow: 0 0 0 1px var(--ink); }
.mini-pic { width: 100%; height: 100%; object-fit: cover; }
.pips { display: flex; gap: 3px; }
.pips i { width: 7px; height: 7px; border-radius: 50%; background: var(--text-faint); transition: background-color .25s; }
.pips .lit { background: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.pips .lost { border: 1.5px solid var(--border-strong); background: none; }
.risk { grid-column: 3; display: flex; align-items: baseline; gap: 8px; padding: 1px 12px; border-radius: 99px; background: var(--surface-2); color: var(--text-h); }
.risk small { font-size: 12px; white-space: nowrap; }
.risk b { min-width: 34px; font-size: 18px; font-weight: 800; line-height: 1.6; text-align: right; white-space: nowrap; }
.risk.cool { background: var(--emerald-bg); color: var(--emerald); }
.risk.warm { background: var(--amber-bg); color: var(--amber); }
.risk.hot { background: var(--rose-bg); color: var(--rose); }

/* ---------- 山洞：明暗主题都是同一座石砌神庙，火把越往里越弱。砖缝用一小张矢量图平铺 ---------- */
.cave { grid-area: cave; position: relative; display: flex; min-height: 0; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 16px; background: radial-gradient(110% 80% at 50% 108%, #d3934f73, transparent 72%), linear-gradient(#2f2117b3, transparent 46%), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='112' height='72'%3E%3Cg fill='none' stroke-linecap='round'%3E%3Cpath d='M0 1.500h112M0 37.500h112M28 1.500v36M84 1.500v36M0 37.500v36M56 37.500v36' stroke='%23211b16' stroke-opacity='.42' stroke-width='2.200'/%3E%3Cpath d='M4 4.500h20M32 4.500h40M88 4.500h20M4 40.500h34M60 40.500h44' stroke='%23fff0d2' stroke-opacity='.13' stroke-width='1.600'/%3E%3Cpath d='M41 18l5 4-2 5M95 56l6-3M12 60l4 3M70 14l4-2' stroke='%23211b16' stroke-opacity='.22' stroke-width='1.400'/%3E%3C/g%3E%3C/svg%3E"), #7a5b41; box-shadow: 0 3px 0 var(--edge-3d); container-type: size; --h: min(100cqh - 30px, 47cqw, 250px); --w: calc(var(--h) * .72); }
.cave::before { content: ''; position: absolute; z-index: 1; inset: 0 0 auto; height: 18px; pointer-events: none; background: #33261c; clip-path: polygon(0 0, 100% 0, 100% 40%, 96% 78%, 92% 34%, 87% 60%, 82% 30%, 77% 100%, 72% 36%, 66% 62%, 60% 28%, 55% 84%, 50% 34%, 44% 56%, 38% 30%, 33% 96%, 28% 38%, 22% 66%, 17% 30%, 12% 80%, 7% 36%, 3% 60%, 0 34%); }
.camp { flex: none; position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; width: 66px; padding: 20px 8px 8px 2px; background: linear-gradient(#9cc0c6, #f3ddb6 50%, #f2bd86 72%, #9a9a63 73%, #75774a); clip-path: polygon(0 0, 88% 0, 100% 14%, 90% 30%, 98% 48%, 88% 66%, 100% 82%, 92% 100%, 0 100%); }
.tent { width: 100%; }
.camp small { color: var(--ivory); font-size: 11.5px; font-weight: 650; line-height: 1.3; text-shadow: 0 1px 2px #211b16cc; }
.resting { display: flex; flex-wrap: wrap; justify-content: center; gap: 1px; min-height: 16px; --meeple: 16px; }
.rest-enter-active { transition: transform .4s var(--ease-spring), opacity .25s; }
.rest-enter-from { opacity: 0; transform: translateY(-10px) scale(.5); }
.path { flex: 1; min-width: 0; overflow: auto hidden; overscroll-behavior-x: contain; scrollbar-width: none; }
.trail { position: relative; display: flex; align-items: center; gap: 10px; width: max-content; min-width: 100%; height: 100%; padding: 14px 14px 6px 12px; overflow: clip; }
.stone { flex: none; position: relative; z-index: 1; width: var(--w); height: var(--h); filter: brightness(var(--dim)); transition: filter .5s; }
.stone:hover { filter: none; }
.next { flex: none; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; width: max(96px, var(--w)); height: var(--h); padding: 6px; border: 1.5px dashed #ffe0ac8c; border-radius: 11px; }
.glow { position: absolute; left: 50%; top: 38%; width: calc(var(--h) * 3.4 * var(--torch)); aspect-ratio: 1; border-radius: 50%; background: radial-gradient(closest-side, #ffd08a99, #f29a4a59 34%, transparent); opacity: var(--torch); translate: -50% -50%; pointer-events: none; transition: width .6s, opacity .6s; }
.torch { flex: 0 1 auto; position: relative; min-height: 0; height: 46%; overflow: visible; filter: brightness(calc(.55 + var(--torch) * .5)); }
.flame { transform-box: fill-box; transform-origin: 50% 100%; }
.walkers { position: relative; display: flex; flex-wrap: wrap; justify-content: center; gap: 1px; --meeple: clamp(17px, 11cqh, 26px); }
.next small { position: relative; color: #fff0d2; font-size: 11.5px; line-height: 1.3; white-space: nowrap; }
@media (prefers-reduced-motion: no-preference) {
  .flame { animation: flicker 1.1s ease-in-out infinite alternate; }
  .glow { animation: breath 1.7s ease-in-out infinite alternate; }
  .shaking { animation: quake .85s linear; }
  .rocks i { animation: drop .8s cubic-bezier(.5, 0, .9, .6) calc(var(--n) * 53ms) both; }
}
@keyframes flicker { 0% { transform: scale(1, 1) skewX(0); } 40% { transform: scale(.94, 1.07) skewX(-3deg); } 100% { transform: scale(1.05, .95) skewX(3deg); } }
@keyframes breath { from { scale: .95; } to { scale: 1.05; } }
@keyframes quake { 10% { transform: translate(-7px, 3px) rotate(-.4deg); } 25% { transform: translate(8px, -4px) rotate(.4deg); } 40% { transform: translate(-6px, -3px); } 55% { transform: translate(6px, 4px) rotate(-.3deg); } 70% { transform: translate(-4px, 2px); } 85% { transform: translate(3px, -1px); } }
.rocks { position: absolute; z-index: 4; inset: 0; overflow: hidden; pointer-events: none; }
.rocks i { position: absolute; top: 0; width: calc(14px + mod(var(--n) * 7, 5) * 7px); aspect-ratio: 1.15; background: linear-gradient(140deg, #d3c4a8, #96836a 60%, #6b5844); clip-path: polygon(22% 8%, 70% 0, 100% 38%, 88% 86%, 40% 100%, 0 66%); opacity: 0; }
@keyframes drop { 0% { opacity: 1; transform: translateY(-50px) rotate(0); } 85% { opacity: 1; } 100% { opacity: 0; transform: translateY(105cqh) rotate(260deg); } }
.sign { position: absolute; z-index: 5; inset: 0; display: grid; place-items: center; padding: 12px; background: #2a1b1099; pointer-events: none; text-align: center; }
.sign p { display: grid; gap: 4px; max-width: 460px; padding: 12px 24px; border: 1.5px solid var(--ink); border-radius: 14px; background: linear-gradient(var(--ivory), #f7e8c6); box-shadow: 0 3px 0 #c4821a, 0 16px 36px -12px #211b16b3; color: #5a3a08; }
.sign b { font-size: 22px; font-weight: 800; line-height: 1.4; letter-spacing: .04em; }
.sign span { font-size: 13.5px; line-height: 1.5; }
.sign.boom p { background: linear-gradient(#d94a2b, #b53a1d); box-shadow: 0 3px 0 #7c2411, 0 16px 36px -12px #211b16b3; color: var(--ivory); }
.sign-enter-active { transition: opacity .2s; } .sign-enter-active p { transition: transform .38s var(--ease-spring); }
.sign-leave-active { transition: opacity .2s; }
.sign-enter-from, .sign-leave-to { opacity: 0; } .sign-enter-from p { transform: scale(.8); }

/* ---------- 队员 ---------- */
.folk { grid-area: folk; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.mate { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 1px 6px; padding: 4px 9px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); --meeple: 18px; --gem: 13px; transition: background-color .3s; }
.mate.out { background: var(--surface-2); }
.who { display: flex; align-items: center; gap: 5px; min-width: 0; }
.who b { overflow: hidden; color: var(--text-h); font-size: 12.5px; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.state { justify-self: end; display: flex; align-items: center; justify-content: flex-end; gap: 3px; color: var(--text); font-size: 11.5px; line-height: 1.5; white-space: nowrap; }
.state i { font-style: normal; }
.state.set { color: var(--emerald); font-weight: 600; }
.state.go, .state.back { padding: 0 7px; border-radius: 6px; background: #c9451f; color: var(--ivory); font-weight: 650; }
.state.back { background: #2d7353; }
.sum { position: relative; display: inline-flex; align-items: center; gap: 4px; width: max-content; color: var(--text-h); font-size: 14px; font-weight: 700; line-height: 1.4; }
.safe { justify-self: end; color: var(--emerald); }
.sum em { color: var(--amber); font-size: 12px; font-style: normal; }
.out .sum:not(.safe), .out .who > svg { opacity: .4; }
/* 人多时一排四个：状态只留图标，遗物分收成一个金点，具体数字在说明气泡里 */
.crowd { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.crowd .mate { gap: 0 3px; padding: 3px 7px; --meeple: 16px; --gem: 12px; }
.crowd .who { grid-column: 1 / -1; padding-right: 14px; }
.crowd .state { position: absolute; right: 6px; top: 4px; }
.crowd .state i { display: none; }
.crowd .state:is(.go, .back) { padding: 0 4px; }
.crowd .sum { gap: 3px; font-size: 13.5px; }
.crowd .sum em { width: 6px; height: 6px; overflow: hidden; border-radius: 50%; background: var(--brass); color: transparent; }
/* 从数字旁边起飞，不压住名字 */
.puff { top: 24px; left: calc(100% + 14px); }
.safe .puff { left: -14px; }

/* ---------- 我 ---------- */
.mine { grid-area: mine; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pile { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; padding: 5px 12px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface); color: var(--emerald); box-shadow: 0 2.5px 0 var(--edge-3d); --gem: 24px; transition: border-color .25s, background-color .25s; }
.pile.risky { border-color: var(--brass); background: linear-gradient(var(--amber-bg), var(--amber-bg)), var(--surface); }
.pile > span { display: grid; min-width: 0; }
.pile small { color: var(--text); font-size: 12px; line-height: 1.4; white-space: nowrap; }
.pile b { color: var(--text-h); font-size: 21px; font-weight: 800; line-height: 1.2; }
.pile > .puff { display: block; top: 26px; left: auto; right: 26px; }
.pile .idols { display: flex; align-items: center; margin-left: auto; }
.idols svg { width: 24px; height: 24px; }
.idols svg + svg { margin-left: -9px; }
.idols em { margin-left: 3px; color: var(--amber); font-size: 13px; font-style: normal; font-weight: 700; }

/* ---------- 操作 ---------- */
.act { grid-area: act; display: grid; gap: 7px; min-width: 0; }
.say { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 22px; }
.say p { min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; line-height: 1.45; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.clock { flex: none; display: flex; align-items: center; gap: 4px; padding: 1px 9px; border-radius: 99px; background: var(--amber-bg); color: var(--amber); font-size: 13px; font-weight: 700; }
.clock.late { background: var(--rose-bg); color: var(--rose); }
.picks { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.pick { display: flex; align-items: center; justify-content: center; gap: 10px; min-width: 0; min-height: 58px; padding: 6px 10px; border: 1.5px solid var(--tone-dark); border-radius: 15px; background: var(--tone); color: var(--ivory); text-align: left; box-shadow: 0 3px 0 var(--tone-dark); transition: transform .28s var(--ease-spring), opacity .25s, box-shadow .25s, filter .2s; }
/* 深色主题的语义色偏亮，压不住小字，按钮固定用颜料色 */
.pick.go { --tone: #c9451f; --tone-dark: #8f2c12; }
.pick.back { --tone: #2d7353; --tone-dark: #1c4f38; }
.pick span { display: grid; min-width: 0; }
.pick b { font-size: 16px; font-weight: 700; line-height: 1.35; white-space: nowrap; }
.pick small { font-size: 11.5px; line-height: 1.35; opacity: .92; }
@media (hover: hover) { .pick:hover:enabled { filter: brightness(1.1); transform: translateY(-2px); } }
.pick:active:enabled { transform: translateY(3px); box-shadow: 0 0 0 var(--tone-dark); }
.pick:disabled { opacity: .5; }
.pick.chosen { opacity: 1; box-shadow: 0 0 0 3px var(--surface), 0 0 0 5px var(--tone); }
.pick.dropped { opacity: .28; }
.snug { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 58px; padding: 6px 14px; border: 1.5px dashed var(--border-strong); border-radius: 15px; background: var(--surface-2); color: var(--emerald); }
.snug span { display: grid; }
.snug b { color: var(--text-h); font-size: 15px; line-height: 1.4; }
.snug small { color: var(--text); font-size: 12.5px; line-height: 1.4; }

[data-theme='dark'] .cave { filter: brightness(.86); }

/* 洞很矮时帐篷让位给队员 */
@container (max-height: 118px) { .tent { display: none; } .camp { padding-top: 14px; } .torch { display: none; } }

/* ---------- 手机横屏：左边山洞，右边自己和按钮 ---------- */
@container incan (max-height: 479.98px) and (min-width: 520px) {
  .layout { grid-template: "head head" auto "cave mine" auto "cave act" minmax(0, 1fr) "folk act" auto / minmax(0, 1fr) 216px; gap: 6px 10px; padding-block: 2px max(6px, env(safe-area-inset-bottom)); }
  .layout.watching { grid-template: "head" auto "cave" minmax(0, 1fr) "folk" auto "act" auto / minmax(0, 1fr); }
  .head { grid-template-columns: auto minmax(0, 1fr) auto; }
  .traps { grid-row: 1; grid-column: 2; }
  .trap-cell { height: 28px; }
  .mini { width: 22px; height: 22px; }
  .rounds li { width: 24px; height: 24px; }
  .folk { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
  .mate { padding: 2px 7px; }
  .who { grid-column: 1 / -1; padding-right: 14px; }
  .state { position: absolute; right: 6px; top: 3px; }
  .state i { display: none; }
  /* 七个人挤一排：营地只留绿色数字 */
  .crowd .mate { padding: 2px 4px; --meeple: 14px; }
  .crowd .who { gap: 2px; padding-right: 0; }
  .crowd .who b { font-size: 11.5px; }
  /* 选好了的对勾压在小人脚边，不挤名字；已回营的看小人变淡 */
  .crowd .state { right: auto; left: 9px; top: 10px; }
  .crowd .state svg { width: 11px; height: 11px; border-radius: 50%; background: var(--surface); }
  .crowd .out .state svg { display: none; }
  .crowd .state:is(.go, .back) { right: 2px; left: auto; top: 2px; }
  .crowd .sum { gap: 2px; font-size: 12.5px; }
  .crowd .safe > svg { display: none; }
  .mine { gap: 6px; }
  .pile { flex-direction: column; align-items: flex-start; gap: 0; padding: 4px 10px; }
  .pile > :is(svg) { display: none; }
  .pile .idols { position: absolute; right: 6px; bottom: 5px; }
  .idols svg { width: 18px; height: 18px; }
  .act { align-content: end; gap: 4px; }
  .picks { grid-template-columns: 1fr; gap: 5px; }
  .pick { min-height: 44px; justify-content: flex-start; padding: 3px 14px; }
  .layout:not(.watching) .say { min-height: 37px; }
  .say p { font-size: 13px; line-height: 1.4; }
  .camp { width: 60px; }
}
/* ---------- 桌面 ---------- */
@container incan (min-width: 760px) and (min-height: 480px) {
  .layout { grid-template: "head head" auto "cave cave" minmax(0, 1fr) "folk mine" auto "folk act" auto / minmax(0, 1fr) minmax(360px, 42%); gap: 12px 16px; padding: 8px 18px 18px; }
  .layout.watching { grid-template: "head head" auto "cave cave" minmax(0, 1fr) "folk act" auto / minmax(0, 1fr) 280px; }
  .head { grid-template-columns: auto minmax(0, 1fr) auto; gap: 18px; }
  .traps { grid-row: 1; grid-column: 2; justify-content: center; gap: 10px; }
  .trap-cell { flex: 0 1 104px; height: 40px; gap: 10px; }
  .mini { width: 30px; height: 30px; }
  .pips { gap: 4px; }
  .pips i { width: 8px; height: 8px; }
  .rounds { gap: 6px; }
  .rounds li { width: 32px; height: 32px; font-size: 14px; }
  .risk { padding: 3px 16px; }
  .risk small { font-size: 13px; }
  .risk b { min-width: 44px; font-size: 22px; }
  .cave { --h: min(100cqh - 56px, 240px); }
  .camp { width: 116px; padding: 26px 18px 14px 8px; }
  .camp small { font-size: 13px; }
  .resting { --meeple: 22px; }
  .trail { gap: 14px; padding-inline: 18px; }
  .sign b { font-size: 30px; }
  .sign span { font-size: 15px; }
  .folk { grid-template-columns: repeat(3, minmax(0, 1fr)); align-content: start; gap: 8px; }
  .crowd .sum em { width: auto; height: auto; background: none; color: var(--amber); }
  .folk.pairs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .folk .mate { gap: 1px 6px; padding: 8px 12px; --meeple: 22px; --gem: 15px; }
  .who b { font-size: 13.5px; }
  .folk .sum { gap: 4px; font-size: 16px; }
  .crowd .state { right: 10px; top: 10px; }
  .pile { padding: 8px 16px; --gem: 28px; }
  .pile b { font-size: 26px; }
  .pick { min-height: 66px; }
  .pick b { font-size: 18px; }
  .pick small { font-size: 12.5px; }
  .say p { font-size: 15px; }
}
/* 六人以上，格子够宽才把状态写成字；平板上名字占满一行，状态缩成角标 */
@container incan (min-width: 1200px) and (min-height: 480px) {
  .crowd .who { grid-column: auto; padding: 0; }
  .crowd .state { position: static; }
  .crowd .state i { display: inline; }
}
.picks.three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(4px, 1vmin, 8px); }
.three .pick { padding-inline: 2px; justify-content: center; text-align: center; }
.three .pick svg { display: none; }
.three .pick b { white-space: normal; font-size: clamp(12px, 3.4vmin, 16px); }
@container incan (max-height: 479.98px) and (min-width: 520px) {
  .three .pick small { font-size: clamp(10px, 3.4vmin, 12px); }
}
</style>
