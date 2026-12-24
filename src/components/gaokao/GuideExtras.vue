<script setup lang="ts">
/** 批次、参考年份、关键词。电脑上在表单里展开，手机上收进抽屉；抽屉挂在表单外面，用 form 指回去，回车才能照样提交。 */
defineProps<{ batches: string[]; years: number[]; form?: string }>()
const batch = defineModel<string>('batch', { required: true })
const year = defineModel<number>('year', { required: true })
const keywords = defineModel<string>('keywords', { required: true })
</script>

<template>
  <div class="extras">
    <label><span class="field-label">批次</span><select v-model="batch" class="input"><option v-for="b in batches" :key="b">{{ b }}</option></select></label>
    <label><span class="field-label">参考哪一年的投档线</span><select v-model.number="year" class="input"><option v-for="y in years" :key="y" :value="y">{{ y }} 年</option></select></label>
    <label class="wide"><span class="field-label">院校或专业关键词</span><input v-model="keywords" class="input" maxlength="40" placeholder="例如 师范、计算机" :form="form" /></label>
  </div>
</template>

<style scoped>
.extras { display: grid; grid-template-columns: 1fr 1fr; gap: 13px; }
.wide { grid-column: 1 / -1; }
</style>
