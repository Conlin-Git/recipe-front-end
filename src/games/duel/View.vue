<script setup lang="ts">
/**
 * 双城奇观的主界面。shown 是正在展示的局面：有事件时跟着演出一步步走，演完追上真实局面；
 * 复盘、悔棋、重连没有事件，直接等于真实局面。
 */
import { Check, Layers, TriangleAlert, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import AgeBack from './AgeBack.vue'
import BuildCard from './BuildCard.vue'
import CityBar from './CityBar.vue'
import CityPanel from './CityPanel.vue'
import { AGE_NAME, CAPITAL, cardOf, PLACES, SCI, SHAPE, tokenOf, wonderOf } from './data'
import Dock from './Dock.vue'
import Glyph from './Glyph.vue'
import { TOKEN_ICON } from './icons'
import MiniCard from './MiniCard.vue'
import { builtTotal, cardQuote, cloneState, flipsAfter, isOpen, other, statsOf, symbolsOf, type DuelAction, type DuelState } from './rules'
import { cardTip, resText, wonderEffect } from './text'
import WarTrack from './WarTrack.vue'
import WonderBanner from './WonderBanner.vue'

const props = defineProps<{ session: GameSession<DuelState, DuelAction>; conn: unknown }>()
const root = ref<HTMLElement | null>(null)

// ---------------- 演出队列 ----------------
const shown = shallowRef<DuelState>(props.session.state)
const animating = ref(false)
const news = ref('')
const lit = ref('')
const pairing = ref<{ seat: Seat; symbol: number } | null>(null)
const banner = ref('')
const gains = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const queue: Array<{ events: GameEvent[]; state: DuelState }> = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true, gainId = 0
onBeforeUnmount(() => { alive = false; timers.forEach(clearTimeout) })
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const pace = () => (queue.length > 2 ? 0.45 : queue.length ? 0.7 : 1)
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms * pace()))
/** 同一个标记在手机和桌面版式里各有一份，取眼下看得见的 */
const find = (selector: string) => [...(root.value?.querySelectorAll(selector) ?? [])].find((el) => el.getBoundingClientRect().width > 2) ?? null
/** 后台标签页里动画可能迟迟不结束，超时就继续 */
const fly = (from: Element | null, to: Element | null, duration = 440) => Promise.race([flyTo(from, to, { duration: duration * pace() }), wait(duration + 160)])

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const batch = queue.shift()!
    // 页面在后台或积压太多时不演，直接追上
    if (!document.hidden && queue.length < 5) for (const e of batch.events) { if (!alive) return; await perform(e, batch.state) }
    lit.value = ''
    pairing.value = null
    banner.value = ''
    shown.value = batch.state
  }
  animating.value = false
  news.value = ''
  shown.value = props.session.state
}
function edit(change: (s: DuelState) => void) { const s = cloneState(shown.value); change(s); shown.value = s }
function gain(seat: Seat, amount: number) {
  const id = ++gainId
  gains.value = [...gains.value, { id, seat, amount }]
  later(() => { gains.value = gains.value.filter((g) => g.id !== id) }, 1100)
}
const deltasOf = (seat: Seat) => gains.value.filter((g) => g.seat === seat)
/** 牌飞走时会离开牌阵容器，先把按容器算出来的尺寸写死 */
function pin(el: Element | null) {
  if (!el) return null
  const r = el.getBoundingClientRect()
  ;(el as HTMLElement).style.setProperty('--w', `${r.width}px`)
  ;(el as HTMLElement).style.setProperty('--h', `${r.height}px`)
  return el
}

async function perform(e: GameEvent, final: DuelState) {
  const mine = e.seat === props.session.mySeat, who = e.seat === undefined ? '' : nameOf(e.seat)
  switch (e.type) {
    case 'pick':
      news.value = `${who}${e.auto ? '得到最后一座' : '选下'}${wonderOf(e.wonder).name}`
      play('card')
      if (mine) vibrate(10)
      await fly(find(`[data-offer="${e.wonder}"] .pic`), find(`[data-city="${e.seat}"]`), 420)
      edit((s) => { s.draft.offer = s.draft.offer.filter((id) => id !== e.wonder); s.cities[e.seat]!.wonders.push({ id: e.wonder, under: null }) })
      await wait(e.auto ? 420 : 160)
      break
    case 'offer': shown.value = final; play('slide'); break
    case 'age':
      shown.value = final
      banner.value = `时代 ${AGE_NAME[e.age]}`
      play('success')
      await wait(1100)
      banner.value = ''
      break
    case 'first': news.value = `${nameOf(e.starter)}先手`; await wait(420); break
    case 'take': {
      const from = pin(find(`[data-slot="${e.slot}"] .front`)), name = cardOf(e.card).name
      const to = e.how === 'sell' ? find('[data-discard]') : e.how === 'wonder' ? find(`[data-wonder="${e.seat}-${e.wonder}"]`) ?? find(`[data-city="${e.seat}"]`) : find(`[data-city="${e.seat}"]`)
      news.value = e.how === 'sell' ? `${who}弃掉${name}` : e.how === 'wonder' ? `${who}把${name}压在${wonderOf(e.wonder).name}下` : `${who}${e.free ? '连锁免费建造' : '建造'}${name}`
      play('card')
      if (mine) vibrate(10)
      const flight = fly(from, to)
      edit((s) => { s.board[e.slot] = null })
      await flight
      edit((s) => { if (e.how === 'build') s.cities[e.seat]!.cards.push(e.card); if (e.how === 'sell') s.discard.push(e.card) })
      if (e.how === 'build') play('stamp')
      break
    }
    case 'flip':
      // 时代没换时，新局面里同一个位置就是翻开后的牌
      if (final.age === shown.value.age) { edit((s) => { for (const i of e.slots as number[]) if (final.board[i]) s.board[i] = { ...final.board[i]! } }); play('slide'); await wait(520) }
      break
    case 'coins':
      edit((s) => { s.cities[e.seat]!.coins += e.amount })
      gain(e.seat, e.amount)
      play('coin')
      await wait(e.why === 'pay' ? 160 : 260)
      break
    case 'march': {
      const step = Math.sign(e.to - e.from)
      if (!step) break
      news.value = `${who}推进 ${Math.abs(e.to - e.from)} 格`
      for (let at = e.from + step, i = 0; ; at += step, i++) {
        edit((s) => { s.pawn = at })
        play('step', i)
        await wait(200)
        if (at === e.to) break
      }
      await wait(120)
      break
    }
    case 'fine':
      edit((s) => { s.cities[e.seat]!.coins -= e.amount; s.fines[e.seat]![e.at === 3 ? 0 : 1] = false })
      if (e.amount) gain(e.seat, -e.amount)
      news.value = `${who}被罚 ${e.amount} 金`
      play('alarm')
      await wait(520)
      break
    case 'wonder':
      edit((s) => { s.cities[e.seat]!.wonders.find((w) => w.id === e.wonder)!.under = 0 })
      lit.value = `${e.seat}-${e.wonder}`
      news.value = `${who}建成${wonderOf(e.wonder).name}`
      play('combo', 5)
      if (mine) vibrate([14, 40, 14])
      await wait(900)
      break
    case 'cap': news.value = '已建成 7 座奇迹，剩下的那座作废'; await wait(700); break
    case 'idle': news.value = `${wonderOf(e.wonder).name}没有可选的目标，跳过`; await wait(600); break
    case 'pair':
      pairing.value = { seat: e.seat, symbol: e.symbol }
      news.value = `${who}凑成一对「${SCI[e.symbol]}」`
      play('combo', 7)
      await wait(1250)
      pairing.value = null
      break
    case 'token':
      news.value = `${who}得到发展标记「${tokenOf(e.token).name}」`
      play('gem', 3)
      await fly(find(`[data-token="${e.token}"]`), find(`[data-city="${e.seat}"]`), 460)
      edit((s) => { s.tokens = s.tokens.map((t) => (t === e.token ? null : t)); s.cities[e.seat]!.tokens.push(e.token) })
      await wait(260)
      break
    case 'raze':
      news.value = `${who}毁掉${nameOf(other(e.seat))}的${cardOf(e.card).name}`
      play('crack')
      edit((s) => { const c = s.cities[other(e.seat)]!; c.cards = c.cards.filter((id) => id !== e.card); s.discard.push(e.card) })
      await wait(620)
      break
    case 'revive':
      news.value = `${who}从弃牌里建造${cardOf(e.card).name}`
      play('stamp')
      edit((s) => { s.discard = s.discard.filter((id) => id !== e.card); s.cities[e.seat]!.cards.push(e.card) })
      await wait(520)
      break
    case 'again': news.value = `${who}再动一次`; play('pop'); await wait(560); break
    case 'lapse': news.value = '这个时代的牌已经拿光，不再多动一次'; await wait(700); break
    case 'win': play('combo', 8); await wait(300); break
  }
}

// ---------------- 视角 ----------------
/** 同屏两人共用一台设备：版面固定以 0 号为左，用名字称呼，不随换人左右对调 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const home = computed<Seat>(() => (shared.value ? 0 : props.session.mySeat ?? 0))
const away = computed(() => other(home.value))
/** 操作区替谁出牌 */
const actor = computed<Seat>(() => (props.session.mode === 'replay' || props.session.mySeat === null ? s.value.turn : props.session.mySeat))
const s = computed(() => shown.value)
/** 名字以字母或数字结尾时补一个空格，不和后面的中文贴在一起 */
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !shared.value ? '我' : (props.session.players[seat]?.name ?? `玩家 ${seat + 1}`).replace(/[\w]$/, '$& '))
const anchorOf = (seat: Seat) => props.session.players[seat]?.id
const replaying = computed(() => props.session.mode === 'replay')
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && !replaying.value)
const lead = computed(() => (home.value === 0 ? s.value.pawn : -s.value.pawn))
const total = computed(() => builtTotal(s.value))

// ---------------- 牌阵 ----------------
const picked = ref<number | null>(null)
watch(() => [s.value.age, s.value.turn, s.value.phase], () => { picked.value = null })
watch(s, (now) => { if (picked.value !== null && !now.board[picked.value]) picked.value = null })
const stats = computed(() => s.value.cities.map(statsOf))
interface Tile { flips: number; i: number; row: number; x: number; id: number | null; up: boolean; peek: boolean; open: boolean; price: string; cheap: boolean; tip: string }
const tiles = computed<Tile[]>(() => {
  const age = s.value.age
  if (!age) return []
  const seat = actor.value, city = s.value.cities[seat]!
  return s.value.board.flatMap((b, i): Tile[] => {
    if (!b) return []
    const place = PLACES[age][i]!, open = isOpen(s.value, i), peek = !b.up && b.card !== null && replaying.value
    const card = b.card !== null && (b.up || peek) ? cardOf(b.card) : null
    const q = card && open ? cardQuote(city, stats.value[seat]!, stats.value[other(seat)]!, card) : null
    const flips = flipsAfter(s.value, i)
    return [{ flips, i, row: place.row, x: place.x, id: card ? card.id : null, up: b.up || peek, peek, open, price: q ? (q.free ? '连锁' : q.total ? `${q.total} 金` : '免费') : '', cheap: !!q && q.total <= city.coins, tip: card ? `${cardTip(card)}${open ? '' : '。还被别的牌压着'}` : '背面朝上|没有牌压着它时就会翻开' }]
  })
})
const grid = computed(() => ({ '--c': Math.max(...SHAPE[(s.value.age || 1) as 1 | 2 | 3].map((r) => r.length)), '--r': SHAPE[(s.value.age || 1) as 1 | 2 | 3].length - 1 }))
function tap(t: Tile) {
  if (t.id === null || s.value.phase !== 'play' || replaying.value) return
  picked.value = picked.value === t.i ? null : t.i
  play('tick')
}
function act(action: DuelAction) { if (ready.value) { props.session.dispatch(action); picked.value = null } }

// ---------------- 选奇迹 ----------------
const wish = ref<number | null>(null)
watch(() => s.value.draft.offer, (offer) => { if (wish.value !== null && !offer.includes(wish.value)) wish.value = null })

// ---------------- 弹出的面板 ----------------
const sheet = ref<Seat | 'discard' | null>(null)
const toggle = (what: Seat | 'discard') => { sheet.value = sheet.value === what ? null : what; play('slide') }
watch(() => s.value.phase, () => { if (ready.value) sheet.value = null })

// ---------------- 提示与警报 ----------------
const alerts = computed(() => {
  if (s.value.end) return []
  const list: Array<{ text: string; bad: boolean }> = [], gap = CAPITAL - Math.abs(lead.value)
  if (gap <= 3) { const seat = lead.value > 0 ? home.value : away.value; list.push({ text: `${nameOf(seat)}再推 ${gap} 格就攻破${nameOf(other(seat))}的首都`, bad: seat !== home.value }) }
  stats.value.forEach((x, seat) => { if (symbolsOf(x) >= 5) list.push({ text: `${nameOf(seat)}已有 5 种科技符号，再得 1 种就获胜`, bad: seat !== home.value }) })
  return list
})
const tip = computed(() => {
  const now = s.value, turn = nameOf(now.turn)
  if (now.end && !animating.value) return now.end.winner === null ? '对局结束：平局' : `对局结束：${nameOf(now.end.winner)}${{ military: '攻破首都', science: '集齐 6 种科技符号', civil: '总分更高' }[now.end.how]}，获胜`
  if (animating.value && news.value) return news.value
  if (replaying.value) return now.phase === 'draft' ? `${turn}选奇迹` : `时代 ${AGE_NAME[now.age]}，轮到${turn}`
  if (!ready.value) return animating.value ? '结算中' : `${props.session.mySeat === null ? '观战中，' : ''}等${turn}${{ draft: '选奇迹', play: '拿牌', token: '选发展标记', library: '从抽出的发展标记里选', raze: '选要毁掉的建筑', revive: '从弃牌里选一张', first: '决定谁先手', over: '' }[now.phase]}`
  const you = shared.value ? `${turn.trim()}：` : ''
  switch (now.phase) {
    case 'draft': return `${you}${now.draft.offer.length === 3 ? '选 2 座奇迹，先选一座' : now.draft.offer.length === 2 ? '再选一座，剩下的归对方' : '选 1 座奇迹'}`
    case 'token': return `${you}凑成一对，选一个发展标记`
    case 'library': return `${you}只有你看得到这 3 个，选 1 个`
    case 'raze': return `${you}选对手的一张${now.razing === 'gray' ? '加工' : '原料'}牌毁掉`
    case 'revive': return `${you}从弃牌里选一张免费建造`
    case 'first': return `${you}这个时代谁先手，由你决定`
    default: return picked.value === null ? `${you}轮到你，从亮起的牌里拿一张` : isOpen(now, picked.value) ? `${you}选一种用法` : '这张还被压着，先看看，拿不到'
  }
})
</script>

<template>
  <div ref="root" class="duel"><div class="field" :class="{ replaying, steady: !replaying && s.phase !== 'draft' }">
    <WarTrack class="track" data-tour="step-3" :lead="lead" :mine="s.fines[home]!" :theirs="s.fines[away]!" :names="[nameOf(home), nameOf(away)]" />
    <div class="extras">
      <span v-for="(t, i) in s.tokens" :key="i" class="boon" :class="{ empty: t === null, call: ready && s.phase === 'token' && t !== null }" :data-token="t ?? undefined" :data-tip="t === null ? '已经被拿走' : `${tokenOf(t).name}|${tokenOf(t).text}。凑成一对科技符号时可以选`" data-tip-tap><component :is="TOKEN_ICON[t]" v-if="t !== null" :size="19" /></span>
      <button type="button" class="heap" data-discard :aria-label="`弃牌 ${s.discard.length} 张，点开查看`" @click="toggle('discard')"><Layers :size="16" /><span>弃牌</span><b class="num">{{ s.discard.length }}</b></button>
    </div>
    <div class="bars">
      <CityBar v-for="seat in [home, away]" :key="seat" :seat="seat" :city="s.cities[seat]!" :name="nameOf(seat)" :anchor="anchorOf(seat)" :on="session.active.includes(seat)" :open="sheet === seat" :deltas="deltasOf(seat)" @click="toggle(seat)" />
    </div>
    <CityPanel v-for="seat in [home, away]" :key="`p${seat}`" class="panel" :class="seat === home ? 'left' : 'right'" :seat="seat" :city="s.cities[seat]!" :rival="s.cities[other(seat)]!" :name="nameOf(seat)" :anchor="anchorOf(seat)" :on="session.active.includes(seat)" :total="total" :deltas="deltasOf(seat)" :lit="lit" :glow="pairing ? `${pairing.seat}-${pairing.symbol}` : ''" />

    <main class="mid" data-tour="step-1">
      <p v-for="a in alerts" :key="a.text" class="alert" :class="{ bad: a.bad }" role="alert"><TriangleAlert :size="15" />{{ a.text }}</p>
      <div v-if="s.phase === 'draft'" class="offers">
        <button v-for="id in s.draft.offer" :key="id" type="button" class="offer" :class="{ wish: wish === id, live: ready }" :data-offer="id" :aria-pressed="wish === id" @click="ready && (wish = wish === id ? null : id)">
          <WonderBanner class="pic" :id="id" plain />
          <span class="gist">{{ wonderEffect(wonderOf(id)) }}</span>
        </button>
      </div>
      <div v-else class="yard">
        <div :key="s.age" class="pile" :style="grid">
          <button v-for="t in tiles" :key="t.i" type="button" class="slot" :class="{ open: t.open, live: t.open && ready && s.phase === 'play', picked: picked === t.i, peek: t.peek }" :style="{ '--x': t.x, '--row': t.row }" :data-slot="t.i" :data-tip="t.tip" :aria-label="t.tip.replace('|', '：')" @click="tap(t)">
            <span class="flip" :class="{ down: !t.up }"><span class="front"><BuildCard v-if="t.id !== null" :id="t.id" /></span><span class="rear"><AgeBack :age="s.age" /></span></span>
            <i v-if="t.price" class="tag num" :class="{ cant: !t.cheap }">{{ t.flips ? '翻' + t.flips + ' +' + s.unveil + ' · ' : '' }}{{ t.price }}</i>
          </button>
        </div>
      </div>
      <Transition name="pop"><p v-if="banner" class="era">{{ banner }}</p></Transition>
      <Transition name="pop"><div v-if="pairing" class="couple" aria-hidden="true"><span><Glyph :name="`s${pairing.symbol}`" /></span><i /><span><Glyph :name="`s${pairing.symbol}`" /></span></div></Transition>
    </main>

    <Dock class="foot" :state="s" :seat="actor" :ready="ready" :picked="picked" :tip="tip" :rival-name="nameOf(other(actor))" :lit="lit" @act="act">
      <div class="choose">
        <p v-if="wish !== null"><b>{{ wonderOf(wish).name }}</b>造价 {{ resText(wonderOf(wish).cost) }}</p><p v-else>每人 4 座，双方合计最多建成 7 座</p>
        <UiButton variant="primary" :disabled="wish === null || !ready" @click="wish !== null && act({ type: 'pick', wonder: wish })"><Check :size="16" />选这座</UiButton>
      </div>
      <dl class="owned"><div v-for="seat in [home, away]" :key="seat"><dt>{{ nameOf(seat) }}</dt><dd>{{ s.cities[seat]!.wonders.map((w) => wonderOf(w.id).name).join('、') || '还没有' }}</dd></div></dl>
    </Dock>

    <Transition name="rise">
      <div v-if="sheet !== null" class="sheet" @click.self="sheet = null">
        <div class="card-box">
          <div class="tabs"><button v-for="seat in [home, away]" :key="seat" type="button" class="tab" :class="{ cur: sheet === seat }" @click="sheet = seat">{{ nameOf(seat) }}的城</button><button type="button" class="tab" :class="{ cur: sheet === 'discard' }" @click="sheet = 'discard'">弃牌 {{ s.discard.length }}</button><button type="button" class="tab shut" aria-label="关闭" @click="sheet = null"><X :size="19" /></button></div>
          <CityPanel v-if="sheet !== 'discard'" :key="sheet" class="full" :seat="sheet" :city="s.cities[sheet]!" :rival="s.cities[other(sheet)]!" :name="nameOf(sheet)" :on="false" :total="total" :deltas="deltasOf(sheet)" :lit="lit" glow="" />
          <ul v-else class="junk"><li v-for="id in [...s.discard].reverse()" :key="id"><MiniCard class="bit" :id="id" /><span>{{ cardOf(id).name }}</span></li><li v-if="!s.discard.length" class="none">还没有人弃牌</li></ul>
        </div>
      </div>
    </Transition>
  </div></div>
</template>

<style scoped>
.duel { container: du / size; height: 100%; min-height: 0; overflow: hidden; }
/* 手机竖屏：从上到下依次是轨道、两座城的摘要、发展标记、牌阵、操作区 */
.field { position: relative; display: grid; gap: 5px; height: 100%; padding: 1px 8px 7px; grid-template: 'track' auto 'bars' auto 'extras' auto 'mid' minmax(0, 1fr) 'foot' auto / minmax(0, 1fr); }
.track { grid-area: track; } .extras { grid-area: extras; } .bars { grid-area: bars; } .mid { grid-area: mid; } .foot { grid-area: foot; } .panel { display: none; }
p { margin: 0; }
.bars { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.extras { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.boon { display: grid; place-items: center; width: 40px; height: 36px; border-radius: 12px; border: 1.5px solid var(--ink); background: radial-gradient(circle, #4a9a94 60%, #7cbab2 62%); color: var(--ivory); box-shadow: 0 2.5px 0 #2c625e; transition: opacity .3s, box-shadow .3s; }
.boon.empty { border: 1.5px dashed var(--border-strong); background: none; box-shadow: none; opacity: .5; }
.heap { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 76px; height: 40px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); font-size: 12.5px; white-space: nowrap; } .heap:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .heap b { color: var(--text-h); font-size: 14px; }

.mid { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; min-height: 0; }
.alert { flex: none; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 10px; border-radius: 9px; background: var(--amber-bg); color: var(--amber); font-size: 12.5px; font-weight: 650; line-height: 1.4; } .alert svg { flex: none; }
.alert.bad { background: #b92f2a; color: var(--ivory); }

/* ---- 牌阵：--c 列数、--r 行距数、--k 每行最少露出的比例；宽高都从容器尺寸算出来。
   牌阵矮的时候只露出效果栏：压着的牌把效果栏拉到正好等于露出的高度，不会把名字切成半截 ---- */
/* 沙金羊皮地图垫在牌阵下面，外沿用投影画，不占牌的位置 */
.duel { --sheet: #f6e7c4; --sheet-line: #c9a466; --ruin: .3; }
[data-theme='dark'] .duel { --sheet: #342a1f; --sheet-line: #5e4a30; --ruin: .42; }
.yard { container: yard / size; position: relative; flex: 1; min-height: 0; border-radius: 10px; background: var(--sheet); box-shadow: 0 0 0 2px var(--sheet), 0 0 0 3.5px var(--sheet-line); }
.yard::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 480 170'%3E%3Cg fill='none' stroke='%238c6239' stroke-width='2.200' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M0 160q120-10 240-4t240-2M20 158 108 52l88 105M108 52l20 105M150 157l52-60 50 59M202 97l12 59M300 156V74M316 156V74M340 156V74M356 156V74M380 156V74M396 156V74M420 156v-46l8-6 8 5v47M292 74h112v-10H292zM286 64l62-26 62 26M286 156h160'/%3E%3Cpath d='M60 116h74M84 86h42M40 138h104' stroke-opacity='.6'/%3E%3C/g%3E%3C/svg%3E") center bottom / min(100%, 560px) auto no-repeat; opacity: var(--ruin); }
.pile {
  --k: .46; --g: 5px; --free: calc(100cqh - 16px);
  --h0: calc(var(--free) / (1 + var(--r) * var(--k)));
  --w: min(calc((100cqw - (var(--c) - 1) * var(--g)) / var(--c)), 118px, calc(var(--h0) * 1.6));
  --h: min(var(--h0), calc(var(--w) * 1.22));
  --step: min(calc((var(--free) - var(--h)) / var(--r)), calc(var(--h) * .8));
  position: absolute; inset: 0;
}
.slot { position: absolute; z-index: var(--row); left: calc(50cqw + var(--x) * (var(--w) + var(--g)) / 2 - var(--w) / 2); top: calc((var(--free) - var(--h) - var(--r) * var(--step)) / 2 + 3px + var(--row) * var(--step)); width: var(--w); height: var(--h); padding: 0; border: 0; background: none; perspective: 700px; transition: transform .3s var(--ease-spring); }
.slot:not(.open) { --head: var(--step); }
@container yard (min-height: 290px) { .pile { --k: .6; } .slot:not(.open) { --head: 37%; } }
@container yard (max-height: 135px) { .pile { --free: calc(100cqh - 4px); --w: min(calc((100cqw - (var(--c) - 1) * var(--g)) / var(--c)), calc(var(--h0) * 2.6)); --h: var(--h0); --fx: calc(var(--step) * .84); } .pile .slot { --head: var(--step); } .tag { display: none; } }
.flip { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .52s cubic-bezier(.3, .8, .3, 1); } .down { transform: rotateY(180deg); }
.front, .rear { position: absolute; inset: 0; border-radius: calc(var(--w) * .1); backface-visibility: hidden; -webkit-backface-visibility: hidden; } .rear { transform: rotateY(180deg); }
/* 压着的牌压暗，能拿的牌亮起来 */
.slot:not(.open) .front { filter: brightness(.78) sepia(.22); } .peek .front { filter: brightness(.66) sepia(.3) !important; outline: 2px dashed #fff3dacc; outline-offset: -4px; }
.open .front { box-shadow: 0 0 0 2px #e6ae47, 0 0 10px #f0c56b80; } .live { cursor: pointer; }
.picked { z-index: 20; transform: translateY(-5px) scale(1.06); } .picked .front { box-shadow: 0 0 0 3px var(--accent), 0 0 18px var(--accent-border); }
.tag { position: absolute; z-index: 2; left: 50%; bottom: -9px; padding: 0 7px; border-radius: 8px; border: 1px solid var(--ink); background: #2d7353; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 700; line-height: 15px; white-space: nowrap; translate: -50% 0; box-shadow: 0 1.5px 0 #211b1680; } .tag.cant { background: #756b5e; }

.offers { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(0, 1fr); gap: 9px; width: 100%; max-width: 720px; max-height: 470px; min-height: 0; margin: auto; }
.offer { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 0; overflow: hidden; border: 2px solid var(--ink); border-radius: 15px; background: var(--ivory); box-shadow: 0 3px 0 var(--ivory-edge); text-align: left; transition: border-color .2s, transform .3s var(--ease-spring); } [data-theme='dark'] .offer { filter: brightness(.88); } .offer.live { cursor: pointer; } .offer.live:hover { transform: translateY(-3px); } .offer.wish { border-color: var(--accent); box-shadow: 0 3px 0 var(--accent-dark), 0 0 16px 2px #f0c56b99; transform: translateY(-3px); }
.offer .pic { flex: 1; min-height: 44px; border: 0; border-bottom: 1.5px solid var(--ink); border-radius: 0; box-shadow: none; } .gist { flex: none; padding: 6px 10px 8px; color: var(--ink); font-size: 13px; line-height: 1.45; }
.choose { display: flex; align-items: center; gap: 12px; } .choose p { flex: 1; min-width: 0; font-size: 13px; line-height: 1.5; } .choose b { margin-right: 8px; color: var(--text-h); font-size: 14.5px; }
.owned { display: grid; gap: 2px; margin: 0; font-size: 12px; line-height: 1.5; } .owned div { display: flex; gap: 8px; } .owned dt { flex: none; max-width: 90px; overflow: hidden; color: var(--text-h); font-weight: 650; text-overflow: ellipsis; white-space: nowrap; } .owned dd { margin: 0; }

.era { position: absolute; z-index: 40; top: 50%; left: 50%; padding: 12px 38px; border-radius: 18px; border: 1.5px solid var(--ink); background: linear-gradient(#fdf5e0, #f0d9a4); color: #5a3a08; font-size: 30px; font-weight: 750; letter-spacing: .06em; line-height: 1.3; white-space: nowrap; translate: -50% -50%; box-shadow: 0 3.5px 0 #c4821a, 0 24px 44px -20px #211b1699; pointer-events: none; }
.couple { position: absolute; z-index: 40; top: 50%; left: 50%; display: flex; align-items: center; padding: 16px 24px; border: 1.5px solid var(--ink); border-radius: 22px; background: #fbf0d4f2; translate: -50% -50%; pointer-events: none; box-shadow: 0 3.5px 0 #c4821a, 0 24px 44px -20px #211b1699; }
.couple span { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 50%; border: 1.5px solid var(--ink); background: radial-gradient(circle, #f3cf7d 60%, #d39a34 62%); color: var(--ink); font-size: 38px; box-shadow: 0 0 0 3px var(--accent), 0 0 18px #f0c56bcc; } .couple i { width: 74px; height: 5px; background: var(--accent); }
.pop-enter-active { transition: opacity .2s, transform .4s var(--ease-spring); } .pop-leave-active { transition: opacity .2s; } .pop-enter-from { opacity: 0; transform: scale(.7); } .pop-leave-to { opacity: 0; }

.sheet { position: absolute; z-index: 60; inset: 0; display: grid; place-items: center; padding: 10px; background: var(--scrim); }
.card-box { display: flex; flex-direction: column; gap: 8px; width: 100%; max-width: 460px; max-height: 100%; min-height: 0; padding: 8px; border-radius: 20px; background: var(--surface-2); box-shadow: var(--shadow-3); }
.tabs { flex: none; display: flex; gap: 4px; } .tab { flex: 1 1 auto; min-width: 0; height: 40px; padding: 0 10px; overflow: hidden; border: 0; border-radius: 12px; background: none; color: var(--text); font-size: 13.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; } .cur { background: var(--surface); color: var(--text-h); box-shadow: var(--shadow-1); } .shut { flex: 0 0 40px; display: grid; place-items: center; padding: 0; }
.full { flex: 1; min-height: 0; }
.junk { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; margin: 0; padding: 8px; overflow-y: auto; list-style: none; } .junk li { display: flex; align-items: center; gap: 7px; color: var(--text-h); font-size: 12.5px; } .bit { flex: none; width: 34px; } .junk .none { grid-column: 1 / -1; justify-content: center; padding: 24px 0; color: var(--text); }
.rise-enter-active { transition: opacity .2s; } .rise-enter-active .card-box { transition: transform .32s var(--ease-spring); } .rise-leave-active { transition: opacity .15s; } .rise-enter-from, .rise-leave-to { opacity: 0; } .rise-enter-from .card-box { transform: translateY(26px); }

@media (prefers-reduced-motion: no-preference) {
  .slot { animation: deal .42s var(--ease-out) backwards; animation-delay: calc(var(--row) * 70ms); }
  .live .front { animation: glow 1.5s ease-in-out infinite alternate; }
  .call { animation: glow 1s ease-in-out infinite alternate; }
  .couple i { transform-origin: left; animation: link .5s .15s ease-out backwards; }
}
@keyframes deal { from { opacity: 0; transform: translateY(-26px); } }
@keyframes glow { to { box-shadow: 0 0 0 2.5px #f3cf7d, 0 0 16px #f0c56bcc; } }
@keyframes link { from { transform: scaleX(0); } }

@container du (max-width: 859px) { .offers { gap: 7px; } .offer .pic { min-height: 34px; } .gist { padding: 4px 8px 6px; font-size: 12px; line-height: 1.4; } }
/* 换到选择环节时操作区不变矮，牌阵就不会跳 */
.steady .foot { min-height: 154px; }
/* 桌面：左右各一座城，中间是牌阵和操作区 */
@container du (min-width: 860px) and (min-height: 480px) {
  .field { gap: 10px 12px; padding: 6px 14px 14px; grid-template: 'track track extras' auto 'left mid right' minmax(0, 1fr) 'left foot right' auto / minmax(218px, 262px) minmax(0, 1fr) minmax(218px, 262px); }
  .bars { display: none; } .panel { display: flex; } .left { grid-area: left; } .right { grid-area: right; }
  .boon { width: 38px; height: 38px; border-radius: 50%; } .extras { gap: 4px; } .heap { min-width: 0; padding: 0 8px; } .heap span { display: none; }
  .steady .foot { min-height: 216px; } .pile { --g: 7px; } .owned { display: none; } .alert { font-size: 13.5px; padding: 6px 12px; } .gist { font-size: 13.5px; }
}
/* 手机横屏：左边牌阵，右边摘要与操作 */
@container du (min-width: 540px) and (max-height: 479px) {
  .field { gap: 5px 8px; padding: 0 8px 6px; grid-template: 'track bars' auto 'mid extras' auto 'mid foot' minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.1fr); }
  .steady .foot { min-height: 0; } .foot { overflow-y: auto; scrollbar-width: none; } .boon { height: 32px; } .heap { position: relative; height: 32px; min-width: 66px; }
  /* 看着矮，手指点得到的范围仍有 40px */
  .heap::after { content: ''; position: absolute; inset: -4px; }
  .offers { gap: 6px; } .gist { padding: 3px 8px 5px; font-size: 11.5px; line-height: 1.35; } .era { font-size: 22px; padding: 8px 26px; } .alert { padding: 2px 8px; font-size: 11.5px; }
}
/* 复盘时没有操作，操作区只留一行提示，把高度让给牌阵 */
.replaying .foot :deep(.uses), .replaying .foot :deep(.about), .replaying .foot :deep(.choose) { display: none; }
@container du (max-height: 479px) { .replaying .foot :deep(.wonders) { display: none; } }
/* 横屏复盘只剩一百多像素高：牌阵占满左边一整列，右边只留轨道和两座城的摘要，解说由外壳显示 */
@container du (min-width: 540px) and (max-height: 200px) {
  .field { gap: 6px 10px; grid-template: 'mid track' auto 'mid bars' auto 'mid .' minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.1fr); }
  .extras, .foot { display: none; } .pile { --g: 4px; }
}
.boon { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
/* 电脑右上角这一格只有 262 宽，五枚标记各占 44 就把弃牌堆挤出去了 */
@container du (min-width: 860px) and (min-height: 480px) { .boon { min-width: 38px; min-height: 38px; } }
@container du (min-width: 540px) and (max-width: 700px) and (max-height: 479px) { .extras { gap: 4px; } .heap { min-width: 40px; padding: 0 7px; } .heap span { display: none; } }
</style>
