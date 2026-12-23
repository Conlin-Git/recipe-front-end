<script setup lang="ts">
import { Bookmark, Infinity as InfinityIcon, Minus, Plus, Send, Skull } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import { ASSASSIN, clueGiver, clueProblem, currentClue, remaining, TEAM_NAME, UNLIMITED, type CodenamesAction, type CodenamesState, type Team } from './engine'

const props = defineProps<{ session: GameSession<CodenamesState, CodenamesAction> }>()
const s = computed(() => props.session.state)
const me = computed(() => (props.session.mySeat === null ? null : s.value.seats[props.session.mySeat] ?? null))
const clue = computed(() => currentClue(s.value))
const over = computed(() => s.value.phase === 'over')
const live = computed(() => props.session.mode !== 'replay' && !over.value && me.value !== null)
const myTeamTurn = computed(() => live.value && me.value!.team === s.value.turn)
const canClue = computed(() => live.value && s.value.phase === 'clue' && props.session.mySeat === clueGiver(s.value))
const canFlip = computed(() => myTeamTurn.value && s.value.phase === 'guess' && !me.value!.master)
/** 有权看到身份的视角（队长、复盘、终局）：未翻开的格子只画色条，不画成已翻开 */
const sees = computed(() => s.value.key.some((k, at) => k !== null && !s.value.open[at]))

const name = (seat: number) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`
const roster = (team: Team) => {
  const list = s.value.seats.map((r, seat) => ({ ...r, seat })).filter((r) => r.team === team)
  const master = list.find((r) => r.master)
  return { master: master ? name(master.seat) : '系统', agents: list.filter((r) => !r.master).map((r) => name(r.seat)).join('、') }
}
const teams = computed(() => ([0, 1] as Team[]).map((team) => ({ team, left: remaining(s.value, team), ...roster(team) })))

// ---------------- 翻牌：先选中，再点一次确认 ----------------
const armed = ref<number | null>(null)
watch([() => s.value.history.length, canFlip], () => { armed.value = null })
const myMarks = computed(() => (props.session.mySeat === null ? [] : s.value.marks[props.session.mySeat] ?? []))
const markers = computed(() => s.value.words.map((_, at) => s.value.marks.flatMap((list, seat) => (list.includes(at) ? [{ seat, mine: seat === props.session.mySeat, tag: name(seat).slice(0, 1) }] : []))))
function tap(at: number) {
  if (s.value.open[at] || !canFlip.value || props.session.busy) return
  if (armed.value !== at) { armed.value = at; play('tick'); return }
  flip()
}
function flip() { if (armed.value !== null) props.session.dispatch({ type: 'flip', at: armed.value }); armed.value = null }
function mark() { if (armed.value !== null) props.session.dispatch({ type: 'mark', at: armed.value }) }

// ---------------- 队长出线索 ----------------
const word = ref('')
const count = ref(2)
const problem = computed(() => (word.value.trim() ? clueProblem(s.value, word.value.trim(), count.value) : null))
function step(delta: number) {
  // 顺序：0 … 9 → 无限
  const at = count.value === UNLIMITED ? 10 : count.value
  const next = Math.min(10, Math.max(0, at + delta))
  count.value = next === 10 ? UNLIMITED : next
  play('tick')
}
function send() {
  if (!canClue.value || !word.value.trim() || problem.value || props.session.busy) return
  props.session.dispatch({ type: 'clue', word: word.value.trim(), count: count.value })
}
watch(canClue, (on) => { if (on) { word.value = ''; count.value = 2 } })

// ---------------- 动效与音效 ----------------
const doom = ref(false)
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(ms: number, fn: () => void) { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))
props.session.onEvents((events) => {
  for (const e of events) {
    if (e.type === 'clue') play('stamp')
    if (e.type === 'mark') play('pop')
    if (e.type === 'flip') {
      play('card')
      vibrate(10)
      if (e.color === ASSASSIN) later(200, () => { play('alarm'); vibrate([60, 40, 60]); doom.value = true; later(720, () => { doom.value = false }) })
      else if (e.color === e.team) later(260, () => play('combo', 9 - remaining(s.value, e.team as Team)))
      else later(260, () => play(e.color === 2 ? 'wood' : 'error'))
    }
  }
})

const countText = (n: number) => (n === UNLIMITED ? '∞' : String(n))
const guesses = computed(() => (s.value.left === UNLIMITED ? '不限次数' : `还能翻 ${s.value.left} 张`))
const hint = computed(() => {
  const team = TEAM_NAME[s.value.turn]
  if (over.value) return s.value.reason
  if (s.value.phase === 'clue') {
    if (canClue.value) return '轮到你出线索：一个词，加上相关的张数'
    const seat = clueGiver(s.value)
    return seat === null || s.value.auto[s.value.turn] ? `系统正在为${team}想线索…` : `等${team}队长 ${name(seat)} 出线索`
  }
  if (canFlip.value) return armed.value !== null ? `再点一次翻开「${s.value.words[armed.value]}」` : '轮到你猜：点一张词卡选中'
  if (myTeamTurn.value) return '队员正在猜，队长不能提示哦'
  return `${team}正在猜`
})
const identity = computed(() => (me.value ? `你是${TEAM_NAME[me.value.team]}${me.value.master ? '队长' : '队员'}` : props.session.mode === 'replay' ? '复盘视角：显示全部身份' : '观战中'))
const history = computed(() => s.value.history.map((h, i) => ({ ...h, i })).reverse())
/** 翻开后的人物图：红蓝各三张轮换，路人和刺客各一张 */
const agentOf = (color: number, at: number) => `codenames/agents/${color === 0 ? `red-${(at % 3) + 1}` : color === 1 ? `blue-${(at % 3) + 1}` : color === 2 ? 'civil' : 'assassin'}`
</script>

<template>
  <div class="cn" :class="{ doom }">
    <div class="scene">
      <header class="top">
        <div v-for="t in teams" :key="t.team" class="team" :class="[`t${t.team}`, { on: s.turn === t.team && !over, won: s.winner === t.team }]">
          <b class="num left">{{ t.left }}</b>
          <span class="who"><strong>{{ TEAM_NAME[t.team] }}</strong><small>队长 {{ t.master }}</small><small v-if="t.agents" class="agents">队员 {{ t.agents }}</small></span>
        </div>
        <div class="clue" data-tour="step-2" :class="over ? '' : `c${s.turn}`" aria-live="polite">
          <template v-if="clue"><strong :key="s.history.length" class="word">{{ clue.word }}<i class="num">{{ countText(clue.count) }}</i></strong><small>{{ guesses }}</small></template>
          <template v-else-if="over"><strong class="word">{{ TEAM_NAME[s.winner!] }}获胜</strong></template>
          <template v-else><span class="dots" aria-hidden="true"><i /><i /><i /></span><small>{{ TEAM_NAME[s.turn] }}出线索</small></template>
        </div>
      </header>

      <div class="board" data-tour="step-1" role="group" aria-label="词卡">
        <button
          v-for="(w, at) in s.words" :key="w" type="button" class="cell"
          :class="[s.key[at] !== null ? `k${s.key[at]}` : '', { open: s.open[at], hint: s.key[at] !== null && !s.open[at], armed: armed === at, can: canFlip && !s.open[at] }]"
          :aria-label="`${w}${s.key[at] === null ? '' : `，${['红队', '蓝队', '路人', '刺客'][s.key[at]!]}${s.open[at] ? '，已翻开' : ''}`}`"
          :aria-pressed="canFlip && !s.open[at] ? armed === at : undefined" :tabindex="s.open[at] ? -1 : 0" @click="tap(at)"
        >
          <span class="inner">
            <span class="face front"><AssetImage src="codenames/front-paper" class="paper" /><span class="label">{{ w }}</span><Skull v-if="s.key[at] === 3 && !s.open[at]" class="omen" :size="15" /></span>
            <span class="face back">
              <AssetImage v-if="s.open[at]" class="agent" :src="agentOf(s.key[at]!, at)"><template #fallback><svg viewBox="0 0 48 40" aria-hidden="true">
                <template v-if="s.key[at] === 3"><path d="M24 4c-9 0-15 6-15 14 0 5 2 8 5 10v5h20v-5c3-2 5-5 5-10 0-8-6-14-15-14z" fill="#e9e4da" /><circle cx="18" cy="19" r="4" fill="#17151a" /><circle cx="30" cy="19" r="4" fill="#17151a" /><path d="M24 24l-2 4h4zM20 33v-3M24 33v-3M28 33v-3" fill="#17151a" stroke="#17151a" stroke-width="1.4" /></template>
                <template v-else-if="s.key[at] === 2"><circle cx="24" cy="15" r="7" fill="#7d6a4a" /><path d="M10 38c1-9 7-13 14-13s13 4 14 13z" fill="#7d6a4a" /></template>
                <template v-else><path d="M11 15h26c-3-2-5-3-6-3L29 4H19l-2 8c-1 0-3 1-6 3z" fill="#fff" fill-opacity=".92" /><path d="M17 16h14c0 5-3 9-7 9s-7-4-7-9z" fill="#fff" fill-opacity=".7" /><path d="M9 38c1-8 6-11 10-12l5 6 5-6c4 1 9 4 10 12z" fill="#fff" fill-opacity=".92" /></template>
              </svg></template></AssetImage>
              <span class="label">{{ w }}</span>
            </span>
          </span>
          <span v-if="markers[at]!.length" class="marks"><i v-for="m in markers[at]" :key="m.seat" :class="{ mine: m.mine }">{{ m.tag }}</i></span>
        </button>
      </div>

      <footer class="foot" data-tour="step-3">
        <p class="tip"><em :class="me ? `t${me.team}` : ''">{{ identity }}</em><span>{{ hint }}</span></p>
        <form v-if="canClue" class="give" @submit.prevent="send">
          <input v-model="word" class="input" maxlength="20" placeholder="线索词" aria-label="线索词" autocomplete="off" enterkeyhint="send" />
          <div class="count" role="group" aria-label="相关张数">
            <button type="button" aria-label="减少" :disabled="count === 0" @click="step(-1)"><Minus :size="17" /></button>
            <b class="num"><InfinityIcon v-if="count === UNLIMITED" :size="20" /><template v-else>{{ count }}</template></b>
            <button type="button" aria-label="增加" :disabled="count === UNLIMITED" @click="step(1)"><Plus :size="17" /></button>
          </div>
          <UiButton type="submit" variant="primary" :disabled="!word.trim() || !!problem || session.busy"><Send :size="16" />给出</UiButton>
          <small v-if="problem" class="problem">{{ problem }}</small>
        </form>
        <div v-else-if="canFlip" class="give guess">
          <UiButton :disabled="armed === null || session.busy" @click="mark"><Bookmark :size="16" />{{ armed !== null && myMarks.includes(armed) ? '取消标记' : '标记' }}</UiButton>
          <UiButton variant="primary" :disabled="armed === null || session.busy" @click="flip">翻开{{ armed === null ? '' : `「${s.words[armed]}」` }}</UiButton>
          <UiButton variant="ghost" :disabled="!clue?.picks.length || session.busy" :title="clue?.picks.length ? undefined : '每轮至少翻一张'" @click="session.dispatch({ type: 'stop' })">收手</UiButton>
        </div>
        <p v-else-if="sees && !over" class="legend"><i class="k0" />红队<i class="k1" />蓝队<i class="k2" />路人<i class="k3" />刺客<span>色条是身份提示，翻面才算猜出</span></p>
      </footer>
    </div>

    <aside class="log" aria-label="线索历史">
      <h3>线索记录</h3>
      <p v-if="!history.length" class="none">还没有线索</p>
      <ol>
        <li v-for="h in history" :key="h.i" :class="`t${h.team}`">
          <b>{{ h.word }} <span class="num">{{ countText(h.count) }}</span></b>
          <span class="picks"><i v-for="p in h.picks" :key="p.at" :class="`k${p.color}`">{{ s.words[p.at] }}</i></span>
        </li>
      </ol>
    </aside>
  </div>
</template>

<style scoped>
.cn { --red: #c8402f; --blue: #2d62b8; --man: #cdb68c; --kill: #1d1b21; --card-a: #fdfdfb; --card-b: #ebeef3; --card-line: #c7d0dd; --card-ink: #1e293b; --omen: #1d1b21; --hatch: #0f172a08; position: relative; display: flex; gap: 14px; height: 100%; padding: 6px 12px max(10px, env(safe-area-inset-bottom)); container-type: size; overflow: hidden; }
.cn::after { content: ''; position: absolute; inset: 0; z-index: 5; pointer-events: none; opacity: 0; background: radial-gradient(circle, #5a060900 20%, #7a0a0fcc 100%), #4a050855; }
.doom::after { animation: doom .72s ease-out; }
.doom .scene { animation: quake .5s ease-out; }
@keyframes doom { 0% { opacity: 0; } 18%, 55% { opacity: 1; } 36% { opacity: .55; } 100% { opacity: 0; } }
@keyframes quake { 15% { transform: translate(-7px, 3px) rotate(-.4deg); } 32% { transform: translate(6px, -4px) rotate(.4deg); } 50% { transform: translate(-4px, 2px); } 70% { transform: translate(3px, -1px); } }
.scene { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }

.top { flex: none; display: grid; grid-template-columns: 1fr minmax(0, 1.25fr) 1fr; gap: 10px; width: 100%; max-width: 940px; }
.team { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 8px 14px; border: 2px solid transparent; border-radius: 16px; background: var(--surface-2); transition: border-color .25s, background-color .25s; }
.team.t0 { grid-column: 1; grid-row: 1; }
.team.t1 { grid-column: 3; grid-row: 1; flex-direction: row-reverse; text-align: right; }
.t0 { --c: var(--red); }
.t1 { --c: var(--blue); }
[data-theme='dark'] .t0 { --c: #ff8574; }
[data-theme='dark'] .t1 { --c: #86b0ff; }
.team.on { border-color: var(--c); background: color-mix(in srgb, var(--c) 9%, var(--surface)); }
.team.won { border-color: var(--c); background: color-mix(in srgb, var(--c) 18%, var(--surface)); }
.left { font-size: 34px; line-height: 1; font-weight: 750; color: var(--c); }
.who { min-width: 0; display: grid; }
.who strong { color: var(--text-h); font-size: 15px; line-height: 1.4; }
.who small { overflow: hidden; font-size: 12px; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.clue { display: grid; align-content: center; justify-items: center; min-width: 0; min-height: 64px; padding: 6px 10px; border-radius: 16px; background: var(--surface-3); text-align: center; }
.clue.c0 { background: var(--red); --on: #fff; }
.clue.c1 { background: var(--blue); --on: #fff; }
.word { display: flex; align-items: center; gap: 10px; max-width: 100%; color: var(--on, var(--text-h)); font-size: clamp(19px, 3.4cqw, 28px); font-weight: 750; line-height: 1.25; overflow-wrap: anywhere; animation: pop .34s var(--ease-spring); }
.word i { flex: none; display: grid; place-items: center; min-width: 1.4em; height: 1.4em; border-radius: 9px; background: #fff; color: #1b1c20; font-size: .82em; font-style: normal; }
.clue small { font-size: 12.5px; color: var(--on, var(--text)); }
@keyframes pop { from { transform: scale(.6); opacity: 0; } }
.dots { display: flex; gap: 6px; height: 26px; align-items: center; }
.dots i { width: 8px; height: 8px; border-radius: 50%; background: var(--on, var(--text)); animation: blink 1s infinite alternate; }
.dots i:nth-child(2) { animation-delay: .2s; }
.dots i:nth-child(3) { animation-delay: .4s; }
@keyframes blink { from { opacity: .25; } }

.board { flex: 1; min-height: 0; display: grid; grid-template: repeat(5, minmax(0, 1fr)) / repeat(5, minmax(0, 1fr)); gap: clamp(5px, 1cqw, 10px); width: 100%; max-width: 940px; max-height: 640px; }
.cell { position: relative; padding: 0; border: 0; background: none; perspective: 700px; cursor: default; }
.cell.can { cursor: pointer; }
.inner { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .34s var(--ease-spring); }
.open .inner { transform: rotateY(180deg); }
.face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 11px; overflow: hidden; backface-visibility: hidden; -webkit-backface-visibility: hidden; box-shadow: 0 1px 2px #0003, 0 3px 8px #0002; }
.front { background: repeating-linear-gradient(135deg, var(--hatch) 0 1px, transparent 1px 7px), linear-gradient(168deg, var(--card-a), var(--card-b)); color: var(--card-ink); border: 1px solid var(--card-line); }
.front .label { position: relative; }
/* 纸纹只作质感叠加，不能盖住队长看的身份色条 */
.paper { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .4; mix-blend-mode: multiply; }
[data-theme='dark'] .paper { opacity: .22; mix-blend-mode: soft-light; }
/* 夜间换成深灰蓝的机密档案卡 */
[data-theme='dark'] .cn { --card-a: #1c2538; --card-b: #141c2c; --card-line: #33415c; --card-ink: #e3e9f4; --omen: #ff9d94; --hatch: #ffffff08; }
.back { transform: rotateY(180deg); grid-template-rows: minmax(0, 1fr) auto; padding: 4px 2px 5px; }
.back svg, .agent { width: 100%; height: 100%; min-height: 0; object-fit: cover; border-radius: 7px; }
.label { font-size: clamp(16px, 2.7cqw, 25px); font-weight: 700; letter-spacing: .02em; line-height: 1.2; white-space: nowrap; }
.back .label { font-size: clamp(12px, 1.7cqw, 16px); font-weight: 600; opacity: .95; }
.k0 .back { background: linear-gradient(160deg, #d9523f, #ad3022); color: #fff; }
.k1 .back { background: linear-gradient(160deg, #3f77d1, #1f4c97); color: #fff; }
.k2 .back { background: linear-gradient(160deg, #dccaa4, #c0a878); color: #4a3c22; }
.k3 .back { background: linear-gradient(160deg, #35313c, #0f0e12); color: #f1ece2; }
/* 队长提示：卡面仍是纸色正面，只加底部色条和淡染 */
.hint .front { --k: var(--man); background: linear-gradient(0deg, var(--k) 0 7px, color-mix(in srgb, var(--k) 20%, var(--card-a)) 7px); border-color: var(--k); padding-bottom: 6px; }
.hint.k0 .front { --k: var(--red); }
.hint.k1 .front { --k: var(--blue); }
.hint.k2 .front { background: linear-gradient(0deg, #b59c6c 0 7px, var(--card-a) 7px); }
.hint.k3 .front { --k: var(--kill); background: linear-gradient(0deg, var(--k) 0 7px, #bdb7bf 7px); }
[data-theme='dark'] .hint.k0 .front { --k: #e2604e; } [data-theme='dark'] .hint.k1 .front { --k: #5a8fe6; }
[data-theme='dark'] .hint.k3 .front { background: linear-gradient(0deg, #ff9d94 0 7px, #0b0a0f 7px); border-color: #ff9d9480; }
.omen { position: absolute; top: 4px; right: 4px; color: var(--omen); }
.can:hover .front { filter: brightness(1.04); box-shadow: 0 2px 4px #0003, 0 8px 18px #0003; }
.armed { z-index: 2; }
.armed .inner { transform: translateY(-3px) scale(1.05); }
.armed .front { outline: 3px solid var(--accent); outline-offset: 0; }
.marks { position: absolute; z-index: 3; top: -5px; left: -3px; display: flex; pointer-events: none; }
.marks i { display: grid; place-items: center; width: 21px; height: 21px; margin-right: -5px; border: 2px solid #fff; border-radius: 50%; background: #5b6472; color: #fff; font-size: 11px; font-style: normal; font-weight: 700; animation: pop .34s var(--ease-spring); }
.marks .mine { background: #6366f1; }

.foot { flex: none; display: grid; justify-items: center; gap: 8px; width: 100%; max-width: 940px; min-height: 84px; align-content: start; }
.tip { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 10px; font-size: 15px; line-height: 1.45; color: var(--text-h); text-align: center; }
.tip em { padding: 1px 9px; border-radius: 8px; background: color-mix(in srgb, var(--c, var(--text)) 14%, transparent); color: var(--c, var(--text)); font-size: 13px; font-style: normal; font-weight: 650; }
.give { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; width: 100%; }
.give .input { flex: 1 1 120px; width: auto; max-width: 260px; min-width: 0; }
.count { display: flex; align-items: center; border: 1px solid var(--border); border-radius: var(--radius-ctl); background: var(--surface); }
.count button { display: grid; place-items: center; width: 40px; height: 42px; border: 0; background: none; color: var(--text-h); }
.count button:disabled { opacity: .3; }
.count b { display: grid; place-items: center; width: 26px; font-size: 19px; color: var(--text-h); }
.problem { flex-basis: 100%; text-align: center; color: var(--danger); font-size: 13px; }
.legend { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 6px; font-size: 13px; }
.legend i { width: 14px; height: 14px; border-radius: 4px; margin-left: 6px; }
.legend i.k0 { background: var(--red); } .legend i.k1 { background: var(--blue); } .legend i.k2 { background: #b59c6c; } .legend i.k3 { background: var(--kill); box-shadow: 0 0 0 1px var(--border-strong); }
.legend span { margin-left: 8px; color: var(--text-faint); }

.log { flex: none; width: 216px; display: flex; flex-direction: column; min-height: 0; padding: 12px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
.log h3 { margin-bottom: 8px; font-size: 14px; }
.none { font-size: 13px; color: var(--text-faint); }
.log ol { display: grid; gap: 7px; margin: 0; padding: 0; overflow-y: auto; list-style: none; align-content: start; }
.log li { padding: 6px 9px; border-left: 4px solid var(--c); border-radius: 8px; background: var(--surface-2); }
.log b { font-size: 14.5px; color: var(--text-h); }
.log b span { margin-left: 2px; color: var(--c); }
.picks { display: flex; flex-wrap: wrap; gap: 4px; }
.picks i { padding: 0 6px; border-radius: 6px; color: #fff; font-size: 12px; font-style: normal; line-height: 1.6; }
.picks .k0 { background: var(--red); } .picks .k1 { background: var(--blue); } .picks .k2 { background: var(--man); color: #3a2f1b; } .picks .k3 { background: var(--kill); box-shadow: 0 0 0 1px #6a6472; }

/* 窄屏：历史压成底部一条横向滚动 */
@container (max-width: 759px) {
  .scene { gap: 8px; }
  .top { grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px; }
  .team { gap: 7px; padding: 6px 9px; }
  .who small { display: none; }
  .who strong { font-size: 12.5px; }
  .left { font-size: 27px; }
  .clue { min-height: 56px; }
  .label { font-size: clamp(16px, 5.1cqw, 24px); letter-spacing: 0; }
  .back .label { font-size: clamp(12px, 3.5cqw, 15px); }
}
@container (max-width: 759px) and (orientation: portrait) {
  .scene { padding-bottom: 54px; }
  .board { max-height: 132cqw; }
  .log { position: absolute; left: 8px; right: 8px; bottom: max(6px, env(safe-area-inset-bottom)); width: auto; height: 48px; padding: 0; border: 0; background: none; }
  .log h3 { display: none; }
  .log ol { display: flex; gap: 6px; height: 100%; overflow: auto hidden; scrollbar-width: none; }
  .log li { flex: none; padding: 3px 9px; background: var(--surface); }
  .log b { display: block; font-size: 13px; line-height: 1.5; }
  .picks { flex-wrap: nowrap; min-height: 18px; }
  .picks i { font-size: 11px; }
}
/* 手机横屏：操作放到右侧，棋盘用满高度 */
@container (max-height: 460px) and (orientation: landscape) {
  .scene { display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) 236px; gap: 6px 10px; align-items: start; }
  .board { grid-area: 1 / 1 / 3 / 2; height: 100%; gap: 5px; }
  .top { grid-area: 1 / 2; grid-template-columns: 1fr 1fr; }
  .team.t1 { grid-column: 2; }
  .clue { grid-column: 1 / 3; min-height: 50px; }
  .foot { grid-area: 2 / 2; gap: 6px; }
  .tip { font-size: 14px; }
  .guess { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .guess > :nth-child(2) { grid-column: 1 / 3; order: -1; }
  .who small { display: none; }
  .label { font-size: clamp(14px, 2.4cqw, 20px); }
  .back svg { display: none; }
  .back { grid-template-rows: 1fr; }
  .log { display: none; }
}
</style>
