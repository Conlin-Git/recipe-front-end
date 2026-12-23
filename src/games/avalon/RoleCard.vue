<script setup lang="ts">
/** 身份牌；role 为 null 时是牌背。尺寸由外层宽度决定，窄到看不清时只留名字。 */
import AssetImage from '../../components/games/AssetImage.vue'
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
    <svg v-else class="shot" viewBox="0 0 360 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="360" height="520" fill="#1d2c4d" /><g stroke="#304470" stroke-width="3"><path v-for="i in 12" :key="i" :d="`M180 260L${180 + 420 * Math.cos((i * 30 * Math.PI) / 180)} ${260 + 420 * Math.sin((i * 30 * Math.PI) / 180)}`" /></g>
      <rect x="20" y="20" width="320" height="480" rx="26" fill="none" stroke="#d9b866" stroke-width="7" /><rect x="36" y="36" width="288" height="448" rx="18" fill="none" stroke="#d9b866" stroke-opacity=".5" stroke-width="2.5" />
      <circle cx="180" cy="260" r="104" fill="#263a64" stroke="#d9b866" stroke-width="6" /><circle cx="180" cy="260" r="84" fill="none" stroke="#d9b866" stroke-opacity=".5" stroke-width="2.500" />
      <path d="M180 170l12 22v88h-24v-88z" fill="#e8eef6" /><path d="M180 170l12 22v88h-12z" fill="#aebdd0" /><path d="M142 278h76v13h-76z" fill="#d9b866" /><path d="M173 291h14v36h-14z" fill="#8a5a2b" /><circle cx="180" cy="334" r="11" fill="#d9b866" />
    </svg>
  </span>
</template>

<style scoped>
.role-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 360 / 520; border: 1px solid #0004; border-radius: 7% / 4.9%; background: #1d2c4d; box-shadow: 0 2px 7px #0005; container-type: inline-size; user-select: none; -webkit-user-select: none; }
.shot { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top; pointer-events: none; }
.plate { position: absolute; inset: auto 0 0; display: grid; justify-items: center; gap: 1cqw; padding: 14cqw 4cqw 6cqw; background: linear-gradient(transparent, #0b1220e0 46%); color: #fff; text-align: center; }
.plate strong { font-size: max(12px, 14cqw); font-weight: 800; line-height: 1.2; letter-spacing: .04em; }
.plate small { padding: .6cqw 5cqw; border-radius: 9cqw; background: #2f6fd0; color: #fff; font-size: max(11px, 8cqw); font-weight: 600; line-height: 1.45; } .evil .plate small { background: #c02a42; }
@container (max-width: 76px) { .plate small { display: none; } .plate { padding: 12cqw 2px 4px; } .plate strong { letter-spacing: 0; } }
</style>
