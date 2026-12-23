<script setup lang="ts">
/**
 * toast 展示容器：挂载在 App 根，读取 useToast 的全局状态。
 */
import { toastState } from '../../composables/useToast'
</script>

<template>
  <!-- 固定在视口顶部居中，不拦截下方点击 -->
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toastState.list" :key="t.id" class="toast" :class="t.type"><i aria-hidden="true" />{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; z-index: 999; top: calc(var(--nav-h) + 12px); left: 16px; right: 16px; display: grid; justify-items: center; gap: 8px; pointer-events: none; }
.toast { display: flex; align-items: center; gap: 10px; max-width: min(100%, 420px); padding: 11px 18px 11px 14px; border-radius: 14px; background: var(--text-h); color: var(--surface); font-size: 14px; line-height: 1.45; box-shadow: var(--shadow-3); }
.toast i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #4cc38a; }
.toast.error i { background: #ff6369; }
.toast-enter-active { transition: opacity .2s, transform .5s var(--ease-spring); }
.toast-leave-active { transition: opacity .18s, transform .18s; }
.toast-enter-from { opacity: 0; transform: translateY(-18px) scale(.9); }
.toast-leave-to { opacity: 0; transform: scale(.95); }
</style>
