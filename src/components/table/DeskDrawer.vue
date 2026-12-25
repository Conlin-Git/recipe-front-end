<script setup lang="ts">
/**
 * 桌子的抽屉：从桌沿拉出来，分格放票根、徽章、八音盒纸带和御神签。
 * 手机一歪，格子里的小东西会滚；电脑上拖着抽屉前板晃也会滚。都停稳后不再要帧，关上时所有监听一起撤掉。
 * 抽屉是从桌沿往外拉的，拉到头还接着使劲，就会翻到底板背面。
 */
import { ArrowLeft, Smartphone, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getAchievements, type Achievement } from '../../api/rooms'
import { trackAct } from '../../composables/useAchievements'
import { reducedMotion } from '../../design-system/motion'
import { useCover } from '../../design-system/rest'
import { play, vibrate } from '../../design-system/sound'
import { askTilt, mustAsk } from '../../design-system/tiltSense'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { loadTapes } from '../../utils/keepsakes'
import { lazyDesk } from '../desk/lazy'
import PaperTape from '../games/PaperTape.vue'
import EmptyState from '../ui/EmptyState.vue'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import UiButton from '../ui/UiButton.vue'
import { badgeIcon } from './badges'
import { fit, jolt, pullOf, scatter, step, type Box } from './drawerPhysics'
import { pastFortunes, today } from './fortunes'
import TapeShelf from './TapeShelf.vue'
import TicketStub from './TicketStub.vue'
import { useTickets } from './tickets'

const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()
type Cell = 'tickets' | 'badges' | 'tapes' | 'fortunes'
/** 不滚东西的三处，和拉过头才看得见的桌底 */
type Nook = 'plates' | 'toys' | 'trophies' | 'under'
const NAMES: Record<Cell | Nook, string> = { tickets: '票根', badges: '徽章', tapes: '八音盒纸带', fortunes: '御神签', plates: '印谱', toys: '小摆件', trophies: '战利品架', under: '底板背面' }
const loadUnder = () => import('./UnderDeskWall.vue')
/** 没下载成就退回抽屉里并说一声，不留一块空白 */
const retreat = () => { if (view.value) void back() }
const UnderDeskWall = lazyDesk('桌底', loadUnder, retreat)
const BookplateShelf = lazyDesk('印谱', () => import('./BookplateShelf.vue'), retreat)
const OrnamentShelf = lazyDesk('小摆件', () => import('./OrnamentShelf.vue'), retreat)
const TrophyShelf = lazyDesk('战利品架', () => import('./TrophyShelf.vue'), retreat)

// ---- 里面有什么。取不到的那一格不出现 ----
const { items: tickets, more, busy, state: ticketState, load: loadTickets } = useTickets(20)
const badges = ref<Achievement[] | null>(null)
const tapes = ref(loadTapes())
const fortunes = ref(pastFortunes())
if (auth.isLoggedIn) {
  void loadTickets()
  getAchievements().then((all) => { badges.value = all.filter((a) => a.unlocked_at).sort((a, b) => b.unlocked_at!.localeCompare(a.unlocked_at!)) }, () => {})
}
interface Thing { key: string; r: number; round: boolean; hue?: string; icon?: string; rank?: string }
const things = computed<Record<Cell, Thing[]>>(() => ({
  tickets: tickets.value.slice(0, 5).map((t) => ({ key: `t${t.id}`, r: 21, round: false, hue: gameById(t.game)?.hue })),
  badges: (badges.value ?? []).slice(0, 7).map((a) => ({ key: a.code, r: 16, round: true, icon: a.icon })),
  tapes: tapes.value.slice(0, 4).map((t) => ({ key: t.id, r: 17, round: true, hue: gameById(t.game)?.hue })),
  fortunes: fortunes.value.slice(0, 5).map((f, i) => ({ key: `f${i}`, r: 14, round: false, rank: f.rank })),
}))
const cells = computed(() => ([
  { id: 'tickets', on: ticketState.value === 'ready', count: `${tickets.value.length}${more.value ? '+' : ''}` },
  { id: 'badges', on: !!badges.value, count: String(badges.value?.length ?? 0) },
  { id: 'tapes', on: true, count: String(tapes.value.length) },
  { id: 'fortunes', on: true, count: String(fortunes.value.length) },
] as Array<{ id: Cell; on: boolean; count: string }>).filter((c) => c.on))

// ---- 开合、焦点 ----
const shown = ref(false)
useCover(() => shown.value, () => () => close())
const sheet = ref<HTMLElement | null>(null)
const view = ref<Cell | Nook | null>(null)
let opener: HTMLElement | null = null
let after: (() => void) | null = null
function close(then?: () => void) {
  if (!shown.value) return
  after = then ?? null
  shown.value = false
  halt()
  play('wood')
}
function closed() { emit('close'); after?.() }
onMounted(async () => {
  opener = document.activeElement as HTMLElement | null
  shown.value = true
  play('whoosh')
  vibrate(8)
  await nextTick()
  if (!sheet.value) return // 刚打开就换了页面，不能再挂监听
  sheet.value.focus({ preventScroll: true })
  jump()
  lay()
  addEventListener('resize', lay)
  if (calm || !matchMedia('(pointer: coarse)').matches || typeof DeviceOrientationEvent === 'undefined') return
  addEventListener('deviceorientation', onTilt)
  // 安卓直接就有数据；iPhone 没同意过就一直没有，这时才给出申请的按钮
  if (mustAsk()) hinting = setTimeout(() => { canAsk.value = !level && shown.value }, 700)
})
onBeforeUnmount(() => { halt(); opener?.focus?.({ preventScroll: true }) })
watch(() => route.path, () => { halt(); emit('close') })
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.isComposing) { e.stopPropagation(); close(); return }
  if (e.key !== 'Tab') return
  const stops = [...(sheet.value?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [role="button"][tabindex="0"]') ?? [])], first = stops[0], last = stops.at(-1)
  if (!first || !last) return
  const now = document.activeElement
  if (e.shiftKey && (now === first || now === sheet.value)) { e.preventDefault(); last.focus() } else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus() }
}
/** 快捷面板点名要看的那一处；抽屉已经开着时也直接翻过去 */
function jump() { const to = ui.drawerView; ui.drawerView = ''; if (to) void look(to) }
watch(() => ui.drawerView, (to) => { if (to && shown.value && sheet.value) jump() })
async function look(cell: Cell | Nook) {
  view.value = cell
  rest()
  if (cell === 'under') { play('wood'); play('snip'); vibrate([10, 40, 16]); trackAct('under') } else play('slide')
  await nextTick()
  sheet.value?.querySelector<HTMLElement>('.back')?.focus({ preventScroll: true })
}
async function back() {
  const from = view.value
  view.value = null
  await nextTick()
  lay()
  // 桌底没有对应的入口，焦点还给抽屉本身，不然键盘就够不着了
  ;(sheet.value?.querySelector<HTMLElement>(`[data-cell="${from}"], [data-nook="${from}"]`) ?? sheet.value)?.focus({ preventScroll: true })
}

// ---- 滚来滚去 ----
const calm = reducedMotion()
const boxes = new Map<Cell, Box>()
let pull = { x: 0, y: 0 }, frame = 0, last = 0, quiet = 0, until = 0, knocked = 0
/** 按现在的格子大小摆好。格子只是变宽变窄时跟着挪，东西多了少了才重新放 */
function lay() {
  for (const { id } of cells.value) {
    const el = sheet.value?.querySelector<HTMLElement>(`[data-cell="${id}"]`)
    if (!el) continue
    const list = things.value[id], old = boxes.get(id), box: Box = { w: el.clientWidth, h: el.clientHeight, bodies: list.map((t) => ({ x: 0, y: 0, r: t.r, vx: 0, vy: 0, turn: 0, round: t.round })) }
    if (old && old.bodies.length === list.length) { fit(old, box.w, box.h); draw(id, old); continue }
    scatter(box, list.length * 131 + id.length * 17, 34)
    boxes.set(id, box)
    draw(id, box)
  }
}
function draw(id: Cell, box: Box) {
  const els = sheet.value?.querySelectorAll<HTMLElement>(`[data-cell="${id}"] .thing`)
  els?.forEach((el, i) => { const b = box.bodies[i]; if (b) el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) translate(-50%, -50%) rotate(${b.turn.toFixed(3)}rad)` })
}
watch(things, () => { if (shown.value && !view.value) lay() }, { flush: 'post' })
function tick(now: number) {
  const dt = Math.min(0.032, Math.max(0, now - last) / 1000)
  last = now
  let moved = 0, hit = 0
  for (const [id, box] of boxes) { const r = step(box, pull, dt); moved = Math.max(moved, r.moved); hit = Math.max(hit, r.hit); draw(id, box) }
  if (hit > 170 && now - knocked > 110) { knocked = now; play('tick') }
  quiet = moved < 0.12 ? quiet + 1 : 0
  // 停稳就歇着；有东西一直在墙角抖也不陪到底
  frame = quiet < 12 && now < until ? requestAnimationFrame(tick) : 0
}
function wake() {
  if (calm || view.value || !shown.value) return
  quiet = 0
  until = performance.now() + 6000
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick) }
}
function rest() { cancelAnimationFrame(frame); frame = 0 }
function shake(dx: number, dy: number) { if (calm) return; for (const box of boxes.values()) jolt(box, dx, dy); wake() }

// 歪一歪手机。iPhone 要在点按里申请，所以给一个小按钮，不在打开时突然弹系统框
const canAsk = ref(false)
let hinting: ReturnType<typeof setTimeout> | undefined
let level: { beta: number; gamma: number } | null = null
function onTilt(e: DeviceOrientationEvent) {
  if (e.beta === null || e.gamma === null) return
  if (!level) { level = { beta: e.beta, gamma: e.gamma }; canAsk.value = false }
  const next = pullOf(e.beta, e.gamma, level, screen.orientation?.angle ?? 0)
  // 拿在手里总有一点抖，一度以内不算
  if (Math.hypot(next.x - pull.x, next.y - pull.y) < 30) return
  pull = next
  wake()
}
async function allow() {
  canAsk.value = false
  // 同意之前挂的监听收不到数据，重新挂一次
  if ((await askTilt()) && shown.value) { removeEventListener('deviceorientation', onTilt); addEventListener('deviceorientation', onTilt) }
}
function halt() { rest(); clearTimeout(hinting); removeEventListener('deviceorientation', onTilt); removeEventListener('resize', lay) }

// 拖着前板：往下推是关，松手没过线就弹回来，里面的东西跟着惯性跑。
// 往上是继续往外拉：拉到头后越拉越沉，过了这条线，木榫一响就翻到底板背面
const OVER = 65
const pulling = ref(false)
/** 往外使了多大劲，0–1 */
const strain = ref(0)
let grab: { from: number; y: number; at: number; v: number; off: number } | null = null
let dragged = false
function lipDown(e: PointerEvent) { if (e.button > 0) return; dragged = false; grab = { from: e.clientY, y: e.clientY, at: e.timeStamp, v: 0, off: 0 }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function lipMove(e: PointerEvent) {
  if (!grab) return
  const off = e.clientY - grab.from
  if (!pulling.value && Math.abs(off) < 5) return
  pulling.value = dragged = true
  const v = Math.max(-1600, Math.min(1600, ((e.clientY - grab.y) / Math.max(4, e.timeStamp - grab.at)) * 1000))
  shake(0, (grab.v - v) * 0.4)
  // 橡皮筋：使两分劲才动一分
  const over = !view.value && off < 0 ? -off * 0.45 : 0
  strain.value = Math.min(1, over / OVER)
  if (over > 12) void loadUnder().catch(() => {})
  Object.assign(grab, { y: e.clientY, at: e.timeStamp, v, off: off > 0 ? off : view.value ? off * 0.12 : -over })
  sheet.value!.style.translate = `0 ${grab.off.toFixed(1)}px`
  if (over >= OVER) flipOver()
}
function flipOver() {
  grab = null
  pulling.value = false
  strain.value = 0
  sheet.value!.style.translate = ''
  void look('under')
}
function lipUp() {
  const g = grab
  grab = null
  if (!pulling.value) return
  pulling.value = false
  strain.value = 0
  if (g && (g.off > 110 || g.v > 900)) return close()
  sheet.value!.style.translate = ''
  if (g) shake(0, g.v * 0.4 - 160)
}
/** 拖过之后浏览器补的那次点击不算 */
function lipClick() { if (dragged) dragged = false; else close() }

const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer" @after-enter="shake(0, 330)" @after-leave="closed">
      <div v-if="shown" class="scrim" @click.self="close()" @keydown="onKeydown">
        <section ref="sheet" class="drawer" :class="{ pulling }" role="dialog" aria-modal="true" :aria-label="view ? `桌子的抽屉：${NAMES[view]}` : '桌子的抽屉'" tabindex="-1">
          <header>
            <button v-if="view" type="button" class="key back" aria-label="回到抽屉" @click="back"><ArrowLeft :size="18" /></button>
            <h2>{{ view ? NAMES[view] : '桌子的抽屉' }}</h2>
            <button v-if="canAsk && !view" type="button" class="key wide" @click="allow"><Smartphone :size="15" />歪一歪会滚</button>
            <button type="button" class="key" aria-label="关上抽屉" data-silent @click="close()"><X :size="18" /></button>
          </header>

          <div v-if="!view" class="grid" :data-n="cells.length">
            <button v-for="c in cells" :key="c.id" type="button" class="cell" data-silent :data-cell="c.id" :aria-label="`${NAMES[c.id]}，${c.count}`" @click="look(c.id)">
              <span class="label">{{ NAMES[c.id] }}<b class="num">{{ c.count }}</b></span>
              <span v-if="!things[c.id].length" class="none">空着</span>
              <span v-for="t in things[c.id]" :key="t.key" class="thing" :class="c.id" :style="t.hue ? { '--hue': t.hue } : undefined" aria-hidden="true">
                <component :is="badgeIcon(t.icon!)" v-if="c.id === 'badges'" :size="17" :stroke-width="2" />
                <svg v-else-if="c.id === 'tapes'" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#fffaf0" stroke="#211b16" stroke-width="2" /><path d="M17 17c1-2 4-1 4 2s-4 5-7 3-3-8 1-10 10 0 10 6-5 10-10 9" fill="none" stroke="var(--hue, #8c6239)" stroke-width="1.800" stroke-linecap="round" /></svg>
                <svg v-else-if="c.id === 'fortunes'" viewBox="0 0 46 22"><rect x="2" y="3" width="42" height="16" rx="7" fill="#fffaf0" stroke="#211b16" stroke-width="2" /><path d="M39 5q-4 6 0 12" fill="none" stroke="#211b16" stroke-width="1.400" /><rect x="15" y="3" width="11" height="16" fill="#d94a2b" stroke="#211b16" stroke-width="1.400" /></svg>
              </span>
            </button>
          </div>

          <div v-if="!view" class="nooks"><button type="button" data-silent data-nook="plates" @click="look('plates')"><HandIcon name="bookmark" :size="18" /> 盖藏书票</button><button type="button" data-silent data-nook="toys" @click="look('toys')"><HandIcon name="lamp" :size="18" /> 小摆件</button><button type="button" data-silent data-nook="trophies" @click="look('trophies')"><svg class="cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5H3q0 7 5 7M17 5h4q0 7-5 7M12 14v5" fill="none" /><path d="M6.5 3h11q1 11-5.5 12Q5.5 14 6.5 3ZM8 18h8v3.5H8Z" /></svg>战利品架</button></div>

          <UnderDeskWall v-else-if="view === 'under'" class="wall" />
          <div v-else class="room" :class="{ tall: view === 'trophies' }">
            <BookplateShelf v-if="view === 'plates'" />
            <OrnamentShelf v-else-if="view === 'toys'" />
            <TrophyShelf v-else-if="view === 'trophies'" @leave="close" />
            <template v-else-if="view === 'tickets'">
              <EmptyState v-if="!tickets.length" class="blank" mood="cheer" title="还没有票根" description="和朋友联机打完一局，就会撕一张留在这里。" />
              <ul v-else class="stubs"><li v-for="t in tickets" :key="t.id"><TicketStub :ticket="t" /></li></ul>
              <UiButton v-if="more" size="sm" class="next" :loading="busy" @click="loadTickets">再往前翻</UiButton>
            </template>
            <template v-else-if="view === 'badges'">
              <EmptyState v-if="!badges?.length" class="blank" mood="cheer" title="还没有徽章" description="玩一局、做顿饭，都可能解锁一枚。" />
              <ul v-else class="coins"><li v-for="a in badges" :key="a.code"><span class="coin"><component :is="badgeIcon(a.icon)" :size="22" :stroke-width="1.9" /></span><span><b>{{ a.name }}</b><small>{{ a.desc }}</small><small class="num">{{ when(a.unlocked_at!) }}</small></span></li></ul>
            </template>
            <TapeShelf v-else-if="view === 'tapes'" @changed="tapes = $event"><template #player="{ tape }"><PaperTape :key="tape.id" :tape="tape" /></template></TapeShelf>
            <template v-else>
              <EmptyState v-if="!fortunes.length" class="blank" mood="puzzled" title="还没抽过签" description="每天可以抽一支，抽过的都收在这里，最多留 30 支。" />
              <ul v-else class="slips"><li v-for="(f, i) in fortunes" :key="i"><em>{{ f.rank }}</em><span><b>{{ f.poem }}</b><small><span class="num">{{ f.day }}</span> · 宜玩{{ gameById(f.game)?.name }}<template v-if="f.dish"> · 宜吃{{ f.dish.title }}</template></small></span></li></ul>
              <UiButton size="sm" class="next" @click="close(() => { ui.omikujiOpen = true })">{{ fortunes[0]?.day === today() ? '看今天这支' : '抽今天的签' }}</UiButton>
            </template>
          </div>

          <button type="button" class="lip" aria-label="推回抽屉" title="推回抽屉" data-silent @pointerdown="lipDown" @pointermove="lipMove" @pointerup="lipUp" @pointercancel="lipUp" @click="lipClick"><i aria-hidden="true" /><span v-if="strain > .25" class="creak" aria-hidden="true">{{ strain > .7 ? '再使点劲…' : '好像还能拉？' }}</span></button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: 100; display: flex; align-items: flex-end; justify-content: center; overflow: hidden; background: var(--scrim); }
/* 木头的颜色不跟纸走，深色下整体压暗 */
.drawer { --floor: #dcb277; --floor-line: #8c623926; --wall: #8a5c30; --wall-dark: #5c3b1c; --lip: #c08a4c; --lip-edge: #7d532a; --wood-ink: #3d2813; position: relative; display: flex; flex-direction: column; width: 100%; max-width: 880px; max-height: 90dvh; overflow: hidden; border: 2px solid #211b16; border-bottom: 0; border-radius: 14px 14px 0 0; background: var(--wall); outline: none; transition: translate .34s var(--ease-spring); }
[data-theme='dark'] .drawer { --floor: #715436; --floor-line: #0000002b; --wall: #4c3620; --wall-dark: #2b1d10; --lip: #61462b; --lip-edge: #2b1d10; --wood-ink: #f7ead2; }
.pulling { transition: none; }
.drawer::before { content: ''; position: absolute; z-index: 1; inset: 0 0 auto; height: 14px; background: linear-gradient(#0006, transparent); pointer-events: none; }
header { flex: none; display: flex; align-items: center; gap: 9px; padding: 13px 12px 10px 16px; } h2 { flex: 1; min-width: 0; color: #fffaf0; font-size: 16px; font-weight: 800; line-height: 1.3; }
.key { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 5px; flex: none; min-width: 34px; height: 34px; padding: 0; border: 1.5px solid #211b16; border-radius: 10px; background: #fffaf0; color: #211b16; box-shadow: 0 2px 0 var(--wall-dark); transition: transform .18s var(--ease-spring), box-shadow .15s; } .key:active { transform: translateY(2px); box-shadow: 0 0 0 var(--wall-dark); } .key::after { content: ''; position: absolute; inset: -4px; } .wide { padding: 0 11px; font-size: 12px; font-weight: 700; } .key:focus-visible, .cell:focus-visible, .lip:focus-visible { outline: 2.5px solid #fffaf0; outline-offset: -4px; } .key:focus-visible { outline-offset: 2px; }

.grid { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; min-height: 0; padding: 2px 11px 11px; }
.cell { position: relative; min-width: 0; height: clamp(104px, 23dvh, 190px); padding: 0; overflow: hidden; border: 1.5px solid #211b16; border-radius: 8px; background: repeating-linear-gradient(2deg, transparent 0 13px, var(--floor-line) 13px 14px), var(--floor); color: var(--wood-ink); box-shadow: inset 0 7px 12px -3px #2c180899, inset 6px 0 9px -6px #2c180880, inset -6px 0 9px -6px #2c180880; text-align: left; }
[data-n='3'] > :last-child { grid-column: 1 / -1; }
.label { position: absolute; z-index: 1; left: 8px; top: 8px; display: flex; align-items: center; gap: 6px; padding: 2px 8px; border: 1.2px solid #211b16; border-radius: 5px; background: #fffaf0; color: #211b16; font-size: 12px; font-weight: 800; line-height: 1.5; box-shadow: 0 1.5px 0 #0003; } .label b { color: #a63218; font-size: 11.5px; }
.none { position: absolute; inset: 24px 0 0; display: grid; place-items: center; font-size: 12.5px; opacity: .85; }
.thing { position: absolute; left: 0; top: 0; display: grid; place-items: center; pointer-events: none; }
.thing.tickets { width: 44px; height: 28px; border: 1.6px solid #211b16; border-radius: 4px; background: linear-gradient(90deg, var(--hue, #8c6239) 0 30%, #211b1666 30% 33%, #fffaf0 33%); box-shadow: 0 1.5px 2px #0004; }
.thing.badges { width: 32px; height: 32px; border: 1.6px solid #211b16; border-radius: 50%; background: conic-gradient(from 200deg, #f6d477, #d6941b, #fce8a8, #c47e0d, #f6d477); color: #5b3a05; box-shadow: 0 1.5px 2px #0004; }
.thing.tapes { width: 34px; height: 34px; } .thing.fortunes { width: 40px; } .thing svg { width: 100%; }
[data-theme='dark'] .thing { filter: brightness(.86); }

.room { --ear-behind: var(--floor); flex: 0 1 calc(2 * clamp(104px, 23dvh, 190px) + 22px); min-height: 0; padding: 14px 13px 18px; overflow: auto; overscroll-behavior: contain; background: repeating-linear-gradient(2deg, transparent 0 13px, var(--floor-line) 13px 14px), var(--floor); box-shadow: inset 0 9px 14px -6px #2c180899; }
.room ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; } .room li { min-width: 0; } .stubs li > * { height: 100%; }
.next { display: flex; margin: 16px auto 0; } .blank { border-radius: 14px; background: var(--surface); }
.coins li, .slips li { display: flex; align-items: center; gap: 12px; padding: 11px 13px; border: 1.5px solid #211b162e; border-radius: 12px; background: #fffaf0; color: #211b16; box-shadow: 0 2.5px 0 var(--lip-edge); } [data-theme='dark'] :is(.coins, .slips) li { background: #ddd2bd; }
.coins b, .slips b { display: block; font-size: 13.5px; line-height: 1.45; } .slips b { font-family: var(--serif); } .coins small, .slips small { display: block; margin-top: 1px; color: #5d4f40; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; } .coins li > :last-child, .slips li > :last-child { min-width: 0; }
.coin { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border-radius: 50%; background: conic-gradient(from 200deg, #f6d477, #d6941b, #fce8a8, #c47e0d, #f6d477); color: #5b3a05; box-shadow: inset 0 0 0 3px #ffffff73; }
.slips em { flex: none; padding: 7px 5px; border-radius: 5px; background: #c23c20; color: #fffdf7; font: 900 14px/1.15 var(--serif); font-style: normal; writing-mode: vertical-rl; }

.nooks { flex: none; display: flex; gap: 9px; padding: 0 11px 11px; } .nooks button { flex: 1; min-width: 0; min-height: 42px; padding: 0 4px; border: 1.5px solid #211b16; border-radius: 8px; background: linear-gradient(var(--lip), color-mix(in srgb, var(--lip) 84%, #211b16)); color: #fffaf0; font-size: 13px; font-weight: 800; white-space: nowrap; box-shadow: 0 2.5px 0 var(--wall-dark), inset 0 1px 0 #fff3; text-shadow: 0 1px 1px #0006; transition: transform .18s var(--ease-spring), box-shadow .14s; } .nooks button:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--wall-dark); } .nooks button:focus-visible { outline: 2.5px solid #fffaf0; outline-offset: 2px; }
.cup { display: inline-block; width: 18px; height: 18px; margin: -3px 4px 0 0; vertical-align: middle; fill: #f6d365; stroke: #211b16; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
/* 三十九件，多给它一点高度，少滚几下。顶上的纸牌要贴着边停住，留白由架子自己给 */
.room.tall { flex-basis: 66dvh; padding-top: 0; }
.wall { flex: 0 1 auto; min-height: 0; max-height: calc(2 * clamp(104px, 23dvh, 190px) + 90px); }
.creak { position: absolute; left: 50%; top: 5px; color: #fffaf0; font-size: 11.5px; font-weight: 700; white-space: nowrap; text-shadow: 0 1px 2px #0009; transform: translateX(64px); }
/* 前板：整条都能按，也能抓着往下推；往上是接着往外拉 */
.lip { position: relative; flex: none; display: grid; place-items: center; width: 100%; height: calc(52px + var(--safe-b)); padding: 0 0 var(--safe-b); border: 0; border-top: 2px solid #211b16; background: linear-gradient(var(--lip), color-mix(in srgb, var(--lip) 82%, #211b16)); cursor: grab; touch-action: none; box-shadow: inset 0 2px 0 #fff3; } .lip:active { cursor: grabbing; }
.lip i { width: 92px; height: 17px; border: 2px solid #211b16; border-top-width: 1.5px; border-radius: 5px 5px 14px 14px; background: linear-gradient(#fce8a8, #d6941b 55%, #a86a0c); box-shadow: 0 3px 0 #0003; transition: transform .2s var(--ease-spring); } @media (hover: hover) { .lip:hover i { transform: translateY(2px); } }
.drawer-enter-active, .drawer-leave-active { transition: opacity .2s ease; } .drawer-enter-active .drawer { transition: transform .42s var(--ease-out); } .drawer-leave-active .drawer { transition: transform .22s ease-in; }
.drawer-enter-from, .drawer-leave-to { opacity: 0; } .drawer-enter-from .drawer, .drawer-leave-to .drawer { transform: translateY(100%); }
@media (min-width: 768px) { .nooks { padding: 0 14px 14px; } .wall { max-height: 60dvh; } .grid { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 11px; padding: 2px 14px 14px; } .cell { height: clamp(150px, 28dvh, 230px); } [data-n='3'] > :last-child { grid-column: auto; } .room { flex-basis: 52dvh; padding: 18px 18px 22px; } .room.tall { flex-basis: 62dvh; } }
@media (max-height: 480px) { .grid { gap: 7px; padding-bottom: 7px; } .cell { height: 76px; } .nooks { padding-bottom: 8px; } .nooks button { min-height: 34px; } .room { flex-basis: 206px; } .lip { height: 38px; } header { padding-block: 9px 7px; } }
</style>
