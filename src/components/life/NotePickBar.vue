<script setup lang="ts">
/** 批量管理的悬浮操作栏。停在底栏上方，并把全局提示抬到自己上面，免得「撤销」和操作按钮叠在一起。 */
import { Trash2 } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import UiButton from '../ui/UiButton.vue'

defineProps<{ count: number; all: boolean; empty: boolean }>()
const emit = defineEmits<{ all: []; invert: []; peel: []; leave: [] }>()
const bar = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(() => document.documentElement.style.setProperty('--toast-lift', `${(bar.value?.offsetHeight ?? 0) + 12}px`))
  observer.observe(bar.value!)
})
onBeforeUnmount(() => { observer?.disconnect(); document.documentElement.style.removeProperty('--toast-lift') })
</script>

<template>
  <div ref="bar" class="pickbar" role="group" aria-label="批量操作">
    <strong role="status">已选 <span class="num">{{ count }}</span> 张</strong>
    <div class="choose">
      <UiButton variant="ghost" :disabled="empty" @click="emit('all')">{{ all ? '取消全选' : '全选' }}</UiButton>
      <UiButton variant="ghost" :disabled="empty" @click="emit('invert')">反选</UiButton>
    </div>
    <div class="finish">
      <UiButton @click="emit('leave')">退出管理</UiButton>
      <UiButton class="peel" :disabled="!count" @click="emit('peel')"><Trash2 :size="17" aria-hidden="true" />批量揭掉<span v-if="count" class="num">({{ count }})</span></UiButton>
    </div>
  </div>
</template>

<style scoped>
.pickbar { position: fixed; z-index: 45; bottom: calc(var(--tabbar-h) + var(--safe-b) + 20px); left: 16px; right: 16px; display: flex; align-items: center; gap: 20px; width: fit-content; margin-inline: auto; padding: 12px 14px 12px 24px; border: 1px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); }
strong { min-width: 6em; color: var(--text-h); font-size: 14px; font-weight: 600; white-space: nowrap; }
.choose, .finish { display: flex; gap: 8px; } .choose .ui-button { padding-inline: 14px; }
.finish .peel:enabled { border-color: transparent; background: var(--danger); color: var(--surface); }
@media (hover: hover) { .finish .peel:hover:enabled { background: color-mix(in srgb, var(--danger) 88%, var(--text-h)); } }
@media (max-width: 640px) {
  .pickbar { bottom: calc(var(--tabbar-h) + var(--safe-b) + 12px); left: 12px; right: 12px; display: grid; grid-template-columns: 1fr auto; gap: 10px; width: auto; padding: 10px 12px 12px 20px; }
  .finish { grid-column: 1 / -1; margin-left: -8px; } .finish .peel { flex: 1; }
}
.pickbar-enter-active { transition: opacity .2s, transform .34s var(--ease-spring); } .pickbar-leave-active { transition: opacity .16s, transform .16s; }
.pickbar-enter-from, .pickbar-leave-to { opacity: 0; transform: translateY(24px); }
</style>
