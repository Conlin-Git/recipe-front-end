<script setup lang="ts">
import { ref } from 'vue'

const loading = ref(true)
const portraitUrl = import.meta.env.BASE_URL + 'misaka/index.html?embed'
</script>

<template>
  <div class="portrait">
    <img v-if="loading" class="preview" src="/misaka/portrait-preview.webp" alt="" width="240" height="488" fetchpriority="high" />
    <iframe :src="portraitUrl" title="御坂美琴互动立绘，点击弹射代币" @load="loading = false" />
  </div>
</template>

<style scoped>
.portrait {
  position: relative;
  min-width: 0;
  /* Reserve the footer outside the original character viewport. */
  padding-bottom: calc(36px + max(4px, env(safe-area-inset-bottom)));
}
.portrait::before {
  content: '';
  display: block;
  aspect-ratio: 299 / 608;
}
.preview {
  position: absolute;
  inset: 0;
  width: 100%;
  height: calc(100% - 40px);
  object-fit: contain;
  pointer-events: none;
}
iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
}
</style>
