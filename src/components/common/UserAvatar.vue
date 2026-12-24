<script setup lang="ts">
/**
 * 统一头像组件：有 avatar_url 显示图片，否则用户显示默认图标、助手显示桌灵方糖。
 */
import { UserRound } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import MascotFigure from '../mascot/MascotFigure.vue'

const props = withDefaults(
  defineProps<{
    role?: 'user' | 'assistant'
    avatarUrl?: string | null
    size?: number
  }>(),
  { role: 'assistant', avatarUrl: null, size: 36 },
)

const showImage = computed(() => props.role === 'user' && !!props.avatarUrl)
const imageFailed = ref(false)

watch(() => props.avatarUrl, () => {
  imageFailed.value = false
})

function handleImageError() {
  imageFailed.value = true
}

// size 按 px 数值传入，内部换算成 rem（根字号 16px）
const sizeRem = computed(() => `${props.size / 16}rem`)
</script>

<template>
  <div class="avatar" :class="role" :style="{ width: sizeRem, height: sizeRem }">
    <img
      v-if="showImage && !imageFailed"
      :src="avatarUrl!"
      alt="用户头像"
      class="avatar-img"
      @error="handleImageError"
    />
    <MascotFigure v-else-if="role === 'assistant'" :size="size" still />
    <UserRound v-else :size="Math.round(size * 0.55)" aria-hidden="true" />
  </div>
</template>

<style scoped>
.avatar { flex-shrink: 0; display: grid; place-items: center; overflow: hidden; border-radius: 50%; background: var(--surface-3); color: var(--text); }
.avatar.assistant { overflow: visible; border-radius: 0; background: none; }
.avatar-img { width: 100%; height: 100%; object-fit: cover; }
</style>
