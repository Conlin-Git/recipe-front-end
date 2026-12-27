<script setup lang="ts">
import { computed, ref } from 'vue'
import { normalizeRoomOptions } from '../../games/core/extensions'
import { visibleOptions, type OptionField } from '../../games/core/types'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiSelect from '../ui/UiSelect.vue'
import UiSwitch from '../ui/UiSwitch.vue'

const props = defineProps<{
  fields: OptionField[]
  disabled?: boolean
  /** 联机且有公共区域时才显示，德州扑克的 hands 数字是手数。 */
  hands?: boolean
  kind?: string
  /** 弹窗中按基础玩法和扩展分组，行内模式只展示传入字段。 */
  panel?: boolean
  summary?: string
}>()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model = defineModel<Record<string, any>>({ required: true })
const extra = (f: OptionField) => /^x[A-Z]/.test(f.key)
const valueOf = (f: OptionField) => model.value[f.key] ?? (extra(f) ? (f.type === 'switch' ? false : 0) : undefined)
const long = (f: OptionField) => f.choices?.length === 2 && f.choices[0]!.label.length + f.choices[1]!.label.length > 12
const changed = ref('')
const groups = computed(() => {
  const normal = visibleOptions(props.fields.filter(f => !extra(f)), model.value)
  const extensions = props.fields.filter(extra)
  const split = !!props.panel && extensions.length > 0
  const rows = [{ title: split ? '基础玩法' : '', items: normal, hands: props.hands }]
  if (split) rows.push({ title: '扩展玩法', items: extensions, hands: false })
  else normal.push(...extensions)
  return rows
})
// 只用引擎的同一份约束判断可用性。禁用时保留解释，切换父项不保留失效的扩展开关。
const blocked = computed(() => {
  const result = new Set<string>()
  for (const f of props.fields.filter(extra)) {
    const candidate = f.type === 'switch' ? true : f.choices?.find(c => c.value !== 0)?.value
    if (!visibleOptions([f], model.value).length || (props.kind && !normalizeRoomOptions(props.kind, { ...model.value, [f.key]: candidate })[f.key])) result.add(f.key)
  }
  return result
})
const hint = (f: OptionField) => blocked.value.has(f.key) ? '暂不可用 · ' + (f.hint || '请先调整关联房规') : f.hint
function set(key: string, value: unknown) {
  if (props.disabled || blocked.value.has(key)) return
  const options = props.kind ? { ...model.value } : model.value
  options[key] = value
  changed.value = ''
  if (props.kind) {
    const active = normalizeRoomOptions(props.kind, options)
    const reset = props.fields.filter(f => extra(f) && options[f.key] && !active[f.key])
    for (const f of reset) delete options[f.key]
    if (reset.length) changed.value = '已随房规关闭「' + reset.map(f => f.label).join('、') + '」'
  }
  model.value = options
}
</script>

<template>
  <div class="options" :class="{ panel, split: groups.length === 2 }">
    <section v-for="group in groups" :key="group.title" class="option-list">
      <h3 v-if="group.title">{{ group.title }}</h3>
      <p v-if="!group.items.length && !group.hands && summary" class="summary">{{ summary }}</p>
      <p v-if="group === groups[1] && changed" role="status" class="notice">{{ changed }}</p>
      <template v-for="f in group.items" :key="f.key">
        <UiSwitch v-if="f.type === 'switch'" :data-option="f.key" :model-value="!!valueOf(f)" :label="f.label" :description="hint(f)" :disabled="disabled || blocked.has(f.key)" @update:model-value="set(f.key, $event)" />
        <div v-else class="row" :data-option="f.key" :class="{ long: long(f) }"><span>{{ f.label }}<small v-if="hint(f)">{{ hint(f) }}</small></span>
          <SegmentedControl v-if="f.choices?.length === 2" :model-value="valueOf(f)" small :block="long(f)" :label="f.label" :options="f.choices.map((c) => ({ ...c, disabled: disabled || blocked.has(f.key) }))" @update:model-value="set(f.key, $event)" />
          <UiSelect v-else :model-value="valueOf(f)" :label="f.label" :options="f.choices ?? []" :disabled="disabled || blocked.has(f.key)" @update:model-value="set(f.key, $event)" /></div>
      </template>
      <UiSwitch v-if="group.hands" data-option="hands" :model-value="model.hands !== false" label="看得见对面的手" description="只看得到手停在公共区域的哪里，手牌不会露出去" :disabled="disabled" @update:model-value="set('hands', $event)" />
    </section>
  </div>
</template>

<style scoped>
.options, .option-list { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 16px; min-width: 0; }
.options { align-items: start; }
.option-list { overflow-wrap: anywhere; }
.option-list h3 { color: var(--text-h); padding-bottom: 6px; border-bottom: 1px dashed var(--border-strong); }
.option-list + .option-list h3, .notice { color: var(--accent); }
.summary { color: var(--text); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 15px; color: var(--text-h); }
.row small { display: block; font-size: 13px; color: var(--text); }
.row > span { min-width: 0; } .row > :last-child { flex: none; } .long { flex-direction: column; align-items: stretch; gap: 9px; } .row .ui-select { min-width: 128px; max-width: 60%; }
@media (orientation: landscape) and (min-width: 720px), (orientation: landscape) and (max-height: 500px) {
  .split { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
  .panel .row { flex-direction: column; align-items: stretch; gap: 5px; }
  .panel .row .ui-select { max-width: 100%; min-width: 0; }
  .panel:not(.split) .option-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .panel .row :deep(.segmented button) { flex: 1; }
}
@media (orientation: landscape) and (max-height: 500px) {
  .panel { gap: clamp(8px, 3vmin, 16px); }
  .option-list { gap: clamp(4px, 1.5vmin, 8px); }
  .option-list h3 { padding-bottom: 3px; }
  .option-list :deep(.switch) { gap: 6px; padding-block: 3px; }
  .option-list h3, .row, .option-list :deep(.copy b) { font-size: clamp(13px, 4vmin, 15px); }
  .summary, .notice, .row small, .option-list :deep(.copy small) { font-size: clamp(12px, 3.5vmin, 13px); line-height: 1.4; }
  .option-list :deep(.segmented button) { padding-inline: 8px; }
}
</style>
