<script setup lang="ts">
/**
 * 回桌小牌：暂时离开以后停在屏幕边上，点一下就回那一桌。平时贴边只露半个，轮到你、有人喊你才弹出来。
 * 麦克风按钮一直露在外面：离开牌桌以后，麦开没开必须看得见。刷新、误关以后找回来的那桌也是它。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from '../../composables/useToast'
import { audioContext, play, vibrate } from '../../design-system/sound'
import { askReload, awayTable } from '../../games/core/away'
import { checkLost, forget, lookBack, lostTable } from '../../games/core/comeback'
import { desk, leaveAway, trip } from '../../games/core/keeper'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { isRecord, readBox, within, writeBox } from '../../utils/localBox'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import GameArt from './GameArt.vue'
import VoiceControl from './VoiceControl.vue'

const route = useRoute(), router = useRouter(), auth = useAuthStore()
const kept = computed(() => awayTable.value), lost = computed(() => (awayTable.value ? null : lostTable.value))
const table = computed(() => kept.value ?? lost.value)
const visible = computed(() => !!table.value && route.name !== 'game')
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
watch(visible, (on) => { clearInterval(clock); if (on) { now.value = Date.now(); clock = setInterval(() => { now.value = Date.now() }, 500) } }, { immediate: true })
// 没有留着的桌还被叫出来：是外壳看到本机有记录，去问问那一桌还在不在。离开对局页、登录以后也重新看一眼
watch(() => [route.name === 'game', auth.token], () => { if (!awayTable.value && route.name !== 'game') void lookBack(router) }, { immediate: true, flush: 'post' }) // 等对局页收完：它走的时候才记下这一桌还留着
const session = computed(() => (kept.value ? desk.session : null)), presence = computed(() => (kept.value ? desk.presence?.state ?? null : null))
const over = computed(() => !!session.value?.result)
const mine = computed(() => !!kept.value?.online && !!session.value?.isMyTurn && !over.value)
/** 轮到我，而且还没请 AI 替 */
const calling = computed(() => mine.value && !presence.value?.covered)
const left = computed(() => { const due = presence.value?.due ?? 0; return due ? Math.max(0, Math.ceil((due - now.value) / 1000)) : 0 })
const span = computed(() => { const s = Math.max(0, Math.floor((now.value - (kept.value?.at ?? now.value)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` })
const thinker = computed(() => { const s = session.value; return s?.players.find((p) => s.active.includes(p.seat) && p.seat !== s.mySeat)?.name ?? '' })

/** 找回来的是还没开局的房间：没人在的话还留几分钟 */
const lasts = computed(() => (lost.value?.until ? Math.max(0, Math.ceil((lost.value.until - now.value) / 60_000)) : 0))
// 到点去问一声还在不在；朋友在里面等着的不会关，隔一分钟再看
watch(lost, (on, _, stop) => {
  if (!on?.until) return
  const ask = () => { void checkLost(); again = setTimeout(ask, 60_000) }
  let again = setTimeout(ask, Math.max(0, on.until - Date.now()) + 3000)
  stop(() => clearTimeout(again))
}, { immediate: true })

const said = computed<{ title: string; text: string }>(() => {
  if (lost.value?.until) return { title: `${lost.value.name}的房间还开着`, text: lasts.value ? `没人在的话，还留 ${lasts.value} 分钟。` : '回去接着等朋友。' }
  if (lost.value) return lost.value.online ? { title: `${lost.value.name}还在等你`, text: '页面关过一次，座位还留着。' } : { title: `${lost.value.name}没打完`, text: `停在第 ${lost.value.steps} 手，回来接着打。` }
  const status = desk.conn?.room.info?.status
  if (presence.value?.asking) return { title: '还回来吗？', text: '再过一分钟没动静，就当你离开这桌了。' }
  if (cut.value) return { title: '线断了', text: '正在重新连上，座位还留着。' }
  if (over.value) return { title: '这一局打完了', text: '回去看看结果。' }
  if (status === 'waiting') return { title: '回到等待室了', text: '准备开下一局。' }
  if (presence.value?.covered) return { title: 'AI 在替你打', text: trip.covers ? `已经替了 ${trip.covers} 手，回桌就还给你。` : '回桌就还给你。' }
  if (calling.value) return { title: '轮到你了', text: left.value ? `${left.value} 秒后 AI 先替你打。` : '不急，大家等你。' }
  if (nudging.value) return { title: `${nudging.value}喊你回来`, text: '点一下就回桌。' }
  if (!kept.value?.online) return { title: `${kept.value?.name}先停着`, text: 'AI 不会偷跑，回来接着打。' }
  if (greeting.value) return { title: desk.voice?.state.phase === 'on' ? '座位和语音都留着' : '座位留着', text: '轮到你会喊你。' }
  if (peeking.value && trip.line) return { title: trip.line.name, text: trip.line.text }
  return { title: thinker.value ? `${thinker.value}正在想` : kept.value.name, text: `离开 ${span.value}${trip.moves ? `，走了 ${trip.moves} 手` : ''}` }
})

// ---- 什么时候弹出来 ----
const wide = matchMedia('(min-width: 1024px)'), big = ref(wide.matches), onWide = () => { big.value = wide.matches }
const greeting = ref(false), peeking = ref(false), telling = ref(false), nudging = ref('')
const cut = computed(() => !!kept.value && !!desk.conn && desk.conn.status.phase !== 'open')
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, run: () => void) => { const t = setTimeout(() => { timers.delete(t); run() }, ms); timers.add(t) }
watch(kept, (on) => { if (on) { greeting.value = true; later(5500, () => { greeting.value = false }) } }, { immediate: true })
// AI 接手、这一局打完、回到等待室：各说一声
watch(() => [presence.value?.covered, over.value, desk.conn?.room.info?.status === 'waiting'].filter(Boolean).length, (n, was) => { if (n <= (was ?? 0)) return; telling.value = true; later(6000, () => { telling.value = false }) })
watch(() => trip.nudge, (n) => { if (!n) return; nudging.value = n.name; later(6000, () => { nudging.value = '' }) })
watch(() => trip.line?.id, (id) => { if (!id) return; peeking.value = true; later(4500, () => { if (trip.line?.id === id) peeking.value = false }) })
const folded = ref(false)
const open = computed(() => big.value || calling.value || !!presence.value?.asking || !!nudging.value || greeting.value || telling.value || cut.value || peeking.value || (!!lost.value && !folded.value))
watch(lost, (on) => { folded.value = false; if (on) later(9000, () => { folded.value = true }) }, { immediate: true })
// 轮到自己、AI 接手：响一声，标题上也标出来
let title = ''
watch(calling, (on) => {
  if (on) { play('notify'); vibrate([20, 50, 20]); title = document.title; document.title = `轮到你了 · ${kept.value?.name}` } else if (title) { if (route.name !== 'game') document.title = title; title = '' }
}, { immediate: true })
const offTitle = router.afterEach(() => { if (title) void nextTick(() => { title = document.title; if (calling.value) document.title = `轮到你了 · ${kept.value?.name}` }) })

function back() {
  const to = table.value
  if (!to) return
  // 浏览器要在点按里才肯出声：趁这一下先唤醒
  if (lost.value) { desk.rejoin = !lost.value.online || lost.value.voice; if (lost.value.voice) audioContext() }
  play('wood')
  void router.push(to.path)
}
const parting = ref(false)
function part() {
  parting.value = false
  const to = desk.wanted, gone = table.value
  if (kept.value) leaveAway(); else if (gone) { if (gone.online) forget(); else void import('../../games/core/saves').then((m) => m.dropSolo(gone.kind)); lostTable.value = null }
  if (to) void router.push(to); else toast.success(gone?.online ? '已经离开那一桌，想回去用原来的链接就行' : '收桌了', { silent: true })
}
const other = computed(() => gameById(String(router.resolve(desk.wanted || '/').params.kind ?? ''))?.name ?? '别的桌')
// 网站更新后旧页面打不开，要整页刷新，那会断开这一桌和语音
watch(kept, (on) => { askReload.value = on ? (reload) => toast.error('网站更新了，这一页要刷新才能打开，刷新会断开牌桌和语音', { duration: 8000, action: { label: '还是刷新', run: reload } }) : null }, { immediate: true })
onBeforeUnmount(() => { askReload.value = null })
// 退出登录：用账号坐下的那桌不能再留着
watch(() => auth.who, (_, was) => { if (was) { if (kept.value) leaveAway(); lostTable.value = null } })
// 关页面、刷新会断开这一桌和语音
const beforeUnload = (e: BeforeUnloadEvent) => { if (kept.value?.online && !over.value && desk.conn?.room.info?.status === 'playing' && desk.conn.mySeat !== null) e.preventDefault() }

// ---- 停在哪儿：贴着左右边，记住高度，和唱机、摆件错开 ----
const KEY = 'fz_token', SIZE = 56, TALL = 100
const place = ref(readBox(KEY, (v) => ({ right: !isRecord(v) || v.right !== false, y: within(isRecord(v) ? v.y : null, 0.08, 0.86, 0.6) })))
const height = ref(innerHeight)
const drag = ref<{ x: number; y: number } | null>(null)
let grip: { x: number; y: number } | null = null, moved = false
function down(e: PointerEvent) { if (e.button > 0) return; grip = { x: e.clientX, y: e.clientY }; moved = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (!grip || (!moved && Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 7)) return; moved = true; drag.value = { x: e.clientX, y: e.clientY } }
function up() {
  if (moved && drag.value) { place.value = { right: drag.value.x > innerWidth / 2, y: Math.min(0.86, Math.max(0.08, (drag.value.y - SIZE / 2) / innerHeight)) }; writeBox(KEY, place.value) }
  grip = drag.value = null
  void nextTick(dodge)
}
/** 被来电、系统手势打断：浏览器不会再补点击 */
function drop() { up(); moved = false }
function tap() { if (moved) { moved = false; return } back() }
const shift = ref(0)
/** 唱机、摆件也停在边上：同一侧叠上了就往上让，上面没地方再往下 */
function dodge() {
  shift.value = 0
  const top = clamp(place.value.y * height.value)
  for (const el of document.querySelectorAll('.vinyl, .ornament')) {
    const r = el.getBoundingClientRect()
    if ((r.left + r.width / 2 > innerWidth / 2) !== place.value.right || r.bottom < top || r.top > top + TALL) continue
    const above = r.top - TALL - 8, floor = lowest()
    shift.value = (above >= 60 ? above : Math.min(floor, r.bottom + 8)) - top
  }
}
const bar = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tabbar-h')) || 0
const lowest = () => height.value - bar() - TALL - 14
const clamp = (y: number) => Math.max(60, Math.min(lowest(), y))
const style = computed(() => (drag.value ? { left: `${drag.value.x - SIZE / 2}px`, top: `${drag.value.y - SIZE / 2}px` } : { [place.value.right ? 'right' : 'left']: `max(${place.value.right ? '8px, env(safe-area-inset-right)' : '8px, env(safe-area-inset-left)'})`, top: `${clamp(place.value.y * height.value) + shift.value}px` }))
const onResize = () => { height.value = innerHeight; void nextTick(dodge) }
watch(() => route.path, () => { if (visible.value) setTimeout(dodge, 60) })
onMounted(() => { dodge(); addEventListener('resize', onResize); addEventListener('beforeunload', beforeUnload); wide.addEventListener('change', onWide) })
onBeforeUnmount(() => { clearInterval(clock); timers.forEach(clearTimeout); offTitle(); if (title && route.name !== 'game') document.title = title; removeEventListener('resize', onResize); removeEventListener('beforeunload', beforeUnload); wide.removeEventListener('change', onWide) })
</script>

<template>
  <div v-if="visible && table" class="token" :class="{ right: place.right, tuck: !open && !drag, call: calling || !!nudging, free: drag }" :style="style">
    <div class="stack">
      <button type="button" class="coin" data-silent :aria-label="`回到${table.name}：${said.title}`" :style="{ '--p': left ? `${(left / 60) * 100}%` : '0%' }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drop" @click="tap" @contextmenu.prevent>
        <span><GameArt :kind="table.kind" /></span><i v-if="presence?.covered" class="ai">AI</i><i v-else-if="trip.unread && kept" class="num">{{ trip.unread > 9 ? '9+' : trip.unread }}</i>
      </button>
      <div v-if="kept && desk.voice && desk.voice.state.phase !== 'off'" class="mic" :class="{ live: desk.voice.live }"><VoiceControl :voice="desk.voice" bare /></div>
    </div>
    <div v-if="open && !drag" class="card say">
      <!-- 读屏只报标题：下面那行的计时每秒在变 -->
      <p><b role="status">{{ said.title }}</b><small>{{ said.text }}</small></p>
      <div class="acts"><UiButton size="sm" variant="primary" @click="back">{{ lost?.until ? '回房间' : lost && !lost.online ? '接着打' : '回桌' }}</UiButton><UiButton v-if="presence?.asking" size="sm" @click="desk.presence?.stay()">再等我会儿</UiButton><UiButton v-else-if="!calling && !nudging" size="sm" variant="ghost" @click="parting = true">不玩了</UiButton></div>
    </div>
  </div>
  <BaseDialog :open="parting || !!desk.wanted" :title="desk.wanted ? '你还有一桌没打完' : '离开那一桌？'" @close="parting = false; desk.wanted = ''">
    <p>{{ desk.wanted ? `${table?.name}还给你留着。同一时间只能留一桌，去${other}就要先离开它。` : lost?.until ? '房间不会马上关，没人在的话过一阵自己收起来。用原来的链接还能进去。' : table?.online ? '座位会交给 AI 接着打，语音挂断。用原来的链接还能坐回来。' : '收桌以后进度不留，这一局不计成绩。' }}</p>
    <div class="sure"><UiButton variant="danger" @click="part">{{ desk.wanted ? `离开那桌，去${other}` : '不玩了' }}</UiButton><UiButton variant="primary" @click="parting = false; desk.wanted = ''; back()">回到{{ table?.name }}</UiButton></div>
  </BaseDialog>
</template>

<style scoped>
/* 盖在页面上、弹窗下：比唱机和摆件高一层 */
.token { position: fixed; z-index: 47; display: flex; align-items: flex-start; gap: 10px; transition: left .34s var(--ease-spring), right .34s var(--ease-spring), top .34s var(--ease-spring), transform .34s var(--ease-spring); } .right { flex-direction: row-reverse; } .free { transition: none; }
.stack { display: grid; justify-items: center; gap: 6px; }
/* 外圈是倒计时：轮到你以后一点点走完 */
.coin { position: relative; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: conic-gradient(var(--accent) var(--p, 0%), var(--wood-mid) 0); box-shadow: 0 3px 0 var(--wood-dark), var(--shadow-float); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.coin span { position: absolute; inset: 5px; overflow: hidden; border: 2px solid var(--ink); border-radius: 50%; background: var(--ivory); } .coin span :deep(svg), .coin span :deep(img) { width: 170%; max-width: none; height: 100%; margin-left: -35%; object-fit: cover; }
.coin i { position: absolute; left: -4px; top: -3px; min-width: 19px; padding: 0 4px; border: 1.5px solid var(--surface); border-radius: 9px; background: var(--danger); color: var(--ivory); font-size: 10.5px; font-style: normal; font-weight: 800; line-height: 16px; text-align: center; } .coin .ai { background: var(--sky-solid); }
.mic { display: grid; border: 1.5px solid var(--border-strong); border-radius: 50%; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); } .mic :deep(.voice) { background: none; } .mic :deep(.mic) { width: 38px; min-width: 38px; height: 38px; min-height: 38px; border-radius: 50%; color: var(--danger); } .live { border-color: var(--pine); background: var(--pine-dark); } .live :deep(.mic) { color: var(--ivory); }
/* 没事的时候贴边只露半个，麦克风留在外面 */
.tuck.right { transform: translateX(32px); } .tuck:not(.right) { transform: translateX(-32px); } .tuck.right .stack { justify-items: start; } .tuck:not(.right) .stack { justify-items: end; } .tuck.right .mic { margin-left: -6px; } .tuck:not(.right) .mic { margin-right: -6px; }
.say { display: grid; gap: 9px; max-width: min(250px, calc(100vw - 96px)); padding: 11px 14px 13px; box-shadow: var(--shadow-float); animation: say-in .32s var(--ease-spring); } .say::before { display: none; }
.say p { min-width: 0; } .say b { display: block; overflow: hidden; color: var(--text-h); font-size: 14.5px; font-weight: 800; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; } .say small { display: -webkit-box; overflow: hidden; font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.acts { display: flex; gap: 7px; }
@keyframes say-in { from { opacity: 0; transform: scale(.88); } }
@media (prefers-reduced-motion: no-preference) { .call .coin { animation: nudge 1.4s var(--ease-spring) infinite; } } @keyframes nudge { 0%, 60%, 100% { transform: none; } 10% { transform: rotate(-9deg); } 22% { transform: rotate(8deg); } 34% { transform: rotate(-5deg); } 46% { transform: rotate(3deg); } }
.sure { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 20px; }
</style>
