<script setup lang="ts">
import { visibleOptions, type OptionField } from '../../games/core/types'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiSelect from '../ui/UiSelect.vue'
import UiSwitch from '../ui/UiSwitch.vue'

defineProps<{ fields: OptionField[]; disabled?: boolean; /** 联机、而且这款游戏有公共区域时，多一条「看得见对面的手」 */ hands?: boolean }>()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = defineModel<Record<string, any>>({ required: true })
/** 两个选项的字加起来太多，就另起一行放，不挤左边的说明 */
const long = (f: OptionField) => f.choices?.length === 2 && f.choices[0]!.label.length + f.choices[1]!.label.length > 12
const set = (key: string, value: unknown) => { model.value = Object.assign(model.value, { [key]: value }) }
</script>

<template>
  <div class="options">
    <template v-for="f in visibleOptions(fields, model)" :key="f.key">
      <UiSwitch v-if="f.type === 'switch'" :model-value="!!model[f.key]" :label="f.label" :description="f.hint" :disabled="disabled" @update:model-value="set(f.key, $event)" />
      <div v-else class="row" :class="{ long: long(f) }"><span>{{ f.label }}<small v-if="f.hint">{{ f.hint }}</small></span>
        <!-- 只有两个选项的直接摆出来，少点一下 -->
        <SegmentedControl v-if="f.choices?.length === 2" :model-value="model[f.key]" small :block="long(f)" :label="f.label" :options="f.choices.map((c) => ({ ...c, disabled }))" @update:model-value="set(f.key, $event)" />
        <UiSelect v-else :model-value="model[f.key]" :label="f.label" :options="f.choices ?? []" :disabled="disabled" @update:model-value="set(f.key, $event)" /></div>
    </template>
    <UiSwitch v-if="hands" :model-value="model.hands !== false" label="看得见对面的手" description="只看得到手停在公共区域的哪里，手牌不会露出去" :disabled="disabled" @update:model-value="set('hands', $event)" />
  </div>
</template>

<style scoped>
.options { display: grid; gap: 16px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 15px; color: var(--text-h); }
.row small { display: block; font-size: 13px; color: var(--text); }
.row > span { min-width: 0; } .row > :last-child { flex: none; } .long { flex-direction: column; align-items: stretch; gap: 9px; } .row .ui-select { min-width: 128px; max-width: 60%; }
</style>
