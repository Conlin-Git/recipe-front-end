<script setup lang="ts">
/**
 * 首页冰箱门：大家的便条用和纸胶带贴成一排慢慢走，可以当场再贴一张。
 *
 * 四张以上才滚动：同样的内容排两遍，往左走完一半就无缝回到开头。鼠标停上去、键盘选中、手指按住都会停；
 * 手指左右滑是在拨动动画本身的进度，松手后从拨到的地方接着走。系统开了「减弱动态效果」时改成普通的横向滚动。
 * 便条顶上的和纸胶带能撕起来重贴，贴歪的角度只留在这次打开期间。
 */
import { Pause, Play, Plus } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getFeaturedNotes, likeNote, type FeaturedNote } from '../../api/life'
import { inkIn } from '../../composables/useInkTyping'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { useRest } from '../../design-system/rest'
import { season } from '../../design-system/season'
import { play } from '../../design-system/sound'
import { prefetch } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { weighted } from '../desk/deskLife'
import { lazyDesk } from '../desk/lazy'
import { DOODLE_MAP, formatNoteDate, sealMeta } from '../life/journalAssets'
import { NOTE_COLORS } from '../life/noteColors'
import { artUrl } from '../life/pixelNote'
import TapeNote from '../life/TapeNote.vue'
import HandIcon from '../ui/HandIcon.vue'

// 点了「贴一张」才下载编辑器
const NoteComposer = lazyDesk('便条', () => import('../life/NoteComposer.vue'), () => { writing.value = false })

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()

/** 没登录时的样子，不是真的留言；三张加上末尾的登录引导正好排满 */
const SAMPLES: FeaturedNote[] = ([['冰箱里的西瓜记得吃', 'pink', '🍉', -2.4], ['今晚谁来做饭？', 'yellow', '🍜', 1.8], ['牛奶喝完了，路过带一盒', 'blue', '', -1.2]] as const)
  .map(([text, color, emoji, rotate], i) => ({ id: -1 - i, text, color, emoji, rotate, likes: 0, liked: false, author: '示例', created_at: '' }))
const ROLL_FROM = 4, SECONDS_EACH = 4.5
/** 一遍至少要这么多张才盖得住最宽的页面，不够就重复几次 */
const FILL = 6
const RESUME_MS = 1500

const notes = ref<FeaturedNote[]>([])
const total = ref(0)
const loading = ref(true)
async function load(token: string) {
  try {
    const data = await getFeaturedNotes()
    if (auth.token === token) { notes.value = data.notes; total.value = data.total }
  } catch { /* 取不到就只留「来贴一张」，不影响首页其他内容 */ } finally { if (auth.token === token) loading.value = false }
}
watch(() => [auth.token, auth.who] as const, ([token, who], old) => {
  if (old && old[1] !== who) writing.value = false // 换了人，上一位正写着的不能留在他面前
  if (auth.expired) return // 等他登回来，先不动
  notes.value = token ? [] : SAMPLES
  total.value = 0
  loading.value = !!token
  if (token) void load(token)
}, { immediate: true })
/** 刚贴的一张排到最前面，让人马上看见 */
async function posted(id: number, page: number) {
  await load(auth.token)
  const i = notes.value.findIndex((n) => n.id === id)
  if (i > 0) notes.value = [notes.value[i]!, ...notes.value.filter((n) => n.id !== id)]
  toast.success(`贴在手账本第 ${page} 页了`, { silent: true, duration: 5000, action: { label: '去看看', run: () => go(`/life/wall?page=${page}`) } })
  await nextTick()
  if (notes.value[0]?.id === id) inkIn(fridge.value?.querySelector('.note')?.querySelector('p'))
}
const fridge = ref<HTMLElement | null>(null)
useRest(fridge)
const writing = ref(false)
const compose = () => { if (auth.isLoggedIn) writing.value = true; else ui.requireLogin('/life/wall?compose=1') }

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const calm = ref(motion.matches)
const onMotion = () => { calm.value = motion.matches }
onMounted(() => motion.addEventListener('change', onMotion))

const rolling = computed(() => auth.isLoggedIn && !calm.value && notes.value.length >= ROLL_FROM)
/** 滚动时排两遍；每张都带上自己的位置，重复的也有各自的 key */
const lanes = computed(() => (rolling.value ? [0, 1].map(() => Array.from({ length: Math.ceil(FILL / notes.value.length) }, () => notes.value).flat()) : [notes.value]))
const seconds = computed(() => lanes.value[0]!.length * SECONDS_EACH)

const stopped = ref(false)
const held = ref(false)
const track = ref<HTMLElement | null>(null)
let resume: ReturnType<typeof setTimeout> | undefined
let finger: { id: number; x: number } | null = null
function down(e: PointerEvent) {
  if (!rolling.value || e.pointerType === 'mouse' || finger) return
  finger = { id: e.pointerId, x: e.clientX }
  held.value = true
  clearTimeout(resume)
}
function move(e: PointerEvent) {
  const el = track.value, roll = el?.getAnimations?.()[0]
  if (!finger || e.pointerId !== finger.id || !el || !roll) return
  const span = seconds.value * 1000, at = Number(roll.currentTime ?? 0) - ((e.clientX - finger.x) / (el.scrollWidth / 2)) * span
  finger.x = e.clientX
  roll.currentTime = ((at % span) + span) % span
}
function up(e: PointerEvent) {
  if (finger?.id !== e.pointerId) return
  finger = null
  resume = setTimeout(() => { held.value = false }, RESUME_MS)
}
// ---- 撕胶带：捕获指针要赶在这一下按下里做，怎么撕等碰到了才下载 ----
const tapes = reactive(new Map<number, number>())
const loadPeel = () => import('../life/peelTape')
const warmPeel = () => { loadPeel().catch(() => {}) }
let letGo = () => {}, pressing = false
function peel(n: FeaturedNote, e: PointerEvent) {
  if (e.button > 0 || pressing) return
  const tape = e.currentTarget as HTMLElement, note = tape.closest<HTMLElement>('.note')!
  tape.setPointerCapture?.(e.pointerId)
  held.value = pressing = true
  clearTimeout(resume)
  let up = false
  const lift = (end: PointerEvent) => {
    if (end.pointerId !== e.pointerId) return
    up = true
    pressing = false
    tape.removeEventListener('pointerup', lift)
    tape.removeEventListener('pointercancel', lift)
    clearTimeout(resume)
    resume = setTimeout(() => { held.value = false }, RESUME_MS)
  }
  tape.addEventListener('pointerup', lift)
  tape.addEventListener('pointercancel', lift)
  // 还没下载好就松手了：这次不算，胶带没动过
  loadPeel().then(({ peelTape }) => { if (!up && tape.isConnected) letGo = peelTape(tape, note, e, (tilt) => { tapes.set(n.id, tilt) }) }, () => {})
}
// 键盘选中靠边的便条时浏览器会自己把门往里滚，焦点离开后由模板里的 focusout 归位，否则滚到末尾会露出空白
onBeforeUnmount(() => { letGo(); clearTimeout(resume); motion.removeEventListener('change', onMotion) })

const liking = new Set<number>()
const likeCooldown = new Map<number, number>()
let lastTap: { id: number; at: number } = { id: 0, at: 0 }
function tapNote(n: FeaturedNote, e: MouseEvent) {
  if (n.id <= 0 || (e.target as HTMLElement).closest('button, .washi, .tape')) return
  const now = performance.now()
  if (lastTap.id === n.id && now - lastTap.at < 280) {
    lastTap = { id: 0, at: 0 }
    void like(n, e)
    return
  }
  lastTap = { id: n.id, at: now }
}
async function like(n: FeaturedNote, e: Event) {
  if (n.id <= 0) return
  if (n.mine) {
    play('nope')
    toast.error('不能给自己盖小红花，留给朋友来贴吧', { silent: true })
    return
  }
  const now = performance.now()
  if (liking.has(n.id) || now - (likeCooldown.get(n.id) ?? 0) < 500) return
  liking.add(n.id)
  likeCooldown.set(n.id, now)
  const flip = () => { n.liked = !n.liked; n.likes = Math.max(0, n.likes + (n.liked ? 1 : -1)) }
  flip()
  play(n.liked ? 'stamp' : 'wood')
  if (n.liked) echoAt(e, '✿ +1', TINTS.sakura)
  try { Object.assign(n, await likeNote(n.id)) } catch (err) { flip(); toast.error(err instanceof Error ? err.message : '没有点上') } finally { liking.delete(n.id) }
}
const go = (path: string) => { if (auth.isLoggedIn) void router.push(path); else ui.requireLogin(path) }
/** 手账页上最多歪 5 度，这里地方小，按比例收到 3 度以内 */
const tilt = (n: FeaturedNote) => Math.max(-3, Math.min(3, n.rotate * 0.6))
const cardBg = (n: FeaturedNote) => (n.paper === 'kraft' ? '#e6cca8' : n.paper === 'polaroid' ? '#fffdf8' : NOTE_COLORS[n.color] ?? NOTE_COLORS.yellow)
</script>

<template>
  <section ref="fridge" class="fridge card" aria-labelledby="fridge-title">
    <header>
      <h2 id="fridge-title"><HandIcon name="book" :size="18" /> 亲友手账本<small v-if="total" class="num"> · {{ total }} 条</small></h2>
      <div class="tools">
        <button v-if="rolling" type="button" class="icon-button" :aria-label="stopped ? '继续滚动' : '暂停滚动'" :title="stopped ? '继续滚动' : '暂停滚动'" @click="stopped = !stopped"><Play v-if="stopped" :size="14" /><Pause v-else :size="14" /></button>
        <button type="button" class="act soft" @pointerdown="prefetch('/life/wall')" @click="go('/life/wall')">翻开手账</button>
        <button type="button" class="act" @click="compose">+ 贴一张</button>
      </div>
    </header>
    <div class="door" :class="{ rolling }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @focusout="rolling && (($event.currentTarget as HTMLElement).scrollLeft = 0)">
      <!-- 书页顶上的四季小挂饰 -->
      <div v-if="season" class="deco" aria-hidden="true"><svg v-for="n in 3" :key="n" width="360" height="14" viewBox="0 0 360 14">
        <template v-if="season === 'winter'"><path d="M0 2q45 9 90 1t90 1 90-1 90-1" stroke="#62584c" fill="none" opacity=".55" /><g class="bulbs"><circle cx="45" cy="7" r="2.800" fill="#ffe484" /><circle cx="135" cy="8" r="2.800" fill="#ff9e82" /><circle cx="225" cy="7" r="2.800" fill="#ffe484" /><circle cx="315" cy="8" r="2.800" fill="#bfe6f7" /></g></template>
        <template v-else-if="season === 'summer'"><path d="M18 0h16l-8 12Z" fill="#e65555" stroke="#2d7353" stroke-width="1.6" /><path d="M23 4v1M28 5v1" stroke="#211b16" stroke-width="1.4" stroke-linecap="round" /><circle cx="332" cy="6" r="4.500" fill="#f6d365" opacity=".85" /></template>
        <template v-else-if="season === 'spring'"><path d="M0 3q60 7 120-1M240 2q60 8 120 0" stroke="#52b386" stroke-width="1.5" fill="none" opacity=".6" /><circle cx="38" cy="7" r="3" fill="#ffb8ce" /><circle cx="84" cy="6" r="2.600" fill="#ffd1e0" /><circle cx="306" cy="6.500" r="3" fill="#ffb8ce" /></template>
        <template v-else><circle cx="36" cy="6" r="4" fill="#b85a26" /><path d="M32 4q4-4 8 0ZM318 4q4-4 8 0Z" fill="#6b4e38" /><circle cx="322" cy="7" r="4" fill="#e6a825" /></template>
      </svg></div>
      <div ref="track" class="track" :class="{ paused: stopped || held || weighted }" :style="{ '--time': `${seconds}s` }">
        <ul v-for="(lane, copy) in lanes" :key="copy" :aria-hidden="copy > 0 || undefined">
          <template v-if="loading"><li v-for="n in 4" :key="n" class="skeleton blank" /></template>
          <li v-for="(n, i) in lane" :key="i" class="note" :class="{ pic: n.art && !n.text }" :style="{ '--r': `${tilt(n)}deg`, background: cardBg(n) }" @click="tapNote(n, $event)">
            <i class="washi" title="按住往旁边撕" aria-hidden="true" :style="{ '--tape': `${(tapes.get(n.id) ?? -2).toFixed(1)}deg` }" @pointerenter="warmPeel" @pointerdown.stop="peel(n, $event)" />
            <span v-if="n.doodle && DOODLE_MAP[n.doodle]" class="doodle-mini" aria-hidden="true" v-html="DOODLE_MAP[n.doodle]" />
            <span v-else-if="n.emoji" class="sticker" aria-hidden="true">{{ n.emoji }}</span>
            <img v-if="n.art && artUrl(n.art)" class="art" :src="artUrl(n.art)" :alt="n.text ? '' : `${n.author}画的像素贴纸`" />
            <p v-if="n.text">{{ n.text }}</p>
            <TapeNote v-if="n.voice" :voice="n.voice" :tabindex="copy > 0 || i >= notes.length ? -1 : undefined" />
            <button v-if="n.id > 0 && n.likes > 0" type="button" class="like-seal num" :class="[sealMeta(n.likes).tier, { on: n.liked, readonly: n.mine }]" :aria-pressed="n.mine ? undefined : n.liked" :aria-label="`小红花，${n.likes}`" :tabindex="copy > 0 || i >= notes.length ? -1 : undefined" data-silent @click.stop="like(n, $event)">{{ sealMeta(n.likes).label }}</button>
            <footer><span class="author">{{ n.author }}</span><time class="date num">{{ formatNoteDate(n.created_at) }}</time></footer>
          </li>
          <li v-if="!rolling && !loading" class="add"><button type="button" @click="compose"><Plus :size="18" />{{ auth.isLoggedIn ? '来贴一张' : '登录后翻看手账本' }}</button></li>
        </ul>
      </div>
    </div>
    <NoteComposer v-if="writing" open quick @close="writing = false" @posted="posted" />
  </section>
</template>

<style scoped>
.fridge { --w: 156px; --h: 90px; --gap: 12px; flex: none; overflow: hidden; border-color: var(--border-strong); }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 9px 6px 13px; border-bottom: 1px solid var(--border); }
h2 { min-width: 0; overflow: hidden; font-size: 12.5px; font-weight: 700; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; } h2 small { font-size: inherit; font-weight: inherit; }
.tools { flex: none; display: flex; align-items: center; gap: 5px; } .tools .icon-button { width: 26px; height: 26px; min-width: 26px; min-height: 26px; border-radius: 8px; }
.act { position: relative; min-height: 26px; padding: 0 10px; border: 0; border-radius: 8px; background: var(--accent-soft); color: var(--accent); font-size: 11.5px; font-weight: 700; line-height: 1.2; white-space: nowrap; transition: transform .18s var(--ease-spring); } .act:active { transform: scale(.94); } .act::after, .tools .icon-button::after { content: ''; position: absolute; inset: -8px -2px; } .tools .icon-button { position: relative; } .soft { background: none; color: var(--text); padding: 0 6px; }
/* 手账纸面底纹：暖点阵宣纸，和亲友手账本同一种质感 */
.door { position: relative; padding: 13px 0 14px; background-color: #f6efe2; background-image: radial-gradient(rgba(110, 88, 62, .16) 1.1px, transparent 1.1px); background-size: 16px 16px; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; }
[data-theme='dark'] .door { background-color: #241f1a; background-image: radial-gradient(rgba(255, 236, 204, .08) 1.1px, transparent 1.1px); }
.deco { position: absolute; z-index: 1; left: 0; right: 0; top: 0; display: flex; height: 14px; overflow: hidden; pointer-events: none; } .deco svg { flex: none; } .bulbs circle { animation: bulb 2.4s ease-in-out infinite alternate; } .bulbs circle:nth-child(2) { animation-delay: .6s; } .bulbs circle:nth-child(3) { animation-delay: 1.2s; } @keyframes bulb { from { opacity: .5; } }
.track { display: flex; width: max-content; }
ul { display: flex; gap: var(--gap); margin: 0; padding: 0 var(--gap) 0 0; list-style: none; }
.door:not(.rolling) ul { padding-left: 14px; }
/* 滚动时两端淡出；竖着滑仍然滚页面，横着滑交给脚本 */
.rolling { overflow: hidden; touch-action: pan-y; -webkit-mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent); mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent); }
.rolling .track { -webkit-user-select: none; user-select: none; will-change: transform; animation: roll var(--time) linear infinite; }
@keyframes roll { to { transform: translate3d(-50%, 0, 0); } }
.track.paused { animation-play-state: paused; }
/* 只认键盘焦点：用鼠标点过赞的按钮一直占着焦点，不能因此永远停住 */
.door:has(:focus-visible) .track { animation-play-state: paused; }
@media (hover: hover) { .door:hover .track { animation-play-state: paused; } .note:hover { transform: rotate(0) translateY(-4px) scale(1.04); } }
li { flex: none; width: var(--w); height: var(--h); scroll-snap-align: center; }
.note { position: relative; display: flex; flex-direction: column; gap: 3px; padding: 16px 10px 2px 11px; border-radius: 3px 3px 16px 3px; color: #2b2316; box-shadow: 0 2px 4px rgba(0, 0, 0, .13), 0 8px 14px -8px rgba(0, 0, 0, .26); transform: rotate(var(--r)); transition: transform .26s var(--ease-spring); }
/* 半透明和纸胶带，加右下角微卷的折角 */
.washi { position: absolute; z-index: 1; left: 50%; top: -4px; width: 38px; height: 12px; margin-left: -19px; border-radius: 2px; background: rgba(255, 255, 255, .56); box-shadow: 0 1px 2px rgba(0, 0, 0, .08); transform: rotate(var(--tape, -2deg)); transition: transform .28s var(--ease-spring), box-shadow .2s; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; } .washi::after { content: ''; position: absolute; inset: -7px -8px; }
/* 撕起来的那一头翘向人，露出发黄的背胶；--side 是往哪边拽，--peel 是撕了多少 */
.washi.peeling { box-shadow: 0 calc(1px + var(--peel) * 8px) calc(2px + var(--peel) * 9px) rgba(38, 28, 16, .3); transform: perspective(170px) rotate(calc(var(--tape) - var(--side) * var(--peel) * 22deg)) rotateY(calc(var(--side) * var(--peel) * -56deg)); transform-origin: calc(50% - var(--side) * 50%) 50%; transition: none; cursor: grabbing; }
.washi.peeling::before { content: ''; position: absolute; top: -1px; bottom: -1px; width: calc(10% + var(--peel) * 52%); border-radius: 4px; background: linear-gradient(90deg, rgba(38, 28, 16, .3), var(--ivory-edge) 26%, var(--ivory) 62%, rgba(38, 28, 16, .16)); opacity: .94; } .washi[data-side='right']::before { right: -1px; } .washi[data-side='left']::before { left: -1px; transform: scaleX(-1); }
.note::after { content: ''; position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; border-bottom-right-radius: 16px; background: linear-gradient(135deg, transparent 48%, rgba(33, 27, 22, .12) 52%, rgba(255, 255, 255, .45) 100%); pointer-events: none; }
.doodle-mini { position: absolute; left: 6px; top: 3px; width: 20px; height: 20px; pointer-events: none; } .doodle-mini ~ p { text-indent: 17px; }
.sticker { position: absolute; right: 6px; top: 3px; font-size: 16px; line-height: 1.2; } .note:has(.like-seal) .sticker { right: 22px; }
.art { position: absolute; right: 7px; top: 9px; width: 42px; height: 42px; border-radius: 6px; image-rendering: pixelated; } .art + p { padding-right: 44px; } .pic .art { left: 50%; right: auto; top: 11px; width: 50px; height: 50px; margin-left: -25px; }
.note p { overflow: hidden; color: inherit; font-size: 12px; font-weight: 550; line-height: 1.38; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .note:has(.tape) p { -webkit-line-clamp: 1; }
.note footer { display: flex; align-items: baseline; justify-content: space-between; gap: 5px; margin-top: auto; padding-bottom: 3px; }
.note .author { flex: 1; min-width: 0; overflow: hidden; color: rgba(43, 35, 22, .72); font-size: 10.5px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.note .date { flex: none; white-space: nowrap; color: rgba(43, 35, 22, .74); font-size: 10px; }
.like-seal { position: absolute; top: -7px; right: -7px; z-index: 2; display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 5px; border-radius: 999px; border: 1.3px dashed rgba(217, 74, 43, .55); background: rgba(255, 253, 247, .94); color: rgba(217, 74, 43, .82); font-size: 10px; font-weight: 800; transform: rotate(9deg); box-shadow: 0 2px 5px rgba(38, 28, 16, .16); }
.like-seal.readonly { cursor: default; }
.like-seal.on { border-style: solid; border-color: #a63218; background: #d94a2b; color: #fffdf7; }
.like-seal.tier-2 { border: 1.3px dashed #b8321a; box-shadow: 0 0 0 1.5px rgba(217, 74, 43, .22); }
.like-seal.tier-3 { border: 1.3px solid #e6b84c; background: linear-gradient(135deg, #c93b20, #e69d2a 55%, #b52d14); color: #fff9e6; }
.add button { display: grid; place-content: center; justify-items: center; gap: 5px; width: 100%; height: 100%; padding: 0 12px; border: 1.5px dashed #988c7d; border-radius: 12px; background: none; color: #63584c; font-size: 12.5px; font-weight: 650; } [data-theme='dark'] .add button { border-color: #756b5e; color: #d8cdbd; }
.blank { border-radius: 3px 3px 16px 3px; }
@media (min-width: 1024px) { .fridge { --w: 170px; --h: 100px; --gap: 14px; } h2 { font-size: 13px; } .door { padding: 16px 0 17px; } .note p { font-size: 12.5px; } }
@media (max-height: 640px) { .fridge { --h: 82px; } .door { padding: 11px 0 11px; } .note { padding-top: 13px; } }
</style>
