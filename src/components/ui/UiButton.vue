<script setup lang="ts">
/** 按钮：悬停微浮 1px，按压缩到 0.955 后弹回。loading 时保留宽度，成功态可原地变绿勾。 */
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
.ui-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 42px; padding: 0 17px; border: 1px solid transparent; border-radius: 12px; font-size: 14px; font-weight: 550; white-space: nowrap; user-select: none; transition: transform .28s var(--ease-spring), background-color .2s ease, border-color .2s ease, color .2s ease, box-shadow .25s ease, opacity .2s; }
.sm { min-height: 34px; padding: 0 12px; font-size: 13px; border-radius: 10px; }
.lg { min-height: 48px; padding: 0 22px; font-size: 15px; }
.block { width: 100%; }
@media (hover: hover) { .ui-button:hover:enabled { transform: translateY(-1px); } }
.ui-button:active:enabled { transform: scale(.955); }
.primary { background: var(--accent-solid); color: var(--on-accent); box-shadow: 0 6px 16px -8px var(--accent-solid); }
.primary:hover:enabled { box-shadow: 0 10px 22px -8px var(--accent-solid); }
.secondary { background: var(--surface); border-color: var(--border-strong); color: var(--text-h); }
.secondary:hover:enabled { background: var(--surface-2); }
.ghost { background: transparent; color: var(--text); }
.ghost:hover:enabled { background: var(--surface-2); color: var(--text-h); }
.danger { background: transparent; border-color: color-mix(in srgb, var(--danger) 40%, transparent); color: var(--danger); }
.danger:hover:enabled { background: color-mix(in srgb, var(--danger) 10%, transparent); }
.done { background: var(--emerald-bg); color: var(--emerald); border-color: transparent; box-shadow: none; }
.ui-button:disabled:not(.done) { opacity: .5; box-shadow: none; }
.spin { animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
@media (pointer: coarse) { .ui-button { min-height: 44px; } .sm { min-height: 36px; } }
</style>
