<script setup lang="ts">
/** 触屏手柄：十字键支持滑动换向，多点触控可同时按方向与动作键。GBA 多 L / R，SFC 再多 X / Y，四色按 SFC 的菱形排。 */
import { onBeforeUnmount, ref } from 'vue'
import { vibrate } from '../../design-system/sound'
import { maskOf, type PadButton, type System } from './systems'

defineProps<{ system: System }>()
const emit = defineEmits<{ change: [mask: number] }>()
const pressed = ref(new Map<number, PadButton[]>())
const isOn = (b: PadButton) => [...pressed.value.values()].some((l) => l.includes(b))
function commit() { emit('change', maskOf([...pressed.value.values()].flat())) }

function direction(e: PointerEvent): PadButton[] {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
  if (Math.hypot(x, y) < 0.12) return []
  // 八方向：相邻两个方向各占 45°
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4))
  return ([['right'], ['right', 'down'], ['down'], ['left', 'down'], ['left'], ['left', 'up'], ['up'], ['right', 'up']] as PadButton[][])[(a + 8) % 8]!
}
function dpad(e: PointerEvent, start = false) {
  if (start) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); vibrate(6) } else if (!pressed.value.has(e.pointerId)) return
  pressed.value.set(e.pointerId, direction(e))
  commit()
}
function down(e: PointerEvent, b: PadButton) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); pressed.value.set(e.pointerId, [b]); vibrate(6); commit() }
function up(e: PointerEvent) { if (pressed.value.delete(e.pointerId)) commit() }
onBeforeUnmount(() => emit('change', 0))
</script>

<template>
  <div class="pad" :class="`pad-${system}`" @contextmenu.prevent>
    <template v-if="system !== 'fc'"><button v-for="b in (['l', 'r'] as const)" :key="b" type="button" data-silent class="shoulder" :class="[`s-${b}`, { on: isOn(b) }]" @pointerdown.prevent="down($event, b)" @pointerup="up" @pointercancel="up">{{ b.toUpperCase() }}</button></template>
    <div class="dpad" role="group" aria-label="方向键" @pointerdown.prevent="dpad($event, true)" @pointermove="dpad($event)" @pointerup="up" @pointercancel="up">
      <i class="u" :class="{ on: isOn('up') }" /><i class="l" :class="{ on: isOn('left') }" /><i class="c" /><i class="r" :class="{ on: isOn('right') }" /><i class="d" :class="{ on: isOn('down') }" />
    </div>
    <div class="mid"><button v-for="b in (['select', 'start'] as const)" :key="b" type="button" data-silent :class="{ on: isOn(b) }" @pointerdown.prevent="down($event, b)" @pointerup="up" @pointercancel="up">{{ b === 'start' ? '开始' : '选择' }}</button></div>
    <div v-if="system === 'sfc'" class="four"><button v-for="b in (['x', 'y', 'a', 'b'] as const)" :key="b" type="button" data-silent :class="[`f-${b}`, { on: isOn(b) }]" @pointerdown.prevent="down($event, b)" @pointerup="up" @pointercancel="up">{{ b.toUpperCase() }}</button></div>
    <div v-else class="ab"><button v-for="b in (['b', 'a'] as const)" :key="b" type="button" data-silent :class="[b, { on: isOn(b) }]" @pointerdown.prevent="down($event, b)" @pointerup="up" @pointercancel="up">{{ b.toUpperCase() }}</button></div>
  </div>
</template>

<style scoped>
.pad { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 6px; padding: 10px 12px max(14px, env(safe-area-inset-bottom)); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.dpad { display: grid; --c: min(46px, 12vw); grid-template: repeat(3, var(--c)) / repeat(3, var(--c)); width: max-content; touch-action: none; }
.dpad i { background: #33353c; }
.dpad .u { grid-area: 1 / 2; border-radius: 10px 10px 0 0; } .dpad .l { grid-area: 2 / 1; border-radius: 10px 0 0 10px; } .dpad .c { grid-area: 2 / 2; } .dpad .r { grid-area: 2 / 3; border-radius: 0 10px 10px 0; } .dpad .d { grid-area: 3 / 2; border-radius: 0 0 10px 10px; }
.dpad .on { background: #6b6e79; }
.mid { display: grid; gap: 12px; }
.mid button { min-width: 50px; height: 32px; padding: 0 8px; border: 0; border-radius: 99px; background: #33353c; color: #cfd1d8; font-size: 12px; touch-action: none; }
.ab { display: flex; align-items: flex-start; justify-content: flex-end; gap: 10px; }
.ab button { width: min(66px, 15.5vw); aspect-ratio: 1; border: 0; border-radius: 50%; background: #b3352b; color: #fff; font-size: 20px; font-weight: 700; box-shadow: 0 5px 0 #7c1f18; touch-action: none; }
.ab .b { margin-top: 26px; }
.ab .on { transform: translateY(4px); box-shadow: 0 1px 0 #7c1f18; }
.mid .on { background: #6b6e79; }
.shoulder { grid-row: 1; width: min(104px, 27vw); height: 40px; border: 0; border-radius: 14px 14px 8px 8px; background: #33353c; color: #dfe1e8; font-size: 15px; font-weight: 700; touch-action: none; }
.s-l { grid-column: 1; } .s-r { grid-column: 3; justify-self: end; }
.shoulder.on { background: #6b6e79; }
/* 有肩键时分两行：肩键在上，其余三组固定在下一行，不靠自动排位 */
.pad-gba > :not(.shoulder), .pad-sfc > :not(.shoulder) { grid-row: 2; } .pad-gba .mid, .pad-sfc .mid { grid-column: 2; } .pad-gba .ab, .pad-sfc .four { grid-column: 3; } .pad-gba .dpad, .pad-sfc .dpad { grid-column: 1; }
.pad-gba .ab button { background: #5b52d6; box-shadow: 0 5px 0 #37318f; } .pad-gba .ab .on { box-shadow: 0 1px 0 #37318f; }
/* SFC 的菱形四键：右 A 红、下 B 黄、上 X 蓝、左 Y 绿 */
.four { justify-self: end; display: grid; --f: min(50px, 13vw); grid-template: repeat(3, var(--f)) / repeat(3, var(--f)); margin: -4px 0; }
.four button { width: 100%; height: 100%; border: 0; border-radius: 50%; color: #fff; font-size: 17px; font-weight: 700; box-shadow: 0 4px 0 #0005; touch-action: none; }
.f-x { grid-area: 1 / 2; background: #3b6fd4; } .f-y { grid-area: 2 / 1; background: #2f9a5b; } .f-a { grid-area: 2 / 3; background: #d2362f; } .f-b { grid-area: 3 / 2; background: #d9a21b; }
.four .on { transform: translateY(3px); box-shadow: 0 1px 0 #0005; }
</style>
