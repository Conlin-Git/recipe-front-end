<script setup lang="ts">
/** 亲友手账刊：上月的打卡照片、最高赞便条、MVP 与破纪录时刻排成可以左右翻的一本；年底合成年度纪念册。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getZine, listZines, type Zine } from '../../api/life'
import { lazyDesk } from '../../components/desk/lazy'
import { DOODLE_MAP } from '../../components/life/journalAssets'
import { artUrl } from '../../components/life/pixelNote'
import { NOTE_COLORS } from '../../components/life/noteColors'
import StarRating from '../../components/life/StarRating.vue'
import MascotFigure from '../../components/mascot/MascotFigure.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import HandIcon from '../../components/ui/HandIcon.vue'
import '../../components/ui/handIconsMore'
import UiButton from '../../components/ui/UiButton.vue'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { boardValue } from '../../games/boards'
import { gameById } from '../../games/catalog'
import type { Clipping } from '../../utils/clipping'

const route = useRoute()
const router = useRouter()
const issues = ref<string[]>([])
const zine = ref<Zine | null>(null)
const failed = ref('')
const loading = ref(true)
const issue = computed(() => String(route.params.issue ?? ''))
const nameOf = (i: string) => (i.includes('-') ? `${i.slice(0, 4)} 年 ${Number(i.slice(5))} 月号` : `${i} 年度纪念册`)

let version = 0
async function load() {
  const own = ++version
  loading.value = true
  failed.value = ''
  try {
    if (!issues.value.length) issues.value = await listZines()
    const want = issue.value || issues.value[0]
    const data = want ? await getZine(want) : null
    if (own !== version) return
    zine.value = data
    page.value = 0
  } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '这一期没有取到' } finally { if (own === version) loading.value = false }
}
onMounted(load)
watch(issue, () => { if (route.name === 'zine') void load() })

type Page = { kind: 'cover' | 'photos' | 'notes' | 'heroes' | 'records' | 'back'; part?: number }
/** 没有内容的栏目不占页 */
const pages = computed<Page[]>(() => {
  const z = zine.value
  if (!z) return []
  const photos = Array.from({ length: Math.ceil(z.photos.length / 3) }, (_, part) => ({ kind: 'photos' as const, part }))
  const notes = Array.from({ length: Math.ceil(z.notes.length / 6) }, (_, part) => ({ kind: 'notes' as const, part }))
  return [{ kind: 'cover' }, ...photos, ...notes, ...(z.players.length || z.chef || z.games.length ? [{ kind: 'heroes' as const }] : []), ...(z.records.length ? [{ kind: 'records' as const }] : []), { kind: 'back' }]
})
const page = ref(0)
const flipping = ref<'next' | 'prev' | ''>('')
let timer: ReturnType<typeof setTimeout> | undefined
function turn(step: 1 | -1) {
  const to = page.value + step
  if (flipping.value || to < 0 || to >= pages.value.length) return
  play('card')
  vibrate(6)
  if (reducedMotion()) { page.value = to; return }
  flipping.value = step > 0 ? 'next' : 'prev'
  // 翻到一半纸面立起来时换内容
  timer = setTimeout(() => { page.value = to; timer = setTimeout(() => { flipping.value = '' }, 260) }, 260)
}
const from = ref<{ x: number; y: number } | null>(null)
function up(e: PointerEvent) { if (!from.value) return; const dx = e.clientX - from.value.x, dy = e.clientY - from.value.y; from.value = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) turn(dx < 0 ? 1 : -1) }
function onKey(e: KeyboardEvent) { if ((e.target as Element | null)?.closest?.('input, select, textarea, [role="dialog"]') || document.querySelector('[role="dialog"]')) return; if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1) }
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => { version++; clearTimeout(timer); removeEventListener('keydown', onKey) })

const now = computed(() => pages.value[page.value])
const photos = computed(() => zine.value?.photos.slice((now.value?.part ?? 0) * 3, (now.value?.part ?? 0) * 3 + 3) ?? [])
const notes = computed(() => zine.value?.notes.slice((now.value?.part ?? 0) * 6, (now.value?.part ?? 0) * 6 + 6) ?? [])
const game = (id: string) => gameById(id)?.name ?? id
const day = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}.${d.getDate()}` }
// ---- 剪报：把正翻着的这一页剪下来存图 ----
const clipping = ref<Clipping | null>(null)
const PaperClipper = lazyDesk('剪报', () => import('../../components/desk/PaperClipper.vue'), () => { clipping.value = null })
function clip() {
  const z = zine.value, kind = now.value?.kind
  if (!z || !kind || kind === 'back' || flipping.value) return
  const kicker = `方桌手账刊 · ${nameOf(z.issue)}`, foot = '剪自「方桌」亲友手账刊'
  const page: Record<Exclude<Page['kind'], 'back'>, () => Pick<Clipping, 'title' | 'lines' | 'photo'>> = {
    cover: () => ({ title: `做了 ${z.totals.checkins} 道菜，打了 ${z.totals.plays} 局牌`, lines: [`冰箱门上贴了 ${z.totals.notes} 张便条。`, ...(z.chef ? [`掌勺最勤快的是${z.chef.name}，打卡 ${z.chef.times} 次。`] : [])], photo: z.photos[0]?.photo }),
    photos: () => ({ title: photos.value.length > 1 ? '厨房里的好时光' : photos.value[0]!.dish, lines: photos.value.map((p) => `${p.dish} · ${p.author}：${p.note || '光盘就是最好的评价'}`), photo: photos.value[0]!.photo }),
    notes: () => ({ title: '冰箱门上最多人点赞的话', lines: notes.value.filter((n) => n.text).map((n) => `「${n.text}${n.emoji ? ` ${n.emoji}` : ''}」 —— ${n.author}`) }),
    heroes: () => ({ title: '桌边人物', lines: [...z.players.map((p, i) => `${i + 1}. ${p.name}：联机 ${p.plays} 局，赢了 ${p.wins} 局`), ...(z.chef ? [`掌勺最勤快：${z.chef.name}，打卡 ${z.chef.times} 次`] : []), ...(z.games.length ? [`大家最常开的桌：${z.games.map((g) => game(g.game)).join('、')}`] : [])] }),
    records: () => ({ title: '破纪录时刻', lines: z.records.map((r) => `${day(r.at)}　${r.name}在《${game(r.game)}》打出 ${boardValue(r.score, r.unit)}`) }),
  }
  play('fold')
  clipping.value = { kicker, foot, ...page[kind]() }
}
const lean = (i: number) => ({ '--r': `${[-2.4, 1.8, -1.2, 2.2, -1.8, 1.3][i % 6]}deg` })
</script>

<template>
  <div class="page zine fit-page">
    <header><h1 class="page-title"><HandIcon name="book" :size="21" /> 亲友手账刊</h1><select v-if="issues.length" class="input" :value="zine?.issue" aria-label="选一期" @change="router.push(`/life/zine/${($event.target as HTMLSelectElement).value}`)"><option v-for="i in issues" :key="i" :value="i">{{ nameOf(i) }}</option></select></header>
    <EmptyState v-if="failed" title="这一期没有取到" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="loading" class="skeleton book" />
    <EmptyState v-else-if="!zine" mood="sleepy" title="创刊号还没出" description="这个月大家做的菜、贴的便条、打的牌，下个月 1 号会自动排成第一期。"><UiButton variant="primary" @click="router.push('/life/checkins')">去打一张卡</UiButton></EmptyState>
    <template v-else>
      <div class="book" :class="flipping" @pointerdown="from = { x: $event.clientX, y: $event.clientY }" @pointerup="up" @pointercancel="from = null">
        <article class="leaf" :class="now?.kind" aria-live="polite">
          <template v-if="now?.kind === 'cover'">
            <p class="kicker">方桌 TABLE · {{ zine.kind === 'year' ? 'YEARBOOK' : 'MONTHLY' }}</p>
            <h2>{{ zine.kind === 'year' ? zine.issue : Number(zine.issue.slice(5)) }}<small>{{ zine.kind === 'year' ? '年度纪念册' : '月号' }}</small></h2>
            <img v-if="zine.photos[0]" class="hero" :src="zine.photos[0].photo" :alt="zine.photos[0].dish" /><MascotFigure v-else :size="130" mood="cheer" plain />
            <p class="sum">做了 <b>{{ zine.totals.checkins }}</b> 道菜 · 贴了 <b>{{ zine.totals.notes }}</b> 张便条 · 打了 <b>{{ zine.totals.plays }}</b> 局牌</p>
            <span class="cinnabar-stamp seal">方桌<br />{{ zine.issue.slice(0, 4) }}</span>
          </template>
          <template v-else-if="now?.kind === 'photos'"><h3><HandIcon name="pan" /> 厨房里的好时光</h3><figure v-for="(p, i) in photos" :key="p.photo" :style="lean(i)"><img :src="p.photo" :alt="p.dish" /><figcaption><b>{{ p.dish }}</b><StarRating :model-value="p.rating" readonly :size="12" /><span>{{ p.note || '光盘就是最好的评价' }}</span><small>{{ p.author }}<template v-if="p.likes"> · ♥ {{ p.likes }}</template></small></figcaption></figure></template>
          <template v-else-if="now?.kind === 'notes'"><h3><HandIcon name="pin" /> 冰箱门上最多人点赞的话</h3><ul class="stickies"><li v-for="(n, i) in notes" :key="n.id" :style="{ ...lean(i), background: NOTE_COLORS[n.color] ?? NOTE_COLORS.yellow }"><img v-if="n.art && artUrl(n.art)" :src="artUrl(n.art)" alt="像素贴纸" /><span v-if="n.doodle && DOODLE_MAP[n.doodle]" class="doodle" aria-hidden="true" v-html="DOODLE_MAP[n.doodle]" /><p v-if="n.text">{{ n.text }} {{ n.emoji }}</p><small>{{ n.author }}<template v-if="n.likes"> · ♥ {{ n.likes }}</template></small></li></ul></template>
          <template v-else-if="now?.kind === 'heroes'">
            <h3><HandIcon name="crown" /> 桌边人物</h3>
            <ol v-if="zine.players.length" class="podium"><li v-for="(p, i) in zine.players" :key="p.name"><i class="medal-wax" :class="`wax-${i + 1}`">{{ i + 1 }}</i><span><b>{{ p.name }}</b><small>联机 {{ p.plays }} 局，赢了 {{ p.wins }} 局</small></span><em v-if="!i">MVP</em></li></ol>
            <p v-if="zine.chef" class="chef"><HandIcon name="pot" /> 掌勺最勤快：<b>{{ zine.chef.name }}</b>，打卡 {{ zine.chef.times }} 次</p>
            <div v-if="zine.games.length" class="hot"><small>大家最常开的桌</small><span v-for="g in zine.games" :key="g.game">{{ game(g.game) }}<b class="num">{{ g.plays }}</b></span></div>
          </template>
          <template v-else-if="now?.kind === 'records'"><h3><HandIcon name="medal" /> 破纪录时刻</h3><ul class="records"><li v-for="r in zine.records" :key="r.game"><time>{{ day(r.at) }}</time><span><b>{{ r.name }}</b>在《{{ game(r.game) }}》打出</span><em class="num">{{ boardValue(r.score, r.unit) }}</em></li></ul></template>
          <template v-else><MascotFigure :size="110" mood="happy" plain /><h3>下一期，等你来写</h3><p>做顿饭、贴张便条、开一桌牌，下个月 1 号都会排进新的一期。</p><UiButton @click="router.push('/')">回客厅</UiButton></template>
          <i class="curl" aria-hidden="true" />
        </article>
      </div>
      <nav class="pager" aria-label="翻页"><button type="button" class="side-cta" data-silent :disabled="page === 0" @click="turn(-1)">上一页</button><span class="num">{{ page + 1 }} / {{ pages.length }}</span><button v-if="now?.kind !== 'back'" type="button" class="side-cta" data-silent @click="clip"><HandIcon name="scissors" :size="18" />剪报</button><button type="button" class="side-cta" data-silent :disabled="page === pages.length - 1" @click="turn(1)">下一页</button></nav>
      <PaperClipper v-if="clipping" :clipping="clipping" :name="`方桌剪报-${nameOf(zine.issue)}`" @close="clipping = null" />
    </template>
  </div>
</template>

<style scoped>
.zine { max-width: 620px; } header { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 14px; } header .input { width: auto; min-height: 40px; padding: 6px 12px; font-size: 14px; }
@media (pointer: coarse) { header .input { font-size: 16px; } }
.book { height: min(66dvh, 640px); min-height: 420px; perspective: 1600px; touch-action: pan-y; border-radius: 6px 18px 18px 6px; }
.leaf { position: relative; display: flex; flex-direction: column; align-items: center; gap: 13px; height: 100%; padding: 24px 24px 26px 34px; overflow: hidden auto; border: 1.5px solid var(--border-strong); border-radius: 6px 18px 18px 6px; background: linear-gradient(90deg, rgba(38, 28, 16, .16), transparent 26px), radial-gradient(var(--halftone) 1px, transparent 1px) 0 0 / 14px 14px, var(--surface); box-shadow: 0 3px 0 var(--edge-3d), 5px 6px 0 -1px var(--surface-3), 9px 11px 0 -2px var(--surface-2), var(--shadow-float); transform-origin: left center; user-select: none; -webkit-user-select: none; }
.next .leaf { animation: flip-next .52s ease-in-out; } .prev .leaf { animation: flip-prev .52s ease-in-out; }
@keyframes flip-next { 49.9% { transform: rotateY(-88deg); filter: brightness(.8); } 50% { transform: rotateY(28deg); filter: brightness(.92); } }
@keyframes flip-prev { 49.9% { transform: rotateY(28deg); filter: brightness(.92); } 50% { transform: rotateY(-88deg); filter: brightness(.8); } }
/* 右下角的卷页 */
.curl { position: absolute; right: 0; bottom: 0; width: 38px; height: 38px; border-radius: 0 0 16px 0; background: linear-gradient(135deg, transparent 47%, rgba(33, 27, 22, .2) 51%, var(--surface-3) 56%, var(--surface-2)); pointer-events: none; }
h3 { align-self: flex-start; font-size: 17px; font-weight: 800; }
.cover { justify-content: space-between; text-align: center; background-color: var(--canvas-deep); } .kicker { color: var(--accent); font: 800 12px/1 var(--mono); letter-spacing: .12em; } h2 { font: 900 74px/1 var(--serif); } h2 small { margin-left: 6px; font-size: 20px; } .hero { width: 74%; max-height: 42%; object-fit: cover; border: 8px solid #fffdf7; border-bottom-width: 22px; border-radius: 3px; box-shadow: var(--shadow-2); transform: rotate(-2deg); } .sum { font-size: 13px; } .sum b { color: var(--accent); font-size: 17px; } .seal { position: absolute; right: 20px; top: 74px; }
figure { display: grid; grid-template-columns: 132px minmax(0, 1fr); align-items: center; gap: 14px; width: 100%; margin: 0; } figure:nth-of-type(even) { grid-template-columns: minmax(0, 1fr) 132px; } figure:nth-of-type(even) img { order: 1; } figure img { width: 132px; height: 104px; object-fit: cover; border: 5px solid #fffdf7; border-bottom-width: 13px; border-radius: 3px; box-shadow: var(--shadow-1); transform: rotate(var(--r)); } figcaption { display: grid; gap: 3px; font-size: 12.5px; line-height: 1.5; } figcaption b { color: var(--text-h); font-size: 15px; } figcaption span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } figcaption small, .stickies small { font-size: 11px; }
.doodle { display: block; width: 30px; height: 30px; }
.stickies { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 14px; width: 100%; margin: 4px 0 0; padding: 0; list-style: none; } .stickies li { display: grid; align-content: space-between; gap: 6px; min-height: 96px; padding: 14px 12px 7px; border-radius: 3px 3px 15px 3px; color: #2b2316; box-shadow: 0 2px 4px rgba(0, 0, 0, .13); transform: rotate(var(--r)); } .stickies p { display: -webkit-box; overflow: hidden; font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 4; } .stickies img { width: 62px; margin: 0 auto; image-rendering: pixelated; }
.podium { display: grid; gap: 10px; width: 100%; margin: 0; padding: 0; list-style: none; } .podium li { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface-2); } .podium span { flex: 1; min-width: 0; } .podium b { display: block; color: var(--text-h); font-size: 15px; } .podium small { font-size: 12px; } .podium em { padding: 3px 9px; border-radius: 7px; background: var(--brass-soft); color: var(--amber); font-size: 12px; font-style: normal; font-weight: 800; }
.chef { align-self: flex-start; font-size: 14px; } .chef b { color: var(--text-h); } .hot { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; } .hot small { width: 100%; font-size: 12px; } .hot span { padding: 5px 11px; border-radius: 9px; background: var(--accent-soft); color: var(--accent); font-size: 13px; font-weight: 700; } .hot b { margin-left: 6px; opacity: .7; }
.records { display: grid; gap: 9px; width: 100%; margin: 0; padding: 0; list-style: none; } .records li { display: flex; align-items: center; gap: 12px; padding: 11px 13px; border-bottom: 1.5px dashed var(--border-strong); font-size: 13.5px; } time { flex: none; padding: 3px 7px; border-radius: 6px; background: var(--accent-solid); color: var(--on-accent); font: 700 11.5px/1.3 var(--mono); } .records span { flex: 1; min-width: 0; } .records span b { color: var(--text-h); } .records em { flex: none; color: var(--amber); font-size: 15px; font-style: normal; font-weight: 800; }
.back { justify-content: center; text-align: center; } .back h3 { align-self: center; } .back p { max-width: 30ch; font-size: 13.5px; }
.pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px 16px; margin-top: 20px; font-size: 13px; } .pager button:disabled { opacity: .45; }
@media (max-width: 767px) and (min-height: 600px) { .zine { height: auto; min-height: 100%; } header, .zine > :not(.book) { flex: none; } header { margin-bottom: 11px; } .book { flex: 1 1 0; height: auto; min-height: 380px; } }
@media (max-width: 480px) { .leaf { padding: 20px 16px 22px 26px; } figure, figure:nth-of-type(even) { gap: 11px; } figure { grid-template-columns: 112px minmax(0, 1fr); } figure:nth-of-type(even) { grid-template-columns: minmax(0, 1fr) 112px; } figure img { width: 112px; height: 92px; } h2 { font-size: 60px; } }
</style>
