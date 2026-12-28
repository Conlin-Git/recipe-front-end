<script setup lang="ts">
/** 美食打卡墙：按时间倒序的瀑布流。照片带宽高，先占好位置再加载，滚动不会跳。 */
import { Plus } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { deleteCheckin, listCheckins, type Checkin } from '../../api/life'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { lazyDesk } from '../../components/desk/lazy'
import CheckinCard from '../../components/life/CheckinCard.vue'
import CheckinForm from '../../components/life/CheckinForm.vue'
import RecipeDialog from '../../components/life/RecipeDialog.vue'
import ReportDialog, { type ReportTarget } from '../../components/life/ReportDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import type { Clipping } from '../../utils/clipping'

const items = ref<Checkin[]>([])
const next = ref<number | null>(null)
const admin = ref(false)
const scope = ref<'all' | 'mine'>('all')
const loading = ref(false)
const failed = ref('')
const writing = ref(false)
const recipe = ref<number | null>(null)
const removing = ref<Checkin | null>(null)
const reporting = ref<ReportTarget | null>(null)
/** 剪报：把一条打卡剪下来存图 */
const clipping = ref<Clipping | null>(null)
const PaperClipper = lazyDesk('剪报', () => import('../../components/desk/PaperClipper.vue'), () => { clipping.value = null })
function clip(i: Checkin) {
  play('fold')
  clipping.value = { kicker: `方桌厨房 · ${new Date(i.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })}`, title: i.recipe_name, lines: [`${'★'.repeat(Math.round(i.rating))}${'☆'.repeat(Math.max(0, 5 - Math.round(i.rating)))}`, i.note || '光盘就是最好的评价', `掌勺：${i.author}`], photo: i.photo || undefined, foot: '剪自「方桌」美食打卡' }
}

/** 切换范围后，旧请求的结果不再写进来 */
let version = 0
async function load(more = false) {
  if (more && (loading.value || !next.value)) return
  const own = more ? version : ++version
  loading.value = true
  failed.value = ''
  try {
    const page = await listCheckins({ before: more ? next.value : null, limit: 20, mine: scope.value === 'mine' })
    if (own !== version) return
    const seen = new Set(more ? items.value.map((i) => i.id) : [])
    items.value = more ? [...items.value, ...page.items.filter((i) => !seen.has(i.id))] : page.items
    next.value = page.next
    admin.value = page.admin
  } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '打卡加载失败' } finally { if (own === version) loading.value = false }
}
watch(scope, () => { items.value = []; next.value = null; void load() })

// ---- 瀑布流：逐条放进最矮的一列 ----
const wall = ref<HTMLElement | null>(null)
const tail = ref<HTMLElement | null>(null)
const width = ref(1000)
const columns = computed(() => {
  const n = Math.max(1, Math.min(4, Math.floor((width.value + 18) / 258))), w = (width.value - 18 * (n - 1)) / n
  const cols = Array.from({ length: n }, () => ({ height: 0, items: [] as Checkin[] }))
  for (const item of items.value) {
    const col = cols.reduce((a, b) => (b.height < a.height - 1 ? b : a))
    col.items.push(item)
    col.height += (item.photo && item.photo_w ? (w * item.photo_h) / item.photo_w : 0) + 128 + Math.ceil(item.note.length / (w / 15)) * 25 + 18
  }
  return cols.map((c) => c.items)
})
let sizer: ResizeObserver | null = null
let watcher: IntersectionObserver | null = null
onMounted(() => {
  void load()
  sizer = new ResizeObserver(([e]) => { width.value = e!.contentRect.width })
  sizer.observe(wall.value!)
  watcher = new IntersectionObserver(([e]) => { if (e!.isIntersecting && !failed.value) void load(true) }, { rootMargin: '600px' })
  watcher.observe(tail.value!)
})
onBeforeUnmount(() => { version++; sizer?.disconnect(); watcher?.disconnect() })
// 一屏没填满时，观察的元素一直在视野里、不会再触发：加载完主动补一次
watch(loading, (on) => { if (!on && next.value && !failed.value && tail.value && tail.value.getBoundingClientRect().top < innerHeight + 600) void load(true) })

async function remove() {
  const item = removing.value
  if (!item) return // 弹窗收起的工夫里又点了一下
  removing.value = null
  try { await deleteCheckin(item.id); items.value = items.value.filter((i) => i.id !== item.id); play('slide') } catch (e) { toast.error(e instanceof Error ? e.message : '没有删掉，请重试') }
}
</script>

<template>
  <div class="page">
    <header class="head"><div><h1 class="page-title">美食打卡</h1><p class="page-lead">做了什么好吃的，拍下来，记一笔怎么改更好。</p></div>
      <div class="tools"><SegmentedControl v-model="scope" label="范围" :options="[{ value: 'all', label: '大家的' }, { value: 'mine', label: '我的' }]" /><UiButton variant="primary" @click="writing = true"><Plus :size="18" />打卡</UiButton></div></header>
    <div ref="wall" class="wall" :style="{ '--n': columns.length }">
      <div v-for="(col, c) in columns" :key="c" class="col"><CheckinCard v-for="item in col" :key="item.id" :item="item" :removable="item.mine || admin" @liked="Object.assign(item, $event)" @remove="removing = item" @report="reporting = { kind: 'checkin', id: item.id, words: item.note ? `${item.recipe_name}：${item.note}` : item.recipe_name }" @recipe="recipe = $event" @clip="clip(item)" /></div>
    </div>
    <EmptyState v-if="failed" mood="mend" title="打卡没有取到" :description="failed"><UiButton @click="load(items.length > 0)">重试</UiButton></EmptyState>
    <EmptyState v-else-if="!loading && !items.length" mood="cheer" :title="scope === 'mine' ? '你还没有打过卡' : '还没有人打卡'" description="从冰箱清道夫挑一道菜，做完拍张照。"><UiButton variant="primary" @click="writing = true">第一个打卡</UiButton></EmptyState>
    <div ref="tail" class="tail" aria-live="polite">{{ loading && items.length ? '正在加载…' : '' }}</div>
    <CheckinForm :open="writing" @close="writing = false" @done="items = [$event, ...items]" />
    <RecipeDialog :open="recipe !== null" :id="recipe" @close="recipe = null" @checkin="items = [$event, ...items]" />
    <ReportDialog :target="reporting" @close="reporting = null" />
    <PaperClipper v-if="clipping" :clipping="clipping" :name="`方桌剪报-${clipping.title}`" @close="clipping = null" />
    <BaseDialog :open="!!removing" title="删除这条打卡？" @close="removing = null"><p>照片和笔记会一起删掉，不能恢复。</p><div class="acts"><UiButton @click="removing = null">留着</UiButton><UiButton variant="danger" @click="remove">删除</UiButton></div></BaseDialog>
  </div>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px 28px; margin-bottom: 18px; }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.wall { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); align-items: start; gap: 18px; }
.col { display: grid; gap: 18px; }
.tail { min-height: 40px; padding-top: 18px; font-size: 13.5px; text-align: center; }
.acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
</style>
