<script setup lang="ts">
/** 「提示一步」：给推荐目标套上脉冲描边，底部说明推荐理由。不挡操作，几秒后自动消失。 */
import { Lightbulb } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Explained } from '../../games/core/registry'

const props = defineProps<{ hint: Explained; root: HTMLElement | null }>()
const emit = defineEmits<{ close: [] }>()
interface Box { left: string; top: string; width: string; height: string }
const boxes = ref<Box[]>([])
/** 推荐目标就在底部时，说明移到上方，别盖住它 */
const high = ref(false)
function measure() {
  let low = 0
  boxes.value = (props.hint.targets ?? []).flatMap((target): Box[] => {
    const selector = typeof target === 'string' ? target : target.in
    const el = [...(props.root?.querySelectorAll(selector) ?? [])].find((x) => x.getBoundingClientRect().width > 2)
    if (!el) return []
    const r = el.getBoundingClientRect()
    const area = typeof target === 'string' ? { x: 0, y: 0, w: 1, h: 1 } : target
    low = Math.max(low, r.top + r.height * (area.y + area.h))
    return [{ left: `${r.left + r.width * area.x - 5}px`, top: `${r.top + r.height * area.y - 5}px`, width: `${r.width * area.w + 10}px`, height: `${r.height * area.h + 10}px` }]
  })
  high.value = low > innerHeight - 110
}
let timer: ReturnType<typeof setTimeout> | undefined
let tracker: ReturnType<typeof setInterval> | undefined
onMounted(() => { measure(); tracker = setInterval(measure, 200); timer = setTimeout(() => emit('close'), 8000) })
onBeforeUnmount(() => { clearTimeout(timer); clearInterval(tracker) })
</script>

<template>
  <Teleport to="body">
    <div class="hint-layer"><i v-for="(box, i) in boxes" :key="i" class="ring" :style="box" /><p class="why" :class="{ high }" role="status"><Lightbulb :size="18" /><span><b>建议{{ hint.text }}</b><small v-if="hint.why">{{ hint.why }}</small></span></p></div>
  </Teleport>
</template>

<style scoped>
.hint-layer { position: fixed; z-index: 80; inset: 0; pointer-events: none; }
.ring { position: absolute; border: 3px solid var(--accent); border-radius: 13px; animation: pulse 1.1s ease-in-out infinite alternate; }
@keyframes pulse { from { box-shadow: 0 0 0 0 var(--accent-border), 0 0 6px var(--accent-border); } to { box-shadow: 0 0 0 7px var(--accent-bg), 0 0 22px var(--accent-border); } }
.why { position: absolute; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); display: flex; align-items: flex-start; gap: 11px; width: max-content; max-width: min(460px, calc(100vw - 24px)); padding: 12px 18px; border: 1px solid var(--accent-border); border-radius: 16px; background: var(--glass); color: var(--text-h); box-shadow: var(--shadow-3); backdrop-filter: blur(16px); translate: -50% 0; animation: rise .34s var(--ease-spring); }
.why svg { flex: none; margin-top: 2px; color: var(--warning); } .why b { display: block; font-size: 14.5px; line-height: 1.5; } .why small { font-size: 13px; line-height: 1.55; color: var(--text); }
.high { top: calc(var(--nav-h) + var(--safe-t) + 58px); bottom: auto; }
@keyframes rise { from { opacity: 0; transform: translateY(16px); } }
</style>
