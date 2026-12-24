<script setup lang="ts">
/** 骰子街的桌景：远处的山和屋顶、几盏路灯。赢了天色暗下来，路灯亮起。自己的城由 TownStreet 画在上面。 */
import TableScene from '../shared/TableScene.vue'

defineProps<{ won: boolean }>()
/** 路灯：横、纵、大小 */
const LAMPS = [[420, 250, 0.8], [780, 262, 0.8], [140, 330, 0.9], [1062, 420, 0.9]] as const
</script>

<template>
  <TableScene class="town-scene" :won="won">
    <g stroke-linejoin="round" stroke-linecap="round">
      <path d="M0 330q150-120 300-40 120-110 280-20 150-120 330-10 130-60 290 20v520H0Z" fill="#dfd2b8" opacity=".55" />
      <!-- 远处的屋顶 -->
      <path d="M0 470v-52h34v-34l24-18 24 18v34h30v-60h40v60h26v-30l30-22 30 22v30h34v-84h34v84h30v-40h52v40h26v-56l20-16 20 16v56h40v-34h44v34h22v-78h38v78h30v-44l26-20 26 20v44h34v-26h50v26h26v-66h36v66h28v-36l24-18 24 18v36h40v-90l16-14 16 14v90h34v-40h48v40h30v-54h40v54h48v352H0Z" fill="#d8c9ab" opacity=".5" />
      <path d="M0 610q210-70 420-24t420-14 360 6v222H0Z" fill="#d3c4a4" opacity=".55" />
      <g v-for="[x, y, k] in LAMPS" :key="x" :transform="`translate(${x} ${y}) scale(${k})`" fill="none" stroke="#8c7a5e" stroke-width="3" opacity=".5"><path d="M0 0v-74M-9 0H9M-7-74H7" /><path d="M-7-76-10-94H10L7-76ZM-12-94 0-104 12-94Z" fill="#efe2c4" /></g>
    </g>
    <template #win>
      <rect class="dusk" width="1200" height="800" fill="#4a3524" />
      <g class="lamps"><template v-for="[x, y, k] in LAMPS" :key="x"><circle :cx="x" :cy="y - 85 * k" :r="58 * k" fill="#ffd978" opacity=".28" /><circle :cx="x" :cy="y - 85 * k" :r="24 * k" fill="#ffe9a8" opacity=".75" /></template></g>
    </template>
  </TableScene>
</template>

<style scoped>
/* 画到桌子边上就淡出去，不留硬边：复盘时下面接着播放条，宽屏右边挨着玩家栏、上边挨着顶栏 */
.town-scene { mask: linear-gradient(to bottom, #000 95%, transparent); }
@container (min-width: 820px) { .town-scene { mask: linear-gradient(to right, #000 88%, transparent) intersect, linear-gradient(to bottom, transparent, #000 9%, #000 95%, transparent); } }
.dusk { animation: dusk .5s ease-out both; }
.lamps { animation: glimmer .35s .3s ease-out both; }
/* 深色的桌布本来就暗，画再淡一半，不把桌面衬亮 */
[data-theme='dark'] .town-scene { opacity: .5; }
@keyframes dusk { from { opacity: 0; } to { opacity: .2; } }
@keyframes glimmer { from { opacity: 0; } }
</style>
