<script setup lang="ts">
/** 下拉的箭头：当季天生朝下的小东西，花瓣、西瓜、银杏叶、冰棱；过年是倒贴的福，打开转半圈就正了。 */
import { computed } from 'vue'
import { skin } from '../../design-system/season'
import { SKINS } from '../../design-system/skins'
import { underlay } from './handIcons'

const art = computed(() => SKINS[skin.value].caret)
</script>

<template>
  <!-- 图形是写在代码里的常量。四季关掉时那一笔本来就用文字的颜色，深色下不用垫底 -->
  <svg class="skin-caret" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g v-if="skin !== 'plain'" class="edge" stroke="#e9dfcb" v-html="underlay(art)" /><g v-html="art" />
  </svg>
</template>

<style scoped>
.skin-caret { display: block; overflow: visible; }
.edge { display: none; } [data-theme='dark'] .edge { display: inline; }
</style>
