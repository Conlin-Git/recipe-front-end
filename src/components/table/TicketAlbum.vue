<script setup lang="ts">
/** 「我的」里的票根册：联机打完的每一局都留着一张。取不到或一张都没有时整块不出现。 */
import { onMounted } from 'vue'
import UiButton from '../ui/UiButton.vue'
import TicketStub from './TicketStub.vue'
import { useTickets } from './tickets'

const { items, more, busy, state, load } = useTickets(12)
onMounted(load)
defineExpose({ state, load })
</script>

<template>
  <section v-if="state === 'ready' && items.length" class="album" aria-labelledby="ticket-album">
    <h2 id="ticket-album">票根册 <small>联机打完一局，撕一张留下</small></h2>
    <ul><li v-for="t in items" :key="t.id"><TicketStub :ticket="t" /></li></ul>
    <UiButton v-if="more" size="sm" class="next" :loading="busy" @click="load">再往前翻</UiButton>
  </section>
</template>

<style scoped>
h2 { margin: 26px 0 13px; font-size: 16px; font-weight: 800; } h2 small { margin-left: 8px; color: var(--text-faint); font-size: 12px; font-weight: 500; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 13px 12px; margin: 0; padding: 0; list-style: none; } li { min-width: 0; } li > * { height: 100%; }
.next { display: flex; margin: 16px auto 0; }
</style>
