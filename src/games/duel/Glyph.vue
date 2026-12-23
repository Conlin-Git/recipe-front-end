<script setup lang="ts">
/** 道具小图：r0–r4 五种资源，s0–s6 七种科技符号，coin、shield、shoe。尺寸由字号决定。 */
defineProps<{ name: string }>()
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
    <g v-if="name === 'r0'"><path d="M4 9.5 16 5l5 3.2v6.6L9 20l-5-3.4Z" fill="#8f5a30" /><path d="M4 9.5 16 5l5 3.2-12 4.6Z" fill="#b97b45" /><ellipse cx="6.6" cy="14.4" rx="3.6" ry="4.6" transform="rotate(-20 6.6 14.4)" fill="#e6bd84" /><ellipse cx="6.6" cy="14.4" rx="1.7" ry="2.3" transform="rotate(-20 6.6 14.4)" fill="none" stroke="#a96f3b" stroke-width="1" /></g>
    <g v-else-if="name === 'r1'"><rect x="7" y="4.5" width="10" height="7" rx="1.3" fill="#e2784d" /><rect x="2" y="12.5" width="9.4" height="7" rx="1.3" fill="#c95b34" /><rect x="12.6" y="12.5" width="9.4" height="7" rx="1.3" fill="#d56a41" /><path d="M8.5 6.3h7M3.6 14.3h6.2M14.2 14.3h6.2" stroke="#f3a583" stroke-width="1.1" stroke-linecap="round" /></g>
    <g v-else-if="name === 'r2'"><path d="m3 14 4-8 8-2 6 6-1.6 8L10 20.5Z" fill="#8993a3" /><path d="m7 6 8-2 6 6-8 2.2Z" fill="#c3cad5" /><path d="m13 12.2 8-2.2-1.6 8L10 20.5Z" fill="#6c7686" /></g>
    <g v-else-if="name === 'r3'"><path d="M9.4 3h5.2v5.2l4.6 8.6A2.8 2.8 0 0 1 16.7 21H7.3a2.8 2.8 0 0 1-2.5-4.2l4.6-8.6Z" fill="#7fd8dc" /><path d="M7.6 13.5h8.8l2.8 3.3A2.8 2.8 0 0 1 16.7 21H7.3a2.8 2.8 0 0 1-2.5-4.2Z" fill="#1f9aa6" /><path d="M8.6 3h6.8" stroke="#0f6d78" stroke-width="1.8" stroke-linecap="round" /><path d="m10.4 9.2-1.7 3.2" stroke="#fff" stroke-width="1.3" stroke-linecap="round" /></g>
    <g v-else-if="name === 'r4'"><path d="M6 5h12v13.5H6Z" fill="#f0dfb2" /><rect x="3.6" y="3" width="16.8" height="4" rx="2" fill="#d1b06a" /><rect x="3.6" y="17" width="16.8" height="4" rx="2" fill="#d1b06a" /><path d="M8.5 10h7M8.5 12.5h7M8.5 15h4.5" stroke="#8c7034" stroke-width="1.2" stroke-linecap="round" /></g>
    <g v-else-if="name === 'coin'"><circle cx="12" cy="12" r="9.5" fill="#b97e12" /><circle cx="12" cy="11.3" r="9" fill="#f3c64b" /><circle cx="12" cy="11.3" r="6.4" fill="none" stroke="#c78d1c" stroke-width="1.3" /><path d="m12 7.4 3.9 3.9-3.9 3.9-3.9-3.9Z" fill="#c78d1c" /></g>
    <g v-else-if="name === 'shield'"><path d="M12 2.5 20.5 5v6.5c0 5-3.5 8.3-8.5 10.2-5-1.9-8.5-5.2-8.5-10.2V5Z" fill="#f7e9e4" /><path d="M12 4.6v15c-4-1.7-6.6-4.3-6.6-8.2V6.5Z" fill="#c23b35" /><path d="m12 4.6 6.6 1.9v4.9c0 3.9-2.6 6.5-6.6 8.2Z" fill="#e2675c" /><circle cx="12" cy="11" r="2.3" fill="#f7e9e4" /></g>
    <path v-else-if="name === 'shoe'" d="M8 20.5c-3.5-3-5-6.3-5-9.5a9 9 0 0 1 18 0c0 3.2-1.5 6.5-5 9.5l-2.2-2.4c2.5-2.3 3.7-4.7 3.7-7a5.5 5.5 0 0 0-11 0c0 2.3 1.2 4.7 3.7 7Z" fill="currentColor" />
    <g v-else fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <path v-if="name === 's0'" d="M5 20 9 14M9 14c-.5-5.5 3.5-9.5 10.5-10.5.500 6.5-3.5 11-10.5 10.5ZM9 14l5.5-5.5M4 20.5h7" />
      <path v-else-if="name === 's1'" d="M4 11h16c0 4.5-2 7-5 8v1.5H9V19c-3-1-5-3.5-5-8ZM12.5 11l5-8 2.5 1.5L16 11" />
      <path v-else-if="name === 's2'" d="M12 3 3.5 20h17ZM12 3v9.5M12 12.5l-1.7 3L12 17.5l1.7-2Z" />
      <path v-else-if="name === 's3'" d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM12 3.5V10M12 14v6.5M3.5 12H10M14 12h6.5" />
      <path v-else-if="name === 's4'" d="M3 18.5h18M4.5 15a7.5 7.5 0 0 1 15 0M12 18.5 8.5 9M12 4V2.5M4.8 7 3.7 5.9M19.2 7l1.1-1.1" />
      <path v-else-if="name === 's5'" d="M12 3.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM5.2 8.5c3 3.5 10.6 3.5 13.6 0M12 3.5c-3.6 3.5-3.6 10.5 0 14M12 17.5V21M8.5 21h7M4 14.5l16-8" />
      <path v-else d="M12 3.5V20M8 20.5h8M5 6.5h14M5 6.5 2.5 13h5ZM19 6.5 16.5 13h5ZM2.5 13a2.5 2.5 0 0 0 5 0M16.5 13a2.5 2.5 0 0 0 5 0" />
    </g>
  </svg>
</template>

<style scoped>
.glyph { flex: none; display: block; width: 1em; height: 1em; }
</style>
