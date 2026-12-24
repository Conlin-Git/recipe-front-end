<script setup lang="ts">
/** 打卡表单：选图后立刻在浏览器里压好并预览。带 recipe 时菜名固定，不带就自己写。 */
import { ImagePlus, X } from 'lucide-vue-next'
import { onBeforeUnmount, reactive, ref, watch } from 'vue'
import { createCheckin, type Checkin } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { compressPhoto } from '../../utils/photo'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'
import StarRating from './StarRating.vue'

const props = defineProps<{ open: boolean; recipe?: { id: number; title: string } | null }>()
const emit = defineEmits<{ close: []; done: [item: Checkin] }>()
const form = reactive({ name: '', rating: 0, note: '' })
const photo = ref<Blob | null>(null)
const preview = ref('')
const working = ref(false)
const saving = ref(false)
function clearPhoto() { if (preview.value) URL.revokeObjectURL(preview.value); preview.value = ''; photo.value = null }
/** 连着换图、关掉再打开、离开页面时，之前还没压好的那张都作废 */
let version = 0
watch(() => props.open, (open) => { if (open) { version++; working.value = false; Object.assign(form, { name: '', rating: 0, note: '' }); clearPhoto() } })
onBeforeUnmount(() => { version++; clearPhoto() })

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
  try {
    const item = await createCheckin({ recipeId: props.recipe?.id, recipeName: props.recipe?.title ?? form.name.trim(), rating: form.rating, note: form.note.trim(), photo: photo.value })
    play('stamp')
    toast.success('打卡成功')
    emit('done', item)
    emit('close')
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有打上卡，请重试') } finally { saving.value = false }
}
</script>

<template>
  <BaseDialog :open="open" :title="recipe ? `打卡：${recipe.title}` : '美食打卡'" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <div class="photo" :class="{ filled: preview }">
        <template v-if="preview"><img :src="preview" alt="打卡照片预览" /><button type="button" class="drop" aria-label="去掉照片" @click="clearPhoto"><X :size="17" /></button></template>
        <label v-else><ImagePlus :size="26" /><b>{{ working ? '正在处理…' : '放一张成品照' }}</b><small>可以不放。会先在你的设备上压缩，定位信息不会上传。</small><input type="file" accept="image/jpeg,image/png,image/webp" hidden :disabled="working" @change="pick(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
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
.photo { position: relative; overflow: hidden; border: 1.5px dashed var(--border-strong); border-radius: 16px; background: var(--surface-2); } .filled { border-style: solid; }
.photo label { display: grid; justify-items: center; gap: 7px; padding: 30px 20px; color: var(--text); text-align: center; cursor: pointer; } .photo b { color: var(--text-h); font-size: 15px; font-weight: 600; } .photo small { font-size: 12.5px; line-height: 1.6; }
.photo img { width: 100%; max-height: 300px; object-fit: contain; background: var(--surface-3); }
.drop { position: absolute; right: 10px; top: 10px; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #211b16b3; color: #fffdf7; }
</style>
