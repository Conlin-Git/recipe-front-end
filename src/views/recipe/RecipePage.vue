<script setup lang="ts">
/** 分享出去的菜谱：只读，不用登录。页尾留一个去方桌看看的入口。 */
import { Scissors, Share2 } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { RecipeDetail } from '../../api/life'
import { getPublicRecipe } from '../../api/publicRecipe'
import { ApiError } from '../../api/request'
import DogEar from '../../components/desk/DogEar.vue'
import { lazyDesk } from '../../components/desk/lazy'
import RecipeBody from '../../components/life/RecipeBody.vue'
import { shareRecipe } from '../../components/life/shareRecipe'
import MascotFigure from '../../components/mascot/MascotFigure.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'
import type { Clipping } from '../../utils/clipping'
import { recipeLink } from '../../utils/share'

const route = useRoute()
const router = useRouter()
const recipe = ref<RecipeDetail | null>(null)
const error = ref<{ title: string; text: string; lost: boolean } | null>(null)
let version = 0
async function load() {
  const own = ++version
  recipe.value = error.value = null
  try {
    const data = await getPublicRecipe(Number(route.params.id))
    if (own !== version) return
    recipe.value = data
    document.title = `${data.title} · 方桌`
  } catch (e) {
    if (own !== version) return
    const lost = e instanceof ApiError && e.status === 404
    error.value = { lost, title: lost ? '没有找到这道菜' : '菜谱没端上来', text: lost ? '链接可能输错了，或者这道菜已经不在菜谱里。' : e instanceof Error ? e.message : '网络不太顺，再试一次。' }
  }
}
// ---- 剪报：把这张菜谱剪下来存图 ----
const clipping = ref<Clipping | null>(null)
const PaperClipper = lazyDesk('剪报', () => import('../../components/desk/PaperClipper.vue'), () => { clipping.value = null })
function clip(r: RecipeDetail) {
  play('fold')
  clipping.value = { kicker: `方桌厨房 · ${[r.category, r.costtime].filter(Boolean).join(' · ') || '家常菜谱'}`, title: r.title, lines: [`食材：${r.ingredients.map((i) => [i.name, i.amount].filter(Boolean).join(' ')).join('、')}`, ...r.steps.map((s, i) => `${i + 1}. ${s.text}`)], photo: r.thumb || undefined, foot: recipeLink(r.id).replace(/^https?:\/\//, '') }
}
watch(() => (route.name === 'recipe' ? route.params.id : undefined), (id) => { if (id) void load(); else version++ }, { immediate: true })
</script>

<template>
  <div class="page">
    <EmptyState v-if="error" :mood="error.lost ? 'search' : 'mend'" :title="error.title" :description="error.text"><UiButton v-if="!error.lost" variant="primary" @click="load">重试</UiButton><UiButton :variant="error.lost ? 'primary' : 'secondary'" @click="router.push('/')">去方桌看看</UiButton></EmptyState>
    <template v-else>
      <article class="card recipe">
        <template v-if="recipe">
          <h1>{{ recipe.title }}</h1>
          <RecipeBody :recipe="recipe"><template #actions><UiButton size="sm" @click="shareRecipe(recipe)"><Share2 :size="15" />分享这道菜</UiButton><UiButton size="sm" @click="clip(recipe)"><Scissors :size="15" />剪成图</UiButton></template></RecipeBody>
          <DogEar kind="recipe" :id="recipe.id" :name="recipe.title" />
          <PaperClipper v-if="clipping" :clipping="clipping" :name="`方桌剪报-${recipe.title}`" @close="clipping = null" />
        </template>
        <div v-else class="skeleton load" role="status" aria-label="正在取菜谱" />
      </article>
      <aside class="card visit"><MascotFigure :size="58" mood="happy" /><p><b>这张菜谱来自方桌</b><span>一张桌子：和朋友玩桌游，冰箱里有什么就做什么，还能问问桌灵方糖。</span></p><UiButton variant="primary" @click="router.push('/')">去方桌看看</UiButton></aside>
    </template>
  </div>
</template>

<style scoped>
.page { display: grid; gap: 14px; align-content: start; max-width: 780px; }
.recipe { padding: 20px 22px 24px; }
h1 { margin-bottom: 14px; padding-right: 26px; font-size: 21px; font-weight: 800; line-height: 1.3; }
.load { height: 420px; }
.visit { display: flex; align-items: center; gap: 14px; padding: 16px 18px; }
.visit :deep(svg) { flex: none; } .visit p { flex: 1; display: grid; gap: 3px; min-width: 0; } .visit b { color: var(--text-h); font-size: 15px; font-weight: 800; } .visit span { font-size: 13px; line-height: 1.6; }
@media (max-width: 640px) { .recipe { padding: 15px 15px 18px; } .visit { flex-wrap: wrap; padding: 14px 15px 16px; } .visit p { flex-basis: 60%; } .visit .ui-button { flex: 1 0 100%; } }
</style>
