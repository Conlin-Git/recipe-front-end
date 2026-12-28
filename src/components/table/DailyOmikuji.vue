<script setup lang="ts">
/** 每日「方桌御神签」：晃签筒，掉出一张朱砂框手账签，带着今天的幸运桌游和幸运好菜，点一下直接过去。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { pullSlot, type SlotResult } from '../../api/life'
import { trackAct } from '../../composables/useAchievements'
import { confettiRain } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import ScratchFoil from '../desk/ScratchFoil.vue'
import RecipeDialog from '../life/RecipeDialog.vue'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import { draw, savedFortune, saveFortune, today, whisperOf, type Fortune } from './fortunes'

const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const fortune = ref<Fortune | null>(savedFortune(today()))
const shaking = ref(false)
const recipe = ref<number | null>(null)
let gone = false
let timer: ReturnType<typeof setInterval> | undefined

async function shake() {
  if (shaking.value) return
  shaking.value = true
  fortune.value = null
  // 菜从真实菜谱里摇；没登录或厨房没回应时，签照样能抽，只是不带菜
  const dish: Promise<SlotResult | null> = auth.isLoggedIn ? pullSlot('', '', []).catch(() => null) : Promise.resolve(null)
  let n = 9
  const done = new Promise<void>((resolve) => {
    if (reducedMotion()) return resolve()
    timer = setInterval(() => { play('tick', n % 7); vibrate(5); if (--n <= 0) { clearInterval(timer); resolve() } }, 110)
  })
  const [found] = await Promise.all([Promise.race([dish, new Promise<null>((r) => setTimeout(() => r(null), 3000))]), done])
  if (gone) return
  const next = draw(today(), found ? { id: found.id, title: found.title } : null)
  saveFortune(next)
  fortune.value = next
  shaking.value = false
  play('win')
  if (next.rank === '大吉') confettiRain()
  trackAct('omikuji')
}
onMounted(() => { if (!fortune.value) void shake() })
onBeforeUnmount(() => { gone = true; clearInterval(timer) })
const game = computed(() => (fortune.value ? gameById(fortune.value.game) : undefined))
function toGame() {
  emit('close')
  const path = `/games/${game.value!.id}`
  if (auth.isLoggedIn) void router.push(path); else ui.requireLogin(path)
}
function toDish() {
  if (fortune.value?.dish) { recipe.value = fortune.value.dish.id; return }
  emit('close')
  if (auth.isLoggedIn) void router.push('/kitchen'); else ui.requireLogin('/kitchen')
}
</script>

<template>
  <BaseDialog open icon="omikuji" title="今日方桌御神签" @close="emit('close')">
    <div v-if="!fortune" class="shake" role="status">
      <svg class="tube" :class="{ on: shaking }" viewBox="0 0 80 110" aria-hidden="true"><g stroke="#211b16" stroke-width="2" stroke-linejoin="round"><path d="M28 30 24 6h6l3 22ZM38 28 37 2h6l1 26ZM48 28l5-20 6 1-6 21Z" fill="#f3d9a8" /><path d="M24 6h6l.700 6h-5.800ZM37 2h6l.200 6h-6ZM53 8l6 1-1.500 6-5.800-1.500Z" fill="#d94a2b" /><path d="m18 28 6 76q16 5 32 0l6-76Z" fill="#c4821a" /><ellipse cx="40" cy="28" rx="22" ry="6" fill="#6b4e38" /><path d="M20 46q20 6 40 0M22.500 86q17 5 35 0" fill="none" stroke="#8f5c0d" /></g><rect x="30" y="54" width="20" height="24" rx="3" fill="#fffdf7" stroke="#211b16" stroke-width="1.6" /><text x="40" y="71" text-anchor="middle" font-size="14" font-weight="900" fill="#d94a2b" font-family="Songti SC, serif">签</text></svg>
      <p>咔啦咔啦… 正在摇出你的今日桌运…</p>
    </div>
    <div v-else class="card slip">
      <span class="rank">{{ fortune.rank }}</span>
      <p class="poem">「{{ fortune.poem }}」</p>
      <div class="picks">
        <button type="button" @click="toGame"><small>今日幸运桌游</small><b><HandIcon name="dice" :size="16" /> {{ game?.name }}</b></button>
        <button type="button" @click="toDish"><small>今日幸运好菜</small><b><HandIcon name="noodles" :size="16" /> {{ fortune.dish?.title ?? '去厨房摇一道' }}</b></button>
      </div>
      <ScratchFoil :key="fortune.poem + fortune.game" class="whisper" :mark="`omikuji:${fortune.day}:${fortune.poem.slice(0, 4)}:${fortune.game}`" label="刮开签底的金箔，看隐藏的一句" words="签底还有一句，刮开看"><p>{{ whisperOf(fortune) }}</p></ScratchFoil>
      <button type="button" class="mini-btn again" @click="shake">再摇一签</button>
    </div>
    <RecipeDialog :open="recipe !== null" :id="recipe" @close="recipe = null" @ask="emit('close')" />
  </BaseDialog>
</template>

<style scoped>
.shake { display: grid; justify-items: center; gap: 14px; padding: 10px 0 6px; color: var(--text-h); font-size: 14px; font-weight: 700; }
.tube { width: 88px; } .tube.on { animation: tube .18s linear infinite; }
@keyframes tube { 0%, 100% { transform: rotate(-12deg); } 50% { transform: rotate(14deg) translateY(-5px); } }
.slip { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 20px 16px 16px; border: 2px solid #d94a2b; border-radius: 14px; background: #fffaf0; color: #211b16; box-shadow: inset 0 0 0 4px #fffaf0, inset 0 0 0 5.5px rgba(217, 74, 43, .35); text-align: center; animation: slip-in .4s var(--ease-spring); }
@keyframes slip-in { from { opacity: 0; transform: translateY(-26px) rotate(-3deg) scale(.94); } }
.rank { padding: 4px 16px; border-radius: 6px; background: #d94a2b; color: #fffdf7; font: 900 22px/1.3 var(--serif); letter-spacing: .16em; text-indent: .16em; box-shadow: 0 2.5px 0 #8f2812; }
.poem { color: #3a2e25; font: 600 14.5px/1.7 var(--serif); }
.picks { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; width: 100%; padding-top: 11px; border-top: 1.5px dashed rgba(33, 27, 22, .18); }
.picks button { min-width: 0; padding: 9px 8px; border: 1.5px solid rgba(33, 27, 22, .16); border-radius: 11px; background: #f5efe4; box-shadow: 0 2.5px 0 #d6cab4; transition: transform .18s var(--ease-spring), box-shadow .14s; } .picks button:active { transform: translateY(2.5px); box-shadow: 0 0 0 #d6cab4; }
.picks small { display: block; color: #786c5e; font-size: 11px; line-height: 1.4; } .picks b { display: block; margin-top: 2px; overflow: hidden; color: #211b16; font-size: 13.5px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.whisper { width: 100%; } .whisper p { padding: 10px 12px; color: #a63218; font: 700 13px/1.5 var(--serif); }
.again { border-image-source: none; background: #f3ecde; border-color: rgba(33, 27, 22, .24); color: #211b16; box-shadow: 0 2px 0 #d6cab4; }
</style>
