<script setup lang="ts">
import type { GameModule } from '../../games/core/registry'
import BaseDialog from '../common/BaseDialog.vue'
defineProps<{ open: boolean; name: string; rules: GameModule['rules'] }>()
const emit = defineEmits<{ close: [] }>()
</script>
<template>
  <BaseDialog :open="open" :title="`${name}怎么玩`" wide @close="emit('close')">
    <section v-for="part in rules" :key="part.title"><h3>{{ part.title }}</h3><ul><li v-for="item in part.items" :key="item">{{ item }}</li></ul></section>
  </BaseDialog>
</template>
<style scoped>
section + section { margin-top: 18px; }
h3 { margin-bottom: 6px; font-size: 16px; }
ul { margin: 0; padding-left: 1.2em; list-style: disc; }
li { margin: 4px 0; font-size: 15px; line-height: 1.65; }
li::marker { color: var(--text-faint); }
</style>
