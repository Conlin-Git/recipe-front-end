<script setup lang="ts">
import { ChevronRight, Hash, RefreshCw, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getBoardOverview, getStats, listRooms, type Champion, type RoomPreview } from '../../api/rooms'
import AssetImage from '../../components/games/AssetImage.vue'
import FriendBoard from '../../components/games/FriendBoard.vue'
import FamicomSpotlight from '../../components/games/FamicomSpotlight.vue'
import GameArt from '../../components/games/GameArt.vue'
import PlayableTile from '../../components/games/PlayableTile.vue'
import BentoCard from '../../components/ui/BentoCard.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { championText } from '../../games/boards'
import { CATEGORIES, GAMES, gameById, playersText, type GameCategory } from '../../games/catalog'
import { hasModule } from '../../games/core/registry'

const router = useRouter()
const category = ref<GameCategory | 'all'>('all')
/** 切过分类才交错进场，首次打开由路由转场负责 */
const switched = ref(false)
watch(category, () => { switched.value = true })
const rooms = ref<RoomPreview[]>([])
const code = ref('')
/** 前四款带可以先试手感的预览，小霸王在顶部单独展示 */
const PLAYABLE = ['jump', 'gomoku', 'machikoro', 'splendor']
const TONES: Record<GameCategory, string> = { casual: '', board: 'emerald', strategy: 'amber', party: 'sky' }
const games = computed(() => GAMES.filter((g) => hasModule(g.id) && (category.value === 'all' || g.category === category.value)))
const playable = computed(() => games.value.filter((g) => PLAYABLE.includes(g.id)))
const others = computed(() => games.value.filter((g) => !PLAYABLE.includes(g.id) && !(g.id === 'nes' && category.value === 'all')))
const labelOf = (c: GameCategory) => CATEGORIES.find((x) => x.value === c)!.label
const best = ref<number>()
/** 各游戏榜首，一次取完；取不到时卡片上只是少一行 */
const champions = ref<Record<string, Champion>>({})

async function refresh() { try { rooms.value = await listRooms() } catch { /* 列表取不到时只是不显示，不影响开局 */ } }
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { getBoardOverview().then((data) => { champions.value = data }, () => {}); getStats().then((s) => { best.value = s.find((x) => x.game === 'jump')?.best }, () => {}); void refresh(); timer = setInterval(() => { if (!document.hidden) void refresh() }, 12_000) })
onBeforeUnmount(() => clearInterval(timer))
function join() {
  const value = code.value.trim().toUpperCase()
  const room = rooms.value.find((r) => r.code === value)
  // 房间码里不含游戏类型，交给对局页去查
  if (value.length === 6) void router.push(`/games/${room?.kind ?? 'gomoku'}?room=${value}`)
}
</script>

<template>
  <div class="page">
    <h1 class="sr-only">互动游戏大厅</h1>
    <FamicomSpotlight />
    <section v-if="rooms.length" class="rooms" aria-label="正在进行的房间">
      <div class="rooms-head"><h2>正在进行</h2><button class="icon-button" type="button" aria-label="刷新房间列表" @click="refresh"><RefreshCw :size="16" /></button></div>
      <ul><li v-for="r in rooms" :key="r.code"><button type="button" class="card room press" @click="router.push(`/games/${r.kind}?room=${r.code}`)"><span><b>{{ gameById(r.kind)?.name ?? r.title }}</b><small>{{ r.host }} 的房间 · <span class="num">{{ r.code }}</span></small></span><em :class="r.status">{{ r.status === 'waiting' ? `${r.seated}/${r.capacity} 等人` : r.status === 'playing' ? '对局中，可观战' : '刚结束' }}</em><ChevronRight :size="16" /></button></li></ul>
    </section>
    <div class="bar"><SegmentedControl v-model="category" label="游戏分类" :options="CATEGORIES" class="cats" />
      <form class="join" @submit.prevent="join"><Hash :size="16" /><input v-model="code" maxlength="6" placeholder="输入房间码" aria-label="房间码" autocapitalize="characters" spellcheck="false" /><UiButton type="submit" size="sm" variant="primary" :disabled="code.trim().length !== 6">加入</UiButton></form></div>
    <div v-if="playable.length" :key="`play-${category}`" class="grid two" :class="{ stagger: switched }"><PlayableTile v-for="(g, i) in playable" :key="g.id" :game="g" :best="best" :champion="champions[g.id]" :style="{ '--i': i }" /></div>
    <div :key="category" class="grid" :class="{ stagger: switched }">
      <BentoCard v-for="(g, i) in others" :key="g.id" :to="`/games/${g.id}`" class="game" :style="{ '--hue': g.hue, '--i': playable.length + i }">
        <div class="preview"><AssetImage :src="`covers/${g.id}`" class="cover"><template #fallback><GameArt :kind="g.id" /></template></AssetImage></div>
        <div class="title"><h3>{{ g.name }}</h3><span class="tag pill" :class="g.id === 'nes' ? 'rose' : TONES[g.category]">{{ labelOf(g.category) }}</span></div>
        <p>{{ g.tagline }}</p>
        <small>{{ playersText(g.players) }}<template v-if="g.minutes !== '∞'"> · 约 {{ g.minutes }} 分钟</template><span v-if="champions[g.id]" class="champ"><Trophy :size="13" />{{ championText(champions[g.id]!) }}</span></small>
      </BentoCard>
    </div>
    <FriendBoard />
  </div>
</template>

<style scoped>
.rooms { margin-top: 28px; }
.rooms-head { display: flex; align-items: center; gap: 4px; }
h2 { font-size: 15px; }
.rooms ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 14px; margin: 10px 0 0; padding: 0; list-style: none; }
.room { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 66px; padding: 12px 20px; text-align: left; }
.room:hover { border-color: var(--border-strong); }
.room > span { flex: 1; min-width: 0; }
.room b { display: block; color: var(--text-h); font-size: 14.5px; }
.room small { font-size: 12.5px; }
.room em { font-size: 13px; font-style: normal; color: var(--text); }
.room .waiting { color: var(--success); font-weight: 600; }
.bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin: 30px 0 20px; }
.join { display: flex; align-items: center; gap: 10px; padding: 5px 5px 5px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); } .join:focus-within { border-color: var(--accent); }
.join input { width: 116px; height: 32px; border: 0; outline: 0; background: none; color: var(--text-h); font: 600 16px var(--mono); letter-spacing: .08em; text-transform: uppercase; }
.join input::placeholder { font: 400 13.5px var(--sans); letter-spacing: 0; color: var(--text-faint); text-transform: none; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 20px; } .two { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 20px; }
.game { display: flex; flex-direction: column; padding: 16px 18px 20px; }
.preview { position: relative; display: grid; place-items: center; height: 116px; margin-bottom: 18px; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: radial-gradient(70% 90% at 50% 110%, color-mix(in srgb, var(--hue) 20%, transparent), transparent), var(--surface-2); }
.cover { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.title { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
h3 { font-size: 16px; } .title .tag { font-size: 11.5px; }
.game p { flex: 1; margin-top: 7px; font-size: 13.5px; line-height: 1.65; }
.game small { margin-top: 14px; font-size: 12.5px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 640px) {
  .two { grid-template-columns: minmax(0, 1fr); } .grid { gap: 14px; } .two { margin-bottom: 14px; }
  .grid:not(.two) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .join { width: 100%; } .join input { flex: 1; width: auto; height: 40px; } .cats { width: 100%; }
  .game { padding: 13px 14px 17px; } .preview { height: 92px; margin-bottom: 14px; } .preview .art { width: 76px; height: 57px; }
  .title { display: block; } .title .tag { margin-top: 6px; } .game p { font-size: 13px; }
}
</style>
