<script setup lang="ts">
import { Download, Eraser, SendHorizontal, SkipForward, Trash2, Undo2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DanmakuLayer from '../../components/games/DanmakuLayer.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { useNow } from '../../composables/useCountdown'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { holdToSave, inWeChat } from '../../design-system/wechat'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { galleryStore } from './gallery'
import { HINT_PERCENT, canAssist, drawerOf, type DrawAction, type DrawState } from './engine'
import { eraserSize, H, Ink, PAPER, W } from './ink'

const props = defineProps<{ session: GameSession<DrawState, DrawAction>; conn: RoomConnection | null }>()
const COLORS = ['#211b16', '#988c7d', '#d94a2b', '#ef8f4a', '#f2c230', '#2d7353', '#4a9fc0', '#2d5a99', '#8a5a9c', '#e66487', '#8c5a34', '#f0c9a4']
const SIZES = [6, 14, 28, 54]

const s = computed(() => props.session.state)
const drawer = computed(() => drawerOf(s.value))
const drawerInfo = computed(() => props.session.players[drawer.value])
const isDrawer = computed(() => props.session.mySeat === drawer.value)
const canDraw = computed(() => isDrawer.value && s.value.phase === 'draw')
const solved = computed(() => props.session.mySeat !== null && s.value.solved.includes(props.session.mySeat))
/** 被管理员禁言了：名单在房间信息里，到期或解除时服务端会重新发 */
const gagged = computed(() => !!props.conn?.room.info?.gagged?.includes(props.conn!.room.you))
const canGuess = computed(() => s.value.phase === 'draw' && props.session.mySeat !== null && !isDrawer.value && !solved.value)
const now = useNow(() => props.conn?.clockOffset ?? 0)
const left = computed(() => Math.max(0, s.value.endsAt - now.value))
const seconds = computed(() => Math.ceil(left.value / 1000))
const progress = computed(() => { const span = s.value.endsAt - s.value.startedAt; return span > 0 ? Math.min(1, left.value / span) : 0 })
const nameOf = (seat: number) => props.session.players[seat]?.name ?? ''

const canvas = ref<HTMLCanvasElement | null>(null)
const paper = ref<HTMLElement | null>(null)
const feed = ref<HTMLElement | null>(null)
const bullets = ref<InstanceType<typeof DanmakuLayer> | null>(null)
const color = ref(COLORS[0]!)
const size = ref(SIZES[1]!)
const erasing = ref(false)
const empty = ref(true)
const text = ref('')
const gallery = ref<Array<{ turn: number; url: string; word: string; name: string }>>([])
const partial = ref(false)
const room = props.conn?.room
const key = room?.info?.code && props.session.mode === 'online'
  ? JSON.stringify([room.you, room.info.code, room.info.round, s.value.galleryId]) : ''
const archive = key ? galleryStore(key) : null
function retain() {
  const { phase, turn, word } = s.value
  if (phase !== 'reveal' || !word || ink?.turn !== turn || !ink.strokes.length) return
  const item = { turn, url: ink.image(), word: word.text, name: nameOf(drawer.value) }
  gallery.value = [...gallery.value.filter(g => g.turn !== turn), item].slice(-32)
  if (!archive?.keep(turn, ink.strokes)) partial.value = true
}
function restoreGallery() {
  if (!archive || !ink || !canvas.value?.width || !canvas.value?.height) return
  for (const row of archive.entries()) {
    const item = s.value.history[row?.turn]
    if (!item || gallery.value.some(g => g.turn === row.turn)) continue
    try {
      const url = ink.picture(row.strokes)
      if (url) gallery.value.push({ turn: row.turn, url, word: item.word, name: nameOf(item.seat) })
      else partial.value = true
    } catch { partial.value = true }
  }
}
let ink: Ink | null = null
let observer: ResizeObserver | null = null

onMounted(() => {
  if (!props.conn) return
  ink = new Ink(canvas.value!, props.conn, { drawing: () => isDrawer.value, drawerId: () => drawerInfo.value?.id })
  ink.onChange = () => { empty.value = !ink!.strokes.length; if (s.value.phase === 'reveal') retain() }
  observer = new ResizeObserver(([e]) => { ink?.resize(e!.contentRect.width); restoreGallery() })
  observer.observe(paper.value!)
  ink.reset(s.value.turn, s.value.phase === 'draw' || s.value.phase === 'reveal')
})
onBeforeUnmount(() => {
  observer?.disconnect(); ink?.dispose()
  if (room?.info?.status === 'waiting' || props.conn?.status?.gone) archive?.clear()
})
// 换幅都先经过选词。一换就已经在画，说明断线时错过了开头，要把已有的笔迹要回来
watch(() => s.value.turn, (turn) => { ink?.reset(turn, s.value.phase === 'draw' || s.value.phase === 'reveal'); empty.value = true; erasing.value = false; text.value = '' })
// 揭晓时把画留进画廊
watch(() => s.value.phase, (phase) => {
  if (phase === 'reveal') { ink?.end(); retain() }
  if (phase === 'over') restoreGallery()
})
watch(() => s.value.lines.length, () => nextTick(() => { if (feed.value) feed.value.scrollTop = feed.value.scrollHeight }))
watch(seconds, (n, old) => { if (s.value.phase === 'draw' && n < old && n <= 10 && n > 0) play('tick') })

props.session.onEvents((events, state) => {
  for (const e of events) {
    if (e.type === 'start') play('slide')
    if (e.type === 'guess') { const line = state.lines.at(-1)!; bullets.value?.fire(`${nameOf(e.seat)}：${line.text}`, { mine: e.seat === props.session.mySeat }); play('pop') }
    if (e.type === 'hit') { bullets.value?.fire(`${nameOf(e.seat)} 猜中了`, { hot: true }); play('success'); if (e.seat === props.session.mySeat) void celebrate() }
    if (e.type === 'hint') play('notify')
    if (e.type === 'reveal') play('stamp')
  }
})

// ---- 画 ----
let pen: number | null = null
function point(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)] as const
}
function down(e: PointerEvent) {
  if (!canDraw.value || pen !== null || e.button > 0) return
  pen = e.pointerId
  canvas.value!.setPointerCapture(e.pointerId)
  ink!.start(...point(e), erasing.value ? PAPER : color.value, erasing.value ? eraserSize(size.value) : size.value)
}
function move(e: PointerEvent) {
  if (e.pointerId !== pen) return
  if (!canDraw.value) return up(e)
  // 高刷触控笔一帧会合并多个点，逐个取出线条更顺
  const batch = e.getCoalescedEvents?.() ?? []
  for (const c of batch.length ? batch : [e]) ink!.move(...point(c))
}
const undo = () => ink?.undo()
const clear = () => ink?.clear()
function up(e: PointerEvent) { if (e.pointerId !== pen) return; pen = null; ink!.end() }

function guess() {
  const value = text.value.trim()
  if (!value || !canGuess.value) return
  props.session.dispatch({ type: 'guess', text: value })
  text.value = ''
}
async function save(item: { url: string; word: string; name: string }) {
  if (inWeChat && (await holdToSave(await (await fetch(item.url)).blob(), `${item.name}画的${item.word}`))) return
  const a = document.createElement('a')
  a.href = item.url
  a.download = `${item.name}画的${item.word}.webp`
  a.click()
}
const mask = computed(() => (s.value.word ? [...s.value.word.text] : s.value.opened.map((c) => c ?? '')))
const status = computed(() => {
  if (s.value.phase === 'over') return '画完了，看看大家的作品'
  if (s.value.phase === 'choose') return isDrawer.value ? '挑一个词来画' : `${nameOf(drawer.value)}正在挑词`
  if (s.value.phase === 'reveal') return s.value.solved.length ? `${s.value.solved.length} 个人猜中了` : '没有人猜中'
  if (isDrawer.value) return s.value.category ? '画出来，别写字' : `用时 ${HINT_PERCENT.category}% 提示类别`
  return solved.value ? '你猜中了，等其他人' : `${nameOf(drawer.value)}在画，猜猜是什么`
})
</script>

<template>
  <div class="draw" :class="{ drawing: canDraw }">
    <div class="head" data-tour="step-1">
      <div class="word" :class="{ open: !!s.word }"><template v-if="s.phase === 'choose' || s.phase === 'over'"><b>{{ status }}</b></template><template v-else><span v-for="(c, i) in mask" :key="i" class="cell">{{ c }}</span></template></div>
      <p v-if="s.phase === 'draw' || s.phase === 'reveal'">{{ s.options.xSprintSec && s.solved.length && s.phase === 'draw' ? '冲刺 · ' : '' }}{{ status }}<template v-if="s.category && !s.word">，类别是{{ s.category }}</template></p>
      <span v-if="s.phase !== 'over'" class="clock num" :class="{ hurry: seconds <= 10 && s.phase === 'draw' }" :style="{ '--p': progress }"><i>{{ seconds }}</i></span>
    </div>

    <div class="main">
      <div ref="paper" class="paper" data-tour="step-2" :class="{ live: canDraw }">
        <canvas ref="canvas" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" />
        <DanmakuLayer ref="bullets" />
        <div v-if="s.phase === 'choose'" class="cover">
          <div v-if="isDrawer" class="choices"><button v-for="(w, i) in s.choices" :key="w.text" type="button" class="press" @click="session.dispatch({ type: 'choose', index: i })"><b>{{ w.text }}</b><small>{{ w.hint }}</small></button></div>
          <p v-else>第 {{ Math.floor(s.turn / s.seats) + 1 }} 轮，{{ nameOf(drawer) }}准备画</p>
        </div>
        <Transition name="pop"><div v-if="s.phase === 'reveal'" class="answer"><small>答案</small><strong>{{ s.word?.text }}</strong><ul><li v-for="(g, i) in s.gained" v-show="g" :key="i">{{ nameOf(i) }} <b class="num">+{{ g }}</b></li></ul></div></Transition>
        <div v-if="s.phase === 'over'" class="gallery">
          <p v-if="!gallery.length">这台设备上没有留下画作</p>
          <p v-else-if="partial || gallery.length < s.history.length">仅显示本机留存的作品，空白画布不会保存</p>
          <figure v-for="(g, i) in gallery" :key="i"><img :src="g.url" :alt="`${g.name}画的${g.word}`" /><figcaption><span><b>{{ g.word }}</b>{{ g.name }}</span><button class="icon-button" type="button" :aria-label="`保存${g.word}`" @click="save(g)"><Download :size="17" /></button></figcaption></figure>
        </div>
      </div>

      <ul ref="feed" class="feed" aria-live="polite" aria-label="猜词记录">
        <li v-for="(l, i) in s.lines" :key="`${s.turn}-${i}`" :class="{ hit: l.hit, close: l.close }"><b>{{ nameOf(l.seat) }}</b><span>{{ l.text }}</span><em v-if="l.close">很接近</em></li>
        <li v-if="!s.lines.length" class="none">{{ s.phase === 'draw' ? '还没有人猜' : '猜过的词会出现在这里' }}</li>
      </ul>
    </div>

    <div v-if="canDraw" class="tools" data-tour="step-3">
      <div class="colors" role="radiogroup" aria-label="颜色"><button v-for="c in COLORS" :key="c" type="button" role="radio" data-silent :aria-checked="!erasing && c === color" :aria-label="c" :style="{ background: c }" @click="color = c; erasing = false; play('tick')" /></div>
      <div class="ops">
        <button v-for="n in SIZES" :key="n" class="icon-button size" type="button" data-silent :aria-pressed="n === size" :aria-label="`粗细 ${n}`" @click="size = n; play('tick')"><i :style="{ width: `${6 + n / 3}px`, height: `${6 + n / 3}px`, background: erasing ? 'var(--border-strong)' : color }" /></button>
        <button class="icon-button" type="button" :aria-pressed="erasing" aria-label="橡皮" @click="erasing = !erasing"><Eraser :size="20" /></button>
        <button class="icon-button" type="button" aria-label="撤销" :disabled="empty" @click="undo"><Undo2 :size="20" /></button>
        <button class="icon-button" type="button" aria-label="清空画布" :disabled="empty" @click="clear"><Trash2 :size="20" /></button>
        <UiButton v-if="canAssist(s, now)" size="sm" :disabled="session.busy" @click="session.dispatch({ type: 'assist' })">求援 −2</UiButton>
        <small v-else-if="s.assisted">已求援 −2</small>
        <UiButton size="sm" @click="session.dispatch({ type: 'giveup' })"><SkipForward :size="15" />跳过</UiButton>
      </div>
    </div>
    <p v-else-if="canGuess && gagged" class="guess hush" data-tour="step-3">禁言中，不能打字，看大家猜吧</p>
    <form v-else-if="canGuess" class="guess" data-tour="step-3" @submit.prevent="guess">
      <input v-model="text" class="input" maxlength="20" autocomplete="off" enterkeyhint="send" :placeholder="`${s.length} 个字`" aria-label="猜词" />
      <UiButton type="submit" variant="primary" :disabled="!text.trim() || session.busy"><SendHorizontal :size="17" />猜</UiButton>
    </form>
  </div>
</template>

<style scoped>
/* 画布永远是白纸，明暗主题只换相框和外围 */
[data-theme='dark'] .draw { --frame: #8c6239; }
.draw { --frame: var(--wood); display: flex; flex-direction: column; gap: 10px; height: 100%; min-height: 0; padding: 6px 16px 14px; container-type: size; }
.head { flex: none; display: flex; align-items: center; gap: 14px; min-height: 44px; }
.word { display: flex; gap: 6px; }
.word b { font-size: 18px; color: var(--text-h); }
.cell { display: grid; place-items: center; width: 34px; height: 38px; border-radius: 9px; border-bottom: 3px solid var(--hue); background: var(--surface); color: var(--text-h); font-size: 19px; font-weight: 700; }
.head p { flex: 1; min-width: 0; font-size: 14px; line-height: 1.4; }
.clock { flex: none; display: grid; place-items: center; width: 44px; height: 44px; margin-left: auto; border-radius: 50%; background: conic-gradient(var(--hue) calc(var(--p) * 1turn), var(--surface-3) 0); color: var(--text-h); font-weight: 700; }
.clock i { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--canvas); font-style: normal; }
.hurry { background: conic-gradient(var(--danger) calc(var(--p) * 1turn), var(--surface-3) 0); color: var(--danger); animation: beat 1s infinite; }
@keyframes beat { 10% { transform: scale(1.12); } 30% { transform: none; } }
.main { flex: 1; min-height: 0; display: flex; gap: 14px; justify-content: center; }
.paper { position: relative; flex: none; align-self: start; width: min(100cqw - 32px - 214px, (100cqh - 190px) * 4 / 3); aspect-ratio: 4 / 3; overflow: hidden; border-radius: 18px; background: #fff; box-shadow: 0 0 0 6px var(--frame), 0 0 0 8px var(--ink), 0 5px 0 8px var(--wood-dark), var(--shadow-float); }
canvas { width: 100%; height: 100%; touch-action: none; }
.live canvas { cursor: crosshair; }
.cover { position: absolute; z-index: 4; inset: 0; display: grid; place-content: center; gap: 12px; background: var(--surface-2); color: var(--text); font-size: 17px; }
.choices { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; padding: 12px; }
.choices button { display: grid; gap: 2px; min-width: 120px; padding: 16px 18px; border: 2px solid var(--hue); border-radius: 16px; background: var(--surface); }
.choices b { font-size: 21px; color: var(--text-h); }
.choices small { font-size: 13px; color: var(--text); }
.answer { position: absolute; z-index: 5; left: 50%; bottom: 14px; width: max-content; max-width: calc(100% - 24px); padding: 10px 24px 12px; border-radius: 18px; background: #211b16e8; color: #fff; text-align: center; transform: translateX(-50%); }
.answer strong { display: block; font-size: 26px; line-height: 1.3; }
.answer small { color: #ffffffa8; font-size: 12.5px; }
.answer ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 14px; margin: 4px 0 0; padding: 0; list-style: none; font-size: 13.5px; }
.answer li b { color: #8fd0b0; }
.pop-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .pop-enter-from { opacity: 0; transform: translateX(-50%) scale(.8); }
.gallery { position: absolute; z-index: 5; inset: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); align-content: start; gap: 12px; padding: 14px; overflow: auto; background: var(--surface-2); }
.gallery p { color: var(--text); }
figure { margin: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: var(--shadow-1); }
figcaption { display: flex; align-items: center; justify-content: space-between; padding: 4px 4px 4px 12px; font-size: 12.5px; color: var(--text); }
figcaption b { display: block; font-size: 15px; color: var(--text-h); }
figure img { background: #fff; }
.feed { flex: 0 1 200px; min-width: 0; margin: 0; padding: 12px 14px; overflow: auto; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); list-style: none; font-size: 14px; }
.feed li { display: flex; flex-wrap: wrap; gap: 0 7px; padding: 3px 0; overflow-wrap: anywhere; }
.feed b { font-weight: 500; color: var(--text-faint); }
.feed span { color: var(--text-h); }
.feed em { font-style: normal; color: var(--warning); }
.feed .hit span { color: var(--success); font-weight: 650; }
.feed .none { color: var(--text-faint); }
.tools { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 20px; }
.colors { display: flex; gap: 6px; }
.colors button { width: 30px; height: 30px; border: 2px solid var(--canvas); border-radius: 50%; box-shadow: 0 0 0 1px var(--border-strong); transition: transform .34s var(--ease-spring); }
.colors [aria-checked='true'] { box-shadow: 0 0 0 2.5px var(--text-h); transform: scale(1.12); }
.ops { display: flex; align-items: center; gap: 2px; }
.ops .icon-button[aria-pressed='true'] { background: var(--surface-3); color: var(--text-h); }
.ops .icon-button:disabled { opacity: .35; }
.size i { display: block; border-radius: 50%; }
.guess { flex: none; display: flex; gap: 8px; width: min(520px, 100%); margin: 0 auto; }
.hush { align-items: center; justify-content: center; min-height: 44px; font-size: 14px; color: var(--text-faint); }
@container (max-width: 700px) {
  .main { flex-direction: column; gap: 10px; justify-content: flex-start; }
  .paper { align-self: center; width: min(100cqw - 24px, (100cqh - 250px) * 4 / 3); }
  .feed { flex: 1 1 0; min-height: 60px; padding: 8px 12px; border-radius: 14px; }
  .colors { flex-wrap: wrap; justify-content: center; }
  .colors button { width: 28px; height: 28px; }
}
@media (max-width: 640px) { .draw { padding-inline: 12px; } .head { gap: 10px; } .cell { width: 30px; height: 34px; font-size: 17px; } .head p { font-size: 13px; } .ops .icon-button { width: 36px; } .ops .ui-button { padding: 0 10px; } }
.tools .colors { display: grid; grid-template-columns: repeat(6, var(--tap-min, 44px)); gap: 6px; }
.tools .colors button { width: var(--tap-min, 44px); height: var(--tap-min, 44px); }
.tools .colors [aria-checked='true'] { transform: none; }
@media (orientation: landscape) and (max-height: 530px) {
  .draw { padding: 3px 8px 5px; gap: 6px; }
  .draw.drawing { display: grid; grid-template: "title title" auto "pad tools" minmax(0, 1fr) / minmax(0, 1fr) 46%; }
  .drawing .head { grid-area: title; }
  .drawing .main { grid-area: pad; }
  .drawing .tools { grid-area: tools; align-content: center; overflow-y: auto; }
  .drawing .colors { grid-template-columns: repeat(4, var(--tap-min, 44px)); }
  .drawing .ops { flex-wrap: wrap; justify-content: center; }
}
@container (min-width: 500px) and (max-height: 470px) {
  .main { flex-direction: row; }
  .paper { width: min(64cqw, (100cqh - 110px) * 4 / 3); }
  .drawing .paper { width: min(52cqw, (100cqh - 60px) * 4 / 3); }
  .drawing .feed { display: none; }
  .choices { padding: 5px; gap: 5px; overflow-y: auto; }
  .choices button { padding: 6px 8px; min-width: 98px; }
}
</style>
