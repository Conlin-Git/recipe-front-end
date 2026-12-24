<script setup lang="ts">
/** 举报前确认一下。不会告诉对方是谁举报的；同一条点几次都只算一次。 */
import { ref } from 'vue'
import { reportCheckin, reportNote } from '../../api/life'
import { toast } from '../../composables/useToast'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'

export interface ReportTarget { kind: 'note' | 'checkin'; id: number; words: string }
const props = defineProps<{ target: ReportTarget | null }>()
const emit = defineEmits<{ close: [] }>()
const busy = ref(false)
async function send() {
  const target = props.target
  if (!target || busy.value) return
  busy.value = true
  try {
    await (target.kind === 'note' ? reportNote : reportCheckin)(target.id)
    toast.success('已经告诉管理员了')
    emit('close')
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有发出去，请重试') } finally { busy.value = false }
}
</script>

<template>
  <BaseDialog :open="!!target" title="举报给管理员？" @close="emit('close')">
    <p class="words">{{ target?.words }}</p>
    <p class="tip">管理员会来看，不会告诉对方是谁举报的。</p>
    <div class="acts"><UiButton @click="emit('close')">算了</UiButton><UiButton variant="danger" :loading="busy" @click="send">举报</UiButton></div>
  </BaseDialog>
</template>

<style scoped>
.words { display: -webkit-box; overflow: hidden; color: var(--text-h); white-space: pre-wrap; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 4; }
.tip { margin-top: 12px; font-size: 13.5px; }
.acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
</style>
