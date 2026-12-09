<script setup lang="ts">
/**
 * 登录/注册弹窗：一个弹窗内切换两种模式，注册成功自动登录。
 */
import BaseDialog from '../common/BaseDialog.vue'
import { useAuthForm } from '../../composables/useAuthForm'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
  /** 登录/注册成功后触发（父组件可借此加载会话列表） */
  success: []
}>()

const { mode, username, password, confirmPassword, error, loading, needsProfile, switchMode, handleSubmit } = useAuthForm(() => {
  emit('success')
  emit('close')
})
</script>

<template>
  <BaseDialog :open="open" :title="mode === 'login' ? '登录' : '注册'" @close="emit('close')">
    <form class="auth-form" @submit.prevent="handleSubmit">
      <input v-model="username" class="auth-input" placeholder="用户名" autocomplete="username" :disabled="loading || needsProfile" />
      <input
        v-model="password"
        :disabled="loading || needsProfile"
        class="auth-input"
        type="password"
        :placeholder="mode === 'login' ? '密码' : '密码（至少6位）'"
        :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
      />
      <input
        v-if="mode === 'register'"
        v-model="confirmPassword"
        :disabled="loading"
        class="auth-input"
        type="password"
        placeholder="确认密码"
        autocomplete="new-password"
      />
      <p v-if="error" class="auth-error">{{ error }}</p>
      <button class="auth-btn" type="submit" :disabled="loading">
        {{ loading ? '请稍候…' : needsProfile ? '重试加载个人信息' : mode === 'login' ? '登录' : '注册并登录' }}
      </button>
      <p v-if="!needsProfile" class="auth-switch">
        <template v-if="mode === 'login'">
          没有账号？<a href="javascript:;" @click="switchMode('register')">去注册</a>
        </template>
        <template v-else>
          已有账号？<a href="javascript:;" @click="switchMode('login')">去登录</a>
        </template>
      </p>
    </form>
  </BaseDialog>
</template>

<style scoped>
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.auth-input {
  padding: 0.625rem 0.875rem;
  border: 1px solid var(--border, #e5e4e7);
  border-radius: 0.5rem;
  font-size: 0.9375rem;
  font-family: inherit;
  color: var(--text-h, #08060d);
  background: var(--code-bg, #f4f3ec);
  outline: none;
}

.auth-input:focus {
  border-color: var(--accent, #aa3bff);
}

.auth-error {
  margin: 0;
  font-size: 0.8125rem;
  color: #e5484d;
}

.auth-btn {
  padding: 0.625rem;
  border: none;
  border-radius: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--on-accent);
  background: var(--accent, #aa3bff);
  cursor: pointer;
}

.auth-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.auth-switch {
  margin: 0;
  font-size: 0.8125rem;
  text-align: center;
  color: var(--text, #6b6375);
}

.auth-switch a {
  color: var(--accent, #aa3bff);
  text-decoration: none;
}
</style>
