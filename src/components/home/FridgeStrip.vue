<script setup lang="ts">
/**
 * 首页冰箱门：大家的便条贴成一排慢慢走。
 *
 * 四张以上才滚动：同样的内容排两遍，往左走完一半就无缝回到开头。鼠标停上去、键盘选中、手指按住都会停；
 * 手指左右滑是在拨动动画本身的进度，松手后从拨到的地方接着走。系统开了「减弱动态效果」时改成普通的横向滚动。
 */
import { ChevronRight, Heart, Pause, Play, Plus, StickyNote } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getFeaturedNotes, likeNote, type FeaturedNote } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { NOTE_COLORS } from '../life/noteColors'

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
watch(() => auth.token, async (token) => {
  notes.value = token ? [] : SAMPLES
  total.value = 0
  loading.value = !!token
  if (!token) return
  try {
    const data = await getFeaturedNotes()
    if (auth.token === token) { notes.value = data.notes; total.value = data.total }
  } catch { /* 取不到就只留「来贴一张」，不影响首页其他内容 */ } finally { if (auth.token === token) loading.value = false }
}, { immediate: true })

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
// 键盘选中靠边的便条时浏览器会自己把门往里滚，焦点离开后由模板里的 focusout 归位，否则滚到末尾会露出空白
onBeforeUnmount(() => { clearTimeout(resume); motion.removeEventListener('change', onMotion) })

async function like(n: FeaturedNote) {
  const flip = () => { n.liked = !n.liked; n.likes += n.liked ? 1 : -1 }
  flip()
  play(n.liked ? 'pop' : 'slide')
  try { Object.assign(n, await likeNote(n.id)) } catch (e) { flip(); toast.error(e instanceof Error ? e.message : '没有点上') }
}
const go = (path: string) => { if (auth.isLoggedIn) void router.push(path); else ui.requireLogin(path) }
/** 墙上最多歪 5 度，这里地方小，按比例收到 3 度以内 */
const tilt = (n: FeaturedNote) => Math.max(-3, Math.min(3, n.rotate * 0.6))
const when = (iso: string) => (iso ? new Date(iso).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) : '')
</script>

<template>
  <section class="fridge card" aria-labelledby="fridge-title">
    <header>
      <h2 id="fridge-title"><StickyNote :size="17" />冰箱贴留言墙<small v-if="total" class="num">{{ total }} 条留言</small></h2>
      <div class="tools">
        <button v-if="rolling" type="button" class="icon-button" :aria-label="stopped ? '继续滚动' : '暂停滚动'" :title="stopped ? '继续滚动' : '暂停滚动'" @click="stopped = !stopped"><Play v-if="stopped" :size="16" /><Pause v-else :size="16" /></button>
        <button type="button" class="link" @click="go('/life/wall?compose=1')"><Plus :size="15" />贴一张</button>
        <button type="button" class="link" @click="go('/life/wall')">整面墙<ChevronRight :size="15" /></button>
      </div>
    </header>
    <div class="door" :class="{ rolling }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @focusout="rolling && (($event.currentTarget as HTMLElement).scrollLeft = 0)">
      <div ref="track" class="track" :class="{ paused: stopped || held }" :style="{ '--time': `${seconds}s` }">
        <ul v-for="(lane, copy) in lanes" :key="copy" :aria-hidden="copy > 0 || undefined">
          <template v-if="loading"><li v-for="n in 4" :key="n" class="skeleton blank" /></template>
          <li v-for="(n, i) in lane" :key="i" class="note" :style="{ '--r': `${tilt(n)}deg`, background: NOTE_COLORS[n.color] ?? NOTE_COLORS.yellow }">
            <i class="magnet" /><span v-if="n.emoji" class="sticker" aria-hidden="true">{{ n.emoji }}</span>
            <p>{{ n.text }}</p>
            <footer><small>{{ n.author }} {{ when(n.created_at) }}</small>
              <!-- 重复的那几份照样能点，只是不再让键盘和读屏走第二遍 -->
              <button v-if="n.id > 0" type="button" class="heart" :class="{ on: n.liked }" :aria-pressed="n.liked" :aria-label="`赞，${n.likes}`" :tabindex="copy > 0 || i >= notes.length ? -1 : undefined" data-silent @click="like(n)"><Heart :size="15" :fill="n.liked ? 'currentColor' : 'none'" /><span v-if="n.likes" class="num">{{ n.likes }}</span></button></footer>
          </li>
          <li v-if="!rolling && !loading" class="add"><button type="button" @click="go('/life/wall?compose=1')"><Plus :size="20" />{{ auth.isLoggedIn ? '来贴一张' : '登录后看大家的留言' }}</button></li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fridge { --w: 210px; --h: 132px; --gap: 20px; overflow: hidden; }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 13px 16px 13px 22px; }
h2 { display: flex; align-items: center; gap: 9px; min-width: 0; font-size: 16px; white-space: nowrap; } h2 svg { color: var(--accent); } h2 small { color: var(--text); font-size: 12.5px; font-weight: 400; }
.tools { display: flex; align-items: center; gap: 4px; }
.link { display: inline-flex; align-items: center; gap: 5px; min-height: 40px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: var(--accent); font-size: 13px; white-space: nowrap; }
/* 冰箱门：和留言墙同一种拉丝质感 */
.door { padding: 22px 0 24px; border-top: 1px solid var(--border); background: repeating-linear-gradient(90deg, #ffffff0a 0 2px, #0000000a 2px 3px), linear-gradient(100deg, #dfe3e6, #f2f4f5 38%, #d6dbdf); overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; }
[data-theme='dark'] .door { background: repeating-linear-gradient(90deg, #ffffff08 0 2px, #0000001a 2px 3px), linear-gradient(100deg, #2b3038, #3a4049 38%, #262b32); }
.track { display: flex; width: max-content; }
ul { display: flex; gap: var(--gap); margin: 0; padding: 0 var(--gap) 0 0; list-style: none; }
.door:not(.rolling) ul { padding-left: 22px; }
/* 滚动时两端淡出；竖着滑仍然滚页面，横着滑交给脚本 */
.rolling { overflow: hidden; touch-action: pan-y; }
.rolling .track { -webkit-user-select: none; user-select: none; will-change: transform; animation: roll var(--time) linear infinite; }
.rolling { -webkit-mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent); mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent); }
@keyframes roll { to { transform: translate3d(-50%, 0, 0); } }
.track.paused { animation-play-state: paused; }
/* 只认键盘焦点：用鼠标点过赞的按钮一直占着焦点，不能因此永远停住 */
.door:has(:focus-visible) .track { animation-play-state: paused; }
@media (hover: hover) { .door:hover .track { animation-play-state: paused; } }
li { flex: none; width: var(--w); height: var(--h); scroll-snap-align: center; }
.note { position: relative; display: flex; flex-direction: column; padding: 25px 14px 4px; border-radius: 3px 3px 18px 3px; color: #2d2718; box-shadow: 0 1px 2px #0003, 0 8px 14px -8px #0006; transform: rotate(var(--r)); }
.magnet { position: absolute; left: 50%; top: 6px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ff8f7a, #c5341d 65%); box-shadow: 0 2px 3px #0005; }
.sticker { position: absolute; right: 5px; top: 1px; font-size: 21px; transform: rotate(9deg); }
.note p { flex: none; max-height: 4.5em; overflow: hidden; color: inherit; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.note footer { display: flex; align-items: center; margin: auto -5px 0 0; } .note small { flex: 1; min-width: 0; overflow: hidden; color: #2d2718a8; font-size: 11.5px; line-height: 32px; text-overflow: ellipsis; white-space: nowrap; }
.heart { display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-width: 36px; height: 32px; padding: 0 6px; border: 0; background: none; color: #2d271899; font-size: 13px; } .heart.on { color: #d2263c; }
.add button { display: grid; place-content: center; justify-items: center; gap: 8px; width: 100%; height: 100%; padding: 0 12px; border: 1.5px dashed #64748b; border-radius: 12px; background: none; color: #475569; font-size: 13.5px; } [data-theme='dark'] .add button { border-color: #94a3b8; color: #cbd5e1; }
.blank { border-radius: 3px 3px 18px 3px; }
@media (max-width: 640px) { .fridge { --w: 176px; --h: 116px; --gap: 16px; } header { padding: 9px 8px 9px 16px; } h2 { font-size: 15px; } h2 small { display: none; } .link { padding: 0 8px; } .door { padding: 18px 0 20px; } .door:not(.rolling) ul { padding-left: 16px; } .note { padding: 22px 12px 1px; } .note p { font-size: 13px; line-height: 1.45; } .sticker { font-size: 18px; } }
</style>
