<script setup lang="ts">
/** 404：方糖举着放大镜在桌底找飞走的纸条。 */
import { useRouter } from 'vue-router'
import EmptyState from '../components/ui/EmptyState.vue'
import UiButton from '../components/ui/UiButton.vue'
const router = useRouter()
</script>
<template>
  <div class="page">
    <EmptyState mood="search" title="这张纸条不知道飞哪儿去了" description="链接可能已经失效，或者地址输错了。方糖正在桌底帮你找。">
      <template #scene><svg class="slip" viewBox="0 0 40 30" aria-hidden="true"><path d="M4 6 34 3l3 20-30 4Z" fill="#ffe484" stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" /><path d="M10 12l18-2M11 18l13-1.500" stroke="#8f5c0d" stroke-width="1.8" stroke-linecap="round" /></svg></template>
      <UiButton variant="primary" @click="router.push('/')">回到客厅</UiButton><UiButton @click="router.push('/games')">去开桌</UiButton>
    </EmptyState>
  </div>
</template>
<style scoped>
.slip { position: absolute; right: -58px; top: 2px; width: 38px; animation: drift 3.4s ease-in-out infinite; }
@keyframes drift { 0%, 100% { transform: rotate(-8deg); } 50% { transform: translate(9px, -11px) rotate(12deg); } }
</style>
