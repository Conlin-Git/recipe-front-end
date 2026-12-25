<script setup lang="ts">
/** 想去哪里读：能逐个点，也能按大区一次全选。电脑上铺在侧栏，手机上收进抽屉，两处共用。 */
const regions = defineModel<string[]>({ required: true })

const REGION_GROUPS = [
  ['华北', ['北京', '天津', '河北', '山西', '内蒙古']], ['东北', ['辽宁', '吉林', '黑龙江']], ['华东', ['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东']],
  ['华中', ['河南', '湖北', '湖南']], ['华南', ['广东', '广西', '海南']], ['西南', ['重庆', '四川', '贵州', '云南', '西藏']], ['西北', ['陕西', '甘肃', '青海', '宁夏', '新疆']],
] as const
function toggleRegion(name: string) {
  regions.value = regions.value.includes(name) ? regions.value.filter((r) => r !== name) : [...regions.value, name]
}
function toggleGroup(names: readonly string[]) {
  const all = names.every((n) => regions.value.includes(n))
  regions.value = all ? regions.value.filter((r) => !names.includes(r)) : [...new Set([...regions.value, ...names])]
}
</script>

<template>
  <div>
    <div v-for="[group, names] in REGION_GROUPS" :key="group" class="region">
      <button type="button" class="group" @click="toggleGroup(names)">{{ group }}</button>
      <div><button v-for="n in names" :key="n" type="button" class="chip" :aria-pressed="regions.includes(n)" @click="toggleRegion(n)">{{ n }}</button></div>
    </div>
  </div>
</template>

<style scoped>
.region { display: grid; grid-template-columns: 52px 1fr; align-items: start; gap: 8px; padding: 10px 0; }
.region > div { display: flex; flex-wrap: wrap; gap: 9px; }
.group { min-height: 36px; padding: 0; border: 0; background: none; color: var(--text); font-size: 13px; text-align: left; }
.region .chip { min-height: 36px; padding: 0 15px; } @media (pointer: coarse) { .region .chip { min-height: 40px; } }
/* 手机上五个一排，七个大区在抽屉里正好一屏 */
@media (max-width: 767px) {
  .region { grid-template-columns: 38px minmax(0, 1fr); padding: 5px 0; } .region > div { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px 6px; }
  .group { min-height: 40px; } .region .chip { justify-content: center; min-height: 40px; padding: 0; border-radius: 12px; border-image-width: 12px; }
}
@media (max-width: 767px) and (max-height: 690px) { .region { padding: 3px 0; } }
@media (max-width: 345px) { .region > div { gap: 8px 4px; } .region .chip { font-size: 12px; } }
</style>
