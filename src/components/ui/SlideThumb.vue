<script setup lang="ts">
/**
 * 选中滑块：渲染在选中的那一项里，换项时从上一项的位置滑过来。
 * 只有一个横移动画，用浏览器自带的动画接口即可，不必为它在首屏加载整个动效库。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { reducedMotion, slideSpring } from '../../design-system/motion'

const el = ref<HTMLElement | null>(null)
/** 滑块 → 选项 → 选项组 */
const group = () => el.value?.parentElement?.parentElement ?? null
function measure() {
  const box = group()
  if (!el.value || !box) return null
  const own = el.value.getBoundingClientRect(), outer = box.getBoundingClientRect()
  return own.width ? { left: own.left - outer.left + box.scrollLeft, width: own.width } : null
}
onMounted(() => {
  const box = group(), now = measure(), before = box && places.get(box)
  if (!before || !now || reducedMotion() || (before.left === now.left && before.width === now.width)) return
  el.value!.animate(
    [{ transform: `translateX(${before.left - now.left}px)`, width: `${before.width}px` }, { transform: 'none', width: `${now.width}px` }],
    { duration: slideSpring.duration * 1000, easing: `cubic-bezier(${slideSpring.ease.join()})` },
  )
})
// 旧滑块先卸载、新滑块后挂载，位置经由所在的选项组交接
onBeforeUnmount(() => { const box = group(), now = measure(); if (box && now) places.set(box, now) })
</script>

<script lang="ts">
const places = new WeakMap<Element, { left: number; width: number }>()
</script>

<template><span ref="el" /></template>
