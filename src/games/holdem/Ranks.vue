<script setup lang="ts">
/** 牌型大小说明：从大到小一行一个，标出我现在的牌型。 */
import { X } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted } from 'vue'
import Face from './Face.vue'
import { KINDS } from './poker'

defineProps<{ current: number | null }>()
const emit = defineEmits<{ close: [] }>()
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') emit('close') }
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="book" role="dialog" aria-label="牌型大小">
      <header><b>牌型从大到小</b><button class="icon-button" type="button" aria-label="收起牌型说明" @click="emit('close')"><X :size="19" /></button></header>
      <ol>
        <li v-for="k in KINDS" :key="k.kind" :class="{ mine: current === k.kind }">
          <span class="faces"><Face v-for="(c, i) in k.sample" :key="c" :card="c" :faded="i >= k.key" /></span>
          <span class="text"><b>{{ k.name }}<em v-if="current === k.kind">你现在</em></b><small>{{ k.text }}</small></span>
        </li>
      </ol>
      <p>牌型相同比点数，再比剩下的单张；花色不分大小。</p>
    </section>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 30; inset: 0; display: grid; justify-items: end; background: var(--scrim); }
.book { display: flex; flex-direction: column; width: min(380px, 100%); height: 100%; min-height: 0; padding: 12px 8px 14px 18px; border-left: 1.5px solid var(--border-strong); background: var(--surface); box-shadow: var(--shadow-3); }
header { flex: none; display: flex; align-items: center; justify-content: space-between; padding-right: 4px; } header b { color: var(--text-h); font-size: 16px; }
ol { flex: 1; min-height: 0; display: grid; align-content: start; gap: 4px; margin: 6px 0 0; padding: 0 10px 0 0; list-style: none; overflow-y: auto; overscroll-behavior: contain; }
li { display: flex; align-items: center; gap: 14px; padding: 5px 10px; border: 1px solid transparent; border-radius: 12px; }
.mine { border-color: var(--brass); background: var(--brass-soft); }
.faces { flex: none; display: flex; gap: 3px; } .faces > * { width: 27px; }
.text { min-width: 0; display: grid; gap: 1px; } .text b { color: var(--text-h); font-size: 14.5px; line-height: 1.4; } .text small { font-size: 12.5px; line-height: 1.45; }
em { margin-left: 7px; padding: 1px 7px; border-radius: 7px; background: #8f5c0d; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 600; }
p { flex: none; margin-top: 10px; padding-right: 10px; font-size: 13px; line-height: 1.6; }
/* 大屏：只占右上角，下面的操作区照常能用 */
@container hd (min-width: 600px) and (min-height: 480px) {
  .veil { bottom: 128px; background: none; pointer-events: none; } .book { height: auto; max-height: calc(100% - 20px); margin: 10px 14px; border: 1.5px solid var(--border-strong); border-radius: 18px; pointer-events: auto; }
}
@media (prefers-reduced-motion: no-preference) { .book { animation: slide-in .3s var(--ease-out) backwards; } }
@keyframes slide-in { from { transform: translateX(40px); opacity: 0; } }
</style>
