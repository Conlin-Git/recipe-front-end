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
  // 只有渲染和初始化出错才会缺块，切到兜底页；事件、生命周期里的异常（如请求失败）不影响已渲染的界面。
  // 生产环境的 info 是错误编号链接：0 为 setup，1 为 render，15 为数据变化后的重新渲染
  if (/^((render|setup) function|component update)$|#runtime-(0|1|15)$/.test(info)) crashed.value = true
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
