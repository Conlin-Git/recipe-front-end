<script setup lang="ts">
/** 主按钮：motion-v 弹簧按压。loading 时保留宽度，成功态可原地变绿勾。 */
import { Check, LoaderCircle } from 'lucide-vue-next'
import { motion } from 'motion-v'
import { computed } from 'vue'
import { spring } from '../../design-system/motion'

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
  <motion.button
    :type="type"
    class="ui-button"
    :class="[variant, size, { block, done }]"
    :disabled="inactive"
    :aria-busy="loading || undefined"
    :while-press="inactive ? undefined : { scale: 0.95 }"
    :transition="spring"
  >
    <Check v-if="done" :size="17" aria-hidden="true" />
    <LoaderCircle v-else-if="loading" class="spin" :size="17" aria-hidden="true" />
    <slot />
  </motion.button>
</template>

<style scoped>
.ui-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 1px solid transparent; border-radius: var(--radius-ctl); font-size: 15px; font-weight: 550; white-space: nowrap; transition: background-color .15s, border-color .15s, color .15s, opacity .15s; user-select: none; }
.sm { min-height: 36px; padding: 0 13px; font-size: 14px; border-radius: 10px; }
.lg { min-height: 52px; padding: 0 26px; font-size: 16px; border-radius: 14px; }
.block { width: 100%; }
.primary { background: var(--accent); color: var(--on-accent); }
.primary:hover:enabled { background: var(--accent-strong); }
.secondary { background: var(--surface); border-color: var(--border); color: var(--text-h); }
.secondary:hover:enabled { border-color: var(--border-strong); background: var(--surface-2); }
.ghost { background: transparent; color: var(--text); }
.ghost:hover:enabled { background: var(--surface-3); color: var(--text-h); }
.danger { background: transparent; border-color: color-mix(in srgb, var(--danger) 40%, transparent); color: var(--danger); }
.danger:hover:enabled { background: color-mix(in srgb, var(--danger) 10%, transparent); }
.done { background: var(--success); color: var(--surface); border-color: transparent; }
.ui-button:disabled:not(.done) { opacity: .5; }
.spin { animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
</style>
