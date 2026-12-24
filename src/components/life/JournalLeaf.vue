<script setup lang="ts">
/**
 * 正在翻的那张纸：绕着书脊转过去，正面是翻走的那页，背面是翻过来的那页。
 * 折痕的暗处、弯起来受光的亮带、落在底下新页上的影子都跟着角度走。单页的手机本子背面只有纸。
 */
import type { Note } from '../../api/life'
import JournalNote from './JournalNote.vue'
import JournalPage from './JournalPage.vue'

defineProps<{ dir: 'next' | 'prev'; single: boolean; front: number; /** 0 是只有纸 */ back: number; notes: (page: number) => Note[]; ready: (page: number) => boolean; width: number; foot: number; mark: number }>()
</script>

<template>
  <div class="flip-stage" :class="[dir, { single }]" aria-hidden="true" inert>
    <i class="flip-shadow" />
    <div class="flip-leaf">
      <div v-for="(page, side) in { front, back }" :key="side" class="leaf-face" :class="side">
        <JournalPage v-if="page" class="face-page" :page="page" :count="notes(page).length" :ready="ready(page)" :marked="mark === page"><JournalNote v-for="n in notes(page)" :key="n.id" :note="n" :width="width" :foot="foot" plain /></JournalPage>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 透视要加在直接包着纸片的这一层：加在外面会被中间的裁切压平，只剩左右收窄，看不出立体 */
.flip-stage { --turn: .52s cubic-bezier(.32, .04, .22, 1) both; position: absolute; inset: 0; z-index: 32; perspective: 2100px; perspective-origin: 50% 42%; pointer-events: none; }
/* 单页的本子翻到书脊外面就看不见了 */
.single { clip-path: inset(-80px 0 -80px 0); }
.flip-leaf { position: absolute; top: 0; bottom: 0; width: 50%; transform-style: preserve-3d; will-change: transform; } .single .flip-leaf { left: 0; width: 100%; transform-origin: 0 50%; }
.next .flip-leaf { left: 50%; transform-origin: 0 50%; animation: leaf-next var(--turn); }
.prev:not(.single) .flip-leaf { left: 0; transform-origin: 100% 50%; animation: leaf-prev var(--turn); }
.prev.single .flip-leaf { animation: leaf-next var(--turn) reverse; animation-timing-function: cubic-bezier(.78, 0, .68, .96); }
@keyframes leaf-next { from { transform: rotateY(0); } to { transform: rotateY(-180deg); } }
@keyframes leaf-prev { from { transform: rotateY(0); } to { transform: rotateY(180deg); } }

.leaf-face { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(var(--book-dot) 1.15px, transparent 1.15px) 0 0 / 18px 18px, var(--book-paper); backface-visibility: hidden; -webkit-backface-visibility: hidden; } .back { transform: rotateY(180deg); } .single .back { background-color: var(--book-back); }
.face-page { height: 100%; }
/* 正面越翻越暗；背面先是一道弯起来的亮带，落平时淡掉 */
.leaf-face::after { content: ''; position: absolute; inset: 0; z-index: 2; }
.front::after { background: linear-gradient(90deg, rgba(40, 26, 12, .05), rgba(40, 26, 12, .3)); animation: fold-in var(--turn); } .prev:not(.single) .front::after { background: linear-gradient(270deg, rgba(40, 26, 12, .05), rgba(40, 26, 12, .3)); } .prev.single .front::after { animation-direction: reverse; }
.back::after { background: linear-gradient(90deg, rgba(40, 26, 12, .22), rgba(255, 252, 240, .55) 34%, rgba(255, 252, 240, .12) 58%, rgba(40, 26, 12, .12)); animation: fold-out var(--turn); } [data-theme='dark'] .back::after { background: linear-gradient(90deg, rgba(0, 0, 0, .34), rgba(255, 240, 214, .13) 34%, transparent 60%, rgba(0, 0, 0, .2)); }
@keyframes fold-in { from { opacity: 0; } 50%, to { opacity: 1; } }
@keyframes fold-out { from, 45% { opacity: 1; } to { opacity: 0; } }

/* 影子落在刚露出来的那页：纸竖起来时又宽又深，落平时收成一条 */
.flip-shadow { position: absolute; top: 0; bottom: 0; left: 50%; width: 50%; background: linear-gradient(90deg, rgba(35, 22, 10, .34), rgba(35, 22, 10, .1) 48%, transparent 86%); transform-origin: 0 50%; animation: flip-shade var(--turn); } .single .flip-shadow { left: 0; width: 100%; } .prev:not(.single) .flip-shadow { left: 0; background: linear-gradient(270deg, rgba(35, 22, 10, .34), rgba(35, 22, 10, .1) 48%, transparent 86%); transform-origin: 100% 50%; } .prev.single .flip-shadow { animation-direction: reverse; }
@keyframes flip-shade { from { opacity: .35; transform: none; } 45% { opacity: 1; transform: none; } to { opacity: 0; transform: scaleX(.14); } }
</style>
