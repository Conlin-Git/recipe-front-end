<script setup lang="ts">
import { FileSpreadsheet, Image, ListOrdered, Plus, Sparkles, Trash2 } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { downloadVolunteer, saveBlob } from '../../api/gaokao'
import BaseDialog from '../../components/common/BaseDialog.vue'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import VolunteerPanel from '../../components/gaokao/VolunteerPanel.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { useUiStore } from '../../stores/ui'
import { useVolunteerStore } from '../../stores/volunteer'
import { fmt } from '../../utils/gaokao'
import { drawPoster } from '../../utils/volunteerPoster'

const router = useRouter()
const store = useVolunteerStore()
const ui = useUiStore()
const loading = ref(true)
const error = ref('')
const busy = ref<'' | 'excel' | 'image'>('')
const done = ref<'' | 'excel' | 'image'>('')
const confirming = ref(false)

async function init() {
  loading.value = true
  error.value = ''
  try { await store.load() } catch (e) { error.value = e instanceof Error ? e.message : '志愿表加载失败' } finally { loading.value = false }
}
onMounted(init)
onBeforeUnmount(() => void store.flush())

async function run(kind: 'excel' | 'image') {
  const list = store.current
  if (!list || busy.value) return
  busy.value = kind
  try {
    await store.flush()
    if (kind === 'excel') await downloadVolunteer(list.id, list.title)
    else saveBlob(await drawPoster(list), `${list.title}.png`)
    done.value = kind
    setTimeout(() => { done.value = '' }, 1600)
  } catch (e) { toast.error(e instanceof Error ? e.message : '导出失败') } finally { busy.value = '' }
}
async function askAi() {
  await store.flush()
  ui.draft = `请帮我分析志愿表 #${store.current!.id}「${store.current!.title}」：梯度是否合理、哪些专业组有调剂或退档风险、顺序要不要调整？`
  void router.push('/chat')
}
async function add() {
  await store.flush()
  try { await store.create(store.current?.profile ?? {}, `志愿表 ${store.lists.length + 1}`) } catch (e) { toast.error(e instanceof Error ? e.message : '新建失败') }
}
async function pick(id: number) { await store.flush(); store.currentId = id }
async function destroy() {
  try { await store.destroy(store.current!.id); confirming.value = false } catch (e) { toast.error(e instanceof Error ? e.message : '删除失败') }
}
</script>

<template>
  <div class="page">
    <GaokaoNav title="志愿草稿表" lead="拖动排序，自动体检梯度，云端保存。" />
    <div v-if="loading" class="skeleton" style="height: 320px" />
    <EmptyState v-else-if="error" :icon="ListOrdered" title="加载失败" :description="error"><UiButton variant="primary" @click="init">重试</UiButton></EmptyState>
    <EmptyState v-else-if="!store.current" :icon="ListOrdered" title="还没有志愿表" description="先查一次志愿，在结果里点「加入」就会自动建表。"><UiButton variant="primary" @click="router.push('/gaokao')">去查志愿</UiButton></EmptyState>
    <div v-else class="layout">
      <section class="card main">
        <div class="lists">
          <button v-for="l in store.lists" :key="l.id" type="button" class="chip" :aria-pressed="l.id === store.currentId" @click="pick(l.id)">{{ l.title }}</button>
          <button type="button" class="chip" aria-label="新建志愿表" @click="add"><Plus :size="15" />新建</button>
        </div>
        <input class="name" :value="store.current.title" maxlength="40" aria-label="志愿表名称" @change="store.rename(($event.target as HTMLInputElement).value)" />
        <p class="meta num">{{ [store.current.profile.candidate_province, store.current.profile.track, store.current.profile.batch, store.current.profile.rank && `位次 ${fmt(store.current.profile.rank)}`].filter(Boolean).join(' · ') || '加入第一个志愿后，会记下当时的查询条件' }}</p>
        <VolunteerPanel detailed />
      </section>
      <aside class="card tools">
        <UiButton variant="primary" block :disabled="!store.items.length" @click="askAi"><Sparkles :size="16" />让阿福诊断整张表</UiButton>
        <UiButton block :loading="busy === 'excel'" :done="done === 'excel'" :disabled="!store.items.length" @click="run('excel')"><FileSpreadsheet v-if="!done && !busy" :size="16" />{{ done === 'excel' ? '已导出' : '导出 Excel' }}</UiButton>
        <UiButton block :loading="busy === 'image'" :done="done === 'image'" :disabled="!store.items.length" @click="run('image')"><Image v-if="!done && !busy" :size="16" />{{ done === 'image' ? '已保存' : '保存分享长图' }}</UiButton>
        <UiButton block variant="danger" @click="confirming = true"><Trash2 :size="16" />删除这张表</UiButton>
        <p>点志愿可以写备注、设置是否服从调剂。草稿不会提交到任何考试院系统，正式填报请到省考试院官网。</p>
      </aside>
    </div>
    <BaseDialog :open="confirming" title="删除这张志愿表？" @close="confirming = false">
      <p>「{{ store.current?.title }}」里的 {{ store.items.length }} 个志愿会被永久删除，无法恢复。</p>
      <div class="confirm"><UiButton @click="confirming = false">取消</UiButton><UiButton variant="danger" @click="destroy">删除志愿表</UiButton></div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 14px; align-items: start; }
.main { padding: 22px; min-width: 0; }
.tools { position: sticky; top: 16px; display: grid; gap: 10px; padding: 18px; }
.tools p { font-size: 13px; }
.lists { display: flex; gap: 8px; margin-bottom: 16px; overflow-x: auto; scrollbar-width: none; }
.lists .chip { flex: none; max-width: 180px; }
.name { width: 100%; padding: 4px 0; border: 0; border-bottom: 2px solid transparent; outline: 0; background: none; color: var(--text-h); font-size: 24px; font-weight: 700; letter-spacing: -.02em; }
.name:hover { border-color: var(--border); }
.name:focus { border-color: var(--accent); }
.meta { margin: 2px 0 18px; font-size: 14px; }
.confirm { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
@media (max-width: 860px) { .layout { grid-template-columns: minmax(0, 1fr); } .main { padding: 16px; } .tools { position: static; } }
</style>
