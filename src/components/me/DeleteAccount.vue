<script setup lang="ts">
/** 注销账号：说清楚会删掉什么、什么会留下，再输一次密码。 */
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { deleteAccount } from '../../api/auth'
import { toast } from '../../composables/useToast'
import { useAuthStore } from '../../stores/auth'
import { forgetEverything } from '../../utils/forget'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const auth = useAuthStore()
const router = useRouter()
const password = ref('')
const error = ref('')
const busy = ref(false)
watch(() => props.open, () => { password.value = ''; error.value = '' })
async function leave() {
  if (!password.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await deleteAccount(password.value)
    emit('close')
    auth.logout()
    forgetEverything()
    toast.success('账号已注销，后会有期', { duration: 6000 })
    void router.push('/')
  } catch (e) { error.value = e instanceof Error ? e.message : '没有注销成功，请重试' } finally { busy.value = false }
}
</script>

<template>
  <BaseDialog :open="open" title="注销账号" :persistent="busy" @close="emit('close')">
    <form @submit.prevent="leave">
      <p class="lead">注销后马上删除，<b>不能恢复</b>：</p>
      <ul><li>和方糖的对话、志愿表</li><li>便条、录音、打卡和照片</li><li>战绩、徽章、票根和头像</li><li>这台设备上存着的纸带和像素画</li></ul>
      <p class="note">和你一起玩过的人，票根上还会留着你当时的昵称。</p>
      <input type="text" name="username" autocomplete="username" :value="auth.user?.username" hidden />
      <label><span class="field-label">输入密码确认</span><input v-model="password" class="input" type="password" autocomplete="current-password" required /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="acts"><UiButton :disabled="busy" @click="emit('close')">先不注销</UiButton><UiButton type="submit" variant="danger" :loading="busy" :disabled="!password">注销账号</UiButton></div>
    </form>
  </BaseDialog>
</template>

<style scoped>
form { display: grid; gap: 14px; } .lead b { color: var(--danger); }
ul { display: grid; gap: 6px; margin: 0; padding-left: 20px; color: var(--text-h); font-size: 14px; }
.note { font-size: 13px; } .error { color: var(--danger); font-size: 13.5px; }
.acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }
</style>
