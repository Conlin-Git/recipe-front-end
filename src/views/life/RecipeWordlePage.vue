<script setup lang="ts">
import { Share2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { getWordle, guessWordle, type WordleState } from '../../api/life'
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

async function submit() {
  const guess = text.value.trim()
  if (!guess || busy.value || game.value?.status !== 'playing') return
  if (!/^[\u4e00-\u9fff]{2,8}$/.test(guess)) { fail('写一个 2–8 个字的菜名'); return }
  busy.value = true
  try {
    const next = await guessWordle(guess)
    fresh.value = next.guesses.length - 1
    game.value = next
    text.value = ''
    const marks = next.guesses.at(-1)!.marks
    ;[...marks].forEach((m, i) => setTimeout(() => play(m === '2' ? 'combo' : m === '1' ? 'pop' : 'wood', i), 140 * i + 120))
    setTimeout(() => {
      if (next.status === 'won') { play('win'); void celebrate('rain'); announceUnlocked(next.unlocked) }
      if (next.status === 'lost') play('lose')
    }, 140 * marks.length + 380)
  } catch (e) { fail(e instanceof Error ? e.message : '提交失败，请重试') } finally { busy.value = false }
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
  <div class="page wordle">
    <header><h1 class="page-title">猜猜这道菜</h1><p class="page-lead">每天一道，所有人同题。看食材猜菜名，六次机会，每猜错一次多给一条线索。</p></header>
    <EmptyState v-if="error" mood="mend" title="今天的题没端上来" :description="error"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!game" class="skeleton load" />
    <div v-else class="cols">
      <section class="play">
        <div class="board" :style="{ '--n': Math.max(game.length, ...game.guesses.map((g) => g.text.length)) }">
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
@media (max-width: 760px) { .cols { grid-template-columns: minmax(0, 1fr); gap: 20px; } .clues { order: -1; padding: 19px 20px; } .foods { margin-bottom: 20px; } dl div { padding: 10px 0; } .row:not(:has(.hit, .near, .miss)) ~ .row:not(:has(.hit, .near, .miss)) { display: none; } }
</style>
