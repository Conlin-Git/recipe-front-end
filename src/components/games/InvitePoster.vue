<script setup lang="ts">
/** 火漆邀请海报：发到群里，长按识别二维码就能入座。二维码和画图的代码都跟着这个弹窗一起，点开才下载。 */
import { Download, Share2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { play } from '../../design-system/sound'
import { holdToSave } from '../../design-system/wechat'
import { drawInvitePoster, openedAt } from '../../utils/invitePoster'
import type { Invite } from '../../utils/share'
import BaseDialog from '../common/BaseDialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ invite: Invite; closesAt?: number; now: number }>()
const emit = defineEmits<{ close: [] }>()
const poster = ref<{ src: string; file: File } | null>(null)
const failed = ref('')
let gone = false

/** 图片用 data: 地址：微信里长按 blob: 地址的图存不下来 */
const read = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.onerror = () => reject(new Error('图片生成失败，请重试')); r.readAsDataURL(blob) })
async function draw() {
  failed.value = ''
  try {
    const blob = await drawInvitePoster(props.invite, openedAt(props.closesAt, props.now)), src = await read(blob)
    if (gone) return
    poster.value = { src, file: new File([blob], `方桌邀请-${props.invite.game}-${props.invite.code}.png`, { type: 'image/png' }) }
    play('stamp')
  } catch (e) { if (!gone) failed.value = e instanceof Error ? e.message : '海报没有生成，请重试' }
}
onMounted(draw)
onBeforeUnmount(() => { gone = true })

const canShare = computed(() => !!poster.value && !!navigator.canShare?.({ files: [poster.value.file] }))
const share = () => navigator.share({ files: [poster.value!.file], title: `来玩${props.invite.game}` }).catch(() => {})
async function save() {
  if (await holdToSave(poster.value!.file, poster.value!.file.name)) return
  const url = URL.createObjectURL(poster.value!.file), a = document.createElement('a')
  a.href = url
  a.download = poster.value!.file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
</script>

<template>
  <BaseDialog open title="邀请海报" @close="emit('close')">
    <EmptyState v-if="failed" mood="mend" title="海报没有画出来" :description="failed"><UiButton @click="draw">重试</UiButton></EmptyState>
    <template v-else>
      <img v-if="poster" class="poster" :src="poster.src" :alt="`${invite.host}邀你来玩${invite.game}，房间码 ${invite.code}`" />
      <div v-else class="skeleton poster" role="status" aria-label="正在画海报" />
      <p class="tip">手机上长按图片，就能保存或发给朋友。<template v-if="invite.locked">房间密码没有写在上面，记得单独告诉他们。</template></p>
      <div class="acts"><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><UiButton variant="primary" :disabled="!poster" @click="save"><Download :size="16" />保存图片</UiButton></div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.poster { display: block; width: min(100%, 300px); height: auto; aspect-ratio: 3 / 4; margin: 0 auto; border-radius: 12px; box-shadow: var(--shadow-2); -webkit-touch-callout: default; }
.tip { margin-top: 14px; font-size: 12.5px; text-align: center; }
.acts { display: flex; justify-content: center; gap: 10px; margin-top: 14px; }
</style>
