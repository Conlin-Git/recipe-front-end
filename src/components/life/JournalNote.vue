<script setup lang="ts">
/**
 * 手账本上的一张便条：纸材、胶带、手绘贴纸、落款、圆印，自己的右下角带活卷角。
 *
 * 只管自己长什么样和「掀角撕掉」这个手势；拖动、点赞、勾选由手账本决定，事件直接挂在外层上。
 * plain 是翻页时纸片上印的那一份，只看不动。
 */
import { Check, Flag } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import type { Note } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { artUrl } from './pixelNote'
import { CLIP_SVG, DOODLE_MAP, formatNoteDate, isAgedNote, PAPER, sealMeta } from './journalAssets'
import { NOTE_COLORS } from './noteColors'
import TapeNote from './TapeNote.vue'

const props = defineProps<{ note: Note; width: number; /** 纸的下边留多少不贴 */ foot: number; managing?: boolean; /** 能拖、能撕 */ movable?: boolean; plain?: boolean }>()
const emit = defineEmits<{ like: [e: Event]; report: []; tear: [] }>()

const place = computed(() => ({
  width: `${props.width}px`,
  left: `calc(${PAPER.side}px + (100% - ${PAPER.side * 2 + props.width}px) * ${props.note.x / 100})`,
  top: `calc(${PAPER.head}px + (100% - ${PAPER.head + props.foot}px) * ${props.note.y / 100})`,
  '--y': props.note.y,
  '--r': `${props.note.rotate}deg`,
  ...(grip.value ? { '--curl': `${curl.value}px` } : {}),
}))
const paper = computed(() => props.note.paper || 'grid')
const back = computed(() => (paper.value === 'kraft' ? '#e6cca8' : paper.value === 'polaroid' ? '#fffdf8' : NOTE_COLORS[props.note.color] ?? NOTE_COLORS.yellow))
const doodle = computed(() => (props.note.doodle && DOODLE_MAP[props.note.doodle]) || '')
const art = computed(() => (props.note.art ? artUrl(props.note.art) : ''))
/** 可能比纸还高的才让它在便条里滚：能滚的区域在歪着的纸上字会发虚，平常的便条不要 */
const long = computed(() => props.note.text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 9)), 0) + (props.note.voice ? 3 : 0) + (art.value ? 5 : 0) > 13)
const seal = computed(() => sealMeta(props.note.likes))

// ---- 右下角活卷角：按住往左上斜掀，过了三分之一张就撕 ----
const REST = 26, FAR = 0.34
const grip = ref<{ id: number; x: number; y: number } | null>(null)
const curl = ref(REST)
let rang = 0
const pullOf = (e: PointerEvent) => Math.max(0, (grip.value!.x - e.clientX + grip.value!.y - e.clientY) * 0.76)
function peelDown(e: PointerEvent) {
  if (e.button > 0 || grip.value) return
  grip.value = { id: e.pointerId, x: e.clientX, y: e.clientY }
  curl.value = REST
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  play('card')
}
function peelMove(e: PointerEvent) {
  if (grip.value?.id !== e.pointerId) return
  const pull = pullOf(e), now = performance.now()
  curl.value = Math.min(props.width * 0.8, REST + pull)
  if (pull > 12 && now - rang > 130) { rang = now; play('tapeRip', 0.45) }
}
function peelUp(e: PointerEvent) {
  if (grip.value?.id !== e.pointerId) return
  const pull = pullOf(e)
  grip.value = null
  if (pull > props.width * FAR) return emit('tear')
  play('wood')
  // 掀不方便的（读屏、单手拿着手机）还有一个按钮可以按
  if (pull < 6) toast.success('按住右下角往左上斜掀，就能撕掉这张便条', { silent: true, duration: 4500, action: { label: '直接撕掉', run: () => emit('tear') } })
}
/** 键盘、读屏只会点一下，没有掀的动作：直接算撕 */
const assist = (e: MouseEvent) => { if (!e.detail) emit('tear') }
</script>

<template>
  <div class="note-shell" :class="{ mine: movable, own: note.mine, sealed: note.likes > 0, peeling: grip, plain }" :style="place" :data-id="plain ? undefined : note.id">
    <div v-if="movable" class="peel-reveal" aria-hidden="true"><span>揭</span></div>
    <article class="note" :class="[`paper-${paper}`, { aged: isAgedNote(note.created_at), 'can-peel': movable }]" :style="{ backgroundColor: back }">
      <span v-if="note.tape === 'clip'" class="fix-deco tape-clip" aria-hidden="true" v-html="CLIP_SVG" />
      <span v-else class="fix-deco" :class="`tape-${note.tape || 'white'}`" aria-hidden="true" />
      <span v-if="managing" class="tick" aria-hidden="true"><Check :size="14" :stroke-width="3.2" /></span>
      <button v-else-if="!movable && !plain" type="button" class="flag" aria-label="举报" @click.stop="emit('report')"><Flag :size="11" /></button>

      <div v-if="paper === 'polaroid' && (doodle || art || note.emoji)" class="polaroid-frame">
        <img v-if="art" class="art" :src="art" :alt="note.text ? '' : `${note.author}画的像素贴纸`" draggable="false" />
        <span v-if="doodle" class="doodle-svg" aria-hidden="true" v-html="doodle" />
        <span v-else-if="note.emoji && !art" class="polaroid-emoji" aria-hidden="true">{{ note.emoji }}</span>
      </div>
      <template v-else-if="paper !== 'polaroid'">
        <span v-if="doodle" class="doodle-svg corner-doodle" aria-hidden="true" v-html="doodle" />
        <span v-else-if="note.emoji" class="sticker" aria-hidden="true">{{ note.emoji }}</span>
        <img v-if="art" class="art" :src="art" :alt="note.text ? '' : `${note.author}画的像素贴纸`" draggable="false" />
      </template>

      <p v-if="note.text" class="note-text" :class="{ long }">{{ note.text }}</p>
      <TapeNote v-if="note.voice" :voice="note.voice" :still="managing || plain" />
      <footer class="note-foot"><span class="note-author">{{ note.author }}</span><time class="note-date num">{{ formatNoteDate(note.created_at) }}</time></footer>
    </article>

    <!-- 三档圆印：没有赞时不露面，自己的只能看 -->
    <component
      :is="plain || note.mine ? 'span' : 'button'" v-if="!managing && note.likes > 0" class="like-seal num" :class="[seal.tier, { on: note.liked }]" data-silent
      :type="plain || note.mine ? undefined : 'button'" :aria-pressed="plain || note.mine ? undefined : note.liked" :role="note.mine ? 'img' : undefined"
      :aria-label="note.mine ? `收到 ${note.likes} 朵小红花` : `小红花，${note.likes}`" @click.stop="!plain && emit('like', $event)"
    >{{ seal.label }}</component>

    <template v-if="movable">
      <div class="peel-flap" aria-hidden="true" />
      <button type="button" class="peel-hit" data-silent aria-label="撕掉这张便条" title="按住右下角往左上斜掀，就能撕掉" @pointerdown.stop="peelDown" @pointermove="peelMove" @pointerup="peelUp" @pointercancel="grip = null" @click.stop="assist" @keydown.stop @contextmenu.prevent />
    </template>
  </div>
</template>

<style>
/* 卷角的大小要能平滑地变，先告诉浏览器它是个长度；不认识的浏览器会直接跳过去 */
@property --curl { syntax: '<length>'; inherits: true; initial-value: 0px; }
</style>

<style scoped>
/* 横向按宽度算好了；竖向先放到那个高度，再按自己的高矮往上收，长短便条都不会掉出纸外 */
.note-shell { --curl: 0px; --lift: translateY(calc(var(--y) * -1%)); position: absolute; transform: var(--lift) rotate(var(--r)); transition: transform .3s var(--ease-spring), left .2s var(--ease-out), top .2s var(--ease-out), opacity .22s, --curl .22s var(--ease-spring); outline-offset: 4px; }
.note-shell.mine { --curl: 20px; cursor: grab; touch-action: none; } .note-shell.mine.selected { --curl: 34px; }
.note-shell.peeling { transition: none; }
.note-shell.dragging { z-index: 90 !important; transform: var(--lift) scale(1.06); transition: transform .16s; cursor: grabbing; }
.note-shell.shake { animation: no-self .32s ease; }
@keyframes no-self { 25% { transform: var(--lift) rotate(var(--r)) translateX(-4px); } 75% { transform: var(--lift) rotate(var(--r)) translateX(4px); } }
.note-shell.tearing { pointer-events: none; opacity: 0; transform: var(--lift) translate(-34px, -58px) rotate(-25deg) scale(.72); transition: transform .34s ease-in, opacity .3s ease-in; }
.note-shell.picked .note { box-shadow: 0 0 0 3px var(--danger), 0 14px 24px -8px #0007; } .note-shell.faded { opacity: .3; }
@media (hover: hover) { .note-shell.mine:hover { --curl: 34px; } }

.note { position: relative; display: flex; flex-direction: column; min-height: 108px; max-height: calc(100cqh - 62px); padding: 20px 11px 8px; color: #2b2316; box-shadow: 0 2px 4px rgba(0, 0, 0, .12), 0 10px 18px -10px rgba(38, 24, 10, .32); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.note.aged { box-shadow: inset 0 0 18px rgba(138, 92, 40, .12), 0 2px 4px rgba(0, 0, 0, .12), 0 10px 18px -10px rgba(38, 24, 10, .32); }
/* 缺的那一角露出掀起来的背面；上边、两边放宽，胶带和投影不被一起裁掉 */
.note.can-peel { clip-path: polygon(-24px -24px, calc(100% + 24px) -24px, calc(100% + 24px) calc(100% - var(--curl) - 24px), calc(100% - var(--curl) - 24px) calc(100% + 24px), -24px calc(100% + 24px)); }

.paper-grid { border-radius: 3px; background-image: linear-gradient(rgba(80, 62, 40, .06) 1px, transparent 1px), linear-gradient(90deg, rgba(80, 62, 40, .06) 1px, transparent 1px); background-size: 13px 13px; }
.paper-kraft { border-radius: 2px; border-top: 2px dashed rgba(120, 82, 42, .28); border-bottom: 2px dashed rgba(120, 82, 42, .28); }
.paper-stamp { border-radius: 2px; border: 3px dotted rgba(255, 253, 247, .92); outline: 1px solid rgba(38, 30, 22, .14); }
.paper-ticket { border-radius: 8px; border-left: 3px dotted rgba(38, 30, 22, .22); border-right: 3px dotted rgba(38, 30, 22, .22); }
.paper-polaroid { padding: 11px 9px 12px; border-radius: 4px; border: 1px solid rgba(38, 30, 22, .12); }
.polaroid-frame { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 6px; padding: 8px 6px; border-radius: 4px; background: #f3ecde; } .polaroid-emoji { font-size: 28px; line-height: 1; } .polaroid-frame .art { margin: 0; }

.fix-deco { position: absolute; left: 50%; top: -6px; width: 52px; height: 14px; margin-left: -26px; border-radius: 2px; pointer-events: none; transform: rotate(-2deg); box-shadow: 0 1px 2px rgba(0, 0, 0, .12); }
.tape-white { background: rgba(255, 255, 255, .66); }
.tape-plaid { background: repeating-linear-gradient(45deg, rgba(217, 74, 43, .45) 0 5px, rgba(240, 196, 110, .45) 5px 10px); }
.tape-sakura { background: radial-gradient(circle at 10px 6px, #ff8da8 2.2px, transparent 2.8px), radial-gradient(circle at 28px 8px, #ff8da8 2px, transparent 2.5px), radial-gradient(circle at 42px 5px, #ff8da8 2.2px, transparent 2.8px), rgba(255, 230, 238, .8); }
.tape-clip { width: 17px; height: 32px; margin-left: -8.5px; top: -11px; background: none; box-shadow: none; transform: rotate(8deg); }
.doodle-svg { display: block; width: 28px; height: 28px; pointer-events: none; } .corner-doodle { position: absolute; left: 7px; top: 3px; } .polaroid-frame .doodle-svg { width: 38px; height: 38px; }
.sticker { position: absolute; left: 7px; top: 2px; font-size: 20px; transform: rotate(-8deg); pointer-events: none; }
.art { align-self: center; width: 72px; margin: 8px 0 4px; border-radius: 6px; image-rendering: pixelated; pointer-events: none; }
/* 字太多、又带着录音和画的，比纸还高时在便条里滚着看 */
.note-text.long { min-height: 0; overflow-y: auto; scrollbar-width: none; overscroll-behavior: contain; }
.note-text { flex: 1 1 auto; margin: 12px 0 0; color: inherit; font-size: 13.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; } .paper-polaroid .note-text { margin-top: 2px; font-size: 12.5px; text-align: center; }

/* 底栏全留给昵称和日期；自己的跟着卷角的大小让开，日期一直看得见 */
.note-foot { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; margin-top: 8px; } .mine .note-foot { padding-right: min(26px, calc(var(--curl) - 6px)); }
.note-author { flex: 1; min-width: 0; overflow: hidden; color: rgba(45, 39, 24, .74); font-size: 11.5px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.note-date { flex: none; color: rgba(45, 39, 24, .74); font-size: 11px; white-space: nowrap; }

.flag { position: absolute; right: 2px; top: 2px; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; background: none; color: #2d271845; } .flag::after { content: ''; position: absolute; inset: -8px; } .flag:hover { color: #2d2718b0; } .sealed .flag { right: 20px; top: 4px; }
.tick { position: absolute; left: 7px; top: 4px; display: grid; place-items: center; width: 21px; height: 21px; border: 2px solid #2d271899; border-radius: 7px; background: #ffffffc0; color: transparent; } .picked .tick { border-color: #c81e1e; background: #c81e1e; color: #fff; }

/* 活卷角：底下露出朱砂小字，上面是翻起来的纸背。平时轻轻呼吸，只动 transform */
.peel-reveal { position: absolute; right: 0; bottom: 0; display: flex; align-items: flex-end; justify-content: flex-end; width: var(--curl); height: var(--curl); padding: 2px 4px; background: linear-gradient(135deg, transparent 48%, rgba(217, 74, 43, .18) 50%, rgba(217, 74, 43, .32) 100%); color: #b8321a; font-size: 10px; font-weight: 900; line-height: 1.2; pointer-events: none; } .peel-reveal span { opacity: 0; transition: opacity .2s; }
.mine.selected .peel-reveal span, .peeling .peel-reveal span { opacity: 1; } @media (hover: hover) { .mine:hover .peel-reveal span { opacity: 1; } }
.peel-flap { position: absolute; right: 0; bottom: 0; z-index: 5; width: var(--curl); height: var(--curl); border-top-left-radius: 5px; background: linear-gradient(135deg, rgba(255, 255, 255, .92) 0%, rgba(240, 232, 216, .97) 48%, transparent 50%); filter: drop-shadow(-2px -2px 3px rgba(38, 28, 16, .22)); pointer-events: none; transform-origin: 100% 100%; }
/* 管理员能撕整页的：只让自己的几张呼吸，满页一起动费电，也分不清哪张是自己的 */
.own .peel-flap { animation: curl-breathe 4.4s ease-in-out infinite; }
.selected .peel-flap, .peeling .peel-flap, .dragging .peel-flap { animation: none; } @media (hover: hover) { .mine:hover .peel-flap { animation: none; } }
@keyframes curl-breathe { 0%, 76%, 93%, 100% { transform: none; } 85% { transform: scale(1.24); } }
.peel-hit { position: absolute; right: -4px; bottom: -4px; z-index: 12; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 10px; background: none; cursor: nwse-resize; touch-action: none; }

.like-seal { position: absolute; top: -8px; right: -8px; z-index: 10; display: inline-flex; align-items: center; justify-content: center; min-width: 25px; height: 25px; padding: 0 6px; border: 1.5px dashed rgba(217, 74, 43, .55); border-radius: 999px; background: rgba(255, 253, 247, .94); color: #c43c20; font-size: 11px; font-weight: 800; line-height: 1; transform: rotate(10deg); box-shadow: 0 2px 6px rgba(38, 28, 16, .16); transition: transform .2s var(--ease-spring); }
button.like-seal::after { content: ''; position: absolute; inset: -8px; } @media (hover: hover) { button.like-seal:hover { transform: rotate(4deg) scale(1.12); } }
.like-seal.tier-2 { border-color: #b8321a; box-shadow: 0 0 0 2px rgba(217, 74, 43, .22); }
.like-seal.on { border-style: solid; border-color: #a63218; background: #d94a2b; color: #fffdf7; }
.like-seal.tier-3 { border: 1.5px solid #e6b84c; background: linear-gradient(135deg, #c93b20, #e69d2a 55%, #b52d14); color: #fff9e6; box-shadow: 0 0 10px rgba(230, 174, 71, .6); }
.plain, .plain * { animation: none !important; pointer-events: none; }
</style>
