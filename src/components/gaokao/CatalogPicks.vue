<script setup lang="ts">
/** 院校库的五个下拉：电脑上和搜索框排成一行，手机上收进抽屉并各带名字。两处共用，选项和行为不会走样。 */
import { computed } from 'vue'

export interface CatalogForm { province: string; track: string; year: number; batch: string; region: string; keywords: string }
const props = defineProps<{ form: CatalogForm; provinces: string[]; tracks: string[]; years: number[]; batches: string[]; regions: string[]; labelled?: boolean }>()
const same = (list: string[]) => list.map((value) => ({ value, text: value }))
const picks = computed(() => [
  { key: 'province' as const, name: '考生省份', list: same(props.provinces) },
  { key: 'track' as const, name: '科类', list: same(props.tracks) },
  { key: 'year' as const, name: '年份', list: [{ value: 0, text: '全部年份' }, ...props.years.map((value) => ({ value, text: `${value} 年` }))] },
  { key: 'batch' as const, name: '批次', list: [{ value: '', text: '全部批次' }, ...same(props.batches)] },
  { key: 'region' as const, name: '院校所在地', list: [{ value: '', text: '全国院校' }, ...same(props.regions)] },
])
</script>

<template>
  <label v-for="p in picks" :key="p.key" :class="{ bare: !labelled }"><span v-if="labelled" class="field-label">{{ p.name }}</span>
    <select v-model="form[p.key]" class="input" :aria-label="p.name"><option v-for="o in p.list" :key="o.value" :value="o.value">{{ o.text }}</option></select></label>
</template>

<style scoped>
.bare { display: contents; }
</style>
