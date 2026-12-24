<script setup lang="ts">
/** 别人的场地：对手、观战和复盘共用。尺寸跟着父容器走，内容变了才重画。 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Active, Board } from './board'
import { Stage } from './render'

const props = defineProps<{ board: Board; piece?: Active | null; incoming?: number; dead?: boolean; label: string }>()
const box = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let stage: Stage | null = null
let observer: ResizeObserver | null = null
function paint() {
  if (props.dead) stage?.die(0); else stage?.reset()
  stage?.paint(1e6, { board: props.board, piece: props.piece ?? null, ghost: 99, lock: 0, incoming: props.incoming ?? 0, ripe: props.incoming ?? 0 })
}
onMounted(() => {
  stage = new Stage(canvas.value!, true)
  observer = new ResizeObserver(([e]) => { stage?.resize(Stage.fit(e!.contentRect.width, e!.contentRect.height, true)); paint() })
  observer.observe(box.value!)
})
watch(() => [props.board, props.piece, props.incoming, props.dead], paint)
onBeforeUnmount(() => observer?.disconnect())
</script>

<template><div ref="box" class="mini"><canvas ref="canvas" role="img" :aria-label="label" /></div></template>

<style scoped>
/* 留 4px 给木框：外层会裁切溢出，框画在外面会缺边 */
.mini { position: relative; min-width: 0; min-height: 0; padding: 4px; }
canvas { position: absolute; top: 4px; left: 50%; max-width: none; border-radius: 3px; transform: translateX(-50%); box-shadow: 0 0 0 1px var(--ink), 0 0 0 3px var(--wood-mid), 0 0 0 4px var(--ink); }
[data-theme='dark'] canvas { box-shadow: 0 0 0 1px #0d0b09, 0 0 0 3px var(--wood-dark), 0 0 0 4px #0d0b09; }
</style>
