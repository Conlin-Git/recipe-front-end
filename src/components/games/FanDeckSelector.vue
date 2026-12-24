<script setup lang="ts">
/**
 * TCG 扇形牌堆：左右拖、滚轮、方向键换牌，居中的一张会扫过一道彩虹箔光，鼠标移上去随光标倾斜。
 * 首尾相接，往哪边都能一直走。只渲染看得见的几张；拖动时直接跟手，松手后按惯性落到最近的一张。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { burstSparks, echoAt, pointOf } from '../../design-system/comicPop'
import { coverStyle } from '../../design-system/coverFlight'
import { reducedMotion } from '../../design-system/motion'
import { season } from '../../design-system/season'
import { play, vibrate } from '../../design-system/sound'
import type { DeckCard } from '../../games/deck'
import FoilGlint from '../desk/FoilGlint.vue'
import HandIcon from '../ui/HandIcon.vue'
import type { IconName } from '../ui/handIcons'
import '../ui/handIconsMore'
import AssetImage from './AssetImage.vue'
import GameArt from './GameArt.vue'

const props = defineProps<{ cards: DeckCard[]; seals: Record<string, { icon: IconName; text: string }> }>()
const emit = defineEmits<{ launch: [card: DeckCard]; board: [card: DeckCard] }>()
const cur = defineModel<number>({ required: true })

const media = matchMedia('(min-width: 1024px)')
const wide = ref(media.matches)
const onWide = () => { wide.value = media.matches }
const step = computed(() => (wide.value ? 156 : 124))
const offset = ref(0)
const dragging = ref(false)
const n = computed(() => props.cards.length)
/** 三张起才首尾相接：一两张时接上，同一张牌会同时出现在两边，所以还是到头就停 */
const loop = computed(() => n.value > 2)
/** 走到第几格。绕圈时一直往上加或往下减，不折回来，这样过了接口方向也不会反；对应哪张牌用 wrap 换算 */
const spot = ref(cur.value)
const wrap = (v: number) => ((v % n.value) + n.value) % n.value
const clamp = (v: number) => (loop.value ? v : Math.max(0, Math.min(n.value - 1, v)))
const pos = computed(() => spot.value - offset.value)
const nearest = computed(() => (dragging.value ? clamp(Math.round(pos.value)) : spot.value))
const chosen = computed(() => props.cards[wrap(nearest.value)])
const tilt = ref<{ x: number; y: number } | null>(null)

/** 两边各看得到多远；half 是半圈，同一张牌只画在离中间近的那一边 */
const reach = computed(() => (wide.value ? 3.8 : 3.2)), half = computed(() => (loop.value ? n.value / 2 : Infinity))
/** 牌少到绕圈的接口就在眼前 */
const tight = computed(() => half.value < reach.value)
const slots = computed(() => {
  const list: number[] = []
  for (let v = Math.ceil(pos.value - reach.value); v <= pos.value + reach.value; v++) if (loop.value ? Math.abs(v - pos.value) < half.value : v >= 0 && v < n.value) list.push(v)
  return list
})
const shown = computed(() => slots.value.map((v) => {
  const i = wrap(v), card = props.cards[i]!, d = v - pos.value, abs = Math.abs(d), center = abs < 0.35
  const lean = center && tilt.value && !dragging.value ? ` perspective(700px) rotateX(${tilt.value.x.toFixed(1)}deg) rotateY(${tilt.value.y.toFixed(1)}deg) scale(1.02)` : ''
  return {
    card, i, v, center, key: `${card.id}/${Math.floor(v / n.value)}`,
    style: {
      '--card-hue': card.hue, zIndex: 50 - Math.round(abs * 10), opacity: (Math.max(0, 1 - abs * (wide.value ? 0.26 : 0.32)) * Math.min(1, (half.value - abs) * 2)).toFixed(2), // 牌少时，快到接口的那张先淡掉，再从对面淡进来
      transform: `translate3d(${(d * step.value).toFixed(1)}px, ${(abs ** 1.55 * 20).toFixed(1)}px, 0) rotate(${(d * (wide.value ? 10 : 11.5)).toFixed(1)}deg) scale(${Math.max(0.74, 1 - abs * 0.095).toFixed(3)})${lean}`,
    },
  }
}))

/**
 * 落到某一格。牌多时接口在看不见的地方，位移交给样式过渡，主线程再忙也不掉帧；
 * 牌少时有一张要从这边绕到那边，样式过渡会让它横穿整个台面，改成一帧一帧算。
 */
const gliding = ref(false)
let frame = 0
function halt() { cancelAnimationFrame(frame); gliding.value = false }
function settle(next: number) {
  halt()
  const gap = next - pos.value
  spot.value = next
  cur.value = wrap(next)
  offset.value = 0
  if (!gap || !tight.value || reducedMotion()) return
  offset.value = gap
  gliding.value = true
  const began = performance.now()
  const run = (now: number) => {
    const rest = 1 - Math.max(0, Math.min(1, (now - began) / 360))
    offset.value = gap * rest ** 3
    if (rest) frame = requestAnimationFrame(run); else gliding.value = false
  }
  frame = requestAnimationFrame(run)
}
function goTo(v: number) {
  const next = clamp(v)
  if (next === spot.value) return false
  settle(next)
  play('tick', wrap(next) % 7)
  vibrate(6)
  return true
}
function launch(e?: Event) {
  const card = props.cards[wrap(spot.value)]
  if (!card || spinning.value) return
  play('win')
  if (e) echoAt(e, '出发！✨', '#d94a2b', '#c4821a')
  emit('launch', card)
}

// ---- 拖动 ----
let from: { id: number; x: number; base: number; detent: number; moved: boolean; lastX: number; lastAt: number; speed: number } | null = null
function down(e: PointerEvent) {
  if (spinning.value || from || e.button > 0 || (e.target as Element).closest('.prop')) return
  halt()
  from = { id: e.pointerId, x: e.clientX, base: offset.value, detent: spot.value, moved: false, lastX: e.clientX, lastAt: e.timeStamp, speed: 0 }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!from) return hover(e)
  if (e.pointerId !== from.id) return
  const dx = e.clientX - from.x
  if (!from.moved && Math.abs(dx) < 6) return
  from.moved = dragging.value = true
  const dt = Math.max(1, e.timeStamp - from.lastAt)
  from.speed = from.speed * 0.6 + ((e.clientX - from.lastX) / dt) * 0.4
  from.lastX = e.clientX
  from.lastAt = e.timeStamp
  // 首尾相接时随便拉；只有一两张时到头了越拉越沉
  const raw = from.base + dx / (step.value + 8), room = loop.value ? Infinity : raw > 0 ? spot.value : n.value - 1 - spot.value
  offset.value = Math.sign(raw) * (Math.abs(raw) > room ? room + (Math.abs(raw) - room) * 0.3 : Math.abs(raw))
  if (nearest.value !== from.detent) { from.detent = nearest.value; play('tick', wrap(nearest.value) % 7); vibrate(6) }
}
function up(e: PointerEvent) {
  if (!from || e.pointerId !== from.id) return
  const own = from
  from = null
  dragging.value = false
  if (own.moved) {
    // 快速一甩多走几张
    const fling = e.timeStamp - own.lastAt < 80 ? own.speed * 1.4 : 0
    settle(clamp(Math.round(pos.value - fling)))
    return
  }
  if (offset.value) settle(spot.value) // 按住时停下了没走完的那一段，接着走完
  if (e.type === 'pointercancel') return
  // 指针被舞台接管后浏览器不再把点击派给卡片，这里自己找点中的是哪张
  const hit = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest<HTMLElement>('[data-v]')).find(Boolean)
  if (!hit) return
  const v = Number(hit.dataset.v)
  if (v === spot.value) launch(e); else goTo(v)
}
function hover(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || reducedMotion()) return
  const el = (e.currentTarget as HTMLElement).querySelector('.center')
  const r = el?.getBoundingClientRect()
  if (!r) return
  const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
  tilt.value = Math.abs(x) < 1.15 && Math.abs(y) < 1.15 ? { x: y * -7, y: x * 9 } : null
}
// 触控板一次滑动会连发很多个滚动事件：攒够一格才走一张
let wheel = 0, wheelAt = 0
const short = matchMedia('(max-height: 520px)')
function onWheel(e: WheelEvent) {
  // 横屏手机这类矮屏上整页要能上下滚，竖着滚的留给页面
  if (short.matches && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return
  e.preventDefault()
  if (spinning.value) return
  if (e.timeStamp - wheelAt > 200) wheel = 0
  wheelAt = e.timeStamp
  wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (Math.abs(wheel) < 40) return
  goTo(spot.value + Math.sign(wheel))
  wheel = 0
}

// ---- 盲抽：飞旋减速，停下时金光一闪 ----
const spinning = ref(false)
const boom = ref(0)
/** 盲抽抽中的那张；是 SSR 就烫一层金，自己翻过去的不算 */
const drawn = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
function draw(e?: Event) {
  const count = n.value
  if (spinning.value || count < 2) return
  const at = pointOf(e ?? null)
  const finish = () => {
    spinning.value = false
    play('win')
    vibrate([12, 40, 24])
    boom.value++
    burstSparks(at, '#f6d365', 10)
    const card = props.cards[wrap(spot.value)]!
    drawn.value = card.id
    toast.success(`抽中 ${card.rarity}：《${card.name}》！`, { silent: true })
    trackAct('gacha')
  }
  // 抽到和现在同一张等于没抽
  const ahead = 1 + Math.floor(Math.random() * (count - 1)), start = spot.value
  const land = (v: number) => settle(loop.value ? v : wrap(v))
  spinning.value = true
  if (reducedMotion()) { land(start + ahead); return finish() }
  // 牌很多时一次跨几张，总时长不随牌数变长
  const total = 16, span = ahead + (count < 20 ? count : 0)
  let k = 0, delay = 52
  const tick = () => {
    k++
    land(start + Math.round((span * k) / total))
    play('tick', k % 7)
    if (k >= total) return finish()
    delay = Math.min(230, delay * 1.11)
    timer = setTimeout(tick, delay)
  }
  tick()
}

// ---- 刻度尺：可以点，也可以按住划 ----
const ruler = ref<HTMLElement | null>(null)
function scrub(e: PointerEvent) {
  if (spinning.value) return
  if (e.type === 'pointerdown') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  else if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
  const first = ruler.value!.firstElementChild!.getBoundingClientRect(), last = ruler.value!.lastElementChild!.getBoundingClientRect()
  const to = Math.max(0, Math.min(n.value - 1, Math.round(((e.clientX - first.left) / Math.max(1, last.right - first.left)) * (n.value - 1)))), ahead = wrap(to - spot.value)
  // 从近的那边过去
  goTo(spot.value + (loop.value && ahead <= n.value / 2 ? ahead : loop.value ? ahead - n.value : to - spot.value))
}
/** 正中那格的左右邻居，首尾也算挨着 */
const beside = (i: number) => { const gap = wrap(i - nearest.value); return gap > 0 && (gap === 1 || gap === n.value - 1) }

function onKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [role="dialog"]') || document.querySelector('[role="dialog"]')) return
  if (e.key === 'ArrowRight') goTo(spot.value + 1)
  else if (e.key === 'ArrowLeft') goTo(spot.value - 1)
  // 焦点在按钮上时，回车和空格归那个按钮
  else if (e.key === 'Enter' && !el?.closest('button, a')) launch()
  else if (e.code === 'Space' && !el?.closest('button, a')) draw()
  else return
  e.preventDefault()
}
onMounted(() => { addEventListener('keydown', onKey); media.addEventListener('change', onWide) })
onBeforeUnmount(() => { clearTimeout(timer); halt(); removeEventListener('keydown', onKey); media.removeEventListener('change', onWide) })
const reset = () => { clearTimeout(timer); halt(); spinning.value = false; offset.value = 0; spot.value = cur.value }
watch(() => props.cards, reset)
// 外面直接换了一张：自己走出来的位置换算后是一样的，不会进来
watch(cur, (i) => { if (i !== wrap(spot.value)) reset() })

// ---- 桌角小摆件 ----
const PROPS = {
  winter: { name: '桌角暖茶', text: '桌角热抹茶已续杯~', color: '#2d7353' }, summer: { name: '海边小贝壳', text: '捡到一枚海边小贝壳！', color: '#2d82b9' },
  spring: { name: '纸鹤幸运符', text: '折纸千纸鹤祝你手气好！', color: '#e66487' }, autumn: { name: '银杏叶书签', text: '捡到一枚银杏书签！', color: '#c96a1c' },
} as const
function touchProp(e: Event) {
  const p = PROPS[season.value!]
  play('pop')
  echoAt(e, '✨', p.color)
  toast.success(p.text, { silent: true })
  trackAct('prop')
}
defineExpose({ draw })
</script>

<template>
  <div class="deck">
    <div class="stage" :class="{ dragging }" role="group" aria-roledescription="牌堆" aria-label="左右拖动或用方向键选游戏" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="tilt = null" @wheel="onWheel">
      <i :key="boom" class="flash" :class="{ boom }" aria-hidden="true" />
      <div class="cards">
        <article v-for="s in shown" :key="s.key" class="tcg season-paper" :class="{ center: s.center, dragging: dragging || gliding || (s.center && tilt) }" :data-v="s.v" :style="s.style" :aria-hidden="!s.center">
          <div class="art" :style="s.center ? coverStyle(s.card.id) : undefined">
            <AssetImage :src="`covers/${s.card.id}`" class="cover"><template #fallback><GameArt :kind="s.card.id" class="cover" /></template></AssetImage>
            <FoilGlint v-if="s.center && drawn === s.card.id && s.card.rarity === 'SSR'" flat />
            <span class="rarity" :class="s.card.rarity.toLowerCase()">{{ s.card.rarity }}</span>
            <span v-if="seals[s.card.id]" class="seal"><HandIcon :name="seals[s.card.id]!.icon" :size="13" /> {{ seals[s.card.id]!.text }}</span>
          </div>
          <div class="body"><h3><span>{{ s.card.name }}</span><small>No.{{ String(s.i + 1).padStart(2, '0') }}</small></h3><p>{{ s.card.tag }}</p></div>
          <div class="meta"><span>{{ s.card.players }}</span><b>{{ s.card.category === 'toy' ? '打开' : '开局' }} →</b></div>
        </article>
      </div>
      <button v-if="season" type="button" class="prop" data-silent :aria-label="PROPS[season].name" :title="PROPS[season].name" @click.stop="touchProp">
        <svg viewBox="0 0 44 44" aria-hidden="true" stroke="#211b16" stroke-width="1.6" stroke-linejoin="round">
          <g v-if="season === 'winter'"><circle cx="22" cy="28" r="14" fill="#e7decb" /><circle cx="22" cy="27" r="10" fill="#fffdf7" /><circle cx="22" cy="27" r="7" fill="#52b386" stroke="none" /><path class="steam" d="M19 14q-2-5 1-8M25 13q-2-5 1-8" stroke="#988c7d" stroke-width="1.4" fill="none" stroke-linecap="round" /></g>
          <g v-else-if="season === 'summer'"><path d="M8 32q14-22 28 0-14 6-28 0Z" fill="#ffc6d9" /><path d="M22 18v16M15 24l5 10M29 24l-5 10" stroke="#e66487" stroke-width="1.3" /></g>
          <g v-else-if="season === 'spring'"><path d="m22 8 14 16-14 4L8 24Z" fill="#ffb8ce" /><path d="m22 28 10 8-10-4-10 4Z" fill="#ffd9e6" /></g>
          <g v-else><path d="M22 34C10 26 10 14 22 10c12 4 12 16 0 24Z" fill="#f6d365" /><path d="M22 14v25" stroke="#8c5812" stroke-width="1.8" stroke-linecap="round" /></g>
        </svg>
      </button>
    </div>
    <div class="dial">
      <div class="ruler" :style="{ '--n': cards.length }" @pointerdown="scrub" @pointermove="scrub"><div ref="ruler" class="ticks"><i v-for="(c, i) in cards" :key="c.id" :class="{ on: i === wrap(nearest), near: beside(i) }" /></div></div>
      <div class="actions">
        <button type="button" class="side-cta" data-silent :disabled="spinning || cards.length < 2" @click="draw"><HandIcon name="dice" :size="18" />盲抽</button>
        <button type="button" class="play-cta" data-silent :disabled="spinning || !chosen" @click="launch"><span>{{ chosen ? `${chosen.category === 'toy' ? '打开' : '开始'}《${chosen.name}》` : '这一类还没有牌' }}</span></button>
        <button type="button" class="side-cta" :disabled="spinning || !chosen?.meta || chosen.meta.board === 'none'" @click="chosen && emit('board', chosen)"><HandIcon name="trophy" :size="18" />榜单</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.deck { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 9px; }
/* 牌的层级只在台子里比，不和桌角摆件、弹窗抢 */
.stage { position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; margin-inline: -15px; overflow: hidden; user-select: none; -webkit-user-select: none; touch-action: none; cursor: grab; container-type: size; } .stage.dragging { cursor: grabbing; }
.cards { position: relative; display: flex; align-items: center; justify-content: center; width: 100%; height: 312px; }
/* 屏幕矮的时候整叠一起缩，不裁掉卡底 */
@container (max-height: 318px) { .cards { transform: scale(calc(100cqh / 322px)); } }
.tcg { position: absolute; display: flex; flex-direction: column; justify-content: space-between; width: 224px; height: 294px; padding: 12px; overflow: hidden; border: 2px solid var(--border-strong); border-radius: 20px; background: radial-gradient(90% 60% at 50% 0, color-mix(in srgb, var(--card-hue) 7%, transparent), transparent), var(--surface); box-shadow: 0 4px 0 var(--edge-3d), 0 16px 32px -12px rgba(32, 22, 12, .28); transform-origin: 50% 60%; will-change: transform, opacity; transition: transform .36s var(--ease-out), opacity .26s, box-shadow .26s, border-color .24s; }
.tcg.dragging { transition: border-color .24s; }
.tcg.center { border-color: var(--card-hue); box-shadow: 0 5px 0 var(--edge-3d), 0 24px 44px -14px rgba(32, 22, 12, .36); }
[data-theme='dark'] .tcg.center { border-color: color-mix(in srgb, var(--card-hue) 70%, #fff3e0); }
/* 彩虹烫金斜扫光：金 → 粉 → 青 */
.tcg::after { content: ''; position: absolute; inset: -35%; pointer-events: none; background: linear-gradient(118deg, transparent 36%, rgba(255, 215, 120, .3) 45%, rgba(255, 140, 180, .28) 50%, rgba(120, 220, 255, .26) 55%, transparent 64%); transform: translateX(-120%); }
.tcg.center::after { transform: translateX(120%); transition: transform .65s var(--ease-out); }
.art { position: relative; height: 126px; overflow: hidden; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface-2); }
/* 卡面后面的日漫放射线 */
.art::before { content: ''; position: absolute; inset: -40%; background: repeating-conic-gradient(from 4deg, color-mix(in srgb, var(--card-hue) 16%, transparent) 0 5deg, transparent 5deg 14deg); }
.cover { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 0; object-fit: cover; transition: transform .38s var(--ease-spring); } .center .cover { transform: scale(1.05); }
.rarity { position: absolute; left: 8px; top: 8px; padding: 3px 7px; border-radius: 7px; background: linear-gradient(135deg, #f6d365, #e69b24); color: #3a2204; font: 900 10px/1.1 var(--mono); letter-spacing: .05em; box-shadow: 0 2px 6px rgba(180, 110, 10, .3); } .sr { background: linear-gradient(135deg, #ece5d8, #b9ad9b); color: #2f2820; } .ex { background: linear-gradient(135deg, #ff9e82, #d94a2b); color: #fffdf7; } .toy { background: linear-gradient(135deg, #a8e0b8, #4ea36d); color: #123a26; }
.seal { position: absolute; right: 7px; bottom: 7px; max-width: calc(100% - 14px); padding: 4px 8px; overflow: hidden; border-radius: 8px; background: #211b16; color: #fffdf7; font-size: 10px; font-weight: 700; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; }
h3 { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0 3px; font-size: 18px; font-weight: 800; line-height: 1.2; } h3 span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } h3 small { flex: none; color: var(--text-faint); font: 600 11.5px/1 var(--mono); }
.body p { display: -webkit-box; min-height: 34px; overflow: hidden; font-size: 12px; line-height: 1.42; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.meta { display: flex; align-items: center; justify-content: space-between; padding-top: 9px; border-top: 1.5px dashed var(--border-strong); font-size: 11.5px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; } .meta b { color: var(--accent); font-weight: 700; }
.flash { position: absolute; z-index: 60; inset: 0; opacity: 0; pointer-events: none; background: radial-gradient(circle, rgba(255, 224, 120, .72), rgba(230, 100, 135, .25) 45%, transparent 72%); } .flash.boom { animation: gacha .58s var(--ease-out); }
@keyframes gacha { 0% { opacity: .95; transform: scale(.45); } 50% { opacity: .7; transform: scale(1.15); } 100% { opacity: 0; transform: scale(1.45); } }
.prop { position: absolute; z-index: 58; left: 15px; bottom: 4px; width: 44px; height: 44px; padding: 0; border: 0; background: none; transition: transform .24s var(--ease-spring); } .prop svg { width: 100%; height: 100%; overflow: visible; } .prop:active { transform: scale(1.14) rotate(-6deg); } @media (hover: hover) { .prop:hover { transform: scale(1.14) rotate(-6deg); } } .steam { animation: steam 2.2s ease-in-out infinite; } @keyframes steam { 0%, 100% { opacity: .35; } 50% { opacity: .9; transform: translateY(-3px); } }
.dial { flex: none; display: grid; justify-items: center; gap: 8px; }
.ruler { width: 100%; padding: 6px 0; touch-action: none; cursor: pointer; } .ticks { display: flex; align-items: flex-end; justify-content: center; gap: clamp(1.500px, calc((100% - var(--n) * 3.500px) / var(--n)), 7px); height: 18px; }
.ticks i { flex: 0 1 3.5px; min-width: 2px; height: 7px; border-radius: 3px; background: var(--border-strong); transition: height .22s var(--ease-spring), background-color .2s; } .ticks .near { height: 11px; background: var(--sakura); } .ticks .on { height: 18px; background: var(--accent); }
.actions { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; width: 100%; padding-bottom: 3px; } .side-cta:disabled { opacity: .5; }
@media (min-width: 768px) { .stage { margin-inline: -20px; } .actions { max-width: 520px; } .ruler { max-width: 620px; } }
@media (min-width: 1024px) { .stage { margin-inline: 0; } .cards { height: 348px; } .tcg { width: 248px; height: 324px; padding: 14px; } .art { height: 140px; } @container (max-height: 356px) { .cards { transform: scale(calc(100cqh / 360px)); } } }
@media (max-width: 359px) { .side-cta { padding: 0 10px; } }
@media (max-height: 520px) { .stage { touch-action: pan-y; } }
</style>

<!-- 翻牌入座：封面飞向开局页时翻一面，飞回来时平着落进牌堆。转场的伪元素挂在根节点上，不能写在 scoped 里 -->
<style>
::view-transition-group(card-out) { animation-duration: .46s; animation-timing-function: cubic-bezier(.45, .05, .25, 1); }
::view-transition-group(card-back) { animation-duration: .34s; animation-timing-function: var(--ease-out); }
::view-transition-old(card-out) { animation: .46s linear both cover-turn-away; mix-blend-mode: normal; }
::view-transition-new(card-out) { animation: .46s linear both cover-turn-up; mix-blend-mode: normal; }
/* 对面没有落点（牌堆停在别的牌上、那一局的代码还没下完）：和整页一起淡出 */
::view-transition-old(card-out):only-child, ::view-transition-old(card-back):only-child { animation: 120ms ease both page-out; }
@keyframes cover-turn-away { from { transform: perspective(900px) rotateY(0); animation-timing-function: ease-in; } 42% { opacity: 1; transform: perspective(900px) rotateY(90deg) scale(1.06); } 42.1%, to { opacity: 0; transform: perspective(900px) rotateY(90deg); } }
@keyframes cover-turn-up { from, 42% { opacity: 0; transform: perspective(900px) rotateY(-90deg) scale(1.06); animation-timing-function: var(--ease-out); } 42.1% { opacity: 1; transform: perspective(900px) rotateY(-90deg) scale(1.06); animation-timing-function: var(--ease-out); } to { opacity: 1; transform: perspective(900px) rotateY(0); } }
</style>
