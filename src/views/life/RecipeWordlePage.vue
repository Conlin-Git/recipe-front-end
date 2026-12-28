<script setup lang="ts">
import { Share2 } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { getWordle, guessWordle, type WordleState } from '../../api/life'
import { ApiError } from '../../api/request'
import ScratchFoil from '../../components/desk/ScratchFoil.vue'
import RecipeDialog from '../../components/life/RecipeDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { announceUnlocked } from '../../composables/useAchievements'
import { useNow } from '../../composables/useCountdown'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { copyText, sharePanel } from '../../utils/share'

const game = ref<WordleState | null>(null)
const error = ref('')
const text = ref('')
const busy = ref(false)
const shaking = ref(false)
const fresh = ref(-1)
const recipe = ref(false)
const now = useNow(() => 0, 1000)

async function load() { error.value = ''; try { game.value = await getWordle() } catch (e) { error.value = e instanceof Error ? e.message : '题目加载失败' } }
onMounted(load)
/** 过了零点，桌上这道已经是昨天的：换成新的一道，正在写的字留着 */
let asked = 0
async function renew() {
  asked = now.value
  const old = game.value?.date, next = await getWordle()
  if (next.date === old) {
    // 题没换，却已经不能猜了：在别的设备上猜完了
    if (next.status === 'playing' || game.value?.status !== 'playing') return false
    fresh.value = -1
    text.value = ''
    game.value = next
    toast.success('这道菜在别的设备上猜完了，谜底在这儿', { silent: true, duration: 4000 })
    return true
  }
  fresh.value = -1
  game.value = next
  toast.success('过零点了，换上了今天的新题', { silent: true, duration: 4000 })
  return true
}
// 两边的钟可能差几秒，还没换就过一会儿再问；正看着昨天那道的做法时不打断
watch(now, (time) => {
  const due = game.value?.next_at
  if (due && time >= due && time - asked > 20_000 && !busy.value && !recipe.value && !document.hidden) void renew().catch(() => {})
})

async function submit() {
  const guess = text.value.trim()
  if (!guess || busy.value || game.value?.status !== 'playing') return
  if (!/^[\u4e00-\u9fff]{2,8}$/.test(guess)) { fail('写一个 2–8 个字的菜名'); return }
  busy.value = true
  try {
    const next = await guessWordle(guess, game.value.date)
    fresh.value = next.guesses.length - 1
    game.value = next
    text.value = ''
    const marks = next.guesses.at(-1)!.marks
    ;[...marks].forEach((m, i) => setTimeout(() => play(m === '2' ? 'combo' : m === '1' ? 'pop' : 'wood', i), 140 * i + 120))
    setTimeout(() => {
      if (next.status === 'won') { play('win'); void celebrate('rain'); announceUnlocked(next.unlocked) }
      if (next.status === 'lost') play('lose')
    }, 140 * marks.length + 380)
  } catch (e) {
    // 拿昨天的题来猜的：换上新题，这次没有计数
    if (e instanceof ApiError && e.status === 409) { if (!(await renew().catch(() => false))) fail('过零点了，今天的新题还没取到，再试一次') } else fail(e instanceof Error ? e.message : '提交失败，请重试')
  } finally { busy.value = false }
}
function fail(message: string) { toast.error(message); shaking.value = true; setTimeout(() => { shaking.value = false }, 430) }

const left = computed(() => (game.value ? game.value.max - game.value.guesses.length : 0))
const countdown = computed(() => { const s = Math.max(0, Math.floor(((game.value?.next_at ?? 0) - now.value) / 1000)); return `${Math.floor(s / 3600)} 小时 ${Math.floor((s % 3600) / 60)} 分` })
/** 最新的一条线索盖着金箔，刮开才看得见；猜完了就都亮出来 */
const foiled = (i: number) => game.value?.status === 'playing' && i > 0 && i === game.value.hints.length - 1
const rows = computed(() => game.value?.guesses.map((g) => [...g.text].map((c, i) => ({ c, m: g.marks[i] }))) ?? [])
async function share() {
  const g = game.value!
  const text = [`猜猜这道菜 ${g.date.slice(5).replace('-', '/')} ${g.status === 'won' ? g.guesses.length : 'X'}/${g.max}`, ...g.guesses.map((x) => [...x.marks].map((m) => (m === '2' ? '🟩' : m === '1' ? '🟨' : '⬜')).join('')), `${location.origin}/life/wordle`].join('\n')
  if (await sharePanel({ text })) return
  if (await copyText(text)) toast.success('战绩已复制，去粘贴给朋友吧')
  else toast.error('复制失败，请重试')
}
</script>

<template>
  <div class="page fit-page wordle">
    <header><h1 class="page-title">猜猜这道菜</h1><p class="page-lead">每天一道，所有人同题。看食材猜菜名，六次机会，每猜错一次多给一条线索。</p></header>
    <EmptyState v-if="error" mood="mend" title="今天的题没端上来" :description="error"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!game" class="skeleton load" />
    <div v-else class="cols">
      <section class="play">
        <div class="board" :style="{ '--n': Math.max(game.length, ...game.guesses.map((g) => g.text.length)), '--rows': game.guesses.length + (game.status === 'playing' ? 1 : 0) }">
          <div v-for="(row, r) in rows" :key="r" class="row" :class="{ fresh: r === fresh }"><span v-for="(x, i) in row" :key="i" class="cell" :class="{ hit: x.m === '2', near: x.m === '1', miss: x.m === '0' }" :style="{ '--i': i }">{{ x.c }}</span></div>
          <div v-for="n in game.status === 'playing' ? left : 0" :key="`e${n}`" class="row"><span v-for="i in game.length" :key="i" class="cell" /></div>
        </div>
        <form v-if="game.status === 'playing'" :class="{ shake: shaking }" @submit.prevent="submit"><input v-model="text" class="input" maxlength="8" :placeholder="`${game.length} 个字的菜名`" aria-label="猜菜名" autocomplete="off" enterkeyhint="send" /><UiButton type="submit" variant="primary" :loading="busy" :disabled="!text.trim()">猜</UiButton></form>
        <div v-else class="end"><h2>{{ game.status === 'won' ? `第 ${game.guesses.length} 次就猜中了` : '今天没猜出来' }}</h2><p>答案是<b>{{ game.answer?.title }}</b>。下一道菜 {{ countdown }}后上桌。</p>
          <div><UiButton variant="primary" @click="share"><Share2 :size="16" />分享战绩</UiButton><UiButton @click="recipe = true">看看怎么做</UiButton></div></div>
        <p class="legend"><span><i class="hit" />字和位置都对</span><span><i class="near" />有这个字，位置不对</span><span><i class="miss" />没有这个字</span></p>
      </section>
      <section class="card clues">
        <h2>食材</h2>
        <TransitionGroup tag="ul" name="clue" class="foods"><li v-for="n in game.ingredients" :key="n">{{ n }}</li><li v-if="game.more" key="more" class="more">还有 {{ game.more }} 样没揭晓</li></TransitionGroup>
        <h2>线索</h2>
        <TransitionGroup tag="dl" name="clue"><div v-for="(h, i) in game.hints" :key="h.label"><dt>{{ h.label }}</dt><dd><ScratchFoil v-if="foiled(i)" class="foil-hint" :mark="`wordle:${game.date}:${h.label}`" :label="`刮开新线索：${h.label}`" words="刮开看线索">{{ h.value }}</ScratchFoil><template v-else>{{ h.value }}</template></dd></div></TransitionGroup>
        <p v-if="game.status === 'playing' && game.hints.length < 6" class="next">再猜错一次，会多一条</p>
      </section>
    </div>
    <RecipeDialog :open="recipe" :recipe="game?.answer" @close="recipe = false" />
  </div>
</template>

<style scoped>
.wordle { max-width: 940px; }
header { margin-bottom: 20px; }
.load { height: 420px; border-radius: 20px; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: 36px; align-items: start; }
.play { display: grid; justify-items: center; gap: 26px; }
.board { display: grid; gap: 7px; width: 100%; justify-items: center; }
.row { display: flex; gap: 7px; }
.cell { display: grid; place-items: center; width: min(58px, calc((100vw - 52px) / var(--n) - 7px)); aspect-ratio: 1; border: 2px solid var(--border-strong); border-radius: 13px; background: var(--surface); box-shadow: 0 3px 0 var(--edge-3d); color: var(--text-h); font-size: clamp(18px, 4.6vw, 26px); font-weight: 700; }
.hit, .near, .miss { border-color: transparent; color: #fff; }
.hit { background: #2d7353; } .near { background: #c4821a; } .miss { background: #988c7d; }
.fresh .cell { animation: flip .5s both; animation-delay: calc(var(--i) * 140ms); }
@keyframes flip { 0% { transform: rotateX(0); background: var(--surface); color: var(--text-h); } 49% { background: var(--surface); color: var(--text-h); } 50% { transform: rotateX(90deg); } 100% { transform: rotateX(0); } }
form { display: flex; gap: 8px; width: min(400px, 100%); } form .input { font-size: 18px; text-align: center; letter-spacing: .12em; }
.end { text-align: center; } .end h2 { font-size: 24px; } .end p { margin: 6px 0 16px; } .end b { margin: 0 3px; color: var(--accent); } .end div { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
.legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 22px; font-size: 13px; } .legend span { display: inline-flex; align-items: center; gap: 9px; } .legend i { width: 13px; height: 13px; border-radius: 4px; }
.clues { padding: 18px 20px; } .clues h2 { font-size: 16px; } .clues h2 + * { margin-top: 14px; }
.foods { display: flex; flex-wrap: wrap; gap: 11px; margin: 0 0 28px; padding: 0; list-style: none; } .foods li { padding: 8px 17px; border-radius: 11px; background: color-mix(in srgb, var(--hue-life) 14%, var(--surface)); color: var(--text-h); font-weight: 600; } .foods .more { background: none; padding-inline: 4px; font-weight: 400; font-size: 14px; color: var(--text-faint); }
dl { margin: 0; } dl div { display: flex; justify-content: space-between; gap: 18px; padding: 13px 0; border-bottom: 1px solid var(--border); font-size: 15px; } dt { flex: none; } dd { margin: 0; color: var(--text-h); text-align: right; } .foil-hint { min-width: 148px; margin: -6px 0; padding: 7px 10px; }
.next { margin-top: 10px; font-size: 13px; color: var(--text-faint); }
.clue-enter-active { transition: transform .34s var(--ease-spring), opacity .3s; transition-delay: .5s; } .clue-enter-from { opacity: 0; transform: translateY(10px) scale(.94); }
/* 手机：线索排成两列，字格按剩下的高度自己缩，六次机会用完也尽量一屏放完；实在矮的屏幕字格不再缩，改为滚动 */
@media (max-width: 767px) {
  header { margin-bottom: 10px; } .load { flex: 1; height: auto; }
  .cols { display: flex; flex: 1; flex-direction: column; align-items: stretch; gap: 12px; min-height: 0; } .play { flex: 1; grid-template-rows: minmax(0, 1fr); justify-items: stretch; gap: 12px; }
  .clues { order: -1; flex: none; padding: 12px 15px; } .clues h2 { font-size: 14px; } .clues h2 + * { margin-top: 7px; } .foods { gap: 7px; margin-bottom: 11px; } .foods li { padding: 5px 12px; font-size: 14px; }
  dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; } dl div { align-items: baseline; gap: 10px; padding: 6px 0; font-size: 13.5px; } dl div:nth-child(5) { grid-column: 1 / -1; } dd { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .foil-hint { min-width: 86px; margin: -3px 0; padding: 3px 6px; } .next { margin-top: 7px; font-size: 12px; }
  .board { align-content: center; gap: 5px; min-height: calc(var(--rows) * 27px); container-type: size; } .cell { width: min(54px, calc(100cqh / var(--rows) - 7px), calc(100cqw / var(--n) - 7px)); min-height: 0; border-width: 1.5px; border-radius: 22%; box-shadow: 0 2px 0 var(--edge-3d); font-size: clamp(13px, calc(50cqh / var(--rows)), 24px); line-height: 1; }
  form { width: 100%; max-width: 400px; margin-inline: auto; } .end h2 { font-size: 20px; } .end p { margin: 4px 0 10px; } .legend { flex-wrap: nowrap; gap: 14px; font-size: 11.5px; white-space: nowrap; } .legend span { gap: 5px; } .legend i { width: 11px; height: 11px; }
  .row:not(:has(.hit, .near, .miss)) ~ .row:not(:has(.hit, .near, .miss)) { display: none; }
}
/* 真放不下时页面跟着长高、能滚动，不让输入框钻到底栏下面 */
@media (max-width: 767px) and (min-height: 600px) { .wordle { height: auto; min-height: 100%; } }
@media (max-width: 767px) and (max-height: 700px) { header p { display: none; } .clues h2 { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); } .clues h2 + * { margin-top: 0; } }
</style>
