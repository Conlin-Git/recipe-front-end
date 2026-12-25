<script setup lang="ts">
/** 按钮：带实体底座，按下真的沉下去、底座收平。loading 时保留宽度，成功态可原地变绿勾。 */
import { Check, LoaderCircle } from 'lucide-vue-next'
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit'
  loading?: boolean
  done?: boolean
  disabled?: boolean
  block?: boolean
}>(), { variant: 'secondary', size: 'md', type: 'button' })
const inactive = computed(() => props.disabled || props.loading)
</script>

<template>
  <button :type="type" class="ui-button" :class="[variant, size, { block, done }]" :disabled="inactive" :aria-busy="loading || undefined">
    <Check v-if="done" :size="17" aria-hidden="true" />
    <LoaderCircle v-else-if="loading" class="spin" :size="17" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
.ui-button { --base: var(--edge-3d); --lift: 2.5px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 0 18px; border: 1.5px solid transparent; border-radius: 13px; border-image: var(--nib-ctl); font-size: 14px; font-weight: 700; line-height: 1.2; white-space: nowrap; user-select: none; box-shadow: 0 var(--lift) 0 var(--base); transition: transform .18s var(--ease-spring), box-shadow .14s, background-color .2s ease, border-color .2s ease, color .2s ease, opacity .2s; }
.sm { --lift: 2px; min-height: 36px; padding: 0 13px; font-size: 13px; border-radius: 10px; border-image: var(--nib-sm); }
.lg { --lift: 3px; min-height: 50px; padding: 0 24px; font-size: 15px; font-weight: 800; }
.block { width: 100%; }
.ui-button:active:enabled { transform: translateY(var(--lift)); box-shadow: 0 0 0 var(--base); }
.primary { --base: var(--accent-dark); border-image: var(--nib-on); background: var(--accent-solid); color: var(--on-accent); } .sm.primary { border-image-width: 10px; }
@media (hover: hover) { .ui-button:hover:enabled:not(:active) { transform: translateY(-1px); } .primary:hover:enabled { filter: brightness(1.05); } .secondary:hover:enabled { background: var(--surface-2); } .ghost:hover:enabled { background: var(--surface-2); color: var(--text-h); } .danger:hover:enabled { background: color-mix(in srgb, var(--danger) 9%, var(--surface)); } }
.secondary { background: var(--surface); border-color: var(--border-strong); color: var(--text-h); }
.ghost { border-image-source: none; background: transparent; color: var(--text); box-shadow: none; }
.danger { border-image-source: var(--pen-ctl-bad, none); --base: color-mix(in srgb, var(--danger) 45%, var(--edge-3d)); background: var(--surface); border-color: color-mix(in srgb, var(--danger) 45%, transparent); color: var(--danger); }
.done { border-image-source: none; --base: color-mix(in srgb, var(--pine) 40%, var(--edge-3d)); background: var(--pine-soft); color: var(--pine); border-color: transparent; }
.ui-button:disabled:not(.done) { opacity: .5; }
.spin { animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
@media (pointer: coarse) { .ui-button { min-height: 46px; } .sm { min-height: 40px; } }
</style>
