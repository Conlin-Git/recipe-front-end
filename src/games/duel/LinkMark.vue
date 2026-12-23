<script setup lang="ts">
/** 连锁标记的小图标 */
import type { LinkId } from './data'
import Glyph from './Glyph.vue'
import { LINK_ICON } from './icons'

defineProps<{ id: LinkId }>()
</script>

<template><component :is="LINK_ICON[id]" v-if="LINK_ICON[id]" class="mark" :stroke-width="2.4" aria-hidden="true" /><Glyph v-else class="mark" name="shoe" /></template>

<style scoped>
.mark { flex: none; display: block; width: 1em; height: 1em; }
</style>
