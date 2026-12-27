<script setup lang="ts">
import { LoaderCircle, SendHorizontal, Sparkles } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { askSoup, generateSoup, listSoups, revealSoup, type SoupPuzzle } from '../../api/party'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { useNow } from '../../composables/useCountdown'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { lineCount, needed, voters, type SoupAction, type SoupState } from './engine'

type SoupRequest = SoupAction | { type: 'pick' | 'reveal'; id: string } | { type: 'line'; id: string; line: { question: string; guess: boolean } }
const props = defineProps<{ session: GameSession<SoupState, SoupRequest>; conn: RoomConnection | null }>()
const s = computed(() => props.session.state)
const seated = computed(() => props.session.mySeat !== null && props.session.mode !== 'replay')
/** 被管理员禁言了：名单在房间信息里，到期或解除时服务端会重新发 */
const gagged = computed(() => !!props.conn?.room.info?.gagged?.includes(props.conn!.room.you))
const nameOf = (seat: number) => props.session.players[seat]?.name ?? ''
const menu = ref<SoupPuzzle[]>([])
const theme = ref('')
const cooking = ref(false)
const asking = ref(false)
const text = ref('')
const mode = ref<'ask' | 'guess'>('ask')
watch(() => s.value.budget?.left, left => { if (left === 0) mode.value = 'guess' }, { immediate: true })
const log = ref<HTMLElement | null>(null)

onMounted(async () => { if (s.value.phase === 'pick') try { menu.value = s.value.menu ?? await listSoups() } catch (e) { toast.error(e instanceof Error ? e.message : '汤单加载失败') } })
const bottom = () => nextTick(() => log.value?.scrollTo({ top: log.value.scrollHeight, behavior: 'smooth' }))
watch(() => lineCount(s.value), bottom)

/** 判定返回时可能正好有别的动作在途，等它确认后再提交 */
let live = true
async function send(action: SoupRequest, current = () => true) {
  for (let i = 0; i < 40 && live && props.session.busy && current(); i++) await new Promise((r) => setTimeout(r, 100))
  if (!live || !current() || props.session.busy || !seated.value || props.session.result) return false
  props.session.dispatch(action)
  return true
}
const pick = (puzzle: SoupPuzzle) => { play('stamp'); void send(props.session.mode === 'online' ? { type: 'pick', id: puzzle.id } : { type: 'pick', puzzle }) }
async function cook() {
  cooking.value = true
  try {
    const key = theme.value.trim()
    if (props.session.mode === 'online') {
      const options = menu.value.filter(p => [p.title, p.level, p.surface].some(v => v.includes(key)))
      if (!options.length) throw Error('没有合适的题，请换个关键词')
      pick(options[Math.floor(Math.random() * options.length)]!)
    } else pick(await generateSoup(key))
  } catch (e) { toast.error(e instanceof Error ? e.message : '没熬成，再试一次') } finally { cooking.value = false }
}
async function ask() {
  const question = text.value.trim(), puzzle = s.value.puzzle
  if (question.length < 2 || !puzzle || asking.value || s.value.budget?.finalUsed) return
  asking.value = true
  const guess = mode.value === 'guess'
  try {
    const current = () => s.value.phase === 'ask' && s.value.puzzle?.id === puzzle.id && !s.value.budget?.finalUsed
    let action: SoupRequest = { type: 'line', id: puzzle.id, line: { question, guess } }
    if (props.session.mode !== 'online') {
      const reply = await askSoup(puzzle.id, question, guess)
      const answer = reply.verdict === 'solved' ? (await revealSoup(puzzle.id)).answer : undefined
      action = { type: 'line', line: { question, guess, ...reply }, ...(answer ? { answer } : {}) }
    }
    const before = lineCount(s.value)
    if (!await send(action, current)) {
      if (live && current()) toast.error('上一条还未确认，问题已保留，请稍后重试')
      return
    }
    // 仅在本人问题确实进入记录后清空。网络拒绝、超时和揭晓均保留输入。
    for (let i = 0; live && props.session.busy && current() && i < 40; i++) await new Promise(r => setTimeout(r, 100))
    if (!live || text.value.trim() !== question) return
    const n = lineCount(s.value) - before
    if (n > 0 && s.value.lines.slice(-n).some(l => l.seat === props.session.mySeat && l.guess === guess && l.question === question)) text.value = ''
    else if (current()) toast.error('暂未确认提问，问题已保留')
  } catch (e) { toast.error(e instanceof Error ? e.message : '主持人走神了，再问一次') } finally { asking.value = false }
}
const yes = computed(() => voters(s.value))
async function giveup() {
  await send({ type: 'giveup' })
}
async function reveal() {
  const puzzle = s.value.puzzle
  if (!puzzle || !agreed.value) return
  try {
    if (props.session.mode === 'online') {
      await send({ type: 'reveal', id: puzzle.id }, () => s.value.phase === 'ask' && s.value.puzzle?.id === puzzle.id && agreed.value)
      return
    }
    const { answer } = await revealSoup(puzzle.id)
    await send({ type: 'reveal', answer }, () => s.value.phase === 'ask' && s.value.puzzle?.id === puzzle.id && agreed.value)
  } catch (e) { toast.error(e instanceof Error ? e.message : '汤底没有取到') }
}
// 有人想看汤底，桌上却有人已经走了：由第一个同意的人报一声，就不用等他点头。断线的多等一会儿，去回个微信的不算走了
const OFFLINE_MS = 45_000
const lostAt = new Map<number, number>(), clock = useNow(() => 0, 5000)
watch(() => props.session.players.map((p) => p.connected), (now) => now.forEach((on, seat) => { if (on) lostAt.delete(seat); else if (!lostAt.has(seat)) lostAt.set(seat, Date.now()) }), { immediate: true })
const absent = computed(() => { const now = clock.value; return props.session.players.filter((p) => p.kind === 'ai' || p.autopilot || (!p.connected && now - (lostAt.get(p.seat) ?? now) > OFFLINE_MS)).map((p) => p.seat) })
// 满票也要先同步离席名单，否则同意者离席、未投票者回桌时会按旧人数提前揭晓。
const updating = computed(() => props.session.mode === 'online' && absent.value.join() !== (s.value.gone ?? []).join())
const agreed = computed(() => !updating.value && yes.value.length >= needed(s.value))
const missing = computed(() => {
  if (s.value.phase !== 'ask' || !updating.value) return ''
  const reporter = yes.value.find((seat) => !absent.value.includes(seat) && props.session.players.some((p) => p.seat === seat && p.connected))
  return reporter === props.session.mySeat ? `${reporter}:${absent.value.join()}:${s.value.gone?.join()}` : ''
})
watch(missing, (list) => { if (list) void send({ type: 'gone', seats: absent.value }, () => missing.value === list) }, { immediate: true })
// 达到人数后，由最后同意的人负责取汤底；他掉线时由房主代劳，房主也不在就轮到第一个在线的玩家
const revealer = computed(() => {
  if (!agreed.value || s.value.phase !== 'ask') return null
  const online = props.session.players.filter((p) => p.kind === 'human' && p.connected && !p.autopilot)
  const last = online.find((p) => p.seat === yes.value.at(-1))
  return (last ?? online.find((p) => p.id === props.conn?.room.info?.host) ?? online[0])?.seat ?? null
})
let revealTimer: ReturnType<typeof setTimeout> | undefined
watch(revealer, (seat, old) => {
  clearTimeout(revealTimer)
  if (seat === null || seat !== props.session.mySeat || props.session.mode === 'replay') return
  // 接替掉线的人时稍等一下：他可能已经提交，只是结果还在路上
  revealTimer = setTimeout(() => { if (revealer.value === props.session.mySeat) void reveal() }, old === null ? 0 : 1500)
}, { immediate: true })
onBeforeUnmount(() => { live = false; clearTimeout(revealTimer) })

props.session.onEvents((events) => {
  for (const e of events) {
    if (e.type === 'serve') play('ceramic')
    if (e.type === 'line') { if (e.verdict === 'solved') { play('win'); void celebrate() } else play(e.verdict === 'yes' || e.verdict === 'close' ? 'success' : e.verdict === 'no' ? 'wood' : 'pop') }
    if (e.type === 'giveup') play('tick')
    if (e.type === 'reveal') play('stamp')
  }
})
</script>

<template>
  <div class="soup">
    <section v-if="s.phase === 'pick'" class="menu" data-tour="step-1">
      <h2>选一碗汤</h2>
      <form v-if="seated" class="cook" @submit.prevent="cook"><input v-model="theme" class="input" maxlength="20" placeholder="主题，比如 校园、旅行（可不填）" aria-label="主题" /><UiButton type="submit" variant="primary" :loading="cooking"><Sparkles v-if="!cooking" :size="16" />{{ cooking ? '正在熬' : session.mode === 'online' ? '按关键词抽题' : '让 AI 现编' }}</UiButton></form>
      <ul><li v-for="p in menu" :key="p.id"><button type="button" class="press" :disabled="!seated || cooking" @click="pick(p)"><span><b>{{ p.title }}</b><small>{{ p.level }}</small></span><p>{{ p.surface }}</p></button></li></ul>
    </section>

    <template v-else-if="s.puzzle">
      <section class="surface"><header><b>{{ s.puzzle.title }}</b><small v-if="s.budget">{{ s.budget.left ? '余 ' + s.budget.left + ' 问' : s.budget.finalUsed ? '问签已用完' : '最后推理' }}</small><small>{{ s.puzzle.level }}</small></header><p>{{ s.puzzle.surface }}</p>
        <Transition name="open"><div v-if="s.answer" class="answer"><b>汤底</b><p>{{ s.answer }}</p></div></Transition></section>
      <ol ref="log" class="log" data-tour="step-2" aria-live="polite">
        <li v-if="!s.lines.length" class="none">还没有人提问。可以先问：故事里有几个人？</li>
        <li v-for="(l, i) in s.lines" :key="i" :class="[l.verdict, { mine: l.seat === session.mySeat }]">
          <p><small v-if="session.players.length > 1">{{ nameOf(l.seat) }}</small><i v-if="l.guess">推理</i>{{ l.question }}</p>
          <span><b>{{ l.label }}</b><i v-if="l.refunded">返 1</i><template v-if="l.note">{{ l.note }}</template></span>
        </li>
        <li v-if="asking" class="pending"><LoaderCircle :size="16" />主持人在想</li>
      </ol>
      <form v-if="s.phase === 'ask' && seated" class="dock" data-tour="step-3" @submit.prevent="ask">
        <div class="row"><small v-if="s.budget?.left === 0">{{ s.budget.finalUsed ? '最后推理已提交' : '全桌仅剩一次推理' }}</small><SegmentedControl v-else v-model="mode" small label="提问方式" :options="[{ value: 'ask', label: '提问' }, { value: 'guess', label: '说出真相' }]" />
          <UiButton v-if="!agreed" size="sm" variant="ghost" @click="giveup">{{ yes.includes(session.mySeat!) ? '再想想' : '看汤底' }}<template v-if="s.seats > 1"> {{ yes.length }}/{{ needed(s) }}</template></UiButton>
          <UiButton v-else size="sm" @click="reveal">揭晓汤底</UiButton></div>
        <p v-if="gagged" class="hush">禁言中，不能打字。可以看大家问，也能投票看汤底</p>
        <div v-else-if="!s.budget?.finalUsed" class="row"><textarea v-if="mode === 'guess'" v-model="text" class="input" rows="2" maxlength="300" placeholder="把整件事的来龙去脉讲清楚" aria-label="你的推理" />
          <input v-else v-model="text" class="input" maxlength="100" autocomplete="off" enterkeyhint="send" placeholder="问一个能用是或不是回答的问题" aria-label="问题" />
          <UiButton type="submit" variant="primary" :disabled="text.trim().length < 2 || asking" aria-label="发送"><SendHorizontal :size="18" /></UiButton></div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.soup { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: 820px; margin: 0 auto; padding: 8px 16px 16px; }
.menu { min-height: 0; overflow: auto; }
h2 { font-size: 22px; }
.cook { display: flex; gap: 8px; margin: 12px 0 16px; }
.menu ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; margin: 0; padding: 0 0 12px; list-style: none; }
.menu li button { display: block; width: 100%; height: 100%; padding: 14px 16px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); text-align: left; }
.menu li button:hover:enabled { border-color: var(--hue); }
.menu li span { display: flex; align-items: baseline; justify-content: space-between; }
.menu b { font-size: 16px; color: var(--text-h); }
small { font-size: 12.5px; color: var(--text-faint); }
.menu p { margin-top: 4px; font-size: 14px; line-height: 1.6; }
.surface { flex: none; max-height: 46%; padding: 14px 18px; overflow: auto; border-radius: 20px; background: color-mix(in srgb, var(--hue) 13%, var(--surface)); }
.surface header { display: flex; align-items: baseline; gap: 10px; }
.surface header b { font-size: 17px; color: var(--text-h); }
.surface > p { margin-top: 4px; color: var(--text-h); font-size: 16px; line-height: 1.7; }
.answer { margin-top: 10px; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--hue) 40%, transparent); }
.answer b { color: var(--hue); font-size: 14px; } .answer p { color: var(--text-h); line-height: 1.7; }
.open-enter-active { transition: opacity .5s, transform .34s var(--ease-spring); } .open-enter-from { opacity: 0; transform: translateY(12px); }
.log { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 2px; overflow: auto; list-style: none; }
.log li:not(.none, .pending) { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 9px 14px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); animation: rise .34s var(--ease-spring); }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } }
.log p { color: var(--text-h); font-size: 15px; line-height: 1.5; overflow-wrap: anywhere; }
.log p small { margin-right: 8px; } .log p i { margin-right: 6px; padding: 1px 7px; border-radius: 99px; background: var(--surface-3); font-size: 12px; font-style: normal; }
.log span { flex: none; max-width: 45%; font-size: 13px; text-align: right; line-height: 1.45; }
.log span b { display: block; font-size: 15px; color: var(--text); }
.log .yes b, .log .solved b { color: var(--success); } .log .no b { color: var(--danger); } .log .both b, .log .close b { color: var(--warning); }
.none { padding: 20px 0; text-align: center; font-size: 14px; }
.pending { display: flex; align-items: center; gap: 8px; padding: 6px 14px; font-size: 14px; } .pending svg { animation: spin .9s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
.dock { flex: none; display: grid; gap: 8px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hush { padding: 11px 0; text-align: center; font-size: 14px; color: var(--text-faint); }
textarea.input { min-height: 64px; resize: none; }
@media (max-width: 640px) { .soup { padding-inline: 12px; } .surface { padding: 12px 14px; max-height: 40%; } .surface > p { font-size: 15px; } .cook { flex-wrap: wrap; } .cook .ui-button { flex: 1; } }
</style>
