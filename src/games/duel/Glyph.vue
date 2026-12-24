<script setup lang="ts">
/** 道具小图：r0–r4 五种资源，s0–s6 七种科技符号，coin、shield、shoe。尺寸由字号决定。 */
defineProps<{ name: string }>()
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
    <g v-if="name === 'r0'"><path d="M4 9.5 16 5l5 3.2v6.600L9 20l-5-3.400Z" fill="#a8713a" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round" /><path d="M4 9.5 16 5l5 3.200-12 4.600Z" fill="#cf9a5c" /><path d="M11 12.200l9-3.400M12 15.600l8-3" stroke="#7a4f28" stroke-width=".9" stroke-linecap="round" /><ellipse cx="6.600" cy="14.400" rx="3.600" ry="4.600" transform="rotate(-20 6.600 14.400)" fill="#f0d3a0" stroke="#211b16" stroke-width="1.3" /><ellipse cx="6.600" cy="14.400" rx="1.500" ry="2.100" transform="rotate(-20 6.600 14.400)" fill="none" stroke="#a8713a" stroke-width="1" /></g>
    <g v-else-if="name === 'r1'" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round"><rect x="7" y="4.500" width="10" height="7.500" rx="1.300" fill="#e2825c" /><rect x="2" y="12.500" width="9.700" height="7.500" rx="1.300" fill="#c95f3c" /><rect x="12.300" y="12.500" width="9.700" height="7.500" rx="1.300" fill="#d6714a" /><path d="M9 6.700h6M4 14.700h5.600M14.400 14.700H20" stroke="#f7c3a8" stroke-width="1.100" stroke-linecap="round" /></g>
    <g v-else-if="name === 'r2'"><path d="m3 14 4-8 8-2 6 6-1.600 8L10 20.500Z" fill="#b5aa9a" /><path d="m7 6 8-2 6 6-8 2.200Z" fill="#e2dacb" /><path d="m13 12.200 8-2.200-1.600 8L10 20.500Z" fill="#8f8474" /><path d="m3 14 4-8 8-2 6 6-1.600 8L10 20.500Z" fill="none" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round" /></g>
    <g v-else-if="name === 'r3'"><path d="M9.400 3h5.200v5.200l4.600 8.600A2.800 2.800 0 0 1 16.700 21H7.300a2.800 2.800 0 0 1-2.500-4.200l4.600-8.600Z" fill="#cde6e2" /><path d="M7.600 13.500h8.800l2.800 3.300A2.800 2.800 0 0 1 16.700 21H7.300a2.800 2.800 0 0 1-2.500-4.200Z" fill="#4a9a94" /><path d="M9.400 3h5.200v5.200l4.600 8.600A2.800 2.800 0 0 1 16.700 21H7.300a2.800 2.800 0 0 1-2.500-4.200l4.600-8.600Z" fill="none" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round" /><path d="M8.400 3h7.200" stroke="#211b16" stroke-width="2" stroke-linecap="round" /><path d="m10.600 9.400-1.500 2.800" stroke="#fffdf7" stroke-width="1.300" stroke-linecap="round" /></g>
    <g v-else-if="name === 'r4'" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round"><path d="M6 5h12v13.500H6Z" fill="#faeccb" /><rect x="3.600" y="3" width="16.800" height="4" rx="2" fill="#dcb97a" /><rect x="3.600" y="17" width="16.800" height="4" rx="2" fill="#dcb97a" /><path d="M8.500 10h7M8.500 12.500h7M8.500 15h4.500" stroke="#8c6239" stroke-width="1.100" stroke-linecap="round" /></g>
    <g v-else-if="name === 'coin'"><circle cx="12" cy="12.800" r="9.600" fill="#8f5c0d" stroke="#211b16" stroke-width="1.400" /><circle cx="12" cy="11.200" r="9.600" fill="#ecb94f" stroke="#211b16" stroke-width="1.400" /><circle cx="12" cy="11.200" r="6.400" fill="none" stroke="#a9701a" stroke-width="1.200" /><path d="m12 7.300 3.900 3.900-3.900 3.900-3.900-3.900Z" fill="#a9701a" /></g>
    <g v-else-if="name === 'shield'"><path d="M12 2.500 20.500 5v6.500c0 5-3.500 8.300-8.500 10.200-5-1.900-8.500-5.200-8.500-10.200V5Z" fill="#fdf3e2" stroke="#211b16" stroke-width="1.3" stroke-linejoin="round" /><path d="M12 4.800v14.600c-4-1.700-6.400-4.200-6.400-8V6.700Z" fill="#a63218" /><path d="m12 4.800 6.400 1.900v4.700c0 3.800-2.400 6.300-6.400 8Z" fill="#d9583a" /><circle cx="12" cy="11" r="2.300" fill="#fdf3e2" stroke="#211b16" stroke-width="1" /></g>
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
