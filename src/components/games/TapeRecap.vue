<script setup lang="ts">
/** 听听这一局：取这一局的日志谱成纸带，放一遍，喜欢就收进桌子抽屉。 */
import { Archive } from 'lucide-vue-next'
import { onMounted, ref, shallowRef } from 'vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import { compose } from '../../games/core/compose'
import type { GameModule } from '../../games/core/registry'
import type { ReplayData } from '../../games/core/session'
import { loadTapes, saveTape, type Tape } from '../../utils/keepsakes'
import BaseDialog from '../common/BaseDialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import UiButton from '../ui/UiButton.vue'
import PaperTape from './PaperTape.vue'

const props = defineProps<{ meta: GameMeta; module: GameModule; /** 房间码，单机为空 */ code?: string; load: () => Promise<ReplayData> }>()
const emit = defineEmits<{ close: [] }>()
const tape = shallowRef<Tape | null>(null)
const failed = ref('')
const kept = ref(false)
let gone = false
async function open() {
  failed.value = ''
  try {
    const data = await props.load()
    if (gone) return
    if (!data.log.length) { failed.value = '这一局没有留下步骤，谱不成曲子'; return }
    const made = compose(`${props.code ?? 'solo'}-${props.meta.id}-${data.startedAt}`, props.meta.id, props.module, data)
    kept.value = loadTapes().some((t) => t.id === made.id)
    tape.value = made
  } catch (e) { if (!gone) failed.value = e instanceof Error ? e.message : '这一局的记录没有取到' }
}
onMounted(open)
function close() { gone = true; emit('close') }
function keep() {
  if (!tape.value || kept.value) return
  if (saveTape(tape.value)) { kept.value = true; play('stamp') } else toast.error('这台设备存不下了，可以先存成图片')
}
</script>

<template>
  <BaseDialog open title="一局一曲" @close="close">
    <PaperTape v-if="tape" :tape="tape" autoplay><UiButton :done="kept" data-silent @click="keep"><Archive v-if="!kept" :size="16" />{{ kept ? '已收进抽屉' : '收进抽屉' }}</UiButton></PaperTape>
    <EmptyState v-else-if="failed" mood="puzzled" title="没有听到" :description="failed"><UiButton @click="open">再试一次</UiButton></EmptyState>
    <div v-else class="skeleton wait" role="status" aria-label="正在打孔" />
    <p v-if="tape" class="note">每一步打一个孔：谁走的决定高低，想得越久隔得越远。</p>
  </BaseDialog>
</template>

<style scoped>
.wait { height: 168px; border-radius: 14px; }
.note { margin-top: 13px; font-size: 12.5px; line-height: 1.6; }
</style>
