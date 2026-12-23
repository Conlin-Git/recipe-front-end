<script setup lang="ts">
/**
 * toast 展示容器：挂载在 App 根，读取 useToast 的全局状态。
 */
import { toastState } from '../../composables/useToast'
</script>

<template>
  <!-- 固定在视口底部居中，避开手机标签栏，不拦截下方点击 -->
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toastState.list" :key="t.id" class="toast" :class="t.type"><i aria-hidden="true" />{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; z-index: 999; bottom: calc(var(--tabbar-h) + var(--safe-b) + 20px); left: 16px; right: 16px; display: grid; justify-items: center; gap: 8px; pointer-events: none; }
.toast { display: flex; align-items: center; gap: 11px; max-width: min(100%, 440px); padding: 11px 22px 11px 18px; border: 1px solid var(--border-strong); border-radius: 22px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 550; line-height: 1.55; box-shadow: var(--shadow-3); }
.toast i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #34d399; }
.toast.error i { background: #fb7185; }
.toast-enter-active { transition: opacity .2s, transform .32s var(--ease-spring); }
.toast-leave-active { transition: opacity .18s, transform .18s; }
.toast-enter-from { opacity: 0; transform: translateY(16px) scale(.92); }
.toast-leave-to { opacity: 0; transform: scale(.95); }
</style>
