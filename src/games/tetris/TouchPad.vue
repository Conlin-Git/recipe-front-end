<script setup lang="ts">
/** 触屏按键：左手移动和软降，右手旋转和硬降，中间暂存。支持多指同时按，手指滑出按键也能收到抬起。 */
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, Box, RotateCcw, RotateCw } from 'lucide-vue-next'
import { onBeforeUnmount, ref } from 'vue'
import { vibrate } from '../../design-system/sound'
import type { Key } from './sim'

defineProps<{ /** 横屏：左右手各一组，夹着场地 */ flat?: boolean; cooldown?: number }>()
const emit = defineEmits<{ key: [key: Key, down: boolean] }>()
const GROUPS = [
  { name: 'move', keys: [{ key: 'left', label: '左移', icon: ArrowLeft }, { key: 'right', label: '右移', icon: ArrowRight }, { key: 'soft', label: '软降', icon: ArrowDown }] },
  { name: 'keep', keys: [{ key: 'hold', label: '暂存', icon: Box }] },
  { name: 'spin', keys: [{ key: 'ccw', label: '左旋', icon: RotateCcw }, { key: 'cw', label: '右旋', icon: RotateCw }, { key: 'hard', label: '硬降', icon: ArrowDownToLine }] },
] as const
const held = ref(new Map<number, Key>())
const isOn = (key: Key) => [...held.value.values()].includes(key)
function down(e: PointerEvent, key: Key) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  held.value.set(e.pointerId, key)
  vibrate(8)
  emit('key', key, true)
}
function up(e: PointerEvent) {
  const key = held.value.get(e.pointerId)
  if (!key) return
  held.value.delete(e.pointerId)
  if (!isOn(key)) emit('key', key, false)
}
onBeforeUnmount(() => { for (const key of held.value.values()) emit('key', key, false) })
</script>

<template>
  <div class="pad" :class="{ flat }" data-silent @contextmenu.prevent>
    <div v-for="g in GROUPS" :key="g.name" class="group" :class="g.name">
      <button v-for="k in g.keys" :key="k.key" type="button" tabindex="-1" :disabled="k.key === 'hold' && !!cooldown" :class="[`k-${k.key}`, { on: isOn(k.key) }]" @pointerdown.prevent="down($event, k.key)" @pointerup="up" @pointercancel="up" @lostpointercapture="up">
        <component :is="k.icon" :size="22" aria-hidden="true" /><small>{{ k.key === 'hold' && cooldown ? '冷却 ' + cooldown : k.label }}</small>
      </button>
    </div>
  </div>
</template>

<style scoped>
.pad { --key: clamp(40px, 9.6cqh, 58px); display: flex; gap: 6px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.group { flex: 2 1 0; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: var(--key); gap: 6px; min-width: 0; }
.keep { flex: .86 1 0; grid-template-columns: 1fr; grid-auto-rows: auto; }
.k-soft, .k-hard { grid-column: span 2; }
button { display: grid; place-content: center; justify-items: center; gap: 1px; min-width: 0; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); touch-action: none; }
.k-soft, .k-hard { grid-auto-flow: column; align-items: center; gap: 7px; }
.k-hard { background: var(--accent-solid); border-color: var(--accent-dark); color: var(--on-accent); box-shadow: 0 2.5px 0 var(--accent-dark); }
small { font-size: 11px; line-height: 1.2; }
button.on { background: var(--accent-bg); border-color: var(--accent); color: var(--accent); box-shadow: none; transform: translateY(2.5px); }
.k-hard.on { background: var(--accent-strong); color: var(--on-accent); }
/* 横屏：自己不占格子，三组按键直接放进外层的网格 */
.flat { --key: clamp(44px, 25cqh, 76px); display: contents; }
.flat .group { align-self: end; width: clamp(112px, 19cqw, 190px); }
.flat .move { grid-area: padl; } .flat .spin { grid-area: padr; }
.flat .keep { grid-area: keep; align-self: start; grid-auto-rows: clamp(40px, 20cqh, 58px); }
</style>
