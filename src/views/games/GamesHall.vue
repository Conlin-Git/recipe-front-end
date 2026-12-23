<script setup lang="ts">
import { ArrowRight, Hash, RefreshCw, Trophy, Users } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { listRooms, type RoomPreview } from '../../api/rooms'
import GameArt from '../../components/games/GameArt.vue'
import BentoCard from '../../components/ui/BentoCard.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { CATEGORIES, GAMES, gameById, playersText, type GameCategory, type RoomKind } from '../../games/catalog'
import { hasModule } from '../../games/core/registry'

const router = useRouter()
const category = ref<GameCategory | 'all'>('all')
const rooms = ref<RoomPreview[]>([])
const code = ref('')
const games = computed(() => GAMES.filter((g) => hasModule(g.id) && (category.value === 'all' || g.category === category.value)))

async function refresh() { try { rooms.value = await listRooms() } catch { /* 列表取不到时只是不显示，不影响开局 */ } }
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { void refresh(); timer = setInterval(() => { if (!document.hidden) void refresh() }, 12_000) })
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
    <header class="head">
      <div><h1 class="page-title">游戏大厅</h1><p class="page-lead">一个人打 AI，或者开房间把链接发给朋友，点开就能玩。</p></div>
      <form class="join" @submit.prevent="join"><Hash :size="16" /><input v-model="code" maxlength="6" placeholder="输入房间码" aria-label="房间码" autocapitalize="characters" spellcheck="false" /><UiButton type="submit" size="sm" variant="primary" :disabled="code.trim().length !== 6">加入</UiButton></form>
    </header>

    <section v-if="rooms.length" class="rooms" aria-label="正在进行的房间">
      <div class="rooms-head"><h2>正在进行</h2><button class="icon-button" type="button" aria-label="刷新房间列表" @click="refresh"><RefreshCw :size="16" /></button></div>
      <ul><li v-for="r in rooms" :key="r.code"><button type="button" class="card room press" @click="router.push(`/games/${r.kind}?room=${r.code}`)"><span><b>{{ gameById(r.kind)?.name ?? r.title }}</b><small>{{ r.host }} 的房间 · <span class="num">{{ r.code }}</span></small></span><em :class="r.status">{{ r.status === 'waiting' ? `${r.seated}/${r.capacity} 等人` : r.status === 'playing' ? '对局中，可观战' : '刚结束' }}</em><ArrowRight :size="16" /></button></li></ul>
    </section>

    <SegmentedControl v-model="category" label="游戏分类" :options="CATEGORIES" class="cats" />
    <div class="grid">
      <BentoCard v-for="g in games" :key="g.id" :to="`/games/${g.id}`" :hue="g.hue" class="game">
        <GameArt :kind="(g.id as RoomKind)" />
        <h3>{{ g.name }}</h3>
        <p>{{ g.tagline }}</p>
        <small><Users :size="13" />{{ playersText(g.players) }}<template v-if="g.minutes !== '∞'"> · 约 {{ g.minutes }} 分钟</template><template v-if="g.id === 'jump'"> · <Trophy :size="13" />排行榜</template></small>
      </BentoCard>
    </div>
  </div>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 24px; margin-bottom: 22px; }
.join { display: flex; align-items: center; gap: 8px; padding: 5px 5px 5px 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.join input { width: 128px; height: 36px; border: 0; outline: 0; background: none; color: var(--text-h); font: 600 16px var(--mono); letter-spacing: .08em; text-transform: uppercase; }
.join input::placeholder { font: 400 15px var(--sans); letter-spacing: 0; color: var(--text-faint); text-transform: none; }
.rooms { margin-bottom: 22px; }
.rooms-head { display: flex; align-items: center; gap: 4px; }
h2 { font-size: 17px; }
.rooms ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; margin: 6px 0 0; padding: 0; list-style: none; }
.room { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 10px 16px; border-radius: 16px; text-align: left; }
.room > span { flex: 1; min-width: 0; }
.room b { display: block; color: var(--text-h); font-size: 15px; }
.room small { font-size: 12.5px; }
.room em { font-size: 13px; font-style: normal; color: var(--text); }
.room .waiting { color: var(--success); font-weight: 600; }
.cats { margin-bottom: 16px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.game { display: flex; flex-direction: column; min-height: 206px; }
h3 { margin-top: 16px; font-size: 18px; }
.game p { flex: 1; margin-top: 2px; font-size: 14px; }
.game small { display: flex; align-items: center; gap: 4px; margin-top: 12px; font-size: 12.5px; color: var(--text-faint); }
@media (max-width: 640px) {
  .join { width: 100%; } .join input { flex: 1; width: auto; }
  .cats { display: flex; margin-inline: -20px; max-width: calc(100% + 40px); border-radius: 0; background: none; padding-inline: 20px; }
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .game { min-height: 188px; } .game h3 { margin-top: 12px; font-size: 16px; } .game p { font-size: 13px; line-height: 1.45; } .art { width: 76px; height: 57px; }
}
</style>
