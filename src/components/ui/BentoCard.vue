<script setup lang="ts">
/** Bento 卡片：鼠标光晕描边 + 轻微 3D 倾斜；触屏只保留按压回弹。 */
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { resetPointer, trackPointer } from '../../design-system/motion'

const props = defineProps<{ to?: RouteLocationRaw; hue?: string; as?: string; flat?: boolean }>()
const tag = computed(() => (props.to ? RouterLink : props.as || 'div'))
const interactive = computed(() => !!props.to || props.as === 'button')
</script>

<template>
  <component
    :is="tag"
    :to="to"
    class="bento"
    :class="{ interactive, flat }"
    :style="hue ? { '--hue': hue } : undefined"
    @pointermove="interactive && trackPointer($event)"
    @pointerleave="resetPointer"
  >
    <slot />
  </component>
</template>

<style scoped>
.bento {
  --hue: var(--accent);
  position: relative; display: block; overflow: hidden; min-width: 0; padding: 20px; border: 1px solid var(--border); border-radius: var(--radius-card);
  background: var(--surface); color: inherit; text-align: left; text-decoration: none;
  transform: perspective(900px) rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg));
  transition: transform .5s var(--ease-spring), border-color .2s, box-shadow .2s;
}
/* 光晕只画在 1px 描边上，跟随指针 */
.bento::after {
  content: ''; position: absolute; inset: -1px; border-radius: inherit; padding: 1.5px; pointer-events: none; opacity: 0; transition: opacity .25s;
  background: radial-gradient(220px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), var(--hue), transparent 70%);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
.interactive { cursor: pointer; }
@media (hover: hover) {
  .interactive:hover { box-shadow: var(--shadow-2); }
  .interactive:hover::after { opacity: 1; }
}
.interactive:active { transform: scale(.975); }
.flat { transform: none; }
@media (max-width: 767px) { .bento { padding: 16px; border-radius: 18px; } }
</style>
