<script setup lang="ts">
/** 竞价、加注、押注共用的操作条：加减、快捷筹码、确认与放弃。金额始终收在 min–max 之间。 */
import { Minus, Plus } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'

const props = withDefaults(defineProps<{
  min: number
  max: number
  step?: number
  /** 快捷金额：半池、满池、全下等；超出范围的不显示，两个数额相同只留第一个 */
  quick?: Array<{ label: string; value: number }>
  /** 确认按钮文案，{n} 换成当前金额 */
  confirm?: string
  /** 放弃、过牌、弃牌按钮的文案；不给就没有这个按钮 */
  pass?: string
  disabled?: boolean
  /** 只能放弃、不能出价时的说明 */
  blocked?: string
}>(), { step: 1, quick: () => [], confirm: '出 {n}' })
const emit = defineEmits<{ bid: [amount: number]; pass: [] }>()
const amount = defineModel<number>({ default: 0 })
const clamp = (n: number) => Math.min(props.max, Math.max(props.min, Math.round(n)))
const able = computed(() => props.max >= props.min && !props.blocked)
// 别人加价后下限变了，当前金额跟着抬到合法范围
watch(() => [props.min, props.max], () => { if (able.value) amount.value = clamp(amount.value) }, { immediate: true })
const chips = computed(() => { const seen = new Set<number>(); return props.quick.filter((q) => q.value >= props.min && q.value <= props.max && !seen.has(q.value) && !!seen.add(q.value)) })
function set(n: number) { const next = clamp(n); if (next !== amount.value) { amount.value = next; play('tick') } }
</script>

<template>
  <div class="bid-bar" role="group" aria-label="出价">
    <div v-if="able && chips.length" class="chips"><button v-for="q in chips" :key="q.label" type="button" class="chip" :aria-pressed="amount === q.value" :disabled="disabled" @click="set(q.value)">{{ q.label }}</button></div>
    <div v-if="able" class="amount">
      <button type="button" class="icon-button" aria-label="减少" :disabled="disabled || amount <= min" @click="set(amount - step)"><Minus :size="18" /></button>
      <b><RollingNumber :value="amount" :duration="160" /></b>
      <button type="button" class="icon-button" aria-label="增加" :disabled="disabled || amount >= max" @click="set(amount + step)"><Plus :size="18" /></button>
      <input v-if="max - min > step * 4" v-model.number="amount" type="range" :min="min" :max="max" :step="step" :disabled="disabled" aria-label="金额" />
    </div>
    <p v-else-if="blocked" class="blocked">{{ blocked }}</p>
    <div class="acts"><UiButton v-if="pass" :disabled="disabled" @click="emit('pass')">{{ pass }}</UiButton><UiButton v-if="able" variant="primary" :disabled="disabled" @click="emit('bid', clamp(amount))">{{ confirm.replace('{n}', String(amount)) }}</UiButton></div>
  </div>
</template>

<style scoped>
.bid-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 16px; }
.chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.amount { display: flex; align-items: center; gap: 6px; }
.amount b { min-width: 58px; color: var(--text-h); font-size: 24px; line-height: 1; text-align: center; }
.amount .icon-button { border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); } .icon-button:disabled { opacity: .35; }
.amount input { width: clamp(90px, 22vw, 190px); height: 40px; accent-color: var(--accent-solid); }
.blocked { font-size: 14px; }
.acts { display: flex; gap: 8px; }
.amount .icon-button, .amount input { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
