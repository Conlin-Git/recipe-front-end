<script setup lang="ts">
/** 中文棋谱：一行一回合，最新一步始终滚到看得见的位置。 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ply } from './engine'

const props = defineProps<{ moves: Ply[] }>()
const box = ref<HTMLElement | null>(null)
const rounds = computed(() => Array.from({ length: Math.ceil(props.moves.length / 2) }, (_, i) => ({ no: i + 1, plies: props.moves.slice(i * 2, i * 2 + 2) })))
function follow() { const el = box.value; if (el) el.scrollTop = el.scrollHeight }
watch(() => props.moves.length, () => nextTick(follow))
// 手机上棋谱收着时量不到高度，展开的那一刻再滚到底
const sizer = new ResizeObserver(follow)
onMounted(() => { follow(); sizer.observe(box.value!) })
onBeforeUnmount(() => sizer.disconnect())
</script>

<template>
  <div ref="box" class="moves" tabindex="0" role="log" aria-label="棋谱">
    <p v-if="!moves.length" class="empty">还没有落子，红方先走</p>
    <ol v-else>
      <li v-for="r in rounds" :key="r.no">
        <span class="no num">{{ r.no }}</span>
        <span v-for="(m, i) in r.plies" :key="i" class="ply" :class="{ now: (r.no - 1) * 2 + i === moves.length - 1, r: !i }">{{ m.text }}<i v-if="m.taken" class="hit" data-tip="这一步吃了子">吃</i><i v-if="m.check" class="chk" data-tip="这一步将军">将</i></span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.moves { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
ol { margin: 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: 30px 1fr 1fr; align-items: center; gap: 4px; min-height: 30px; }
li:nth-child(even) { background: color-mix(in srgb, var(--surface-2) 70%, transparent); border-radius: 8px; }
.no { padding-left: 6px; font-size: 12px; color: var(--text-faint); }
.ply { display: flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 7px; color: var(--text-h); font-size: 14px; line-height: 1.6; white-space: nowrap; }
.r { color: var(--accent); }
.now { background: var(--accent-bg); font-weight: 650; }
.hit, .chk { padding: 0 3px; border-radius: 4px; font-size: 11px; font-style: normal; font-weight: 500; line-height: 16px; }
.hit { background: var(--amber-bg); color: var(--amber); }
.chk { background: var(--accent-soft); color: var(--accent); }
.empty { padding: 10px 8px; font-size: 13px; color: var(--text-faint); }
</style>
