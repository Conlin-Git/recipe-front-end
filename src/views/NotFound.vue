<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import EmptyState from '../components/ui/EmptyState.vue'
import UiButton from '../components/ui/UiButton.vue'
const router = useRouter()
</script>
<template>
  <div class="page"><EmptyState :icon="Compass" title="这里什么也没有" description="链接可能已失效，或者地址输错了。"><UiButton variant="primary" @click="router.push('/')">回到首页</UiButton></EmptyState></div>
</template>
