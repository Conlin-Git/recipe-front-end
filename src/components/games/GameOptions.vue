<script setup lang="ts">
import type { OptionField } from '../../games/core/types'
import UiSwitch from '../ui/UiSwitch.vue'

defineProps<{ fields: OptionField[]; disabled?: boolean; /** 联机、而且这款游戏有公共区域时，多一条「看得见对面的手」 */ hands?: boolean }>()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = defineModel<Record<string, any>>({ required: true })
const set = (key: string, value: unknown) => { model.value = Object.assign(model.value, { [key]: value }) }
function parse(field: OptionField, raw: string) { return field.choices?.find((c) => String(c.value) === raw)?.value ?? raw }
</script>

<template>
  <div class="options">
    <template v-for="f in fields" :key="f.key">
      <UiSwitch v-if="f.type === 'switch'" :model-value="!!model[f.key]" :label="f.label" :description="f.hint" :disabled="disabled" @update:model-value="set(f.key, $event)" />
      <label v-else class="row"><span>{{ f.label }}<small v-if="f.hint">{{ f.hint }}</small></span>
        <select class="input" :value="String(model[f.key])" :disabled="disabled" @change="set(f.key, parse(f, ($event.target as HTMLSelectElement).value))"><option v-for="c in f.choices" :key="c.value" :value="String(c.value)">{{ c.label }}</option></select></label>
    </template>
    <UiSwitch v-if="hands" :model-value="model.hands !== false" label="看得见对面的手" description="只看得到手停在公共区域的哪里，手牌不会露出去" :disabled="disabled" @update:model-value="set('hands', $event)" />
  </div>
</template>

<style scoped>
.options { display: grid; gap: 16px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 15px; color: var(--text-h); }
.row small { display: block; font-size: 13px; color: var(--text); }
.row .input { width: auto; min-width: 128px; max-width: 60%; }
</style>
