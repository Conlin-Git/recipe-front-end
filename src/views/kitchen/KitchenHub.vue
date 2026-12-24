<script setup lang="ts">
/** 厨房：物理拉杆老虎机加四张手账卡，一屏放完。拉一下杆，三格木转轴停在服务端抽好的那道菜上。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getFeaturedNotes, getToday, listZines, pullSlot, type SlotResult, type TodayInfo } from '../../api/life'
import RecipeDialog from '../../components/life/RecipeDialog.vue'
import HandIcon from '../../components/ui/HandIcon.vue'
import type { IconName } from '../../components/ui/handIcons'
import '../../components/ui/handIconsMore'
import { trackAct } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { burstSparks, comicPop, pointOf, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'

const router = useRouter()
const today = ref<TodayInfo | null>(null)
const notes = ref<number | null>(null)
const zine = ref('')
onMounted(() => {
  getToday().then((v) => { today.value = v }, () => {})
  getFeaturedNotes(1).then((v) => { notes.value = v.total }, () => {})
  listZines().then((v) => { zine.value = v[0] ?? '' }, () => {})
})

// ---- 老虎机 ----
const POOL = [
  ['🍅 番茄', '🥔 土豆', '🥩 肥牛', '🦐 鲜虾', '🍆 茄子', '🍗 鸡腿', '🐟 鲈鱼', '🥚 鸡蛋'],
  ['🔥 爆炒', '🍲 慢炖', '♨️ 清蒸', '🌶️ 干锅', '🍯 糖醋', '🥘 红烧', '🥗 凉拌'],
  ['🍚 下饭菜', '🏠 家常菜', '⏱️ 快手菜', '🥣 汤羹', '🍜 主食', '🌶️ 川菜', '🥟 小吃'],
]
const reels = ref(['🍅 番茄', '🔥 爆炒', '🍚 下饭菜'])
const settled = ref(3)
const spinning = ref(false)
const pulled = ref(0)
const result = ref<SlotResult | null>(null)
const opened = ref(false)
const seen: number[] = []
let ticker: ReturnType<typeof setInterval> | undefined
let gone = false
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 停下来时把服务端给的词配上池子里同名的小图标 */
const dress = (word: string, i: number) => POOL[i]!.find((w) => w.split(' ')[1] === word) ?? word

async function spin(e: Event) {
  if (spinning.value) return
  const at = pointOf(e)
  spinning.value = true
  result.value = null
  settled.value = 0
  play('wood')
  vibrate(14)
  comicPop(at, '咔哒！', TINTS.pine)
  let n = 0
  if (!reducedMotion()) ticker = setInterval(() => { n++; reels.value = reels.value.map((w, i) => (i < settled.value ? w : POOL[i]![Math.floor(Math.random() * POOL[i]!.length)]!)); play('tick', n % 7) }, 65)
  try {
    const [dish] = await Promise.all([pullSlot('', '', seen.slice(-50)), wait(reducedMotion() ? 0 : 780)])
    if (gone) return
    seen.push(dish.id)
    // 从左到右一格一格停
    for (let i = 0; i < 3; i++) {
      reels.value = reels.value.map((w, k) => (k === i ? dress(dish.reels[i]!, i) : w))
      settled.value = i + 1
      play('wood')
      vibrate(8)
      if (i < 2 && !reducedMotion()) await wait(260)
      if (gone) return
    }
    result.value = dish
    play('win')
    burstSparks(at, '#f6d365', 10)
    toast.success(`摇到啦：${dish.title}！`, { silent: true })
    trackAct('slot')
  } catch (err) { settled.value = 3; toast.error(err instanceof Error ? err.message : '卡住了，再拉一次') } finally { clearInterval(ticker); spinning.value = false }
}
onBeforeUnmount(() => { gone = true; clearInterval(ticker) })

// 拉杆：往下拽到底触发，松手弹回；点一下、按回车也行
let from: number | null = null
let dragged = false
function down(e: PointerEvent) { if (spinning.value) return; from = e.clientY; dragged = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (from === null) return; pulled.value = Math.max(0, Math.min(1, (e.clientY - from) / 60)); if (pulled.value > 0.1) dragged = true }
function up(e: PointerEvent) { if (from === null) return; from = null; const go = dragged && pulled.value > 0.6; pulled.value = 0; if (go) yank(e) }
function yank(e: Event) { pulled.value = 1; setTimeout(() => { pulled.value = 0 }, 260); void spin(e) }
function click(e: MouseEvent) { if (!dragged && !spinning.value) yank(e); dragged = false }

const CARDS = computed<Array<{ to: string; icon: IconName; title: string; text: string; tag: string; tone: string }>>(() => [
  { to: '/life/fridge', icon: 'greens', title: '冰箱清道夫', text: '点几样剩菜，秒查能直接做的菜谱', tag: '50,000+ 菜谱', tone: '' },
  { to: '/life/wordle', icon: 'guess', title: '猜猜这道菜', text: '看食材线索猜菜名，每日一题', tag: today.value?.wordle_done ? '今天猜过了' : '今日待猜', tone: today.value?.wordle_done ? '' : 'accent' },
  { to: '/life/checkins', icon: 'camera', title: '美食打卡', text: '拍照打分，看家人怎么改良同一道菜', tag: today.value?.checkins_week ? `本周 ${today.value.checkins_week} 条动态` : '记一笔今天的菜', tone: '' },
  { to: '/life/wall', icon: 'book', title: '亲友手账本', text: '100 页自由张贴、主题手绘贴纸与翻页', tag: notes.value ? `手账 ${notes.value} 条` : '来贴第一张', tone: 'sakura' },
])
const issueName = computed(() => (zine.value.includes('-') ? `${Number(zine.value.slice(5))} 月刊` : zine.value ? `${zine.value} 年度纪念册` : ''))
</script>

<template>
  <div class="hub-page kitchen">
    <h1 class="sr-only">厨房</h1>
    <section class="card slot" aria-label="今晚吃什么">
      <div class="main">
        <strong><HandIcon name="slot" :size="19" /> 今晚吃什么？<span>拉一下右边的杆！</span></strong>
        <div class="reels" role="status" :aria-label="result ? result.title : undefined"><div v-for="(w, i) in reels" :key="i" class="reel" :class="{ rolling: spinning && settled <= i, stop: settled === i + 1 && spinning }"><span>{{ w }}</span></div></div>
        <div class="tray"><button v-if="result" type="button" class="dish" @click="opened = true"><HandIcon name="noodles" :size="18" /><b>{{ result.title }}</b><em>看做法</em></button><button v-else type="button" class="more" @click="router.push('/life/fridge?tab=slot')">想挑口味和耗时？去细细摇</button></div>
      </div>
      <button type="button" class="lever" data-silent aria-label="拉杆，摇一道菜" :disabled="spinning" :style="{ '--pull': pulled }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="from = null; pulled = 0" @click="click"><i class="ball" /><i class="stick" /><i class="base" /></button>
    </section>
    <div class="grid">
      <button v-for="(c, i) in CARDS" :key="c.to" type="button" class="card pressable cell stagger-item" :style="{ '--si': i }" @click="router.push(c.to)">
        <HandIcon class="ico" :name="c.icon" /><span class="copy"><b>{{ c.title }}</b><small>{{ c.text }}</small></span><span class="pill" :class="c.tone">{{ c.tag }}</span>
      </button>
    </div>
    <button v-if="zine" type="button" class="zine" @click="router.push(`/life/zine/${zine}`)"><span><HandIcon name="book" :size="18" /> 亲友手账刊 · {{ issueName }}</span><em>翻开看看</em></button>
    <RecipeDialog :open="opened && !!result" :recipe="result" @close="opened = false" />
  </div>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.slot { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 12px 12px 14px; background: linear-gradient(120deg, var(--pine-soft), transparent 68%), var(--surface); }
.main { flex: 1; min-width: 0; display: grid; gap: 8px; } strong { color: var(--text-h); font-size: 15px; font-weight: 800; line-height: 1.25; }
.reels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
/* 木质转轴：上下两道阴影撑出圆柱感 */
.reel { display: grid; place-items: center; min-height: 36px; padding: 0 3px; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 9px; background: linear-gradient(180deg, rgba(140, 98, 57, .26), transparent 30%, transparent 70%, rgba(140, 98, 57, .26)), var(--surface); color: var(--text-h); font-size: 12.5px; font-weight: 700; white-space: nowrap; box-shadow: inset 0 2px 4px rgba(38, 28, 16, .08); }
.rolling span { filter: blur(.7px); animation: reel .13s linear infinite; } .stop span { animation: land .3s var(--ease-spring); } @keyframes reel { from { transform: translateY(-46%); opacity: .5; } to { transform: translateY(46%); opacity: .5; } } @keyframes land { from { transform: translateY(-60%); } }
.tray { min-height: 24px; } .tray button { display: flex; align-items: center; gap: 5px; max-width: 100%; min-height: 24px; padding: 0; border: 0; background: none; font-size: 12px; } .more { color: var(--text-faint); text-decoration: underline; text-decoration-color: var(--border-strong); text-underline-offset: 3px; }
.dish { animation: land .4s var(--ease-spring); } .dish b { overflow: hidden; color: var(--text-h); font-size: 13.5px; text-overflow: ellipsis; white-space: nowrap; } .dish em { flex: none; padding: 3px 8px; border-radius: 7px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; font-style: normal; font-weight: 700; }
.lever { --h: 46px; position: relative; flex: none; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 52px; height: 82px; padding: 0; border: 0; background: none; touch-action: none; cursor: grab; } .lever:disabled { cursor: default; }
.stick { width: 6px; height: var(--h); border-radius: 3px; background: linear-gradient(90deg, #c9beae, #8a7d6c); transform-origin: bottom; transform: scaleY(calc(1 - var(--pull) * .55)); transition: transform .26s var(--ease-spring); }
.ball { position: absolute; z-index: 1; bottom: calc(var(--h) + 2px); width: 24px; height: 24px; border: 1.5px solid #211b16; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ff9e82, #d94a2b 68%); box-shadow: 0 3px 6px rgba(0, 0, 0, .25); transform: translateY(calc(var(--pull) * var(--h) * .55)); transition: transform .26s var(--ease-spring); }
.base { width: 32px; height: 13px; border-radius: 7px 7px 4px 4px; background: #4a4037; box-shadow: inset 0 2px 0 rgba(255, 255, 255, .18); }
.grid { flex: 1; min-height: 0; display: grid; grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr)); gap: 11px; padding-bottom: 3px; }
.cell { display: flex; flex-direction: column; justify-content: space-between; gap: 4px; min-width: 0; padding: 12px 13px; overflow: hidden; text-align: left; }
.ico { width: 30px; height: 30px; } .copy { display: block; } .copy b { display: block; color: var(--text-h); font-size: 15px; font-weight: 800; line-height: 1.3; } .copy small { display: -webkit-box; margin-top: 2px; overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 1.4; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.pill { width: fit-content; max-width: 100%; padding: 4px 8px; overflow: hidden; border-radius: 8px; background: var(--surface-2); color: var(--text); font-size: 11px; font-weight: 650; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; } .pill.accent { background: var(--accent-soft); color: var(--accent); } .pill.sakura { background: var(--sakura-soft); color: var(--rose); }
.zine { flex: none; display: flex; align-items: center; justify-content: space-between; min-height: 38px; padding: 0 13px; border: 1.5px dashed var(--border-strong); border-radius: 12px; background: none; color: var(--text-h); font-size: 12.5px; font-weight: 700; } .zine em { color: var(--accent); font-size: 12px; font-style: normal; }
@media (min-width: 1024px) {
  .kitchen { display: grid; grid-template: minmax(0, 1fr) auto / 330px minmax(0, 1fr); } .slot { grid-row: 1 / 3; flex-direction: column; align-items: stretch; justify-content: space-between; padding: 22px; } .grid { gap: 14px; }
  .main { flex: 1; align-content: center; gap: 18px; } strong { font-size: 19px; text-align: center; } strong span { display: block; margin-top: 4px; color: var(--text); font-size: 13px; font-weight: 500; }
  .reels { grid-template-columns: minmax(0, 1fr); gap: 11px; } .reel { min-height: 62px; font-size: 19px; } .tray { display: grid; justify-items: center; min-height: 40px; } .dish b { font-size: 16px; white-space: normal; } .dish em { font-size: 12.5px; padding: 6px 11px; }
  .lever { --h: 74px; align-self: center; width: 90px; height: 122px; } .stick { width: 9px; } .ball { width: 34px; height: 34px; } .base { width: 62px; height: 19px; }
  .cell { padding: 18px; } .ico { width: 42px; height: 42px; } .copy b { font-size: 17px; } .copy small { font-size: 13px; } .pill { font-size: 12px; } .zine { grid-column: 2; min-height: 44px; }
}
@media (max-width: 767px) and (max-height: 700px) { .cell { padding: 9px 12px; } .ico { width: 24px; height: 24px; } .copy small { -webkit-line-clamp: 1; } .zine { min-height: 32px; } }
@media (max-height: 520px) { .grid { flex: none; grid-template-rows: none; grid-auto-rows: 128px; } }
</style>
