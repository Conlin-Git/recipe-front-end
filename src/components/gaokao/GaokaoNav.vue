<script setup lang="ts">
import { ArrowLeftRight, Calculator, ListOrdered, School, Search } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useVolunteerStore } from '../../stores/volunteer'

/** fit：所在页面在手机上一屏放完，标题区收紧一档 */
defineProps<{ title: string; lead?: string; fit?: boolean }>()
const route = useRoute()
const volunteer = useVolunteerStore()
const tabs = [
  { to: '/gaokao', label: '查志愿', icon: Search, match: ['gaokao', 'gaokao-result'] },
  { to: '/gaokao/convert', label: '分数换算', icon: Calculator, match: ['gaokao-convert'] },
  { to: '/gaokao/volunteer', label: '志愿表', icon: ListOrdered, match: ['gaokao-volunteer'] },
  { to: '/gaokao/catalog', label: '院校库', icon: School, match: ['gaokao-catalog', 'gaokao-school'] },
  { to: '/gaokao/compare', label: '院校对比', icon: ArrowLeftRight, match: ['gaokao-compare'] },
]
const bar = ref<HTMLElement | null>(null)
// 手机上标签横向滚动，进入页面时把当前标签带进视野
onMounted(() => {
  const el = bar.value, on = el?.querySelector<HTMLElement>('.on')
  if (el && on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
})
</script>

<template>
  <header class="head" :class="{ fit }">
    <div class="text"><h1 class="page-title">{{ title }}</h1><p v-if="lead" class="page-lead">{{ lead }}</p></div>
    <nav ref="bar" aria-label="高考工具">
      <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="chip" :class="{ on: tab.match.includes(String(route.name)) }" :aria-current="tab.match.includes(String(route.name)) ? 'page' : undefined">
        <component :is="tab.icon" :size="15" />{{ tab.label }}<b v-if="tab.to.endsWith('volunteer') && volunteer.items.length" class="num">{{ volunteer.items.length }}</b>
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px 24px; margin-bottom: 18px; }
nav { position: relative; display: flex; gap: 7px; padding: 2px 0 4px; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
nav::-webkit-scrollbar { display: none; }
.chip { text-decoration: none; }
b { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; line-height: 18px; text-align: center; }
@media (max-width: 767px) { .head { margin-bottom: 14px; } nav { margin-inline: -15px; padding-inline: 15px; } }
@media (max-width: 767px) and (min-height: 600px) {
  .fit { --side: 15px; flex: none; flex-wrap: nowrap; flex-direction: column; align-items: stretch; gap: 9px; margin-bottom: 9px; }
  .fit nav { max-width: none; margin-inline: calc(-1 * var(--side)); padding-inline: var(--side); }
}
@media (max-width: 375px) and (min-height: 600px) { .fit { --side: 12px; } }
/* 矮屏把高度让给正文：标题只留给读屏，亮着的那枚标签就是页名。标签条升到最上面，右边给垂下来的灯绳留出位置 */
@media (max-width: 767px) and (min-height: 600px) and (max-height: 699px) {
  .fit .text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .fit nav { margin-right: 7px; padding-right: 20px; -webkit-mask-image: linear-gradient(to left, transparent, #000 20px); mask-image: linear-gradient(to left, transparent, #000 20px); }
}
</style>
