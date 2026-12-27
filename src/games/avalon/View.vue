<script setup lang="ts">
import { Check, Eye, EyeOff, ScrollText, Timer, UsersRound, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { useNow } from '../../composables/useCountdown'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { vAnchor } from '../social/anchor'
import { type Camp, CAMP_NAME, campOf, MAX_REJECTS, needOf, type Role, ROLES, sizeOf } from './data'
import IdCard from './IdCard.vue'
import IdPanel from './IdPanel.vue'
import QuestHand from './QuestHand.vue'
import QuestTrack from './QuestTrack.vue'
import RoleCard from './RoleCard.vue'
import SealedLetter from './SealedLetter.vue'
import { priorTeam, rejectedTeam, teamProblem, assassinOf, type AvalonAction, type AvalonState, checkedBy, isEvil, ladyOf, lookable, type Mark, playersOf, questsOf, tallyOf } from './rules'
import SeatTile, { type SeatInfoView } from './SeatTile.vue'
import VoteTable from './VoteTable.vue'

const props = defineProps<{ session: GameSession<AvalonState, AvalonAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
const live = computed(() => props.session.state)
const replaying = computed(() => props.session.mode === 'replay')
const me = computed(() => props.session.mySeat)
const count = computed(() => playersOf(live.value))
const myRole = computed(() => (me.value === null ? null : live.value.roles[me.value] ?? null))
const plainName = (seat: Seat) => props.session.players[seat]?.name ?? live.value.names[seat] ?? `${seat + 1} 号`
/** 复盘可以换视角，统一用名字 */
const nameOf = (seat: Seat) => (seat === me.value && !replaying.value ? '你' : plainName(seat))

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<AvalonState>(props.session.state)
const animating = ref(false)
const news = ref('')
/** 任务揭晓：洗好的牌逐张翻开 */
const quest = ref<{ key: number; order: boolean[]; open: number; fails: number; need: number; round: number; verdict: '' | 'won' | 'lost' } | null>(null)
const strike = ref<{ key: number; seat: Seat; target: Seat; role: Role | null; hit: boolean; open: boolean } | null>(null)
/** 终局逐个翻开身份：还盖着的座位 */
const veiled = ref<Set<Seat>>(new Set())
const alarm = ref(0)
const queue: Array<{ events: GameEvent[]; state: AvalonState }> = []
let alive = true, serial = 0
const light = (e: GameEvent) => e.type === 'vote' || e.type === 'card'
/** 还没演的重头戏；单纯「某人投好了」不算积压 */
const backlog = () => queue.filter((item) => item.events.some((e) => !light(e))).length
const sleeping = new Set<() => void>()
function wait(ms: number) {
  if (document.hidden) return Promise.resolve()
  return new Promise<void>((done) => {
    const finish = () => { clearTimeout(timer); sleeping.delete(finish); done() }
    const timer = setTimeout(finish, ms * (backlog() ? 0.6 : 1))
    sleeping.add(finish)
  })
}
const wake = () => [...sleeping].forEach((finish) => finish())
/** 切到后台：演出直接追上，身份标记也收起来 */
const onHide = () => { if (document.hidden) { wake(); marksOn.value = false } }
onMounted(() => document.addEventListener('visibilitychange', onHide))
onBeforeUnmount(() => { alive = false; document.removeEventListener('visibilitychange', onHide); clearTimeout(nudging); wake() })
const find = (selector: string) => root.value?.querySelector(selector) ?? null
function edit(change: (s: AvalonState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as AvalonState; change(s); shown.value = s }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    if (!document.hidden && backlog() < 2) {
      try {
        for (const e of events) {
          if (light(e)) tick(e, state)
          else { animating.value = true; await perform(e, state) }
          if (!alive) return
          if (document.hidden) break
        }
      } catch (error) { console.warn('[avalon] 演出中断，直接显示结果', error) }
    }
    quest.value = strike.value = null
    veiled.value = new Set()
    // 换队长：皇冠飞到下一位头上
    if (state.phase === 'team' && state.leader !== shown.value.leader && !document.hidden) void flyTo(find('[data-crown]'), find(`[data-seat="${state.leader}"] [data-face]`), { duration: 520 })
    shown.value = state
  }
  animating.value = false
  news.value = ''
  shown.value = props.session.state
}
/** 有人投好票或交了牌：只把他那格标成「好了」 */
function tick(e: GameEvent, state: AvalonState) {
  const pile = e.type === 'vote' ? 'votes' : 'cards'
  play(e.seat === me.value ? 'card' : 'tick')
  edit((s) => { s[pile].done[e.seat] = true; s[pile].value[e.seat] = state.phase === s.phase ? state[pile].value[e.seat] ?? null : null })
}

async function perform(e: GameEvent, final: AvalonState) {
  switch (e.type) {
    case 'team':
      news.value = `${e.auto ? '时间到，随机派出' : `${nameOf(e.leader)}派出`} ${e.team.map((x: Seat) => nameOf(x)).join('、')}`
      play('slide')
      edit((s) => { s.phase = 'vote'; s.team = e.team; s.votes = { who: s.names.map((_, i) => i), done: s.names.map(() => false), value: s.names.map(() => null) } })
      await wait(650)
      break
    case 'ballot':
      news.value = '票齐了，一起翻开'
      edit((s) => { s.votes.done = s.votes.done.map(() => true) })
      await wait(480)
      play('stamp')
      vibrate(12)
      // 所有人的投票牌同一刻翻开
      edit((s) => { s.votes.value = e.votes; s.rejects = e.rejects })
      news.value = `${e.yes} 票同意，${e.no} 票反对，${e.passed ? '队伍出发' : e.rejects >= MAX_REJECTS ? '第五次被否决' : '队伍被否决'}`
      await wait(420)
      play(e.passed ? 'success' : 'error')
      await wait(1300)
      break
    case 'quest': {
      quest.value = { key: ++serial, order: e.order, open: 0, fails: e.fails, need: e.need, round: e.round, verdict: '' }
      news.value = '任务牌洗好了，逐张翻开'
      play('card')
      await wait(760)
      for (let i = 0; i < e.order.length; i++) {
        quest.value = { ...quest.value!, open: i + 1 }
        if (e.order[i]) play('gem', i); else { play('alarm'); alarm.value++; vibrate([20, 40, 20]) }
        await wait(420)
      }
      quest.value = { ...quest.value!, verdict: e.ok ? 'won' : 'lost' }
      news.value = `${e.fails ? `翻出 ${e.fails} 张失败` : '全部是成功'}，第 ${e.round + 1} 轮任务${e.ok ? '成功' : '失败'}`
      play(e.ok ? 'success' : 'lose')
      await wait(1150)
      quest.value = null
      edit((s) => { s.log = final.log; s.cards = { ...s.cards, done: s.cards.done.map(() => false) }; s.team = [] })
      await wait(300)
      break
    }
    case 'look': {
      const mine = e.seat === me.value && !replaying.value, to = nameOf(e.target)
      news.value = mine ? '查好了，按住身份卡看结果' : `${nameOf(e.seat)}查了${to}，湖中仙女归${to}了`
      if (mine) unread.value = true
      play(mine ? 'gem' : 'slide')
      void flyTo(find('[data-lady]'), find(`[data-seat="${e.target}"] [data-face]`), { duration: 520 })
      await wait(480)
      edit((s) => { s.lady = final.lady })
      await wait(1200)
      break
    }
    case 'stab':
      strike.value = { key: ++serial, seat: e.seat, target: e.target, role: null, hit: e.hit, open: false }
      news.value = `${nameOf(e.seat)}指认${nameOf(e.target)}是梅林`
      play('whoosh')
      vibrate([15, 260, 15, 260, 15])
      await wait(1750)
      strike.value = { ...strike.value, role: final.roles[e.target] ?? null, open: true }
      news.value = e.hit ? `${nameOf(e.target)}正是梅林` : `${nameOf(e.target)}不是梅林`
      play(e.hit ? 'blast' : 'clink')
      if (e.hit) alarm.value++
      await wait(1650)
      strike.value = null
      break
    case 'over': {
      const order = final.roles.map((_, i) => i)
      veiled.value = new Set(order)
      news.value = '公开所有人的身份'
      shown.value = final
      await wait(260)
      for (const seat of order) {
        veiled.value = new Set([...veiled.value].filter((x) => x !== seat))
        play('card')
        await wait(180)
      }
      await wait(260)
      break
    }
  }
}

// ---------------- 身份：默认全部盖着 ----------------
const peeking = ref(false)
/** 把身份标记留在座位上。默认关；复盘时一直显示 */
const marksOn = ref(false)
const LABEL: Record<Mark, { text: string; tone: 'evil' | 'maybe' }> = { evil: { text: '坏人', tone: 'evil' }, merlin: { text: '梅林？', tone: 'maybe' }, ally: { text: '同伙', tone: 'evil' } }
const seen = computed(() => live.value.marks.flatMap((mark, seat) => (mark ? [{ seat, name: plainName(seat), mark }] : [])))
const LOOK: Record<Camp, { text: string; tone: Camp }> = { good: { text: '好人', tone: 'good' }, evil: { text: '坏人', tone: 'evil' } }
/** 我用湖中仙女查到的；一局里每人最多查一次 */
const myLook = computed(() => { const l = live.value.lady?.looks.find((x) => x.by === me.value); return l?.camp ? { seat: l.seat, name: plainName(l.seat), camp: l.camp } : null })
/** 查完还没翻开身份卡看过 */
const unread = ref(false)
watch(peeking, (on) => { if (on) unread.value = false })
/** 互相认识的坏人；奥伯伦不算，刺杀时也不和他们相认 */
const inGang = computed(() => isEvil(myRole.value) && myRole.value !== 'oberon')
/** 刺杀时把认识的同伙直接标出来，免得指到自己人 */
const showMarks = computed(() => marksOn.value || replaying.value || (shown.value.phase === 'stab' && inGang.value))

// ---------------- 该谁做什么 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && !replaying.value)
const size = computed(() => sizeOf(count.value, shown.value.round))
const need = computed(() => needOf(count.value, shown.value.round))
const building = computed(() => ready.value && shown.value.phase === 'team')
const voting = computed(() => ready.value && shown.value.phase === 'vote')
const questing = computed(() => ready.value && shown.value.phase === 'quest')
const looking = computed(() => ready.value && shown.value.phase === 'lady')
const stabbing = computed(() => ready.value && shown.value.phase === 'stab')
const picked = ref<Seat[]>([])
const problem = computed(() => building.value && picked.value.length === size.value ? teamProblem(shown.value, picked.value) : null)
const target = ref<Seat | null>(null)
const nudge = ref('')
let nudging: ReturnType<typeof setTimeout> | undefined
function remind(text: string) { nudge.value = text; clearTimeout(nudging); nudging = setTimeout(() => { nudge.value = '' }, 2400) }
watch(() => [live.value.phase, live.value.log.length, live.value.leader].join(), () => { picked.value = []; target.value = null; nudge.value = '' })

function tap(seat: Seat) {
  if (stabbing.value || looking.value) { target.value = target.value === seat ? null : seat; play('tick'); return }
  if (!building.value) return
  if (picked.value.includes(seat)) picked.value = picked.value.filter((x) => x !== seat)
  else if (picked.value.length < size.value) picked.value = [...picked.value, seat]
  else { play('error'); remind(`这一轮只派 ${size.value} 个人，先点掉一个`); return }
  play('tick')
}
function send(action: AvalonAction) { vibrate(10); props.session.dispatch(action) }
function hand(ok: boolean, el: Element | null) {
  if (me.value !== null) void flyTo(el, find(`[data-seat="${me.value}"] [data-face]`), { duration: 420 })
  send({ type: 'card', ok })
}

const now = useNow(() => tableNow(props.session, props.conn) - Date.now(), 500)
const left = computed(() => (shown.value.phase === 'team' && shown.value.options.seconds && !replaying.value && !animating.value ? Math.max(0, Math.ceil((shown.value.endsAt - now.value) / 1000)) : null))
const list = (seats: Seat[]) => (seats.length > 3 ? `还差 ${seats.length} 个人` : `等${seats.map(nameOf).join('、')}`)
const prompt = computed(() => {
  const s = shown.value, mine = ready.value
  if (nudge.value) return nudge.value
  if (animating.value && news.value) return news.value
  if (s.phase === 'over') return `${CAMP_NAME[s.winner ?? 'good']}获胜${s.cause === 'rejects' ? '，连续五次组队被否决' : s.stab ? (s.stab.hit ? '，刺客认出了梅林' : '，刺客认错了人') : ''}`
  if (s.phase === 'team') {
    if (problem.value) return problem.value
    if (!mine) return s.leader === me.value && !replaying.value ? '轮到你组队' : `等${nameOf(s.leader)}选 ${size.value} 个人`
    return picked.value.length < size.value ? `你是队长，选 ${size.value} 个人去做任务` : '人选好了，确认就派出去'
  }
  if (s.phase === 'vote') {
    if (mine) return s.rejects >= MAX_REJECTS - 1 ? '最后一次机会，再否决坏人就赢了' : '同意派这支队伍吗？'
    return `${s.votes.who.every((x) => s.votes.done[x]) ? '马上翻票' : `${list(s.votes.who.filter((x) => !s.votes.done[x]))}投票`}`
  }
  if (s.phase === 'quest') {
    if (mine) return '悄悄选一张任务牌交上去'
    const rest = s.cards.who.filter((x) => !s.cards.done[x])
    return rest.length ? `${list(rest)}交任务牌` : '马上翻牌'
  }
  if (s.phase === 'lady') return !mine ? `等${nameOf(ladyOf(s)!)}用湖中仙女查一个人` : target.value === null ? '用湖中仙女查一个人，结果只有你看得到' : `查${plainName(target.value)}是好人还是坏人？`
  if (mine) return target.value === null ? '好人完成了任务。谁是梅林？点一个人' : `确定指认${plainName(target.value)}吗？只有一次机会`
  return inGang.value && !replaying.value ? `和${nameOf(assassinOf(s))}商量，谁是梅林` : `好人完成了任务，${nameOf(assassinOf(s))}正在找梅林`
})

// ---------------- 座位 ----------------
const quests = computed(() => questsOf(shown.value))
const tally = computed(() => tallyOf(shown.value))
const seats = computed<SeatInfoView[]>(() => {
  const s = shown.value, last = s.log.at(-1), over = s.phase === 'over', holder = over ? null : ladyOf(s), checked = me.value === null ? [] : checkedBy(s, me.value)
  return s.roles.map((role, seat) => {
    const self = seat === me.value
    // 自己的身份平时不能直接摆在座位上；终局翻到他、复盘、刺客亮明时才显示
    const open = role && !veiled.value.has(seat) && (over || replaying.value || (s.phase === 'stab' && role === 'assassin' && !self) || (self && showMarks.value)) ? role : null
    const mark = showMarks.value ? s.marks[seat] ?? null : null
    const voted = s.phase === 'vote' ? { state: s.votes.value[seat] === null ? (s.votes.done[seat] ? 'back' : 'empty') : s.votes.value[seat] ? 'yes' : 'no', past: false } as const
      : last ? { state: last.votes[seat] ? 'yes' : 'no', past: s.phase !== 'quest' } as const : { state: 'none', past: false } as const
    const inTeam = s.team.includes(seat), cards = s.phase === 'quest' && inTeam
    // 自己出了什么也不摆出来，旁边可能有人；只有复盘全明牌才显示正反
    const card = !cards ? '' : !s.cards.done[seat] ? 'wait' : replaying.value && s.cards.value[seat] !== null ? (s.cards.value[seat] ? 'ok' : 'fail') : 'back'
    const status = over ? (s.stab?.target === seat ? '被指认' : '') : s.phase === 'team' ? (priorTeam(s)?.includes(seat) ? '上次出发' : rejectedTeam(s)?.includes(seat) ? '刚被否决' : s.leader === seat ? '正在组队' : '') : s.phase === 'vote' ? (s.votes.done[seat] ? '已投' : '未投') : cards ? (s.cards.done[seat] ? '已出' : '未出') : s.phase === 'stab' && role === 'assassin' ? '正在指认' : s.phase === 'lady' && holder === seat ? '正在查人' : ''
    const found = showMarks.value ? checked[seat] ?? null : null
    const tag = open ? { text: ROLES[open].name, tone: campOf(open) } : found ? LOOK[found] : mark ? LABEL[mark] : null
    const went = quests.value.filter((q) => q.team.includes(seat)), bad = went.filter((q) => !q.ok).length
    return {
      seat, name: plainName(seat), self, leader: s.leader === seat && !over && s.phase !== 'stab', team: inTeam && !over, status, card,
      chosen: building.value && picked.value.includes(seat) ? 'team' : target.value !== seat ? '' : looking.value ? 'look' : stabbing.value ? 'stab' : '',
      can: building.value || (looking.value && lookable(s).includes(seat)) || (stabbing.value && !self && s.marks[seat] !== 'ally'), token: voted, role: open, tag,
      lady: holder === seat, struck: over && s.stab?.target === seat && !veiled.value.size, won: over && !!open && campOf(open) === s.winner,
      tip: `${seat + 1} 号 ${plainName(seat)}|${tag ? `${tag.text}。` : ''}${s.leader === seat && !over ? '现在的队长。' : ''}${holder === seat ? '湖中仙女在他手里。' : !over && s.lady?.held.includes(seat) ? '拿过湖中仙女，不能再查他。' : ''}${went.length ? `参加过 ${went.length} 次任务${bad ? `，${bad} 次失败` : '，都成功了'}。` : '还没参加过任务。'}${last ? `上一次表决投了${last.votes[seat] ? '同意' : '反对'}。` : ''}${status ? `${status}。` : ''}`,
    }
  })
})
/** 圆桌上的位置：自己永远在正下方 */
const placeOf = (seat: Seat) => { const a = Math.PI / 2 + ((seat - (me.value ?? 0)) / count.value) * Math.PI * 2; return { '--x': Math.cos(a).toFixed(4), '--y': Math.sin(a).toFixed(4) } }

// ---------------- 本局身份与记录 ----------------
const dialog = ref<'' | 'votes' | 'cast'>('')
const grouped = (camp: 'good' | 'evil') => { const out: Array<{ role: Role; n: number }> = []; for (const role of live.value.cast) if (campOf(role) === camp) { const same = out.find((x) => x.role === role); if (same) same.n++; else out.push({ role, n: 1 }) } return out }
const cast = computed(() => ({ good: grouped('good'), evil: grouped('evil') }))
const castText = (camp: 'good' | 'evil') => cast.value[camp].map(({ role, n }) => `${ROLES[role].name}${n > 1 ? `×${n}` : ''}`).join(' ')
const cutText = computed(() => (live.value.cut.length ? `坏人只有 ${cast.value.evil.reduce((sum, x) => sum + x.n, 0)} 个名额，${live.value.cut.map((r) => ROLES[r].name).join('、')}这局没有加入。` : ''))
const note = computed(() => {
  const s = shown.value
  if (me.value === null) return replaying.value ? '' : '你在观战，只看得到公开的信息'
  // 结束后外壳会在这里浮出「查看结果」，留空给它
  if (s.phase === 'over') return ''
  if (unread.value) return '按住身份卡，看湖中仙女查到了什么'
  if (s.phase === 'lady') return ladyOf(s) === me.value ? '' : '查出来是好是坏，只有他自己知道'
  if (s.phase === 'vote' && s.votes.done[me.value]) return s.votes.value[me.value] === null ? '你投好了' : `你投了${s.votes.value[me.value] ? '同意' : '反对'}`
  if (s.phase === 'quest') return s.team.includes(me.value) ? (s.cards.done[me.value] ? '你的任务牌已经交了' : '') : '你不在这支队伍里，等结果'
  if (s.phase === 'team' && s.leader !== me.value) return need.value > 1 ? '这一轮要两张失败才算失败' : '可以和队长说说你信得过谁'
  if (s.phase === 'stab') return inGang.value ? '认识的同伙已经在座位上标出来了' : isEvil(myRole.value) ? '刺客不认识你，也可能指到你' : '别说漏了谁是梅林'
  return ''
})
</script>

<template>
  <div ref="root" class="av" :class="{ rerun: replaying }">
    <div class="layout">
      <section class="hub">
        <p class="prompt" :class="{ call: ready || shown.phase === 'over', warn: nudge }" aria-live="polite"><span>{{ prompt }}</span><b v-if="left !== null" class="clock num" :class="{ hurry: left <= 15 }"><Timer :size="15" />{{ left }}</b></p>
        <div class="path" data-tour="step-2">
          <QuestTrack :players="count" :round="shown.round" :quests="quests" :over="shown.phase === 'over' || shown.phase === 'stab'" :label="plainName" />
          <button type="button" class="tool" data-tour="step-3" aria-label="打开投票记录" @click="dialog = 'votes'"><ScrollText :size="19" /><span>记录</span></button>
        </div>
        <div class="meta">
          <span class="score num"><b class="good">{{ tally.good }}</b> 成功 · <b class="evil">{{ tally.evil }}</b> 失败</span>
          <span class="rejects" :aria-label="`这一轮已经连续否决 ${shown.rejects} 次，满 ${MAX_REJECTS} 次坏人获胜`" :data-tip="`连续否决 ${shown.rejects} 次|同一轮连续否决 ${MAX_REJECTS} 次，坏人直接获胜。通过一次就清零。`" data-tip-tap>否决<i v-for="k in MAX_REJECTS" :key="k" :class="{ on: k <= shown.rejects, end: k === MAX_REJECTS }"><X v-if="k <= shown.rejects" :size="10" :stroke-width="4" /></i></span>
        </div>
        <p class="cast"><span class="good">{{ castText('good') }}</span><span class="evil">{{ castText('evil') }}</span></p>
      </section>

      <div class="hall">
        <span class="board" aria-hidden="true" />
        <ul class="seats" :style="{ '--n': count }" aria-label="所有玩家">
          <li v-for="info in seats" :key="info.seat" v-anchor.main="session.players[info.seat]?.id" class="spot" :data-seat="info.seat" :style="placeOf(info.seat)"><SeatTile :info="info" :player="session.players[info.seat]" @click="info.can && tap(info.seat)" /></li>
        </ul>
      </div>

      <!-- 复盘没有操作，把地方让给局面 -->
      <footer v-if="!replaying" class="dock">
        <IdCard v-if="myRole" v-model="peeking" class="mine" :class="{ unread }" data-tour="step-1" @early="remind('按住别松手，才会翻开身份')" />
        <div class="acts">
          <template v-if="building">
            <p class="aside">已选 <b class="num">{{ picked.length }}/{{ size }}</b>{{ priorTeam(shown) ? ' · 留 1 换 1' : '' }}{{ rejectedTeam(shown) ? ' · 否决换人' : '' }}{{ need > 1 ? '，这一轮要两张失败才算失败' : '' }}</p>
            <UiButton variant="primary" data-act="send" :disabled="picked.length !== size || !!problem" @click="send({ type: 'team', seats: picked })">派这 {{ size }} 个人去</UiButton>
          </template>
          <div v-else-if="voting" class="ballot">
            <button type="button" class="vote yes press" data-vote="yes" @click="send({ type: 'vote', ok: true })"><Check :size="22" :stroke-width="3" />同意</button>
            <button type="button" class="vote no press" data-vote="no" @click="send({ type: 'vote', ok: false })"><X :size="22" :stroke-width="3" />反对</button>
          </div>
          <QuestHand v-else-if="questing" :key="shown.log.length" :can-fail="isEvil(myRole)" :busy="session.busy" @submit="hand" @blocked="remind('好人只能出成功')" />
          <UiButton v-else-if="looking" variant="primary" data-act="look" :disabled="target === null" @click="target !== null && send({ type: 'look', seat: target })">{{ target === null ? '先点一个人' : `查${plainName(target)}` }}</UiButton>
          <UiButton v-else-if="stabbing" variant="primary" class="knife" data-act="stab" :disabled="target === null" @click="target !== null && send({ type: 'stab', seat: target })">{{ target === null ? '先点一个人' : `指认${plainName(target)}是梅林` }}</UiButton>
          <p v-else class="aside">{{ note }}</p>
        </div>
        <div class="tools">
          <button v-if="myRole" type="button" class="tool" :aria-pressed="marksOn" :aria-label="marksOn ? '收起座位上的身份标记' : '在座位上显示我知道的身份'" @click="marksOn = !marksOn; play('tick')"><component :is="marksOn ? EyeOff : Eye" :size="19" /><span>标记</span></button>
          <button type="button" class="tool" aria-label="查看这一局有哪些身份" @click="dialog = 'cast'"><UsersRound :size="19" /><span>身份</span></button>
        </div>
      </footer>
    </div>

    <Transition name="veil">
      <div v-if="quest" :key="quest.key" class="stagebox" aria-hidden="true">
        <div class="deck"><span v-for="(ok, i) in quest.order" :key="i" class="flip" :class="{ up: i < quest.open, bad: !ok && i < quest.open }" :style="{ '--i': i, '--from': (quest.order.length - 1) / 2 - i }"><i class="rear"><SealedLetter /></i><i class="front" :class="ok ? 'ok' : 'fail'"><SealedLetter torn /><svg v-if="ok" viewBox="0 0 40 40"><path d="M12 9h16c0 11-3 16-6 17.500V31l5 3H13l5-3v-4.500C15 25 12 20 12 9z" fill="currentColor" /></svg><svg v-else viewBox="0 0 40 40"><path d="M20 3l4 7v8l-8 4.500V10zM16 25.500l8-4.500v5h-8zM10.500 26.500h19v4h-19zM17.500 31h5v6h-5z" fill="currentColor" /></svg><b>{{ ok ? '成功' : '失败' }}</b></i></span></div>
        <strong :class="quest.verdict">{{ quest.verdict ? (quest.verdict === 'won' ? '任务成功' : '任务失败') : `第 ${quest.round + 1} 轮任务` }}</strong>
        <small>{{ quest.need > 1 ? '这一轮要两张失败才算失败' : quest.verdict && quest.fails ? `${quest.fails} 张失败` : ' ' }}</small>
      </div>
      <div v-else-if="strike" :key="strike.key" class="stagebox strike" :class="{ open: strike.open, hit: strike.hit }" aria-hidden="true">
        <div class="victim"><span class="flip big" :class="{ up: strike.open }"><i class="rear"><RoleCard :role="null" /></i><i class="front"><RoleCard v-if="strike.role" :role="strike.role" /></i></span>
          <svg class="dagger" viewBox="0 0 40 120"><g stroke="#211b16" stroke-width="2.4" stroke-linejoin="round"><path d="M20 118L11 88V38h18v50z" fill="#fffdf7" /><path d="M20 116.500l8-28V39h-8z" fill="#d6cab4" stroke="none" /><path d="M3 30h34v9H3z" fill="#e6ae47" /><path d="M15 6h10v25H15z" fill="#8c6239" /><circle cx="20" cy="7" r="5.6" fill="#e6ae47" /></g></svg></div>
        <strong :class="strike.open ? (strike.hit ? 'lost' : 'won') : ''">{{ strike.open ? (strike.hit ? '正是梅林' : '认错人了') : `${plainName(strike.target)}是梅林吗？` }}</strong>
        <small>{{ strike.open ? (strike.hit ? '坏人反败为胜' : '好人守住了梅林') : `${plainName(strike.seat)}举起了匕首` }}</small>
      </div>
    </Transition>
    <i v-if="alarm" :key="alarm" class="red" aria-hidden="true" />
    <IdPanel v-if="peeking && myRole" :role="myRole" :seen="seen" :look="myLook" />

    <BaseDialog :open="dialog === 'votes'" title="投票记录" wide @close="dialog = ''"><VoteTable :state="shown" :me="me" :name="plainName" /></BaseDialog>
    <BaseDialog :open="dialog === 'cast'" title="这一局的身份" wide @close="dialog = ''">
      <div class="roster">
        <p v-if="cutText" class="cut">{{ cutText }}</p>
        <section v-for="camp in (['good', 'evil'] as const)" :key="camp" :class="camp"><h3>{{ CAMP_NAME[camp] }} {{ cast[camp].reduce((sum, x) => sum + x.n, 0) }} 人</h3>
          <ul><li v-for="x in cast[camp]" :key="x.role"><span class="thumb"><RoleCard :role="x.role" /></span><div><b>{{ ROLES[x.role].name }}<em v-if="x.n > 1" class="num">×{{ x.n }}</em></b><p>{{ ROLES[x.role].about }}</p></div></li></ul></section>
        <p v-if="live.lady" class="foot">这一局有湖中仙女：第 2、3、4 次任务后，拿着它的人悄悄查一个人是好是坏，再把它交给对方。</p>
        <p class="foot">谁拿到哪个身份，对局结束才公开。</p>
      </div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.av { position: relative; height: 100%; overflow: hidden; container: av / size; }
i { font-style: normal; }
.layout { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 8px; height: 100%; padding: 4px 12px max(8px, env(safe-area-inset-bottom)); }
:is(.meta, .cast) .good, section.good { color: var(--sky); } :is(.meta, .cast) .evil, section.evil { color: var(--accent); }

/* ---- 提示、任务圆盘、否决计数 ---- */
.hub { display: grid; gap: 6px; min-width: 0; }
.prompt { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 34px; color: var(--text); font-size: 15px; line-height: 1.35; text-align: center; text-wrap: balance; } .call { color: var(--text-h); font-weight: 650; } .warn { color: var(--accent); }
.clock { display: inline-flex; flex: none; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 99px; background: var(--surface-3); color: var(--text-h); font-size: 14px; } .hurry { background: var(--danger); color: var(--surface); }
.path { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 8px; }
.tool { display: grid; justify-items: center; align-content: center; gap: 1px; width: 46px; min-height: 46px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); transition: transform .28s var(--ease-spring), background-color .2s, box-shadow .14s; } .tool span { font-size: 11px; line-height: 14px; } .tool:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .tool[aria-pressed='true'] { border-color: var(--accent-border); background: var(--accent-bg); color: var(--accent); } @media (hover: hover) { .tool:hover { background: var(--surface-2); } }
.meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px; line-height: 20px; white-space: nowrap; } .meta b { font-size: 15px; }
.rejects { display: inline-flex; align-items: center; gap: 5px; } .rejects i { display: grid; place-items: center; width: 15px; height: 15px; border: 1.5px solid var(--border-strong); border-radius: 50%; color: var(--ivory); transition: background-color .25s, border-color .25s, transform .3s var(--ease-spring); } .rejects .end { border-color: var(--accent); border-style: dashed; } .rejects .on { border-color: transparent; background: #c23f22; transform: scale(1.08); }
.cast { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 14px; font-size: 12px; line-height: 17px; }

/* ---- 座位：窄屏两列 ---- */
.hall { position: relative; min-height: 0; } .board { display: none; }
.seats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(42px, 62px); align-content: center; gap: 6px 8px; height: 100%; margin: 0; padding: 0; list-style: none; }
.spot { min-width: 0; }

/* ---- 底部 ---- */
.dock { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 104px; }
.mine { --id: 58px; margin-left: 8px; }
.unread { position: relative; } .unread::after { content: ''; position: absolute; z-index: 2; top: -5px; right: -5px; width: 13px; height: 13px; border: 2px solid var(--surface); border-radius: 50%; background: #4a9a94; pointer-events: none; }
.acts { grid-column: 2; display: grid; justify-items: center; gap: 8px; min-width: 0; } .aside { font-size: 13px; line-height: 1.5; text-align: center; text-wrap: balance; } .aside b { color: var(--text-h); }
.tools { grid-column: 3; display: grid; gap: 6px; }
.ballot { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; max-width: 320px; }
.vote { display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 66px; border: 1.5px solid var(--deep); border-radius: 17px; color: var(--ivory); font-size: 16px; font-weight: 700; box-shadow: 0 3px 0 var(--deep); } .vote:active { box-shadow: 0 0 0 var(--deep); } .vote.yes { --deep: #1c4f38; background: #2d7353; } .vote.no { --deep: #8f2c14; background: #c23f22; }
.knife { background: #b92f2a; }

/* 手机竖屏坐满 10 人时高度很紧：压缩上下两块，把地方留给座位 */
@container av (max-width: 539.98px) and (max-height: 600px) {
  .layout { gap: 6px; padding-bottom: 6px; } .hub { gap: 3px; } .prompt { min-height: 28px; } .meta { line-height: 18px; } .cast { line-height: 16px; } .dock { min-height: 94px; } .mine { --id: 52px; } .tools { gap: 4px; } .dock .tool { min-height: 44px; }
}

/* ---- 揭晓 ---- */
.stagebox { position: absolute; z-index: 20; inset: 0; display: grid; align-content: center; justify-items: center; gap: 14px; padding: 12px; background: color-mix(in srgb, var(--canvas) 80%, transparent); backdrop-filter: blur(5px); pointer-events: none; } .stagebox strong { color: var(--text-h); font-size: 24px; line-height: 1.3; text-align: center; } .stagebox strong.won { color: var(--sky); } .stagebox strong.lost { color: var(--accent); } .stagebox small { min-height: 22px; color: var(--text); font-size: 14px; }
.veil-enter-active, .veil-leave-active { transition: opacity .22s; } .veil-enter-from, .veil-leave-to { opacity: 0; }
.deck { --w: min(76px, 15.2cqw, 34cqh); display: flex; justify-content: center; gap: calc(var(--w) * .16); }
.flip { position: relative; display: block; width: var(--w); aspect-ratio: 5 / 7; transform-style: preserve-3d; transform: perspective(700px); transition: transform .42s var(--ease-out); } .flip.up { transform: perspective(700px) rotateY(180deg); }
.flip > i { position: absolute; inset: 0; border-radius: calc(var(--w) * .13); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
/* 任务牌：封缄的羊皮信。翻过去的同时火漆裂成两半，用的就是翻牌那 .42s */
.rear { overflow: hidden; border: 1.5px solid var(--ink); background: #f8ebcb; box-shadow: 0 2.5px 0 var(--ivory-edge), 0 8px 14px -8px #211b16b3; }
.up .rear :deep(.wax-l) { transform: translate(-9px, 3px) rotate(-16deg); } .up .rear :deep(.wax-r) { transform: translate(9px, 4px) rotate(18deg); } .up .rear :deep(.crest) { opacity: 0; }
 .front { transform: rotateY(180deg); }
.front.ok, .front.fail { display: grid; place-items: center; align-content: center; gap: 4px; overflow: hidden; border: 1.5px solid var(--ink); background: linear-gradient(160deg, #5b93bf, #2d6699); color: #fdf0cd; box-shadow: inset 0 0 0 calc(var(--w) * .045) #fdf5e0, inset 0 0 0 calc(var(--w) * .06) #1f486e, 0 2.5px 0 var(--ivory-edge), 0 8px 14px -8px #211b16b3; } .front.fail { background: linear-gradient(160deg, #e06a48, #a63218); color: #fff0e4; box-shadow: inset 0 0 0 calc(var(--w) * .045) #fdf5e0, inset 0 0 0 calc(var(--w) * .06) #7c2411, 0 2.5px 0 var(--ivory-edge), 0 8px 14px -8px #211b16b3; } .front svg { width: 54%; } .front b { font-size: max(12px, calc(var(--w) * .2)); }
.deck .bad .front { box-shadow: inset 0 0 0 calc(var(--w) * .045) #fdf5e0, inset 0 0 0 calc(var(--w) * .06) #7c2411, 0 0 0 3px #f0a58a, 0 0 24px 4px #d94a2b80; }
@media (prefers-reduced-motion: no-preference) { .deck .flip:not(.up) { animation: riffle .7s ease-in-out backwards; animation-delay: calc(var(--i) * 30ms); } .strike:not(.open) { animation: beat .58s ease-in-out infinite alternate; } }
@keyframes riffle { 0% { opacity: 0; transform: perspective(700px) translate(calc(var(--from) * var(--w) * 1.16), 30px); } 35% { opacity: 1; transform: perspective(700px) translate(calc(var(--from) * var(--w) * 1.16), 0) rotate(calc(var(--from) * -9deg)); } 60% { transform: perspective(700px) translate(calc(var(--from) * var(--w) * -.3), 0) rotate(calc(var(--from) * 5deg)); } }
.red { position: absolute; z-index: 25; inset: 0; box-shadow: inset 0 0 90px 24px #c23f22a6; pointer-events: none; opacity: 0; animation: flare .9s ease-out; }
@keyframes flare { 12% { opacity: 1; } 100% { opacity: 0; } }
.strike { background: color-mix(in srgb, #2a140c 82%, transparent); } .strike strong { color: var(--ivory); } .strike strong.won { color: #a9cfe8; } .strike strong.lost { color: #f6a88c; } .strike small { color: #f3e2d2; } @keyframes beat { to { background: color-mix(in srgb, #5e2212 84%, transparent); } }
.victim { position: relative; --w: min(170px, 40cqw, 38cqh); } .big { aspect-ratio: 360 / 520; } .big > i { overflow: visible; border: 0; background: none; box-shadow: none; }
.dagger { position: absolute; z-index: 2; top: -34%; left: 50%; width: calc(var(--w) * .26); margin-left: calc(var(--w) * -.13); filter: drop-shadow(0 6px 5px #211b1699); transition: transform .26s cubic-bezier(.6, 0, 1, .6), opacity .3s .5s; } .open .dagger { transform: translateY(calc(var(--w) * .62)); } .open:not(.hit) .dagger { opacity: 0; transform: translateX(calc(var(--w) * .9)) rotate(70deg); transition: transform .5s ease-out, opacity .45s; }
@media (prefers-reduced-motion: no-preference) { .strike:not(.open) .dagger { animation: aim 1.1s ease-in-out infinite alternate; } } @keyframes aim { from { transform: translateY(-8%); } to { transform: translateY(12%); } }

/* ---- 本局身份 ---- */
.roster { display: grid; gap: 18px; } .roster h3 { margin-bottom: 8px; color: inherit; font-size: 15px; } .roster ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; } .roster li { display: flex; gap: 12px; padding: 10px; border-radius: 14px; background: var(--surface-2); } .thumb { flex: none; width: 62px; } .roster b { color: var(--text-h); font-size: 15px; } .roster em { margin-left: 6px; font-style: normal; } .roster li p { margin-top: 2px; color: var(--text); font-size: 13px; line-height: 1.55; } .cut { padding: 10px 14px; border-radius: 12px; background: var(--amber-bg); color: var(--amber); font-size: 14px; } .foot { font-size: 13px; }

/* ---- 桌面：围着圆桌坐，自己在正下方。桌面是一张羊皮纸，压着罗盘纹；深色主题换成熏旧的皮面 ---- */
.av { --hide: #fbf1d9; --hide-2: #eedab0; }
[data-theme='dark'] .av { --hide: #342b22; --hide-2: #28211a; }
@container av (min-width: 760px) and (min-height: 520px) {
  .layout { position: relative; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); gap: 10px; padding: 8px 22px 16px; }
  .hall { grid-area: 1 / 1; } .hub { grid-area: 1 / 1; z-index: 2; place-self: center; width: min(470px, 46cqw); gap: 12px; } .dock { grid-area: 2 / 1; }
  .board { position: absolute; inset: 44px max(66px, calc(50% - 470px)); display: block; border: 10px solid #b98148; border-radius: 50%; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='none'%3E%3Cg fill='none' stroke='%23a87c42' stroke-opacity='.5' vector-effect='non-scaling-stroke'%3E%3Ccircle cx='200' cy='200' r='188' stroke-width='1.500'/%3E%3Ccircle cx='200' cy='200' r='180' stroke-width='1' stroke-dasharray='2 5'/%3E%3Cpath d='M200 14v24M200 362v24M14 200h24M362 200h24M68 68l17 17M315 315l17 17M332 68l-17 17M85 315l-17 17' stroke-width='2'/%3E%3C/g%3E%3C/svg%3E") center / 100% 100% no-repeat, radial-gradient(closest-side, var(--hide) 62%, var(--hide-2)); box-shadow: inset 0 0 0 1.5px var(--ink), 0 0 0 1.5px var(--ink), 0 5px 0 1px #6b4e38, 0 18px 34px -18px #211b1699; }
  .seats { position: absolute; inset: 0; display: block; } .spot { --tw: clamp(132px, 14cqw, 158px); --th: 98px; position: absolute; left: calc(50% + var(--x) * min((100cqw - 44px - var(--tw)) / 2, 480px) - var(--tw) / 2); top: calc(50% + var(--y) * (50% - var(--th) / 2) - var(--th) / 2); width: var(--tw); height: var(--th); }
  .prompt { justify-self: center; max-width: 380px; min-height: 48px; font-size: 19px; } .clock { font-size: 17px; } .meta { justify-content: center; gap: 28px; font-size: 14px; } .meta b { font-size: 18px; } .rejects { gap: 6px; } .rejects i { width: 19px; height: 19px; } .cast { justify-content: center; gap: 2px 22px; font-size: 13px; line-height: 20px; }
  .path { gap: 14px; } .tool { width: 54px; min-height: 54px; border-radius: 15px; } .tool span { font-size: 12px; line-height: 16px; }
  .dock { gap: 24px; width: min(720px, 100%); min-height: 118px; margin: 0 auto; } .mine { --id: 68px; } .acts { gap: 10px; } .aside { font-size: 14.5px; } .tools { grid-auto-flow: column; gap: 10px; } .vote { min-height: 74px; grid-auto-flow: column; justify-content: center; align-items: center; gap: 9px; font-size: 18px; } .acts :deep(.quest-hand) { --opt: 72px; gap: 16px; }
  .deck { --w: 104px; } .stagebox strong { font-size: 32px; } .stagebox small { font-size: 16px; } .victim { --w: min(200px, 34cqh); }
}
/* 手机横屏：座位在左，提示和操作在右。高度只有两百多，身份名单收进弹窗 */
@container av (min-width: 540px) and (max-height: 519.98px) {
  .layout { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) minmax(310px, 48%); gap: 4px 12px; padding: 2px 8px 4px; }
  .hall { grid-area: 1 / 1 / 3 / 2; } .hub { grid-area: 1 / 2; gap: 2px; } .dock { grid-area: 2 / 2; gap: 8px; min-height: 0; } .cast { display: none; }
  .seats { grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); grid-auto-rows: minmax(0, 88px); gap: 5px; } .seats:has(.spot:nth-child(7)) { --cols: 4; }
  .prompt { min-height: 26px; font-size: 14px; } .meta { line-height: 17px; }
  .mine { --id: 46px; margin-inline: 4px 8px; } .tools { gap: 4px; } .tool { width: 42px; min-height: 42px; } .tool span { line-height: 12px; } .vote { min-height: 58px; } .acts { gap: 5px; } .acts :deep(.quest-hand) { --opt: 46px; gap: 7px; }
  .stagebox { gap: 8px; } .stagebox strong { font-size: 20px; } .stagebox small { min-height: 18px; font-size: 13px; }
}
/* 复盘时横屏只剩一条：留下圆盘和座位 */
@container av (min-width: 540px) and (max-height: 210px) {
  .layout { grid-template-columns: minmax(0, 1fr) 236px; grid-template-rows: minmax(0, 1fr); gap: 8px; padding-block: 0 2px; } .hub { align-self: center; } .prompt { min-height: 20px; font-size: 12.5px; } .hall { grid-row: 1; } .path { gap: 4px; } .tool { min-height: 40px; }
  .seats { --cols: 3; grid-auto-rows: minmax(0, 48px); gap: 3px; } .seats:has(.spot:nth-child(7)) { --cols: 5; }
}
/* 手机竖屏复盘：身份已经全部翻开，不用再列名单 */
@container av (max-width: 539.98px) { .rerun .cast { display: none; } }
@container av (max-width: 539.98px) {
  .hall { overflow-y: auto; }
  .hall .seats { grid-auto-rows: 46px; align-content: start; gap: 2px 8px; }
  .hall .spot { height: 46px; }
}
</style>
