<script setup lang="ts">
import PlayingCard from '../shared/PlayingCard.vue'

defineProps<{ card?: string | null; best?: boolean; faded?: boolean; lift?: boolean }>()
</script>

<template>
  <PlayingCard large-index class="poker-face" :class="{ best, faded }" :card="card" :lift="lift" />
</template>

<style scoped>
.poker-face { transition: filter .25s, box-shadow .25s; }
.poker-face.best { z-index: 1; border-color: var(--brass-dark); box-shadow: 0 0 0 2.5px var(--gold), 0 4px 0 1px var(--paint-gold), 0 0 14px #f6d36580, var(--lift-shadow, 0 0 #0000); }
.poker-face.faded { filter: brightness(.7) saturate(.7); }
</style>
