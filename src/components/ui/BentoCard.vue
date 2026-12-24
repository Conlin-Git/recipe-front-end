<script setup lang="ts">
/**
 * 手账纸卡：暖描边 + 实体底座，光标经过时有一团暖光和轻微倾斜；触屏只保留下沉回弹。
 * cover 模式：整卡可点，同时允许里面再放独立按钮（按钮加 data-on-card 浮在链接之上）。
 */
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { resetPointer, trackPointer } from '../../design-system/motion'

const props = defineProps<{ to?: RouteLocationRaw; as?: string; cover?: string; flat?: boolean }>()
const tag = computed(() => (props.to && !props.cover ? RouterLink : props.as || 'div'))
const interactive = computed(() => !!props.to || props.as === 'button')
</script>

<template>
  <component
    :is="tag"
    :to="to && !cover ? to : undefined"
    class="bento"
    :class="{ interactive, flat }"
    @pointermove="trackPointer($event)"
    @pointerleave="resetPointer"
  >
    <RouterLink v-if="to && cover" :to="to" class="cover" :aria-label="cover" />
    <slot />
  </component>
</template>

<style scoped>
.bento {
  position: relative; display: block; overflow: hidden; min-width: 0; padding: 18px; border: 1.5px solid var(--season-border); border-radius: var(--radius-card);
  background: var(--surface); box-shadow: var(--shadow-card); color: inherit; text-align: left; text-decoration: none; transform-style: preserve-3d;
  transition: transform .5s var(--ease-spring), border-color .25s ease, box-shadow .32s ease;
}
/* 光标在卡上移动时紧跟，不走弹簧；写在 :active 之前，按压回弹优先 */
.bento.tilting { transition: transform 80ms linear, border-color .25s ease, box-shadow .32s ease; }
/* 光晕铺在卡片表面、内容之下 */
.bento::before {
  content: ''; position: absolute; inset: 0; border-radius: inherit; opacity: 0; pointer-events: none; transition: opacity .28s ease;
  background: radial-gradient(340px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), var(--spot), transparent 65%);
}
.bento > :deep(*) { position: relative; }
.bento > .cover { position: absolute; z-index: 1; inset: 0; border-radius: inherit; }
.bento :deep([data-on-card]) { position: relative; z-index: 2; }
.interactive { cursor: pointer; }
@media (hover: hover) {
  .bento:hover { border-color: var(--border-strong); }
  .bento:hover::before { opacity: 1; }
  .interactive:not(.flat):hover { transform: perspective(900px) rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg)) translateY(-2px); }
}
.interactive:active { transform: translateY(2.5px) scale(.982); box-shadow: 0 0 0 var(--edge-3d); transition: transform .22s var(--ease-spring), box-shadow .14s; }
.interactive:has([data-on-card]:active) { transform: none; }
@media (max-width: 767px) { .bento { padding: 14px; } }
</style>
