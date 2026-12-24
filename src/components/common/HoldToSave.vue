<script setup lang="ts">
/** 微信里保存图片：网页下载不管用，把图摊开，长按就能存或直接转发。 */
import BaseDialog from './BaseDialog.vue'

defineProps<{ picture: { src: string; name: string } }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <BaseDialog open title="长按图片保存" @close="emit('close')">
    <img class="pic" :src="picture.src" :alt="picture.name" />
    <p class="tip">按住图片，选「保存图片」或「发送给朋友」。</p>
  </BaseDialog>
</template>

<style scoped>
/* 明确允许长按菜单，免得以后被全局样式关掉 */
.pic { max-width: 100%; max-height: 62dvh; margin-inline: auto; border-radius: 12px; -webkit-touch-callout: default; -webkit-user-select: auto; user-select: auto; }
.tip { margin-top: 12px; font-size: 13px; text-align: center; }
</style>
