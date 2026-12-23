<script setup lang="ts">
/**
 * 可替换素材位：public/game-assets 里有这张图就淡入显示，没有或加载失败时显示 fallback 插槽里的矢量图。
 * svg 为真时渲染成 <image>，用在 <svg> 内部；尺寸与位置由外面传属性。
 */
import { ref, watch } from 'vue'
import { assetUrl } from '../../utils/gameAssets'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ src: string; alt?: string; svg?: boolean }>(), { alt: '' })
/** 加载成功后才有值；始终只渲染一个根节点，外层的 scoped 样式才能作用到图片上 */
const ready = ref('')
watch(() => assetUrl(props.src), (url) => {
  ready.value = ''
  if (!url) return
  const probe = new Image()
  probe.onload = () => { if (assetUrl(props.src) === url) ready.value = url }
  probe.src = url
}, { immediate: true })
</script>

<template>
  <image v-if="ready && svg" v-bind="$attrs" :href="ready" class="asset" preserveAspectRatio="xMidYMid slice" />
  <img v-else-if="ready" v-bind="$attrs" :src="ready" :alt="alt" class="asset" draggable="false" />
  <slot v-else name="fallback" />
</template>

<style scoped>
.asset { animation: appear .35s var(--ease-out); }
@keyframes appear { from { opacity: 0; } }
</style>
