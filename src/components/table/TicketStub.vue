<script setup lang="ts">
/** 一张票根：左右是撕下来的锯齿边，打孔线右边写输赢。纸色不随主题变，深色下只压暗一档。 */
import { computed } from 'vue'
import type { Ticket } from '../../api/games'
import { gameById } from '../../games/catalog'
import AssetImage from '../games/AssetImage.vue'
import GameArt, { coverUrl } from '../games/GameArt.vue'
import { ticketTime } from './tickets'

const props = defineProps<{ ticket: Ticket }>()
const meta = computed(() => gameById(props.ticket.game))
/** 已下架的游戏目录里查不到，新游戏也可能还没画封面：都换成一颗骰子 */
const drawn = computed(() => !!meta.value && !!coverUrl(meta.value.id))
/** 放映室、掌机这类没有输赢，只写“同桌” */
const plain = computed(() => meta.value?.board === 'none')
/** 比分数的游戏才写得分，0 分也写。单位各不相同（分、元、字每分），只有服务端知道，这里不写 */
const scored = computed(() => !!meta.value && !meta.value.board)
</script>

<template>
  <article class="ticket" :style="{ '--hue': meta?.hue ?? 'var(--paint-brown)' }">
    <div class="paper">
      <span class="cover">
        <AssetImage v-if="meta && drawn" :src="`covers/${meta.id}`" class="art"><template #fallback><GameArt :kind="meta.id" class="art" /></template></AssetImage>
        <svg v-else class="art" viewBox="0 0 88 52" aria-hidden="true"><path fill="#f3ecde" d="M0 0h88v52H0z" /><g transform="rotate(-9 44 26)"><rect x="29" y="11" width="30" height="30" rx="7" fill="#fffdf7" stroke="#211b16" stroke-width="2.2" /><g fill="#211b16"><circle cx="37" cy="19" r="2.600" /><circle cx="51" cy="19" r="2.600" /><circle cx="37" cy="33" r="2.600" /><circle cx="51" cy="33" r="2.600" /></g><circle cx="44" cy="26" r="3" fill="#d94a2b" /></g></svg>
      </span>
      <div class="body">
        <b>{{ meta?.name ?? ticket.game }}</b>
        <time class="num" :datetime="ticket.at">{{ ticketTime(ticket.at) }}</time>
        <p v-if="ticket.players.length">{{ ticket.players.join('、') }}</p>
      </div>
      <div class="end">
        <strong v-if="plain" class="same">同桌</strong><strong v-else :class="{ won: ticket.won }">{{ ticket.won ? '赢了' : '惜败' }}</strong>
        <small v-if="scored" class="num">得分 {{ ticket.score }}</small>
      </div>
      <i v-if="ticket.mvp && !plain" class="mvp">MVP</i>
    </div>
  </article>
</template>

<style scoped>
.ticket { --tooth: 9px; position: relative; isolation: isolate; min-width: 0; color: #211b16; }
.ticket::before, .paper {
  -webkit-mask: conic-gradient(from 45deg at left, #0000, #000 1deg 89deg, #0000 90deg) left / 51% var(--tooth) no-repeat round, conic-gradient(from -135deg at right, #0000, #000 1deg 89deg, #0000 90deg) right / 51% var(--tooth) no-repeat round;
  mask: conic-gradient(from 45deg at left, #0000, #000 1deg 89deg, #0000 90deg) left / 51% var(--tooth) no-repeat round, conic-gradient(from -135deg at right, #0000, #000 1deg 89deg, #0000 90deg) right / 51% var(--tooth) no-repeat round;
}
/* 遮罩会把投影一起裁掉，底座单独垫一层 */
.ticket::before { content: ''; position: absolute; z-index: -1; inset: 0; background: #b9a888; transform: translateY(2.5px); }
.paper { position: relative; display: flex; align-items: stretch; height: 100%; min-height: 90px; padding: 0 4px; background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 16%, transparent), transparent 46%), #fffaf0; }
[data-theme='dark'] .paper { background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 20%, transparent), transparent 46%), #ddd2bd; } [data-theme='dark'] .ticket::before { background: #0d0b09; }
.cover { flex: none; align-self: center; width: 78px; margin-left: 11px; } .art { width: 78px; border: 1.5px solid #211b1633; border-radius: 7px; }
.body { flex: 1; min-width: 0; align-self: center; padding: 10px 10px 10px 11px; } .body b { display: block; overflow: hidden; font-size: 14.5px; font-weight: 800; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; }
time { display: block; margin-top: 1px; color: #6a5c4c; font-size: 11px; line-height: 1.5; } .body p { display: -webkit-box; margin-top: 2px; overflow: hidden; color: #4d4236; font-size: 11.5px; line-height: 1.4; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.end { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; width: 66px; border-left: 2px dashed #211b1640; }
.end strong { color: #6a5c4c; font: 800 15px/1.3 var(--serif); } .end .won { color: #b23a1d; font-size: 17px; } .end .same { font-size: 14px; } .end small { color: #6a5c4c; font-size: 11px; line-height: 1.3; }
/* 朱砂小圆印压在打孔线上 */
.mvp { position: absolute; right: 48px; top: 6px; display: grid; place-items: center; width: 34px; height: 34px; border: 2px solid #c23c20; border-radius: 50%; color: #c23c20; font: 900 9.5px/1 var(--serif); font-style: normal; letter-spacing: .02em; transform: rotate(-14deg); pointer-events: none; }
</style>
