<script setup lang="ts">
/** 菜谱做法弹窗：冰箱、老虎机、每日猜菜、打卡墙共用；底部是亲友做过这道菜的评分与笔记，可一键打卡，也可带着这道菜去问方糖。 */
import { Camera, MessageCircle, Share2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getRecipe, listCheckins, type Checkin, type CheckinPage, type RecipeDetail } from '../../api/life'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import DogEar from '../desk/DogEar.vue'
import UiButton from '../ui/UiButton.vue'
import CheckinCard from './CheckinCard.vue'
import CheckinForm from './CheckinForm.vue'
import RecipeBody from './RecipeBody.vue'
import { shareRecipe } from './shareRecipe'
import StarRating from './StarRating.vue'

/** 已有完整做法时传 recipe，只有编号时传 id */
const props = defineProps<{ open: boolean; id?: number | null; recipe?: RecipeDetail | null }>()
const emit = defineEmits<{ close: []; /** 带着这道菜去问方糖了：垫在下面的弹窗也该收起来 */ ask: []; checkin: [item: Checkin] }>()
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
  emit('ask')
  void router.push('/chat')
}
</script>

<template>
  <BaseDialog :open="open" :title="recipe?.title ?? '做法'" wide @close="emit('close')">
    <p v-if="error">{{ error }}</p>
    <div v-else-if="!recipe" class="skeleton load" />
    <article v-else class="recipe">
      <DogEar kind="recipe" :id="recipe.id" :name="recipe.title" :size="30" behind="var(--surface)" />
      <RecipeBody :recipe="recipe"><template #actions><UiButton size="sm" @click="shareRecipe(recipe)"><Share2 :size="15" />分享这道菜</UiButton></template></RecipeBody>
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
/* 折角：宽屏在文字右上角，让出一点地方；手机上图片占满整行，就折在图片的角上 */
.recipe { position: relative; } @media (min-width: 641px) { .recipe > :deep(.top) { padding-right: 34px; } }
h3 { margin: 28px 0 12px; font-size: 16px; }
.cooked h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .cooked h3 small { font-size: 13px; font-weight: 400; color: var(--text); } .cooked h3 .ui-button { margin-left: auto; }
.nobody { font-size: 14px; }
.asks { display: flex; flex-wrap: wrap; gap: 11px; }
@media (max-width: 640px) { .asks { flex-wrap: nowrap; overflow-x: auto; margin-inline: -16px; padding: 0 16px 3px; scrollbar-width: none; } }
</style>
