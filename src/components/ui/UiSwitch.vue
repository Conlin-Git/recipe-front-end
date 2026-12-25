<script setup lang="ts">
import { play } from '../../design-system/sound'

defineProps<{ label: string; description?: string; disabled?: boolean }>()
const model = defineModel<boolean>({ required: true })
function flip() { model.value = !model.value; play('toggle', model.value) }
</script>

<template>
  <button type="button" role="switch" class="switch" :aria-checked="model" :disabled="disabled" @click="flip">
    <span class="copy"><b>{{ label }}</b><small v-if="description">{{ description }}</small></span>
    <span class="track"><i /></span>
  </button>
</template>

<style scoped>
.switch { display: flex; align-items: center; gap: 18px; width: 100%; min-height: 48px; padding: 6px 0; border: 0; background: none; text-align: left; }
.switch:disabled { opacity: .5; }
.copy { flex: 1; min-width: 0; }
b { display: block; font-size: 15px; font-weight: 500; color: var(--text-h); }
small { display: block; font-size: 13px; color: var(--text); line-height: 1.6; margin-top: 2px; }
.track { flex: none; width: 46px; height: 28px; padding: 3px; border: 1.5px solid var(--border-strong); border-radius: 99px; border-image: var(--nib-track); background: var(--surface-3); box-shadow: inset 0 2px 3px rgba(38, 28, 16, .12); transition: background-color .2s; }
i { display: block; width: 19px; height: 19px; border-radius: 50%; background: #fffdf7; box-shadow: 0 2px 0 var(--edge-3d), 0 1px 3px rgba(38, 28, 16, .3); transition: transform .34s var(--ease-spring), width .15s; }
[aria-checked='true'] .track { background: var(--pine); border-color: var(--pine-dark); border-image: var(--nib-track-on); }
[aria-checked='true'] i { transform: translateX(18px); }
.switch:active i { width: 25px; }
[aria-checked='true'].switch:active i { transform: translateX(15px); }
</style>
