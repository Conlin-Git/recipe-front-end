<script setup lang="ts">
/** 身份小图标：地主戴缎面瓜皮帽，农民戴草帽。 */
defineProps<{ landlord: boolean }>()
</script>

<template>
  <svg class="role-icon" viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="landlord">
      <path d="M3.8 16.5C3.8 9.6 7.2 5.6 12 5.6s8.2 4 8.2 10.9Z" fill="#4a2f7a" />
      <path d="M12 5.6v10.9M12 5.6c-3 2.3-4.3 6-4.4 10.9M12 5.6c3 2.3 4.3 6 4.4 10.9" fill="none" stroke="#8b6cc9" stroke-width=".9" />
      <rect x="2.8" y="15.4" width="18.4" height="4.6" rx="2.3" fill="#e0a91b" /><rect x="2.8" y="15.4" width="18.4" height="1.6" rx=".8" fill="#f8d768" />
      <circle cx="12" cy="4.4" r="2.3" fill="#dc2f2f" /><circle cx="11.3" cy="3.7" r=".7" fill="#ffb4a8" />
      <rect x="10.2" y="15.7" width="3.6" height="4" rx="1.3" fill="#2fbf8f" stroke="#fff6d5" stroke-width=".7" />
    </template>
    <template v-else>
      <ellipse cx="12" cy="16.6" rx="10.4" ry="4" fill="#c98f35" /><ellipse cx="12" cy="15.9" rx="10.4" ry="3.7" fill="#e9bd62" />
      <path d="M5.7 15.6C5.7 9.2 8 5.2 12 5.2s6.3 4 6.3 10.4c-3.2 1.7-9.4 1.7-12.6 0Z" fill="#f4d487" />
      <path d="M12 5.2v11.6M8.7 6.9c-.9 2.6-1.2 5.8-1.1 9.3M15.3 6.9c.9 2.6 1.2 5.8 1.1 9.3M6.7 10h10.6" fill="none" stroke="#d2a24a" stroke-width=".7" />
      <path d="M5.9 13c3.2 1.6 9 1.6 12.2 0l.2 2.6c-3.2 1.7-9.4 1.7-12.6 0Z" fill="#3b8f53" />
    </template>
  </svg>
</template>

<style scoped>
.role-icon { flex: none; width: 1em; height: 1em; }
</style>
