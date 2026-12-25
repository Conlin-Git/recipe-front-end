<script setup lang="ts">
/** 登录 / 注册：同一弹窗内切换，注册成功自动登录；关闭时重置表单。 */
import { nextTick, ref, watch } from 'vue'
import { useAuthForm } from '../../composables/useAuthForm'
import { play } from '../../design-system/sound'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; success: [] }>()
const ui = useUiStore()
const auth = useAuthStore()

const { mode, username, password, confirmPassword, inviteCode, inviteRequired, error, loading, needsProfile, switchMode, reset, handleSubmit } = useAuthForm(() => {
  play('success')
  emit('success')
  emit('close')
})
const form = ref<HTMLFormElement | null>(null)

// 出错时整表轻抖一下，配低音提示
watch(error, async (message) => {
  if (!message) return
  play('error')
  form.value?.classList.remove('shake')
  await nextTick()
  void form.value?.offsetWidth
  form.value?.classList.add('shake')
})
watch(() => props.open, (open) => { if (!open) reset() })
</script>

<template>
  <BaseDialog :open="open" :title="mode === 'login' ? '欢迎回来' : '创建账号'" @close="emit('close')">
    <form ref="form" class="auth" @submit.prevent="handleSubmit">
      <p v-if="auth.expired" class="why">登录到期了。登回来接着写，刚才的内容还在。</p>
      <SegmentedControl
        v-if="!needsProfile" :model-value="mode" block label="登录或注册"
        :options="[{ value: 'login', label: '登录' }, { value: 'register', label: '注册' }]" @update:model-value="switchMode"
      />
      <label><span class="field-label">用户名</span>
        <input v-model="username" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required :disabled="loading || needsProfile" />
      </label>
      <label><span class="field-label">密码</span>
        <input v-model="password" class="input" type="password" :placeholder="mode === 'register' ? '至少 8 位，含字母和数字' : ''" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" :required="!needsProfile" :disabled="loading || needsProfile" />
      </label>
      <template v-if="mode === 'register'">
        <label><span class="field-label">确认密码</span>
          <input v-model="confirmPassword" class="input" type="password" autocomplete="new-password" required :disabled="loading" />
        </label>
        <label v-if="inviteRequired"><span class="field-label">邀请码</span>
          <input v-model="inviteCode" class="input" autocomplete="off" placeholder="向站长索取" required :disabled="loading" />
        </label>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <UiButton type="submit" variant="primary" size="lg" block :loading="loading">
        {{ needsProfile ? '重试加载个人信息' : mode === 'login' ? '登录' : '注册并登录' }}
      </UiButton>
      <button type="button" class="more" @click="emit('close'); ui.settingsOpen = true">先不登录，看看设置与关于</button>
    </form>
  </BaseDialog>
</template>

<style scoped>
.auth { display: grid; gap: 20px; }
.why { margin-bottom: -6px; font-size: 14px; line-height: 1.6; }
.error { color: var(--danger); font-size: 14px; }
.more { justify-self: center; margin: -8px 0 -4px; padding: 8px; border: 0; background: none; color: var(--text); font-size: 13px; text-decoration: underline; text-underline-offset: 3px; }
</style>
