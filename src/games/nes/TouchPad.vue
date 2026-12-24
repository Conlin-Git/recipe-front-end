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
.pad { --deep: #171210; --plastic: #332b25; --plastic-hi: #5c5046; --plastic-ink: #f3e6cf; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 6px; padding: 10px 12px max(14px, env(safe-area-inset-bottom)); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
/* 竖屏时手柄是一整块机身；横屏按键浮在画面两侧，不能有底 */
@media (orientation: portrait) {
  .pad { --body-a: #fffaf0; --body-b: #eadfca; --stripe: #a63218; --body-c: #c9b48f; border-radius: 20px 20px 0 0; background: linear-gradient(var(--stripe), var(--stripe)) 0 0 / 100% 5px no-repeat, linear-gradient(#f6d365, #f6d365) 0 5px / 100% 1.5px no-repeat, linear-gradient(180deg, var(--body-a), var(--body-b)); box-shadow: inset 0 0 0 2px var(--ink), inset 0 -4px 0 2px var(--body-c); }
  .pad-gba { --body-a: #a9cbe0; --body-b: #7fa9c6; --stripe: #1f486e; --body-c: #5d8aab; } .pad-sfc { --body-a: #efe6d6; --body-b: #d8cbb6; --stripe: #8a5a7c; --body-c: #b0a188; }
}
/* 十字键：四瓣同一块塑料，中心不动，按哪边哪边沉下去 */
.dpad { position: relative; display: grid; --c: min(46px, 12vw); grid-template: repeat(3, var(--c)) / repeat(3, var(--c)); width: max-content; touch-action: none; filter: drop-shadow(0 4px 0 var(--deep)); }
.dpad i { position: relative; background: linear-gradient(180deg, var(--plastic-hi), var(--plastic) 34%); box-shadow: inset 0 0 0 2px var(--ink); transition: transform .06s; }
.dpad .u { grid-area: 1 / 2; border-radius: 10px 10px 0 0; } .dpad .l { grid-area: 2 / 1; border-radius: 10px 0 0 10px; } .dpad .c { grid-area: 2 / 2; z-index: 1; margin: -2px; background: radial-gradient(circle, #211b16 0 30%, var(--plastic) 34%); box-shadow: none; } .dpad .r { grid-area: 2 / 3; border-radius: 0 10px 10px 0; } .dpad .d { grid-area: 3 / 2; border-radius: 0 0 10px 10px; }
.dpad i:not(.c)::after { content: ''; position: absolute; left: 50%; top: 50%; width: 30%; height: 26%; background: #a3927d; clip-path: polygon(50% 0, 100% 100%, 0 100%); translate: -50% -50%; rotate: var(--turn, 0deg); }
.dpad .r { --turn: 90deg; } .dpad .d { --turn: 180deg; } .dpad .l { --turn: -90deg; }
.dpad .on { transform: translateY(3px); background: #211b16; box-shadow: inset 0 0 0 2px var(--ink), inset 0 5px 6px #000a; }
.dpad i.on:not(.c)::after { background: #f6d365; }
.mid { display: grid; gap: 12px; }
.mid button { min-width: 50px; height: 32px; padding: 0 8px; border: 0; border-radius: 99px; background: var(--plastic); color: var(--plastic-ink); font-size: 12px; box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 3px 0 #fff2de2e, 0 3px 0 var(--deep); touch-action: none; }
.ab { display: flex; align-items: flex-start; justify-content: flex-end; gap: 10px; }
/* 圆键：墨线圈 + 左上一粒高光；--key 是键面，--key-d 是底座 */
.ab button, .four button { --key: #d94a2b; --key-d: #8f2a12; --dot: #ffb39c; border: 0; border-radius: 50%; background: radial-gradient(circle at 32% 27%, var(--dot) 0 8.5%, transparent 10%), radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--key) 86%, #fff3d6) 0, var(--key) 62%); color: #fffdf7; font-weight: 800; touch-action: none; }
.ab button { width: min(66px, 15.5vw); aspect-ratio: 1; font-size: 20px; box-shadow: inset 0 0 0 2px var(--ink), 0 5px 0 var(--key-d), 0 5px 0 2px var(--ink); }
.ab .b { margin-top: 26px; }
.ab .on { transform: translateY(4px); box-shadow: inset 0 0 0 2px var(--ink), inset 0 4px 7px #0005, 0 1px 0 var(--key-d), 0 1px 0 2px var(--ink); }
.mid .on { transform: translateY(2px); background: #211b16; box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 3px 4px #000a, 0 1px 0 var(--deep); }
.shoulder { grid-row: 1; width: min(104px, 27vw); height: 40px; border: 0; border-radius: 14px 14px 8px 8px; background: linear-gradient(180deg, var(--plastic-hi), var(--plastic) 40%); color: var(--plastic-ink); font-size: 15px; font-weight: 700; box-shadow: inset 0 0 0 2px var(--ink), 0 3px 0 var(--deep); touch-action: none; }
.s-l { grid-column: 1; } .s-r { grid-column: 3; justify-self: end; }
.shoulder.on { transform: translateY(2px); background: #211b16; box-shadow: inset 0 0 0 2px var(--ink), inset 0 4px 5px #000a, 0 1px 0 var(--deep); }
/* 有肩键时分两行：肩键在上，其余三组固定在下一行，不靠自动排位 */
.pad-gba > :not(.shoulder), .pad-sfc > :not(.shoulder) { grid-row: 2; } .pad-gba .mid, .pad-sfc .mid { grid-column: 2; } .pad-gba .ab, .pad-sfc .four { grid-column: 3; } .pad-gba .dpad, .pad-sfc .dpad { grid-column: 1; }
.pad-gba .ab button { --key: #2d6699; --key-d: #17385a; --dot: #a9cce8; }
/* SFC 的菱形四键：右 A 红、下 B 黄、上 X 蓝、左 Y 绿 */
.four { justify-self: end; display: grid; --f: min(50px, 13vw); grid-template: repeat(3, var(--f)) / repeat(3, var(--f)); margin: -4px 0; }
.four button { width: 100%; height: 100%; font-size: 17px; box-shadow: inset 0 0 0 2px var(--ink), 0 4px 0 var(--key-d), 0 4px 0 1.5px var(--ink); }
.four .f-x { --key: #2d6699; --key-d: #17385a; --dot: #a9cce8; grid-area: 1 / 2; } .four .f-y { --key: #2d7353; --key-d: #174330; --dot: #a8dcb8; grid-area: 2 / 1; } .four .f-a { grid-area: 2 / 3; } .four .f-b { --key: #c4821a; --key-d: #7a4d08; --dot: #ffe3a3; grid-area: 3 / 2; }
.four .on { transform: translateY(3px); box-shadow: inset 0 0 0 2px var(--ink), inset 0 4px 6px #0005, 0 1px 0 var(--key-d), 0 1px 0 1.5px var(--ink); }
</style>
