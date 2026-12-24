<script setup lang="ts">
/** 地形板：绿洲（再走 1 格）与沙漠（退 1 格）。 */
import AssetImage from '../../components/games/AssetImage.vue'
import type { TileKind } from './rules'

defineProps<{ kind: TileKind }>()
</script>

<template>
  <span class="terrain" role="img" :aria-label="kind > 0 ? '绿洲，再走 1 格' : '沙漠，退 1 格'">
    <AssetImage class="scene" :src="`camelup/${kind > 0 ? 'oasis' : 'desert'}`"><template #fallback>
      <svg v-if="kind > 0" class="scene" viewBox="0 0 64 48" aria-hidden="true">
        <rect width="64" height="48" rx="8" fill="#bcd9a8" /><path d="M0 30C14 24 26 26 34 29 46 33 54 29 64 27V40A8 8 0 0 1 56 48H8A8 8 0 0 1 0 40Z" fill="#7fb384" />
        <ellipse cx="36" cy="37" rx="20" ry="6.4" fill="#4c86b8" stroke="#211b16" stroke-width="1.6" /><ellipse cx="34" cy="35.8" rx="15" ry="3.8" fill="#a5cde0" />
        <path d="M17.6 38C18.8 30 18.4 24 16 17.6" fill="none" stroke="#211b16" stroke-width="5.4" stroke-linecap="round" /><path d="M17.6 38C18.8 30 18.4 24 16 17.6" fill="none" stroke="#c98f4c" stroke-width="2.6" stroke-linecap="round" />
        <path d="M16 17.4C10 12.6 5 14.6 3.4 19.4 8.4 17.2 12 17.4 16 17.4ZM16 17.4C14.8 9.8 9.4 7.4 5.6 8.8 10.4 10.4 13.4 13.4 16 17.4ZM16 17.4C18.6 9.6 24.4 7.6 28 9.6 23 10.8 19.6 13.6 16 17.4ZM16 17.4C22.4 13.2 27.6 15.6 29 20.4 24 17.8 20 17.6 16 17.4Z" fill="#2d7353" stroke="#211b16" stroke-width="1.5" stroke-linejoin="round" />
      </svg>
      <svg v-else class="scene" viewBox="0 0 64 48" aria-hidden="true">
        <rect width="64" height="48" rx="8" fill="#f7ddaa" /><circle cx="48" cy="12" r="6.4" fill="#f6d365" />
        <path d="M0 27C12 18 22 20 32 27 42 33 52 27 64 21V40A8 8 0 0 1 56 48H8A8 8 0 0 1 0 40Z" fill="#e2b574" /><path d="M0 37C14 30 26 35 36 38 48 41 56 37 64 34V40A8 8 0 0 1 56 48H8A8 8 0 0 1 0 40Z" fill="#c98f4c" />
        <path d="M19 36V17M19 29H13.4C11.6 29 11 28 11 26.4V23M19 26H24.4C26.2 26 26.8 25 26.8 23.4V20.6" fill="none" stroke="#211b16" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" /><path d="M19 36V17M19 29H13.4C11.6 29 11 28 11 26.4V23M19 26H24.4C26.2 26 26.8 25 26.8 23.4V20.6" fill="none" stroke="#3f8f63" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" /><path d="M18 34V18" stroke="#a8cf8e" stroke-width="1.2" stroke-linecap="round" />
      </svg>
    </template></AssetImage>
    <b class="sign num">{{ kind > 0 ? '+1' : '-1' }}</b>
  </span>
</template>

<style scoped>
.terrain { position: relative; display: block; aspect-ratio: 4 / 3; border-radius: 16%/20%; box-shadow: 0 0 0 1.5px var(--ink), 0 3.5px 0 #a87c42; }
[data-theme='dark'] .terrain { filter: brightness(.88); }
.scene { display: block; width: 100%; height: 100%; max-width: none; border-radius: inherit; object-fit: cover; }
.sign { position: absolute; right: 4%; top: 5%; padding: 0 4px; border-radius: 6px; background: #211b16d9; color: var(--ivory); font-size: 11px; font-weight: 750; line-height: 15px; }
</style>
