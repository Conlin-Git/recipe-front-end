<script setup lang="ts" generic="T extends string | number">
/** 分段选择：滑块用 motion-v 共享布局动画，在选项间流动。支持方向键。 */
import { motion } from 'motion-v'
import { useId } from 'vue'
import { play } from '../../design-system/sound'
import { spring } from '../../design-system/motion'

const props = defineProps<{ options: Array<{ value: T; label: string; count?: number; disabled?: boolean }>; label: string; block?: boolean; small?: boolean }>()
const model = defineModel<T>({ required: true })
const id = useId()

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
      <motion.span v-if="option.value === model" class="thumb" :layout-id="`seg-${id}`" :transition="spring" />
      <span class="text">{{ option.label }}<small v-if="option.count !== undefined" class="num">{{ option.count }}</small></span>
    </button>
  </div>
</template>

<style scoped>
.segmented { isolation: isolate; display: inline-flex; max-width: 100%; padding: 4px; border-radius: 14px; background: var(--surface-3); overflow-x: auto; scrollbar-width: none; }
.segmented::-webkit-scrollbar { display: none; }
.block { display: flex; }
.block button { flex: 1; }
button { position: relative; flex: none; min-height: 40px; padding: 0 16px; border: 0; border-radius: 10px; background: transparent; color: var(--text); font-size: 14px; font-weight: 550; white-space: nowrap; transition: color .15s; }
.small button { min-height: 32px; padding: 0 12px; font-size: 13px; }
button[aria-checked='true'] { color: var(--text-h); }
button:disabled { opacity: .4; }
.thumb { position: absolute; z-index: -1; inset: 0; border-radius: 10px; background: var(--raised); box-shadow: var(--shadow-1); }
.text { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
small { font-size: 12px; color: var(--text-faint); }
</style>
