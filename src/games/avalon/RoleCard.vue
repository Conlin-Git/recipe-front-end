<script setup lang="ts">
/** 身份牌；role 为 null 时是牌背。尺寸由外层宽度决定，窄到看不清时只留名字。 */
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { CAMP_NAME, campOf, type Role, ROLES } from './data'
import RoleArt from './RoleArt.vue'

defineProps<{ role: Role | null }>()
</script>

<template>
  <span class="role-card" :class="role ? campOf(role) : 'back'" :style="role ? { '--tone': ROLES[role].tone } : undefined" role="img" :aria-label="role ? `${ROLES[role].name}，${CAMP_NAME[campOf(role)]}` : '盖着的身份牌'">
    <template v-if="role">
      <AssetImage class="shot" :src="`avalon/${role}`"><template #fallback><RoleArt class="shot" :role="role" /></template></AssetImage>
      <span class="plate"><strong>{{ ROLES[role].name }}</strong><small>{{ CAMP_NAME[campOf(role)] }}</small></span>
    </template>
    <!-- 牌背不用红也不用蓝：盖着的时候不能暗示阵营 -->
    <CardBack v-else class="shot" seal="王" tone="#7a5638" />
  </span>
</template>

<style scoped>
.role-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 360 / 520; border: 1.5px solid var(--ink); border-radius: 7% / 4.9%; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 6px 10px -6px #211b1680; container-type: inline-size; user-select: none; -webkit-user-select: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; pointer-events: none; }
/* 名牌是一条羊皮纸，上沿的色带就是阵营：晴空对朱砂 */
.plate { --camp: #2d6699; position: absolute; inset: auto 0 0; display: grid; justify-items: center; gap: 1cqw; padding: 5cqw 4cqw 5cqw; border-top: max(3px, 4cqw) solid var(--camp); background: linear-gradient(var(--ivory), #f6e8c8); box-shadow: 0 -1.5px 0 var(--ink), inset 0 1.5px 0 var(--ink); color: var(--ink); text-align: center; }
.evil .plate { --camp: #c23f22; }
.plate strong { font-size: max(12px, 14cqw); font-weight: 800; line-height: 1.2; letter-spacing: .04em; }
.plate small { padding: .6cqw 5cqw; border-radius: 9cqw; background: var(--camp); color: var(--ivory); font-size: max(11px, 8cqw); font-weight: 600; line-height: 1.45; }
@container (max-width: 76px) { .plate small { display: none; } .plate { padding: 2px 2px 3px; } .plate strong { letter-spacing: 0; } }
[data-theme='dark'] .role-card:not(.back) { filter: brightness(.88); }
</style>
