<script setup lang="ts">
/** 便条回收站：管理员揭掉的便条放 30 天，可以恢复或彻底清除。 */
import { computed, ref, watch } from 'vue'
import { batchDeleteNotes, batchRestoreNotes, getNoteTrash, type NoteColor, type TrashNote } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import UiButton from '../ui/UiButton.vue'
import { DOODLE_MAP } from './journalAssets'
import { noteWords } from './noteColors'
import { hasAll, toggleAll } from './NotePicker.vue'

const props = defineProps<{ open: boolean; colors: Record<NoteColor, string> }>()
const emit = defineEmits<{ close: []; restored: [] }>()
const items = ref<TrashNote[]>([])
const total = ref(0)
const days = ref(30)
const picked = ref(new Set<number>())
const loading = ref(false)
const failed = ref('')
const busy = ref<'' | 'restore' | 'purge'>('')
/** 彻底清除前在原地再确认一次，不再叠一层弹窗 */
const sure = ref(false)
const ids = computed(() => items.value.map((n) => n.id))
const chosen = computed(() => ids.value.filter((id) => picked.value.has(id)))
const box = ref<HTMLElement | null>(null)
// 按钮被换掉或禁用后焦点会掉到页面上，Esc 和 Tab 就管不到弹窗了：接回弹窗本身
watch([sure, busy, items], () => {
  if (props.open && document.activeElement === document.body) box.value?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true })
}, { flush: 'post' })

async function load() {
  loading.value = true
  failed.value = ''
  try {
    const data = await getNoteTrash()
    items.value = data.notes
    total.value = data.total
    days.value = data.days
  } catch (e) { failed.value = e instanceof Error ? e.message : '回收站没有打开' } finally { loading.value = false }
}
watch(() => props.open, (open) => {
  if (!open) return
  items.value = []
  picked.value = new Set()
  sure.value = false
  void load()
})
function pick(id: number) { sure.value = false; picked.value = toggleAll(picked.value, [id]) }
function pickAll() { sure.value = false; picked.value = toggleAll(picked.value, ids.value) }

async function act(kind: 'restore' | 'purge') {
  if (busy.value || !chosen.value.length) return
  busy.value = kind
  try {
    const { ids: done } = kind === 'restore' ? await batchRestoreNotes(chosen.value) : await batchDeleteNotes(chosen.value, true)
    picked.value = new Set()
    play(kind === 'restore' ? 'stamp' : 'card')
    if (kind === 'restore') emit('restored')
    if (done.length) toast.success(kind === 'restore' ? `恢复了 ${done.length} 张便条` : `彻底清除了 ${done.length} 张便条`)
    else toast.error('这些便条已经不在回收站里了')
    await load()
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有成功，请重试') } finally { busy.value = ''; sure.value = false }
}
const when = (iso: string) => new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
</script>

<template>
  <BaseDialog :open="open" title="回收站" wide :persistent="!!busy" @close="emit('close')">
    <div ref="box">
      <EmptyState v-if="failed" mood="mend" title="回收站没有打开" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
      <p v-else-if="loading && !items.length" class="lead" role="status">正在打开回收站</p>
      <EmptyState v-else-if="!items.length" mood="sleepy" title="回收站是空的" :description="`管理员揭掉的便条会在这里放 ${days} 天，之后自动清除。`" />
      <template v-else>
        <p class="lead">揭掉的便条在这里放 {{ days }} 天，之后自动清除。<template v-if="total > items.length">共 {{ total }} 张，先显示最近的 {{ items.length }} 张。</template></p>
        <ul>
          <li v-for="n in items" :key="n.id">
            <label :class="{ picked: picked.has(n.id) }">
              <input type="checkbox" :checked="picked.has(n.id)" :disabled="!!busy" :aria-label="`选择 ${n.author} 的便条：${noteWords(n)}`" @change="pick(n.id)" />
              <i :style="{ background: colors[n.color] ?? colors.yellow }" aria-hidden="true"><span v-if="n.doodle && DOODLE_MAP[n.doodle]" class="doodle" v-html="DOODLE_MAP[n.doodle]" /><template v-else>{{ n.emoji }}</template></i>
              <span class="words"><b>{{ noteWords(n) }}</b><small>{{ n.author }} 贴{{ n.page ? `在第 ${n.page} 页` : '的' }}，{{ n.deleted_by || '已注销的管理员' }} {{ when(n.deleted_at) }} 揭掉</small></span>
            </label>
          </li>
        </ul>
      </template>
    </div>
    <template v-if="items.length && !failed" #footer>
      <div v-if="sure" class="acts"><p role="alert">彻底清除 {{ chosen.length }} 张便条，之后找不回来。</p><UiButton :disabled="!!busy" @click="sure = false">再想想</UiButton><UiButton variant="danger" :loading="busy === 'purge'" @click="act('purge')">彻底清除</UiButton></div>
      <div v-else class="acts"><UiButton class="every" variant="ghost" :disabled="!!busy" @click="pickAll">{{ hasAll(picked, ids) ? '取消全选' : '全选' }}</UiButton><UiButton variant="danger" :disabled="!chosen.length || !!busy" @click="sure = true">彻底清除</UiButton><UiButton variant="primary" :disabled="!chosen.length" :loading="busy === 'restore'" @click="act('restore')">恢复<span v-if="chosen.length" class="num">({{ chosen.length }})</span></UiButton></div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.lead { font-size: 14px; } .doodle { display: block; width: 26px; height: 26px; }
ul { display: grid; gap: 10px; margin: 18px 0 0; padding: 0; list-style: none; }
label { display: flex; align-items: center; gap: 16px; padding: 14px 18px; border: 1px solid var(--border); border-radius: 14px; cursor: pointer; transition: background-color .15s, border-color .15s; }
label:hover { border-color: var(--border-strong); }
label.picked { border-color: var(--accent-border); background: var(--accent-bg); }
input { flex: none; width: 19px; height: 19px; margin: 0; accent-color: var(--accent-solid); }
i { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 3px 3px 11px 3px; font-size: 20px; font-style: normal; line-height: 1; }
.words { flex: 1; min-width: 0; display: grid; gap: 4px; }
.words b { display: -webkit-box; overflow: hidden; color: var(--text-h); font-size: 14.5px; font-weight: 550; line-height: 1.55; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.words small { font-size: 12.5px; line-height: 1.55; }
.acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 12px; } .every { margin-right: auto; margin-left: -10px; }
.acts p { flex: 1 1 200px; color: var(--text-h); font-size: 14px; }
@media (max-width: 640px) { label { gap: 13px; padding: 13px 14px; } }
</style>
