<script setup lang="ts">
import { onErrorCaptured, onMounted, ref } from 'vue'
import BaseToast from './components/common/BaseToast.vue'
import AppShell from './components/shell/AppShell.vue'
import UiButton from './components/ui/UiButton.vue'
import { warmPublicKey } from './utils/passwordCrypto'

/** 渲染期异常的最后一道兜底：给出可操作的页面，而不是白屏。 */
const crashed = ref(false)
onErrorCaptured((error, _instance, info) => {
  console.error('[app]', info, error)
  // 事件回调里的异常不影响已渲染的界面，只有渲染和生命周期出错才切兜底页
  if (/render|setup|mounted|updated/i.test(info)) crashed.value = true
  return false
})
const reload = () => location.assign('/')

// 预热登录公钥：点开登录框时加密零等待
onMounted(() => warmPublicKey())
</script>

<template>
  <div v-if="crashed" class="crash" role="alert">
    <h1>页面出了点问题</h1>
    <p>刷新后通常可以恢复；联机对局的进度保存在服务器上，不会丢失。</p>
    <UiButton variant="primary" @click="reload">回到首页</UiButton>
  </div>
  <AppShell v-else />
  <BaseToast />
</template>

<style scoped>
.crash { height: 100%; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; text-align: center; }
.crash h1 { font-size: 24px; }
.crash p { max-width: 36ch; margin-bottom: 8px; }
</style>
