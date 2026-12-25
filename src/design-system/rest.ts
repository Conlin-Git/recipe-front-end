/**
 * 看不见就停：循环动画滚出屏幕、或被弹窗盖住时暂停，省电也省重绘。
 *
 * 停哪些由 style.css 的「看不见就停」一节点名，只写循环的；进场、落子这类只放一次的不能停，停了会卡在半路。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

const covers = ref(0)
/** 有弹窗盖着页面 */
export const covered = computed(() => covers.value > 0)
/** 开着的弹窗，后开的在后面。每一项告诉返回键怎么关它；现在关不得的返回空，见 router/back.ts */
export type Layer = () => (() => void) | undefined
export const layers: Layer[] = []
/** 给弹窗用：打开期间算盖住页面，关闭或卸载时自动撤掉。给了 close 的，按返回键先关它 */
export function useCover(open: () => boolean, close: Layer = () => undefined) {
  watch(open, (now, _, onCleanup) => {
    if (!now) return
    // 每次打开都是新的一层，返回键认的是这一次
    const layer: Layer = () => close()
    covers.value++
    layers.push(layer)
    onCleanup(() => { covers.value--; layers.splice(layers.indexOf(layer), 1) })
  }, { immediate: true })
}
/** 给有循环动画的区块用：滚出屏幕时挂上 data-rest */
export function useRest(el: Ref<HTMLElement | null>) {
  let observer: IntersectionObserver | undefined
  onMounted(() => {
    if (!el.value || !('IntersectionObserver' in window)) return
    observer = new IntersectionObserver((entries) => { el.value?.toggleAttribute('data-rest', !entries.at(-1)!.isIntersecting) })
    observer.observe(el.value)
  })
  onBeforeUnmount(() => observer?.disconnect())
}
