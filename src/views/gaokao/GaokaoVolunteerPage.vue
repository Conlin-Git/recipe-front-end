<script setup lang="ts">
import { FileSpreadsheet, Image, ListOrdered, Plus, Sparkles, Stamp, Trash2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { lazyDesk } from '../../components/desk/lazy'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import VolunteerPanel from '../../components/gaokao/VolunteerPanel.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import '../../components/ui/handIconsMore'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { useVolunteerActions } from '../../composables/useVolunteerActions'
import { useVolunteerStore } from '../../stores/volunteer'
import { stampOn, type Stamped } from '../../utils/cinnabar'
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
// ---- 定稿：给现在这个顺序盖一枚朱砂印。只是给自己留个记号，之后再动过，印就不在了 ----
const SealMark = defineAsyncComponent(() => import('../../components/desk/SealMark.vue'))
const sealing = ref(false)
const CinnabarStamp = lazyDesk('印章', () => import('../../components/desk/CinnabarStamp.vue'), () => { sealing.value = false })
const pressed = ref<Stamped | null>(null)
/** 学校、顺序、档位都算进去 */
const version = computed(() => { const l = store.current; return l ? `${l.id}:${l.items.map((i) => i.id + i.tier).join('|').split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7)}` : '' })
const sealed = computed(() => (pressed.value?.ref === version.value ? pressed.value : version.value ? stampOn('volunteer', version.value) : null))
async function finalize() { if (await saved()) sealing.value = true }
/** 打开弹窗时就记下要删哪张：删完当前表会换成下一张，弹窗收起的工夫里再点一下，不能连下一张也删了 */
const doomed = ref<{ id: number; title: string; count: number } | null>(null)
const deleting = ref(false)
function askDestroy() { const l = store.current!; doomed.value = { id: l.id, title: l.title, count: l.items.length }; confirming.value = true }
async function destroy() {
  if (deleting.value || !confirming.value || !doomed.value) return
  deleting.value = true
  try { await store.destroy(doomed.value.id); confirming.value = false } catch (e) { toast.error(e instanceof Error ? e.message : '删除失败') } finally { deleting.value = false }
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
        <div v-if="sealed" class="sealed" title="这张表已经定稿"><SealMark :seal="sealed" :size="68" /></div>
      </section>
      <aside class="card tools">
        <UiButton variant="primary" block :disabled="!store.items.length" @click="askAi"><Sparkles :size="16" />让方糖诊断整张表</UiButton>
        <UiButton block :loading="busy === 'excel'" :done="done === 'excel'" :disabled="!store.items.length" @click="run('excel')"><FileSpreadsheet v-if="!done && !busy" :size="16" />{{ done === 'excel' ? '已导出' : '导出 Excel' }}</UiButton>
        <UiButton block :loading="busy === 'image'" :done="done === 'image'" :disabled="!store.items.length" @click="run('image')"><Image v-if="!done && !busy" :size="16" />{{ done === 'image' ? '已保存' : '保存分享长图' }}</UiButton>
        <UiButton block :disabled="!store.items.length" @click="finalize"><Stamp :size="16" />{{ sealed ? '看看定稿印' : '定稿盖章' }}</UiButton>
        <UiButton block variant="danger" @click="askDestroy"><Trash2 :size="16" />删除这张表</UiButton>
        <p>点志愿可以写备注、设置是否服从调剂。草稿不会提交到任何考试院系统，正式填报请到省考试院官网。</p>
      </aside>
    </div>
    <BaseDialog :open="sealing" icon="seal" title="定稿盖章" @close="sealing = false">
      <CinnabarStamp v-if="store.current" :key="version" text="定稿" scene="volunteer" :ref-id="version" :on="store.current.title" :height="190" :size="104" :done="sealed" @stamped="pressed = $event"><span class="draft"><b>{{ store.current.title }}</b><small class="num">{{ store.items.length }} 个志愿：冲 {{ store.items.filter((i) => i.tier === '冲').length }} · 稳 {{ store.items.filter((i) => i.tier === '稳').length }} · 保 {{ store.items.filter((i) => i.tier === '保').length }}</small></span></CinnabarStamp>
      <p class="sealing">只是在草稿表上给自己留个记号，不会提交给任何考试院。之后学校、顺序再有改动，印就不在了，要重新盖。</p>
      <div class="confirm"><UiButton :variant="sealed ? 'primary' : 'secondary'" @click="sealing = false">{{ sealed ? '收好' : '再想想' }}</UiButton></div>
    </BaseDialog>
    <BaseDialog :open="confirming" title="删除这张志愿表？" @close="confirming = false">
      <p>「{{ doomed?.title }}」里的 {{ doomed?.count }} 个志愿会被永久删除，无法恢复。</p>
      <div class="confirm"><UiButton @click="confirming = false">取消</UiButton><UiButton variant="danger" :loading="deleting" @click="destroy">删除志愿表</UiButton></div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 14px; align-items: start; }
.main { padding: 20px; min-width: 0; }
.sealed { position: absolute; right: 16px; top: 52px; pointer-events: none; } .main:has(.sealed) .name, .main:has(.sealed) .meta { padding-right: 78px; }
.draft { position: absolute; left: 20px; top: 18px; right: 20px; display: grid; gap: 4px; } .draft b { overflow: hidden; color: var(--text-h); font: 800 18px/1.4 var(--serif); text-overflow: ellipsis; white-space: nowrap; } .draft small { font-size: 12.5px; } .sealing { margin-top: 13px; font-size: 13px; }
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
