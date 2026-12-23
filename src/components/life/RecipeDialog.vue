<script setup lang="ts">
/** 菜谱做法弹窗：冰箱、老虎机、每日猜菜、打卡墙共用；底部是亲友做过这道菜的评分与笔记，可一键打卡，也可带着这道菜去问阿福。 */
import { Camera, MessageCircle } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getRecipe, listCheckins, type Checkin, type CheckinPage, type RecipeDetail } from '../../api/life'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import CheckinCard from './CheckinCard.vue'
import CheckinForm from './CheckinForm.vue'
import StarRating from './StarRating.vue'

/** 已有完整做法时传 recipe，只有编号时传 id */
const props = defineProps<{ open: boolean; id?: number | null; recipe?: RecipeDetail | null }>()
const emit = defineEmits<{ close: []; checkin: [item: Checkin] }>()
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

// ---- 亲友打卡 ----
const cooked = ref<CheckinPage | null>(null)
const writing = ref(false)
let round = 0
watch(() => (props.open ? recipe.value?.id : undefined), async (id) => {
  const own = ++round
  cooked.value = null
  writing.value = false
  if (!id) return
  try { const page = await listCheckins({ recipeId: id, limit: 6 }); if (own === round) cooked.value = page } catch { /* 取不到时只是不显示，不影响看做法 */ }
}, { immediate: true })
function added(item: Checkin) {
  const page = cooked.value, count = (page?.summary?.count ?? 0) + 1, total = (page?.summary?.rating ?? 0) * (count - 1) + item.rating
  cooked.value = { admin: page?.admin ?? false, next: page?.next ?? null, items: [item, ...(page?.items ?? [])], summary: { count, rating: Math.round((total / count) * 10) / 10 } }
  emit('checkin', item)
}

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
      <section v-if="cooked" class="cooked" aria-label="亲友打卡">
        <h3>亲友做过<template v-if="cooked.summary?.count"><StarRating :model-value="cooked.summary.rating ?? 0" readonly /><small class="num">{{ cooked.summary.rating }} 分，{{ cooked.summary.count }} 次</small></template><UiButton size="sm" @click="writing = true"><Camera :size="15" />我做了，打卡</UiButton></h3>
        <p v-if="!cooked.items.length" class="nobody">还没有人做过，等你来第一个。</p>
        <CheckinCard v-for="c in cooked.items" :key="c.id" :item="c" compact @liked="Object.assign(c, $event)" />
      </section>
    </article>
    <template v-if="recipe" #footer><div class="asks"><UiButton v-for="q in ASKS" :key="q" size="sm" @click="ask(q)"><MessageCircle :size="15" />{{ q }}</UiButton></div></template>
  </BaseDialog>
  <CheckinForm v-if="recipe" :open="open && writing" :recipe="recipe" @close="writing = false" @done="added" />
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
.cooked h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .cooked h3 small { font-size: 13px; font-weight: 400; color: var(--text); } .cooked h3 .ui-button { margin-left: auto; }
.nobody { font-size: 14px; }
.asks { display: flex; flex-wrap: wrap; gap: 11px; }
@media (max-width: 640px) { .top { flex-direction: column; } .top img { width: 100%; } .asks { flex-wrap: nowrap; overflow-x: auto; margin-inline: -24px; padding-inline: 24px; scrollbar-width: none; } }
</style>
