<script setup lang="ts">
/** 院校库的五个下拉：电脑上和搜索框排成一行，手机上收进抽屉并各带名字。两处共用，选项和行为不会走样。 */
import { computed } from 'vue'
import UiSelect from '../ui/UiSelect.vue'

export interface CatalogForm { province: string; track: string; year: number; batch: string; region: string; keywords: string }
const props = defineProps<{ form: CatalogForm; provinces: string[]; tracks: string[]; years: number[]; batches: string[]; regions: string[]; labelled?: boolean }>()
const same = (list: string[]) => list.map((value) => ({ value, label: value }))
const picks = computed(() => [
  { key: 'province' as const, name: '考生省份', list: same(props.provinces) },
  { key: 'track' as const, name: '科类', list: same(props.tracks) },
  { key: 'year' as const, name: '年份', list: [{ value: 0, label: '全部年份' }, ...props.years.map((value) => ({ value, label: `${value} 年` }))] },
  { key: 'batch' as const, name: '批次', list: [{ value: '', label: '全部批次' }, ...same(props.batches)] },
  { key: 'region' as const, name: '院校所在地', list: [{ value: '', label: '全国院校' }, ...same(props.regions)] },
])
</script>

<template>
  <div v-for="p in picks" :key="p.key" :class="{ bare: !labelled }"><span v-if="labelled" class="field-label" aria-hidden="true">{{ p.name }}</span>
    <UiSelect :model-value="form[p.key]" :label="p.name" :options="p.list" @update:model-value="Object.assign(form, { [p.key]: $event })" /></div>
</template>

<style scoped>
.bare { display: contents; }
</style>
