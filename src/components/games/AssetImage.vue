<script lang="ts">
/** 本次打开页面后成功加载过的图，所有素材位共用 */
const loadedUrls = new Set<string>()
</script>

<script setup lang="ts">
/**
 * 可替换素材位：public/game-assets 里有这张图就淡入显示，没有或加载失败时显示 fallback 插槽里的矢量图。
 * 加载过的图再次挂载时直接显示，不再先闪一帧矢量图，也不重复淡入。
 * svg 为真时渲染成 <image>，用在 <svg> 内部；尺寸与位置由外面传属性。
 */
import { ref, watch } from 'vue'
import { assetUrl } from '../../utils/gameAssets'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ src: string; alt?: string; svg?: boolean }>(), { alt: '' })
/** 加载成功后才有值；始终只渲染一个根节点，外层的 scoped 样式才能作用到图片上 */
const ready = ref('')
/** 刚下载完的图才淡入 */
const fresh = ref(false)
watch(() => assetUrl(props.src), (url) => {
  fresh.value = false
  ready.value = url && loadedUrls.has(url) ? url : ''
  if (!url || ready.value) return
  const probe = new Image()
  probe.onload = () => {
    loadedUrls.add(url)
    if (assetUrl(props.src) === url) { fresh.value = true; ready.value = url }
  }
  probe.src = url
}, { immediate: true })
/** 浏览器清掉了缓存、重新取又失败：退回矢量图 */
function lost() { loadedUrls.delete(ready.value); ready.value = '' }
</script>

<template>
  <image v-if="ready && svg" v-bind="$attrs" :href="ready" class="asset" :class="{ 'asset-fresh': fresh }" preserveAspectRatio="xMidYMid slice" @animationend="fresh = false" @error="lost" />
  <img v-else-if="ready" v-bind="$attrs" :src="ready" :alt="alt" class="asset" :class="{ 'asset-fresh': fresh }" draggable="false" @animationend="fresh = false" @error="lost" />
  <slot v-else name="fallback" />
</template>

<style scoped>
.asset-fresh { animation: appear .35s var(--ease-out); }
@keyframes appear { from { opacity: 0; } }
</style>
