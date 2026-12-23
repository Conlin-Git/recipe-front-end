<script setup lang="ts">
/** 菜谱做法弹窗：冰箱、老虎机、每日猜菜共用；可一键带着这道菜去问阿福。 */
import { MessageCircle } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getRecipe, type RecipeDetail } from '../../api/life'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'

/** 已有完整做法时传 recipe，只有编号时传 id */
const props = defineProps<{ open: boolean; id?: number | null; recipe?: RecipeDetail | null }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const ui = useUiStore()
const fetched = ref<RecipeDetail | null>(null)
const error = ref('')
const recipe = computed(() => props.recipe ?? fetched.value)
let version = 0
watch(() => [props.open, props.id] as const, async ([open, id]) => {
  if (!open || props.recipe || !id) return
  const own = ++version
  fetched.value = null
  error.value = ''
  try { const data = await getRecipe(id); if (own === version) fetched.value = data } catch (e) { if (own === version) error.value = e instanceof Error ? e.message : '做法加载失败' }
}, { immediate: true })

const ASKS = ['少油少盐怎么做', '缺的食材能用什么替代', '两个人的份量怎么调']
function ask(question: string) {
  ui.draft = `关于「${recipe.value!.title}」这道菜，${question}？`
  emit('close')
  void router.push('/chat')
}
</script>

<template>
  <BaseDialog :open="open" :title="recipe?.title ?? '做法'" wide @close="emit('close')">
    <p v-if="error">{{ error }}</p>
    <div v-else-if="!recipe" class="skeleton load" />
    <article v-else class="recipe">
      <div class="top">
        <img v-if="recipe.thumb" :src="recipe.thumb" :alt="recipe.title" loading="lazy" @error="($event.target as HTMLElement).hidden = true" />
        <div><p class="meta"><span v-for="m in [recipe.category, recipe.costtime, recipe.difficulty].filter(Boolean)" :key="m">{{ m }}</span></p><p v-if="recipe.description" class="desc">{{ recipe.description }}</p></div>
      </div>
      <h3>食材</h3>
      <ul class="items"><li v-for="i in recipe.ingredients" :key="i.name" :class="{ staple: i.staple }"><span>{{ i.name }}</span><em>{{ i.amount }}</em></li></ul>
      <h3>做法</h3>
      <ol><li v-for="(s, i) in recipe.steps" :key="i">{{ s.text }}</li></ol>
      <p v-if="recipe.tip" class="tip">{{ recipe.tip }}</p>
    </article>
    <template v-if="recipe" #footer><div class="asks"><UiButton v-for="q in ASKS" :key="q" size="sm" @click="ask(q)"><MessageCircle :size="15" />{{ q }}</UiButton></div></template>
  </BaseDialog>
</template>

<style scoped>
.load { height: 300px; }
.top { display: flex; gap: 18px; align-items: flex-start; }
.top img { width: 180px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 16px; background: var(--surface-3); }
.top > div { flex: 1; min-width: 0; }
.meta { display: flex; flex-wrap: wrap; gap: 6px; } .meta span { padding: 2px 10px; border-radius: 99px; background: var(--surface-3); font-size: 13px; color: var(--text-h); }
.desc { margin-top: 8px; font-size: 14px; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
h3 { margin: 28px 0 12px; font-size: 16px; }
.items { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0 24px; margin: 0; padding: 0; list-style: none; }
.items li { display: flex; justify-content: space-between; gap: 12px; padding: 11px 0; border-bottom: 1px solid var(--border); font-size: 14.5px; }
.items span { color: var(--text-h); } .items em { font-style: normal; } .staple span { color: var(--text); }
ol { display: grid; gap: 16px; margin: 0; padding: 0; list-style: none; counter-reset: step; }
ol li { position: relative; padding-left: 40px; color: var(--text-h); font-size: 15px; line-height: 1.8; counter-increment: step; }
ol li::before { content: counter(step); position: absolute; left: 0; top: 1px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--accent-bg); color: var(--accent); font-size: 13px; font-weight: 700; }
.tip { margin-top: 16px; padding: 16px 20px; border-radius: 14px; background: var(--surface-2); font-size: 14px; line-height: 1.8; white-space: pre-line; }
.asks { display: flex; flex-wrap: wrap; gap: 11px; }
@media (max-width: 640px) { .top { flex-direction: column; } .top img { width: 100%; } .asks { flex-wrap: nowrap; overflow-x: auto; margin-inline: -24px; padding-inline: 24px; scrollbar-width: none; } }
</style>
