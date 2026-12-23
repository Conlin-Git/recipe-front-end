<script setup lang="ts">
import { ArrowLeftRight, Calculator, ListOrdered, School, Search } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useVolunteerStore } from '../../stores/volunteer'

defineProps<{ title: string; lead?: string }>()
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
  <header class="head">
    <div class="text"><h1 class="page-title">{{ title }}</h1><p v-if="lead" class="page-lead">{{ lead }}</p></div>
    <nav ref="bar" aria-label="高考工具">
      <RouterLink v-for="tab in tabs" :key="tab.to" :to="tab.to" class="chip" :class="{ on: tab.match.includes(String(route.name)) }" :aria-current="tab.match.includes(String(route.name)) ? 'page' : undefined">
        <component :is="tab.icon" :size="15" />{{ tab.label }}<b v-if="tab.to.endsWith('volunteer') && volunteer.items.length" class="num">{{ volunteer.items.length }}</b>
      </RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px 28px; margin-bottom: 28px; }
nav { position: relative; display: flex; gap: 10px; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
nav::-webkit-scrollbar { display: none; }
.chip { text-decoration: none; }
b { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; line-height: 18px; text-align: center; }
@media (max-width: 767px) { .head { margin-bottom: 22px; } nav { margin-inline: -14px; padding-inline: 14px; } .page-lead { font-size: 14px; } }
</style>
