<script setup lang="ts" generic="T extends string | number">
/** 分段选择：滑块在选项间流动。支持方向键。 */
import { play } from '../../design-system/sound'
import SlideThumb from './SlideThumb.vue'

const props = defineProps<{ options: Array<{ value: T; label: string; count?: number; disabled?: boolean }>; label: string; block?: boolean; small?: boolean }>()
const model = defineModel<T>({ required: true })

function select(value: T) {
  if (value === model.value) return
  model.value = value
  play('slide')
}
function move(event: KeyboardEvent, step: number) {
  const usable = props.options.filter((o) => !o.disabled)
  const index = usable.findIndex((o) => o.value === model.value)
  const next = usable[(index + step + usable.length) % usable.length]
  if (!next) return
  event.preventDefault()
  select(next.value)
  const buttons = (event.currentTarget as HTMLElement).querySelectorAll('button')
  buttons[props.options.indexOf(next)]?.focus()
}
</script>

<template>
  <div class="segmented" :class="{ block, small }" role="radiogroup" :aria-label="label" @keydown.right="move($event, 1)" @keydown.left="move($event, -1)">
    <button
      v-for="option in options" :key="option.value" type="button" role="radio" :aria-checked="option.value === model"
      :tabindex="option.value === model ? 0 : -1" :disabled="option.disabled" @click="select(option.value)"
    >
      <SlideThumb v-if="option.value === model" class="thumb" />
      <span class="text">{{ option.label }}<small v-if="option.count !== undefined" class="num">{{ option.count }}</small></span>
    </button>
  </div>
</template>

<style scoped>
.segmented { isolation: isolate; display: inline-flex; gap: 4px; max-width: 100%; padding: 4px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface-2); overflow-x: auto; scrollbar-width: none; }
.segmented::-webkit-scrollbar { display: none; }
.block { display: flex; }
.block button { flex: 1; }
button { position: relative; flex: none; min-height: 34px; padding: 0 15px; border: 0; border-radius: 9px; background: transparent; color: var(--text); font-size: 13px; font-weight: 700; white-space: nowrap; transition: color .2s, transform .2s var(--ease-spring); }
.small button { min-height: 30px; padding: 0 12px; font-size: 12.5px; }
button:hover:enabled { color: var(--text-h); }
button:active:enabled { transform: translateY(1.5px) scale(.97); }
button[aria-checked='true'], button[aria-checked='true']:hover { color: var(--text-h); }
button:disabled { opacity: .4; }
.thumb { position: absolute; z-index: -1; inset: 0; border: 1.5px solid transparent; border-radius: 9px; border-image: var(--nib-thumb); background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); }
.text { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
small { font-size: 11.5px; opacity: .75; }
@media (pointer: coarse) { button, .small button { min-height: 38px; } }
</style>
