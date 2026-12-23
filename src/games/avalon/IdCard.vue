<script setup lang="ts">
/**
 * 盖着的身份卡：长按才翻开，松手、手指滑走被系统打断、切到别的窗口或标签页都立即盖回。
 * 键盘可以按住空格或回车。这里只管「按没按住」，内容由外面在翻开时才渲染。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RoleCard from './RoleCard.vue'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ early: [] }>()
/** 轻轻碰到不算，按住这么久才翻 */
const HOLD = 220
const pressing = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function press() {
  if (pressing.value) return
  pressing.value = true
  timer = setTimeout(() => { if (pressing.value) open.value = true }, HOLD)
}
function cover() { clearTimeout(timer); pressing.value = false; open.value = false }
function release() { const early = pressing.value && !open.value; cover(); if (early) emit('early') }
function down(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return
  press()
  // 手指滑出牌面也算按住，直到松手。松手在 window 上听，捕获失败也不会漏
  try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { cover() }
}
function key(e: KeyboardEvent) {
  if (e.key !== ' ' && e.key !== 'Enter') return
  e.preventDefault()
  if (e.type === 'keyup') release(); else if (!e.repeat) press()
}
const onHide = () => { if (document.hidden) cover() }
const outside: Array<[string, () => void]> = [['pointerup', release], ['pointercancel', cover], ['blur', cover], ['pagehide', cover]]
onMounted(() => { document.addEventListener('visibilitychange', onHide); outside.forEach(([name, fn]) => addEventListener(name, fn)) })
onBeforeUnmount(() => { cover(); document.removeEventListener('visibilitychange', onHide); outside.forEach(([name, fn]) => removeEventListener(name, fn)) })
</script>

<template>
  <button
    type="button" class="id-card" :class="{ pressing }" aria-label="按住查看身份，松手盖回" :aria-expanded="open" data-id-card
    @pointerdown="down" @lostpointercapture="cover" @keydown="key" @keyup="key" @blur="cover" @contextmenu.prevent @dragstart.prevent
  ><RoleCard :role="null" /><span>按住看身份</span></button>
</template>

<style scoped>
.id-card { display: grid; justify-items: center; gap: 4px; width: var(--id, 60px); padding: 0; border: 0; background: none; color: var(--text-h); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; transition: transform .22s var(--ease-spring); }
.id-card span:last-child { font-size: 11px; font-weight: 600; line-height: 15px; white-space: nowrap; }
.pressing { transform: scale(.94); } .pressing :deep(.role-card) { box-shadow: 0 0 0 3px var(--accent-border), 0 2px 7px #0005; }
.id-card:focus-visible { outline: 2.5px solid var(--accent); outline-offset: 3px; border-radius: 8px; }
</style>
