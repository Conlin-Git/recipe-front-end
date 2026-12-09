<script setup lang="ts">
const portraitUrl = import.meta.env.BASE_URL + 'misaka/model.html?embed'
</script>

<template>
  <div class="portrait">
    <iframe :src="portraitUrl" title="御坂美琴互动立绘，点击弹射代币" />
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
iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
}
</style>
