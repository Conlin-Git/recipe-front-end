<script setup lang="ts">
/**
 * toast 展示容器：挂载在 App 根，读取 useToast 的全局状态。
 */
import { runToastAction, toastState } from '../../composables/useToast'
</script>

<template>
  <!-- 从顶栏下面滑出来的深墨胶囊，不拦截下方点击 -->
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toastState.list" :key="t.id" class="toast" :class="t.type"><i aria-hidden="true" />{{ t.text }}<button v-if="t.action" type="button" @click="runToastAction(t)">{{ t.action.label }}</button></div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; z-index: 1240; top: calc(var(--nav-h) + var(--safe-t) + 10px); left: 16px; right: 16px; display: grid; justify-items: center; gap: 8px; pointer-events: none; }
.toast { display: flex; align-items: center; gap: 9px; max-width: min(100%, 460px); padding: 9px 17px; border-radius: 22px; background: var(--text-h); color: var(--surface); font-size: 13px; font-weight: 700; line-height: 1.5; box-shadow: var(--shadow-float); }
.toast i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #7ec99b; }
.toast.error i { background: #ff8f7a; }
/* 只有按钮接收点击，提示本身仍不挡下面的内容 */
.toast button { flex: none; min-height: 40px; margin: -9px -13px -9px 0; padding: 0 14px; border: 0; border-radius: 16px; background: none; color: inherit; font-weight: 800; text-decoration: underline; text-underline-offset: 3px; pointer-events: auto; }
.toast-enter-active { transition: opacity .2s, transform .36s var(--ease-spring); }
.toast-leave-active { transition: opacity .18s, transform .18s; }
.toast-enter-from { opacity: 0; transform: translateY(-22px) scale(.94); }
.toast-leave-to { opacity: 0; transform: translateY(-10px) scale(.96); }
</style>
