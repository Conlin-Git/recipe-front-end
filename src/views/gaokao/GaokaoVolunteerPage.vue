<script setup lang="ts">
import { FileSpreadsheet, Image, ListOrdered, Plus, Sparkles, Trash2 } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseDialog from '../../components/common/BaseDialog.vue'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import VolunteerPanel from '../../components/gaokao/VolunteerPanel.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { useVolunteerActions } from '../../composables/useVolunteerActions'
import { useVolunteerStore } from '../../stores/volunteer'
import { fmt } from '../../utils/gaokao'

const router = useRouter()
const store = useVolunteerStore()
const { busy, done, run, askAi } = useVolunteerActions()
const loading = ref(true)
const error = ref('')
const confirming = ref(false)

async function init() {
  loading.value = true
  error.value = ''
  try { await store.load() } catch (e) { error.value = e instanceof Error ? e.message : '志愿表加载失败' } finally { loading.value = false }
}
onMounted(init)
onBeforeUnmount(() => void store.flush())

/** 没存上时先留在这张表：切走后就没有机会重试，修改会悄悄丢掉（失败原因已提示） */
async function saved() { await store.flush(); return store.status !== 'error' }
async function add() {
  if (!(await saved())) return
  try { await store.create(store.current?.profile ?? {}, `志愿表 ${store.lists.length + 1}`) } catch (e) { toast.error(e instanceof Error ? e.message : '新建失败') }
}
async function pick(id: number) { if (await saved()) store.currentId = id }
async function destroy() {
  try { await store.destroy(store.current!.id); confirming.value = false } catch (e) { toast.error(e instanceof Error ? e.message : '删除失败') }
}
</script>

<template>
  <div class="page">
    <GaokaoNav title="志愿草稿表" lead="拖动排序，自动体检梯度，云端保存。" />
    <div v-if="loading" class="skeleton" style="height: 320px" />
    <EmptyState v-else-if="error" :icon="ListOrdered" title="加载失败" :description="error"><UiButton variant="primary" @click="init">重试</UiButton></EmptyState>
    <EmptyState v-else-if="!store.current" :icon="ListOrdered" mood="cheer" title="还没有志愿表" description="先查一次志愿，在结果里点「加入」就会自动建表。"><UiButton variant="primary" @click="router.push('/gaokao')">去查志愿</UiButton></EmptyState>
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
        <UiButton variant="primary" block :disabled="!store.items.length" @click="askAi"><Sparkles :size="16" />让方糖诊断整张表</UiButton>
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
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 14px; align-items: start; }
.main { padding: 20px; min-width: 0; }
.tools { position: sticky; top: calc(var(--nav-h) + var(--safe-t) + 16px); display: grid; gap: 10px; padding: 16px; }
.tools p { font-size: 13px; }
.lists { display: flex; gap: 10px; margin-bottom: 14px; padding-bottom: 3px; overflow-x: auto; scrollbar-width: none; }
.lists .chip { flex: none; max-width: 180px; }
.name { width: 100%; padding: 4px 0; border: 0; border-bottom: 2px solid transparent; outline: 0; background: none; color: var(--text-h); font-size: 18px; font-weight: 800; letter-spacing: -.02em; }
.name:hover { border-color: var(--border); }
.name:focus { border-color: var(--accent); }
.meta { margin: 3px 0 16px; font-size: 13px; }
.confirm { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
@media (max-width: 860px) { .layout { grid-template-columns: minmax(0, 1fr); } .main { padding: 15px; } .tools { position: static; } }
</style>
