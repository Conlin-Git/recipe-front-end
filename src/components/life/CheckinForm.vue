<script setup lang="ts">
/** 打卡表单：选图后立刻在浏览器里压好并预览。带 recipe 时菜名固定，不带就自己写。打上以后换成一张小卡，按住盖一枚「光盘」印再收好。 */
import { ImagePlus, X } from 'lucide-vue-next'
import { defineAsyncComponent, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { createCheckin, type Checkin } from '../../api/life'
import { toast } from '../../composables/useToast'
import { compressPhoto } from '../../utils/photo'
import BaseDialog from '../common/BaseDialog.vue'
import { leaveCooked } from '../mascot/crumb'
import UiButton from '../ui/UiButton.vue'
import { openDraft } from './drafts'
import StarRating from './StarRating.vue'

const props = defineProps<{ open: boolean; recipe?: { id: number; title: string } | null }>()
const emit = defineEmits<{ close: []; done: [item: Checkin] }>()
const form = reactive({ name: '', rating: 0, note: '' })
const photo = ref<Blob | null>(null)
const preview = ref('')
const working = ref(false)
const saving = ref(false)
// ---- 已经打上了：盖章只是仪式，盖不盖、什么时候关都不影响这条打卡 ----
const posted = ref<Checkin | null>(null)
const thanks = ref<HTMLElement | null>(null)
const sealed = ref(false), padless = ref(false)
const CinnabarStamp = defineAsyncComponent({ loader: () => import('../desk/CinnabarStamp.vue'), onError: (_error, _retry, fail) => { padless.value = true; fail() } })
let leaving: ReturnType<typeof setTimeout> | undefined
/** 让人看清盖好的样子再收 */
function stamped() { sealed.value = true; leaving = setTimeout(() => emit('close'), 1600) }
function clearPhoto() { if (preview.value) URL.revokeObjectURL(preview.value); preview.value = ''; photo.value = null }
/** 连着换图、关掉再打开、离开页面时，之前还没压好的那张都作废 */
let version = 0
// ---- 写到一半关掉的先留着；每道菜各留各的 ----
type Draft = typeof form & { photo: Blob | null }
let draft: ReturnType<typeof openDraft<Draft>> | null = null
/** 打开时把上次没写完的摆了回来 */
const restored = ref(false)
function fill(from: Draft | null) {
  Object.assign(form, { name: from?.name ?? '', rating: from?.rating ?? 0, note: from?.note ?? '' })
  clearPhoto()
  if (from?.photo) { photo.value = from.photo; preview.value = URL.createObjectURL(from.photo) }
  restored.value = !!from
}
function putAway() {
  const empty = !form.name.trim() && !form.rating && !form.note.trim() && !photo.value
  draft?.keep(posted.value || empty ? null : { ...form, photo: photo.value })
  draft = null
}
watch(() => props.open, (open, was) => {
  clearTimeout(leaving)
  if (!open) { if (was) { version++; putAway() } return }
  version++
  posted.value = null
  sealed.value = working.value = false
  draft = openDraft<Draft>(`checkin:${props.recipe?.id ?? ''}`)
  fill(draft.kept)
}, { immediate: true })
onBeforeUnmount(() => { version++; clearTimeout(leaving); if (draft) putAway(); clearPhoto() })

async function pick(files: FileList | null) {
  const file = files?.[0]
  if (!file) return
  const own = ++version
  working.value = true
  try {
    const small = await compressPhoto(file)
    if (own !== version) return
    clearPhoto()
    photo.value = small
    preview.value = URL.createObjectURL(small)
  } catch (e) { if (own === version) toast.error(e instanceof Error ? e.message : '图片处理失败，请重试') } finally { if (own === version) working.value = false }
}
async function submit() {
  if (saving.value || working.value || !form.rating) return
  saving.value = true
  const own = draft
  try {
    const item = await createCheckin({ recipeId: props.recipe?.id, recipeName: props.recipe?.title ?? form.name.trim(), rating: form.rating, note: form.note.trim(), photo: photo.value })
    toast.success('打卡成功')
    leaveCooked(item.recipe_name)
    emit('done', item)
    posted.value = item
    own?.keep(null) // 还没交完就关了弹窗的，那时先留了一份，打上了就不用了
    // 提交按钮没了，焦点留在弹窗里，Esc 和 Tab 才接着管用
    await nextTick()
    thanks.value?.focus({ preventScroll: true })
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有打上卡，请重试') } finally { saving.value = false }
}
</script>

<template>
  <BaseDialog :open="open" :title="posted ? '打上了，盖个章' : recipe ? `打卡：${recipe.title}` : '美食打卡'" @close="emit('close')">
    <div v-if="posted" ref="thanks" class="thanks" tabindex="-1">
      <div v-if="!padless" class="slot"><CinnabarStamp text="光盘" scene="checkin" :ref-id="String(posted.id)" :on="posted.recipe_name" :height="184" @stamped="stamped">
        <div class="slip"><img v-if="preview || posted.photo" :src="preview || posted.photo" alt="" /><div><b>{{ posted.recipe_name }}</b><StarRating :model-value="posted.rating" readonly :size="15" /><p v-if="posted.note">{{ posted.note }}</p></div></div>
      </CinnabarStamp></div>
      <p class="tip" aria-live="polite">{{ sealed ? '盖好了，收进抽屉的印谱里。' : padless ? '这道菜已经记上了。' : '这道菜已经记上了，盖不盖章都算数。' }}</p>
      <UiButton size="lg" block :variant="sealed ? 'primary' : 'secondary'" @click="emit('close')">收好</UiButton>
    </div>
    <form v-else class="form" @submit.prevent="submit">
      <p v-if="restored" class="kept">上次没写完的还在<button type="button" @click="version++; working = false; fill(null)">清空</button></p>
      <div class="photo" :class="{ filled: preview }">
        <template v-if="preview"><img :src="preview" alt="打卡照片预览" /><button type="button" class="drop" aria-label="去掉照片" @click="clearPhoto"><X :size="17" /></button></template>
        <label v-else><ImagePlus :size="26" /><b>{{ working ? '正在处理…' : '放一张成品照' }}</b><small>可以不放。会先在你的设备上压缩，定位信息不会上传。</small><input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" :disabled="working" @change="pick(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
      </div>
      <label v-if="!recipe"><span class="field-label">做的什么菜</span><input v-model="form.name" class="input" maxlength="60" placeholder="例如 葱油拌面" required /></label>
      <div><span class="field-label">味道怎么样</span><StarRating v-model="form.rating" :size="27" /></div>
      <label><span class="field-label">改良笔记</span><textarea v-model="form.note" class="input" maxlength="300" rows="3" placeholder="少放了一勺糖，更清爽" /></label>
      <UiButton type="submit" size="lg" variant="primary" block :loading="saving" :disabled="working || !form.rating || (!recipe && !form.name.trim())">{{ form.rating ? '打卡' : '先评个分' }}</UiButton>
    </form>
  </BaseDialog>
</template>

<style scoped>
.form { display: grid; gap: 22px; }
.kept { display: flex; align-items: center; margin: -10px 0 -14px; font-size: 13px; } .kept button { min-height: 40px; padding: 0 10px; border: 0; background: none; color: var(--accent); font-size: 13px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.photo { position: relative; overflow: hidden; border: 1.5px dashed var(--border-strong); border-radius: 16px; background: var(--surface-2); } .filled { border-style: solid; }
.photo label { display: grid; justify-items: center; gap: 7px; padding: 30px 20px; color: var(--text); text-align: center; cursor: pointer; } .photo b { color: var(--text-h); font-size: 15px; font-weight: 600; } .photo small { font-size: 12.5px; line-height: 1.6; }
.photo img { width: 100%; max-height: 300px; object-fit: contain; background: var(--surface-3); }
.drop { position: absolute; right: 10px; top: 10px; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #211b16b3; color: #fffdf7; }
/* 打好的小卡：左上照片和菜名，右边和下面空着给印章 */
.thanks { display: grid; gap: 14px; outline: none; } .slot { min-height: 184px; } .tip { font-size: 13px; text-align: center; }
.slip { position: absolute; left: 14px; top: 14px; right: 14px; display: flex; align-items: flex-start; gap: 13px; } .slip img { flex: none; width: 92px; height: 82px; object-fit: cover; border: 5px solid var(--ivory); border-bottom-width: 12px; border-radius: 3px; box-shadow: var(--shadow-1); transform: rotate(-2.5deg); } .slip > div { display: grid; gap: 5px; min-width: 0; } .slip b { overflow: hidden; color: var(--text-h); font: 800 17px/1.35 var(--serif); text-overflow: ellipsis; white-space: nowrap; } .slip p { display: -webkit-box; overflow: hidden; font-size: 12.5px; line-height: 1.5; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
label:has(> input[type='file']:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
label:has(> input[type='file']) { position: relative; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
