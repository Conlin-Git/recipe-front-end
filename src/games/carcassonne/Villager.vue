<script lang="ts">
/** 选中的样子：戴宽檐帽、披短斗篷的小村民 */
export const BODY = 'M20 18.500c5.200 0 8 1.700 10.300 5.300l3.900 6.100c1.300 2.100-.7 4.300-3 3.600l-3.700-1.200 2.300 9.500c.3 1.300-.5 2.200-1.800 2.200h-4.600c-.9 0-1.500-.5-1.800-1.300L20 38l-1.600 4.700c-.3.800-.9 1.300-1.800 1.300H12c-1.300 0-2.100-.9-1.800-2.200l2.300-9.500-3.700 1.200c-2.300.7-4.300-1.500-3-3.600l3.900-6.100c2.300-3.600 5.100-5.300 10.300-5.300Z'
</script>

<script setup lang="ts">
/** 米宝。站着的是城里人、赶路人和修士；flat 时躺在草地上，是农夫 */
import { SEAT_COLORS } from './art'

defineProps<{ seat: number; flat?: boolean; /** 已经派出去的，只留个轮廓 */ hollow?: boolean }>()
</script>

<template>
  <svg class="villager" viewBox="0 0 40 46" aria-hidden="true">
    <g :transform="flat ? 'rotate(90 20 23)' : undefined" :opacity="hollow ? 0.28 : 1">
      <!-- 木片的厚度：底下垫一层压暗的同形 -->
      <path v-if="!hollow" :d="BODY" transform="translate(0 1.800)" fill="#4a4037" stroke="#211b16" stroke-width="2" stroke-linejoin="round" />
      <g stroke="#211b16" stroke-width="2" stroke-linejoin="round" :fill="SEAT_COLORS[seat % SEAT_COLORS.length]">
        <path :d="BODY" /><circle cx="20" cy="13.500" r="6.200" />
        <path d="M8.500 11.200c0-1.500 2.600-2.300 5.400-2.700C14.200 4.600 16.600 2 20 2s5.800 2.600 6.100 6.500c2.800.4 5.400 1.200 5.400 2.700 0 1.900-5.300 2.900-11.500 2.900S8.500 13.100 8.500 11.200Z" />
      </g>
      <path d="M16.400 6.600c.6-1.300 1.700-2.100 3.200-2.300M12.200 24.500c1.200-1.900 2.800-3 5-3.300" fill="none" stroke="#fffdf7" stroke-opacity=".7" stroke-width="1.700" stroke-linecap="round" />
      <path d="M13.300 31.200q6.700 2 13.400 0" fill="none" stroke="#211b16" stroke-opacity=".45" stroke-width="1.500" />
    </g>
  </svg>
</template>

<style scoped>
.villager { flex: none; display: block; width: var(--man, 20px); height: calc(var(--man, 20px) * 1.15); overflow: visible; }
</style>
