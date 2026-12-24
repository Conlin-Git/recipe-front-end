<script setup lang="ts">
/** 开局设置：单人 / 同屏 / 联机三种方式。 */
import { BookOpen, Link2, Monitor, Play, UsersRound } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { coverStyle, flyBack, seatCover } from '../../design-system/coverFlight'
import type { GameMeta } from '../../games/catalog'
import { isCustom, type GameModule, type RoomModule } from '../../games/core/registry'
import type { Difficulty } from '../../games/core/types'
import { hasHands } from '../../games/social/handZones'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'
import AssetImage from './AssetImage.vue'
import GameArt from './GameArt.vue'
import GameLeaderboard from './GameLeaderboard.vue'
import GameOptions from './GameOptions.vue'

const props = defineProps<{ meta: GameMeta; module: RoomModule; creating: boolean }>()
const emit = defineEmits<{ solo: [setup: { seats: number; difficulty: Difficulty; hotseat: boolean; options: object }]; create: [setup: { size: number; password: string; options: object }]; rules: [] }>()

const engine = computed(() => (isCustom(props.module) ? null : (props.module as GameModule)))
/** 单机只有一个座位（海龟汤、转盘）：没有 AI 对手 */
const alone = computed(() => engine.value?.soloSeats?.length === 1 && engine.value.soloSeats[0] === 1)
const modes = computed(() => [
  ...(props.meta.solo ? [{ value: 'solo', label: engine.value && !alone.value ? '和 AI 玩' : '自己玩' }] : []),
  ...(engine.value?.hotseat ? [{ value: 'hotseat', label: '同屏对战' }] : []),
  ...(props.meta.online ? [{ value: 'online', label: '和朋友联机' }] : []),
])
const mode = ref(modes.value[0]?.value ?? 'solo')
const [min, max] = props.meta.players
const seatChoices = computed(() => {
  const list = mode.value === 'online' ? Array.from({ length: max - Math.max(2, min) + 1 }, (_, i) => Math.max(2, min) + i) : engine.value?.soloSeats ?? Array.from({ length: max - Math.max(2, min) + 1 }, (_, i) => Math.max(2, min) + i)
  return list.filter((n) => n <= max)
})
// 聚会类默认把座位开满，朋友点链接就能坐下
const seats = ref(props.meta.category === 'party' && max > 2 ? max : Math.min(max, Math.max(2, min)))
const difficulty = ref<Difficulty>('normal')
const password = ref('')
const options = reactive({ ...(engine.value?.engine.defaultOptions ?? {}) })

// 从牌堆飞来的封面落在这里；回开桌页时再飞回去
onMounted(() => seatCover(props.meta.id))
onBeforeRouteLeave((to) => { if (to.name === 'games') flyBack(props.meta.id) })

function start() {
  const size = seatChoices.value.includes(seats.value) ? seats.value : seatChoices.value[0] ?? max
  if (mode.value === 'online') emit('create', { size: engine.value ? size : max, password: password.value.trim(), options: { ...options } })
  else emit('solo', { seats: size, difficulty: difficulty.value, hotseat: mode.value === 'hotseat', options: { ...options } })
}
</script>

<template>
  <div class="setup" :style="{ '--hue': meta.hue }">
    <section class="hero"><AssetImage :src="`covers/${meta.id}`" class="cover" :style="coverStyle(meta.id)"><template #fallback><GameArt :kind="meta.id" class="big" :style="coverStyle(meta.id)" /></template></AssetImage><h1>{{ meta.name }}</h1><p>{{ meta.tagline }}</p><UiButton size="sm" variant="ghost" @click="emit('rules')"><BookOpen :size="15" />怎么玩</UiButton></section>
    <div v-if="meta.board !== 'none'" class="board"><GameLeaderboard :meta="meta" card /></div>
    <form class="card form" @submit.prevent="start">
      <SegmentedControl v-if="modes.length > 1" v-model="mode" block label="游戏方式" :options="modes" />
      <div v-if="engine && seatChoices.length > 1" class="row seats"><span>{{ mode === 'online' ? '座位数' : '总人数' }}</span><SegmentedControl v-model="seats" small label="人数" :options="seatChoices.map((n) => ({ value: n, label: `${n}` }))" /></div>
      <div v-if="engine && !alone && mode === 'solo'" class="row"><span>AI 水平</span><SegmentedControl v-model="difficulty" small label="AI 水平" :options="[{ value: 'easy', label: '轻松' }, { value: 'normal', label: '普通' }, { value: 'hard', label: '大师' }]" /></div>
      <GameOptions v-if="engine?.options?.length || (mode === 'online' && hasHands(meta.id))" v-model="options" :fields="engine?.options ?? []" :hands="mode === 'online' && hasHands(meta.id)" />
      <label v-if="mode === 'online'" class="row"><span>房间密码<small>可不填</small></span><input v-model="password" class="input pw" maxlength="20" autocomplete="off" /></label>
      <UiButton type="submit" size="lg" variant="primary" block :loading="creating"><Link2 v-if="mode === 'online'" :size="18" /><Monitor v-else-if="mode === 'hotseat'" :size="18" /><Play v-else :size="18" />{{ mode === 'online' ? '创建房间' : '开始' }}</UiButton>
      <p v-if="mode === 'online'" class="tip"><UsersRound :size="14" />创建后会得到邀请链接，朋友不注册也能填个昵称加入。<template v-if="engine && meta.solo && !alone">人不够时可以让 AI 补位。</template></p>
    </form>
  </div>
</template>

<style scoped>
.setup { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); align-items: center; align-content: center; gap: 18px 44px; max-width: 940px; min-height: 100%; margin: 0 auto; padding: 22px 24px 28px; }
.hero { display: grid; justify-items: start; gap: 5px; }
.board { grid-column: 1; align-self: start; } .board:empty { display: none; }
/* 封面像礼盒盖子一样有厚度 */
.big, .cover { width: min(330px, 100%); aspect-ratio: 16 / 10; margin-bottom: 12px; border: 2px solid var(--ink); border-radius: 16px; object-fit: cover; box-shadow: 0 5px 0 var(--edge-3d), 0 18px 34px -16px rgba(38, 28, 16, .45); }
h1 { font-size: clamp(24px, 3.6vw, 32px); font-weight: 800; letter-spacing: -.02em; line-height: 1.25; }
.hero p { margin-bottom: 4px; font-size: 14.5px; }
.form { grid-column: 2; grid-row: 1 / span 2; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 22px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 14px; font-weight: 650; color: var(--text-h); }
.row > span:first-child { flex: none; } .row .segmented { min-width: 0; }
.row small { margin-left: 6px; color: var(--text-faint); font-weight: 400; }
.pw { width: 170px; }
.tip { display: flex; gap: 9px; font-size: 12.5px; line-height: 1.65; }
.tip svg { margin-top: 3px; }
@media (max-width: 760px) { .setup { grid-template-columns: minmax(0, 1fr); align-content: center; gap: 14px; padding: 14px 15px 20px; } .hero { justify-items: center; text-align: center; } .big, .cover { width: 190px; margin-bottom: 8px; border-radius: 13px; } .hero p { font-size: 13.5px; } .form { grid-column: 1; grid-row: auto; padding: 16px 15px 18px; } .board { order: 1; } .seats .segmented { gap: 0; } .seats :deep(button) { padding-inline: 11px; } }
</style>
