<script setup lang="ts">
/** 一张票根：左右是撕下来的锯齿边，打孔线右边写输赢。纸色不随主题变，深色下只压暗一档。赢下来还拿了 MVP 的是黑金烫箔款。 */
import { computed } from 'vue'
import type { Ticket } from '../../api/games'
import { gameById } from '../../games/catalog'
import AssetImage from '../games/AssetImage.vue'
import { cheeredAt } from '../../utils/cheers'
import DogEar from '../desk/DogEar.vue'
import FoilGlint from '../desk/FoilGlint.vue'
import GameArt, { coverUrl } from '../games/GameArt.vue'
import { ticketTime } from './tickets'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'

const props = defineProps<{ ticket: Ticket }>()
const meta = computed(() => gameById(props.ticket.game))
/** 已下架的游戏目录里查不到，新游戏也可能还没画封面：都换成一颗骰子 */
const drawn = computed(() => !!meta.value && !!coverUrl(meta.value.id))
/** 放映室、掌机这类没有输赢，只写“同桌” */
const plain = computed(() => meta.value?.board === 'none')
/** 比分数的游戏才写得分，0 分也写。单位各不相同（分、元、字每分），只有服务端知道，这里不写 */
const scored = computed(() => !!meta.value && !meta.value.board)
const prized = computed(() => props.ticket.won && props.ticket.mvp && !plain.value)
/** 这一局散场前碰过杯，盖一枚小戳 */
const cheered = computed(() => cheeredAt(props.ticket.game, props.ticket.at))
</script>

<template>
  <article class="ticket" :class="{ prized }" :style="{ '--hue': meta?.hue ?? 'var(--paint-brown)' }">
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
      <i v-if="cheered" class="cheered"><HandIcon name="clink" :size="14" /> 已碰杯</i>
      <FoilGlint v-if="prized" tilt=".ticket" />
    </div>
    <DogEar kind="ticket" :id="ticket.id" :name="`${meta?.name ?? ticket.game} ${ticketTime(ticket.at)}`" :size="24" behind="var(--ear-behind, var(--canvas))" what="折角，记成最爱的一局" />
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
/* 碰过杯的小戳，压在左下角 */
.cheered { position: absolute; left: 14px; bottom: 5px; padding: 1px 6px; border: 1.5px solid #c23c20; border-radius: 5px; background: #fffaf0e6; color: #b23a1d; font-size: 10px; font-style: normal; font-weight: 800; line-height: 1.5; transform: rotate(-5deg); pointer-events: none; }
/* 黑金烫箔。字和印压在箔光上面，光流过去也看得清 */
.prized :is(.body, .end) { position: relative; z-index: 3; } .prized :is(.mvp, .cheered) { z-index: 4; }
.prized .paper, [data-theme='dark'] .prized .paper { overflow: hidden; background: linear-gradient(118deg, #2a231c, #43341f 52%, #241d17); } .ticket.prized { transition: transform .14s ease-out; color: #f7ebd2; } .prized::before { background: #a5751f; }
.prized :is(time, .end small, .end strong) { color: #d9c7a0; } .prized .body p { color: #cdbb97; } .prized .end { border-color: #e6ae4766; } .prized .end .won, .prized .body b { color: #f6d98a; } .prized .mvp { border-color: #f6d365; background: #241d17; color: #f6d365; } .prized .art { border-color: #e6ae4780; }
</style>
