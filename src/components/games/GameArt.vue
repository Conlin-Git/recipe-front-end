<script lang="ts">
import type { RoomKind } from '../../games/catalog'
/** 桌面小玩具不是联机房间，但在牌堆里和游戏排在一起 */
export type ToyKind = 'ambience' | 'beat' | 'pixel'
export type ArtKind = RoomKind | ToyKind
const files = import.meta.glob<string>('./covers/*.svg', { eager: true, query: '?url&no-inline', import: 'default' })
export const coverUrl = (kind: ArtKind) => files[`./covers/${kind}.svg`]
</script>

<script setup lang="ts">
/**
 * 每款游戏的绘本封面：暖墨描边、六色水彩、桌面实物的微缩场景。
 * public/game-assets/covers 里放了同名图片时由 AssetImage 优先显示那一张，这里是始终可用的矢量版。
 */
defineProps<{ kind: ArtKind }>()
</script>

<template><img class="art" :src="coverUrl(kind)" alt="" draggable="false" decoding="async" /></template>

<style scoped>
.art { width: 96px; aspect-ratio: 22 / 13; border-radius: 8px; object-fit: cover; }
[data-theme='dark'] .art { filter: brightness(.84) saturate(.94); }
</style>
