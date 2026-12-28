<script setup lang="ts">
import { Eye, EyeOff, SendHorizontal } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getUndercoverWords } from '../../api/party'
import UserAvatar from '../../components/common/UserAvatar.vue'
import { vAnchor } from '../social/anchor'
import UiButton from '../../components/ui/UiButton.vue'
import { useNow } from '../../composables/useCountdown'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { candidates, ROLE_NAME, speaker, type UndercoverAction, type UndercoverState } from './engine'
import { pickPair } from './words'

const props = defineProps<{ session: GameSession<UndercoverState, UndercoverAction>; conn: RoomConnection | null }>()
const s = computed(() => props.session.state)
const me = computed(() => props.session.mySeat)
/** 被管理员禁言了：名单在房间信息里，到期或解除时服务端会重新发 */
const gagged = computed(() => !!props.conn?.room.info?.gagged?.includes(props.conn!.room.you))
const nameOf = (seat: number | null) => (seat === null ? '' : props.session.players[seat]?.name ?? '')
const now = useNow(() => tableNow(props.session, props.conn) - Date.now())
const seconds = computed(() => Math.max(0, Math.ceil((s.value.endsAt - now.value) / 1000)))
const talking = computed(() => speaker(s.value))
const shown = ref(false)
const text = ref('')
const choice = ref<number | null>(null)
/** 我是刚被投出的白板，还能猜一次平民词 */
const guessing = computed(() => s.value.phase === 'guess' && s.value.out?.seat === me.value && props.session.mode !== 'replay')
const canVote = computed(() => s.value.phase === 'vote' && me.value !== null && !!s.value.alive[me.value] && s.value.votes[me.value] === null)
const lastSay = (seat: number) => s.value.says.filter((x) => x.seat === seat).at(-1)
const roundSays = (seat: number) => s.value.says.filter((x) => x.seat === seat)

// 联机只消费本席的词，词对由裁判按独立随机数抽取。
const USED = 'afu_undercover_used'
const dealer = computed(() => {
  const online = props.session.players.filter((p) => p.kind === 'human' && p.connected && !p.autopilot)
  return (online.find((p) => p.id === props.conn?.room.info?.host) ?? online[0])?.seat ?? null
})
let dealing = false
async function deal() {
  if (props.session.mode !== 'local' || s.value.phase !== 'deal' || me.value === null || me.value !== dealer.value || dealing) return
  dealing = true
  let used: string[] = []
  try { used = JSON.parse(localStorage.getItem(USED) ?? '[]') } catch { /* 首次使用 */ }
  const { theme, llm } = s.value.options
  let [civilian, undercover] = pickPair(Math.random, theme, used)
  // 房规里打开了「AI 现编词语」才去问大模型，失败就用上面这对
  if (llm) try { ({ civilian, undercover } = await getUndercoverWords(theme, used)) } catch { /* 用内置词库 */ }
  dealing = false
  if (s.value.phase !== 'deal') return
  props.session.dispatch({ type: 'words', civilian, undercover })
  try { localStorage.setItem(USED, JSON.stringify([...used, civilian, undercover].slice(-60))) } catch { /* 不影响本局 */ }
}
onMounted(deal)
watch(dealer, () => { void deal() })
watch(() => s.value.phase, (phase) => { choice.value = null; if (phase === 'vote') play('alarm') })
// 平票加赛还是投票环节，但能选的人变了
watch(() => JSON.stringify(s.value.tie), () => { choice.value = null })
watch(() => s.value.mine, (word) => { if (word !== null) { shown.value = true; play('card') } })

// 投票揭示：先亮出局的人，再翻开身份
const verdict = ref<{ seat: number | null; key: number } | null>(null)
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))
function reveal(seat: number | null) {
  verdict.value = { seat, key: Date.now() }
  if (seat !== null) later(() => play('stamp'), 900)
  later(() => play(seat === null ? 'slide' : s.value.out?.role === 'civilian' ? 'lose' : 'success'), 1000)
  later(() => { verdict.value = null }, 3000)
}
props.session.onEvents((events) => {
  for (const e of events) {
    if (e.type === 'say') play('pop')
    if (e.type === 'vote') play('stamp')
    if (e.type === 'tie') play('error')
    if (e.type === 'guess') play(e.hit ? 'success' : 'error')
    if (e.type === 'out') { play('alarm'); vibrate(40); reveal(e.seat ?? null) }
  }
})
const length = computed(() => [...text.value.trim()].length)
const overLimit = computed(() => !!s.value.options.xSayLimit && length.value > s.value.options.xSayLimit)
function say() {
  if (overLimit.value) return
  const value = text.value.trim()
  if (!value) return
  // 引擎也会挡，但那要等一个来回；先在这里比对，写好的话留着改
  if (s.value.mine && value.includes(s.value.mine)) { toast.error('描述里不能出现你的词'); return }
  props.session.dispatch({ type: 'say', text: value })
}
function guess() { if (text.value.trim()) props.session.dispatch({ type: 'guess', text: text.value.trim() }) }
// 说出去了、轮到别人了才清空：被退回时还能接着改
watch(() => talking.value === me.value || guessing.value, (mine) => { if (!mine) text.value = '' })
const hint = computed(() => {
  const x = s.value
  if (x.phase === 'deal') {
    if (props.session.mode !== 'local') return '正在发词'
    return x.options.llm ? 'AI 正在现编词语' : '正在发词'
  }
  if (x.phase === 'describe') return talking.value === me.value ? '轮到你了，用一句话描述你的词' : `${nameOf(talking.value)}正在描述`
  if (x.phase === 'vote') return x.tie ? `${x.tie.map(nameOf).join('、')}平票，再投一次` : canVote.value ? '谁最可疑？选一个人投票' : '等其他人投票'
  if (x.phase === 'guess') return guessing.value ? '你被投出去了，还能猜一次平民词，猜中就独赢' : `${nameOf(x.out!.seat)}是白板，正在猜平民词`
  if (x.phase === 'reveal' && x.guess) return x.guess.hit ? `${nameOf(x.guess.seat)}猜中了平民词，白板独赢` : x.guess.text ? `${nameOf(x.guess.seat)}猜的是「${x.guess.text}」，没猜中` : `${nameOf(x.guess.seat)}是白板，没有猜`
  if (x.phase === 'reveal') return x.out ? `${nameOf(x.out.seat)}出局，身份是${ROLE_NAME[x.out.role]}` : '又平票了，这一轮没有人出局'
  if (x.phase === 'over' && !x.winner) return '过半玩家同意和局'
  if (x.winner === 'blank') return '白板猜中了平民词，独自获胜'
  if (x.winner === 'civilian') return x.roles.includes('blank') ? '卧底和白板全部出局，平民获胜' : '卧底全部出局，平民获胜'
  const last = (['undercover', 'blank'] as const).filter((role) => x.roles.some((r, i) => r === role && x.alive[i]))
  return `${last.map((role) => ROLE_NAME[role]).join('和')}藏到了最后`
})
</script>

<template>
  <div class="undercover">
    <div class="status" data-tour="step-3"><strong>{{ hint }}<small v-if="s.phase === 'describe' && s.options.xRevealTogether"> · 一起揭句</small></strong><span v-if="s.phase !== 'over'" class="num" :class="{ hurry: seconds <= 10 }">{{ seconds }}</span></div>

    <ul class="players" data-tour="step-2">
      <li v-for="(p, i) in session.players" :key="p.seat">
        <button
          type="button" :disabled="!canVote || i === me || !candidates(s).includes(i)" :aria-pressed="choice === i"
          :class="{ dead: !s.alive[i], talking: talking === i, picked: choice === i, votable: canVote && i !== me && candidates(s).includes(i) }" @click="choice = i; play('tick')"
        >
          <span class="who"><UserAvatar v-anchor.main="p.id" role="user" :avatar-url="p.avatar" :size="34" /><b>{{ p.name }}<small v-if="i === me">你</small></b>
            <em v-if="s.roles[i]" :class="s.roles[i]!">{{ ROLE_NAME[s.roles[i]!] }}</em>
            <i v-else-if="s.phase === 'vote' && s.votes[i] !== null" class="voted">已投</i></span>
          <span v-for="x in roundSays(i).slice(0, -1)" :key="x.round" class="old">{{ x.text }}</span>
          <span v-if="lastSay(i)" class="say">{{ lastSay(i)!.text }}</span>
          <span v-else class="say wait">{{ talking === i ? '正在想…' : s.alive[i] ? '还没说' : '' }}</span>
          <span v-if="(s.phase === 'reveal' || s.phase === 'guess' || s.tie) && s.tally[i]" class="tally num"><i v-for="n in s.tally[i]" :key="n" :style="{ animationDelay: `${n * 0.12}s` }" />{{ s.tally[i] }} 票</span>
        </button>
      </li>
    </ul>

    <div class="dock">
      <button v-if="me !== null && s.mine !== null" type="button" class="secret press" data-tour="step-1" :class="{ shown }" :aria-label="shown ? '盖住词卡' : '查看词卡'" @click="shown = !shown; play('card')">
        <small>你的词</small><strong>{{ shown ? s.mine || '你是白板' : '点开看' }}</strong><component :is="shown ? EyeOff : Eye" :size="17" />
      </button>
      <p v-if="s.words" class="words">平民词 <b>{{ s.words.civilian }}</b>，卧底词 <b>{{ s.words.undercover }}</b></p>
      <div v-if="gagged && s.phase === 'describe' && talking === me && session.mode !== 'replay'" class="ballot"><p class="hush">禁言中，不能打字</p><UiButton variant="primary" :disabled="session.busy" @click="session.dispatch({ type: 'say', text: '（禁言中，没有发言）' })">跳过发言</UiButton></div>
      <form v-else-if="s.phase === 'describe' && talking === me && session.mode !== 'replay'" @submit.prevent="say"><input v-model="text" class="input" maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="别太直白，也别太离谱" aria-label="描述" :aria-invalid="overLimit" /><small v-if="s.options.xSayLimit" class="num" :class="{ hurry: overLimit }">{{ length }}/{{ s.options.xSayLimit }}</small><UiButton type="submit" variant="primary" :disabled="!text.trim() || overLimit || session.busy"><SendHorizontal :size="17" />说</UiButton></form>
      <div v-if="guessing && gagged" class="ballot"><p class="hush">禁言中，不能打字</p><UiButton :disabled="session.busy" @click="session.dispatch({ type: 'pass' })">不猜了</UiButton></div>
      <form v-else-if="guessing" data-act="guess" @submit.prevent="guess"><input v-model="text" class="input" maxlength="8" autocomplete="off" enterkeyhint="send" placeholder="平民的词是什么" aria-label="猜平民词" /><UiButton type="submit" variant="primary" :disabled="!text.trim() || session.busy">猜</UiButton><UiButton :disabled="session.busy" @click="session.dispatch({ type: 'pass' })">不猜了</UiButton></form>
      <div v-if="canVote" class="ballot"><UiButton v-if="(s.idleRounds ?? 0) >= 3" :disabled="session.busy" @click="session.dispatch({ type: 'vote', target: -3 })">同意和局</UiButton><UiButton @click="session.dispatch({ type: 'vote', target: -1 })">弃票</UiButton><UiButton variant="primary" :disabled="choice === null || session.busy" @click="session.dispatch({ type: 'vote', target: choice! })">{{ choice === null ? '先选一个人' : `投给 ${nameOf(choice)}` }}</UiButton></div>
    </div>

    <Transition name="verdict"><div v-if="verdict" :key="verdict.key" class="verdict" aria-hidden="true"><div class="plate">
      <template v-if="verdict.seat !== null"><small>{{ s.tally[verdict.seat] }} 票，出局的是</small><UserAvatar role="user" :avatar-url="session.players[verdict.seat]?.avatar" :size="72" /><strong>{{ nameOf(verdict.seat) }}</strong>
        <span class="turn"><i>?</i><b v-if="s.roles[verdict.seat]" :class="s.roles[verdict.seat]!">{{ ROLE_NAME[s.roles[verdict.seat]!] }}</b></span></template>
      <strong v-else>没有人出局</strong></div></div></Transition>
  </div>
</template>

<style scoped>
.undercover { position: relative; display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: 940px; margin: 0 auto; padding: 8px 16px 16px; }
.status { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; }
.status strong { font-size: clamp(17px, 2.4vw, 21px); color: var(--text-h); line-height: 1.35; }
.status span { flex: none; min-width: 44px; padding: 4px 10px; border-radius: 99px; background: var(--surface-3); color: var(--text-h); font-weight: 700; text-align: center; }
.status .hurry { background: var(--danger); color: var(--surface); }
.players { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); align-content: start; gap: 10px; margin: 0; padding: 2px; overflow: auto; list-style: none; }
.players button { position: relative; display: grid; gap: 6px; align-content: start; width: 100%; height: 100%; min-height: 104px; padding: 12px 14px; border: 1.5px solid var(--border); border-radius: 18px; background: var(--surface); text-align: left; transition: transform .34s var(--ease-spring), border-color .15s, box-shadow .15s; }
.players .talking { border-color: var(--hue); box-shadow: 0 0 0 3px color-mix(in srgb, var(--hue) 18%, transparent); }
.players .votable { border-color: var(--border-strong); cursor: pointer; }
.players .votable:hover { transform: translateY(-2px); }
.players .picked { border-color: var(--danger); box-shadow: 0 0 0 3px color-mix(in srgb, var(--danger) 22%, transparent); }
.players .dead { opacity: .62; background: var(--surface-2); filter: grayscale(.8); transition: opacity .6s .9s, filter .6s .9s, background-color .6s .9s; }
.who { display: flex; align-items: center; gap: 9px; }
.who b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }
.who small { margin-left: 6px; font-size: 12px; font-weight: 400; color: var(--text-faint); }
.who em, .who i { flex: none; padding: 1px 8px; border-radius: 99px; font-size: 12px; font-style: normal; background: var(--surface-3); }
.who .undercover, .who .blank { display: inline; width: auto; height: auto; min-height: 0; margin: 0; padding: 1px 8px; background: var(--danger); color: var(--surface); }
.who .voted { color: var(--success); }
.say { font-size: 15px; line-height: 1.45; color: var(--text-h); overflow-wrap: anywhere; }
.old { font-size: 12.5px; line-height: 1.4; color: var(--text-faint); overflow-wrap: anywhere; }
.wait { color: var(--text-faint); font-size: 14px; }
.tally { position: absolute; right: 12px; bottom: 10px; display: flex; align-items: center; gap: 3px; font-weight: 700; color: var(--danger); }
.tally i { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); animation: ballot .34s var(--ease-spring) backwards; } .tally i:last-of-type { margin-right: 5px; }
@keyframes ballot { from { opacity: 0; transform: translateY(-14px) scale(1.8); } }
.verdict { position: absolute; z-index: 10; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--canvas) 62%, transparent); backdrop-filter: blur(5px); pointer-events: none; }
.plate { display: grid; justify-items: center; gap: 8px; min-width: 240px; padding: 26px 34px; border: 1px solid var(--border-strong); border-radius: 24px; background: var(--surface); box-shadow: var(--shadow-3); animation: arrive .5s var(--ease-spring) both; } .plate strong { font-size: 24px; color: var(--text-h); }
@keyframes arrive { from { opacity: 0; transform: translateY(40px) scale(.8); } }
.turn { position: relative; display: grid; place-items: center; min-width: 108px; height: 42px; perspective: 500px; } .turn > * { grid-area: 1 / 1; display: grid; place-items: center; width: 100%; height: 100%; border-radius: 13px; font-size: 18px; font-style: normal; font-weight: 700; backface-visibility: hidden; }
.turn i { background: var(--surface-3); color: var(--text); animation: hide-side .5s .85s ease-in both; } .turn b { background: #2d7353; color: #fffdf7; animation: show-side .5s .85s ease-out both; } .turn .undercover { display: grid; padding: 0; margin: 0; max-width: none; min-height: 0; background: #d94a2b; } .turn .blank { background: #7a6d5f; }
@keyframes hide-side { to { transform: rotateY(180deg); } } @keyframes show-side { from { transform: rotateY(-180deg); } }
.verdict-enter-active, .verdict-leave-active { transition: opacity .25s; } .verdict-enter-from, .verdict-leave-to { opacity: 0; }
.dock { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.secret { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 18px; border: 0; border-radius: 16px; background: var(--hue); color: #fff; }
.secret small { opacity: .8; font-size: 13px; }
.secret strong { min-width: 74px; font-size: 21px; }
.secret:not(.shown) { background: repeating-linear-gradient(45deg, var(--hue) 0 8px, color-mix(in srgb, var(--hue) 86%, #000) 8px 16px); }
.secret:not(.shown) strong { font-size: 16px; font-weight: 500; }
.words { font-size: 15px; } .words b { color: var(--text-h); }
form { flex: 1; min-width: 240px; display: flex; gap: 8px; }
.ballot { display: flex; gap: 8px; margin-left: auto; } .hush { align-self: center; margin-right: 6px; font-size: 14px; color: var(--text-faint); }
@media (max-width: 640px) { .undercover { padding-inline: 12px; } .players { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .players button { min-height: 96px; padding: 10px; } .who { gap: 7px; } .secret { flex: 1 1 100%; justify-content: space-between; min-height: 50px; } form, .ballot { flex: 1 1 100%; } .ballot .ui-button:last-child { flex: 1; } }
@media (max-height: 610px) {
  .players { gap: 5px; }
  .players button { min-height: 68px; padding: 5px 8px; gap: 3px; }
  .players .say { font-size: 13px; line-height: 1.3; }
}
</style>
