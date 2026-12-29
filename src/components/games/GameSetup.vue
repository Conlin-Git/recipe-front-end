<script setup lang="ts">
/** 开局设置：单人 / 同屏 / 联机三种方式。 */
import { BookOpen, ChevronRight, Link2, Monitor, Play, Trophy, UsersRound, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { earn } from '../../composables/useAchievements'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { coverStyle, flyBack, seatCover } from '../../design-system/coverFlight'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import { isCustom, type GameModule, type RoomModule } from '../../games/core/registry'
import type { Save } from '../../games/core/saves'
import { normalizeRoomOptions } from '../../games/core/extensions'
import { visibleOptions, type Difficulty } from '../../games/core/types'
import { hasHands } from '../../games/social/handZones'
import { useAuthStore } from '../../stores/auth'
import { assetUrl } from '../../utils/gameAssets'
import BaseDialog from '../common/BaseDialog.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'
import AssetImage from './AssetImage.vue'
import { cameoOf, hits, readSpotted, spot } from './covers/cameo'
import GameArt from './GameArt.vue'
import GameLeaderboard from './GameLeaderboard.vue'
import GameOptions from './GameOptions.vue'

const props = defineProps<{ meta: GameMeta; module: RoomModule; creating: boolean; /** 上次没打完的单机局 */ saved?: Save | null }>()
const emit = defineEmits<{ resume: []; discard: []; solo: [setup: { seats: number; difficulty: Difficulty; hotseat: boolean; options: object }]; create: [setup: { size: number; password: string; options: object }]; rules: [] }>()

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
const options = ref<Record<string, unknown>>({ ...engine.value?.engine.defaultOptions })
const draft = ref<Record<string, unknown>>({})

// 从牌堆飞来的封面落在这里；回开桌页时再飞回去
onMounted(() => seatCover(props.meta.id))
onBeforeRouteLeave((to) => { if (to.name === 'games') flyBack(props.meta.id) })

// 封面里藏着一只方糖，点中就算找到。换成了插画的封面里没有它
const cameo = computed(() => (assetUrl(`covers/${props.meta.id}`) ? null : cameoOf(props.meta.id)))
const spotted = ref(readSpotted().includes(props.meta.id))
/** 刚找到的那一下才盖章，下次打开章已经在上面了 */
const fresh = ref(false)
function found(e: Event) {
  play('meow')
  echoAt(e, '被你找到啦✨', TINTS.sakura)
  if (!spotted.value) { spotted.value = fresh.value = true }
  if (spot(props.meta.id)) void earn('hide_seek')
}
function peek(e: MouseEvent) { if (cameo.value && hits(cameo.value, (e.currentTarget as HTMLElement).getBoundingClientRect(), e.clientX, e.clientY)) found(e) }

// 手机一屏放完：榜单收成按钮，房规不止一条时收进弹窗，按钮上写改了几条
const media = matchMedia('(max-width: 760px), (orientation: portrait), (orientation: landscape) and (max-height: 500px)')
const phone = ref(media.matches)
const onMedia = () => { phone.value = media.matches }
onMounted(() => media.addEventListener('change', onMedia))
onBeforeUnmount(() => media.removeEventListener('change', onMedia))
const auth = useAuthStore()
const board = ref(false), house = ref(false)
const hands = computed(() => mode.value === 'online' && hasHands(props.meta.id))
/** 真正会开局的人数。自己玩的转盘没有人数可选，不能拿默认开满的座位数去算 */
const size = computed(() => { const n = seatChoices.value.includes(seats.value) ? seats.value : seatChoices.value[0] ?? max; return mode.value === 'online' && !engine.value ? max : n })
const fields = computed(() => (props.module.options ?? []).filter(f =>
  !(f.soloOnly && mode.value === 'online') &&
  (f.key !== 'xEqualSeats' || size.value >= 2) &&
  (props.meta.id !== 'jump' && props.meta.id !== 'nes' || mode.value === 'solo' || !f.key.startsWith('x'))))
const extensions = computed(() => fields.value.filter(f => /^x[A-Z]/.test(f.key)))
const enabled = computed(() => extensions.value.filter(f => options.value[f.key]).length)
const tucked = computed(() => !!extensions.value.length || fields.value.length > 10 || (phone.value && fields.value.length + Number(hands.value) > 1))
const summary = computed(() => [props.meta.name, modes.value.find(m => m.value === mode.value)?.label, engine.value ? size.value + ' 人' : ''].filter(Boolean).join(' · '))
function editHouse() {
  draft.value = { ...options.value }
  house.value = true
}
function applyHouse() {
  options.value = normalizeRoomOptions(props.meta.id, draft.value)
  house.value = false
}
const houseSummary = computed(() => {
  const settings = options.value
  if (props.meta.id !== 'mahjong') return ''
  return visibleOptions(fields.value, settings)
    .filter(f => ['mode', 'style', 'ghost', 'multiplier'].includes(f.key) && settings[f.key] !== 'none')
    .map(f => f.choices?.find(c => c.value === settings[f.key])?.label).join(' · ')
})
const changed = computed(() => {
  const plain = (engine.value?.engine.defaultOptions ?? {}) as Record<string, unknown>, now = options.value
  return visibleOptions(fields.value, now).filter((f) => now[f.key] !== plain[f.key]).length + Number(hands.value && now.hands === false)
})

function start() {
  const settings = normalizeRoomOptions(props.meta.id, Object.fromEntries(Object.entries(options.value)
    .filter(([k]) => !(/^x[A-Z]/.test(k) || props.module.options?.some(f => f.key === k && f.soloOnly)) || fields.value.some(f => f.key === k))))
  if (mode.value === 'online') emit('create', { size: size.value, password: password.value.trim(), options: settings })
  else emit('solo', { seats: size.value, difficulty: difficulty.value, hotseat: mode.value === 'hotseat', options: settings })
}
</script>

<template>
  <div class="setup" :style="{ '--hue': meta.hue }">
    <section class="hero">
      <div class="lid" v-on="cameo ? { click: peek } : {}">
        <AssetImage :src="`covers/${meta.id}`" class="cover" :style="coverStyle(meta.id)"><template #fallback><GameArt :kind="meta.id" class="big" :style="coverStyle(meta.id)" /></template></AssetImage>
        <template v-if="cameo">
          <!-- 看不见也按不准的人用这个；放在方糖那儿，拟声词从它头上冒出来 -->
          <button type="button" class="sr-only" data-silent :style="{ left: `${cameo.x * 100}%`, top: `${cameo.y * 100}%` }" @click.stop="found">{{ spotted ? '摸摸封面里的方糖，已经找到了' : '找出封面里藏着的方糖' }}</button>
          <span v-if="spotted" class="cinnabar-stamp seen" :class="{ fresh }" role="status">已<br />找到</span>
        </template>
      </div>
      <h1>{{ meta.name }}</h1><p>{{ meta.tagline }}</p>
      <div class="more"><UiButton size="sm" variant="ghost" @click="emit('rules')"><BookOpen :size="15" />怎么玩</UiButton><UiButton v-if="phone && auth.isLoggedIn && meta.board !== 'none'" size="sm" variant="ghost" @click="board = true"><Trophy :size="15" />榜单</UiButton></div>
    </section>
    <template v-if="meta.board !== 'none'"><GameLeaderboard v-if="phone" v-model:open="board" :meta="meta" /><div v-else class="board"><GameLeaderboard :meta="meta" card /></div></template>
    <form class="card form" @submit.prevent="start">
      <div class="play-config">
        <div v-if="saved" class="saved"><span><b>上次没打完</b><small>{{ saved.setup.hotseat ? '同屏' : '和 AI' }} · 停在第 {{ saved.replay.log.length }} 手</small></span><UiButton size="sm" variant="primary" @click="emit('resume')">接着打</UiButton><button class="icon-button" type="button" aria-label="不要这一局了" title="不要这一局了" @click="emit('discard')"><X :size="17" /></button></div>
        <SegmentedControl v-if="modes.length > 1" v-model="mode" block label="游戏方式" :options="modes" />
        <div v-if="engine && seatChoices.length > 1" class="row seats"><span>{{ mode === 'online' ? '座位数' : '总人数' }}</span><SegmentedControl v-model="seats" small label="人数" :options="seatChoices.map((n) => ({ value: n, label: `${n}` }))" /></div>
        <div v-if="engine && !alone && mode === 'solo'" class="row"><span>AI 水平</span><SegmentedControl v-model="difficulty" small label="AI 水平" :options="[{ value: 'easy', label: '轻松' }, { value: 'normal', label: '普通' }, { value: 'hard', label: '大师' }]" /></div>
      </div>
      <div class="start-config">
        <button v-if="tucked" type="button" class="row house" aria-haspopup="dialog" @click="editHouse"><span>房规{{ extensions.length ? '与扩展' : '' }}</span><em>{{ enabled ? `已开 ${enabled} 项扩展` : houseSummary || (changed ? `改了 ${changed} 条` : '都按默认的') }}<ChevronRight :size="17" /></em></button>
        <GameOptions v-else-if="fields.length || hands" v-model="options" :fields="fields" :kind="meta.id" :hands="hands" />
        <label v-if="mode === 'online'" class="row"><span>房间密码<small>可不填</small></span><input v-model="password" class="input pw" maxlength="20" autocomplete="off" /></label>
        <UiButton type="submit" size="lg" variant="primary" block :loading="creating"><Link2 v-if="mode === 'online'" :size="18" /><Monitor v-else-if="mode === 'hotseat'" :size="18" /><Play v-else :size="18" />{{ mode === 'online' ? '创建房间' : '开始' }}</UiButton>
        <p v-if="mode === 'online'" class="tip"><UsersRound :size="14" />创建后会得到邀请链接，朋友不注册也能填个昵称加入。<template v-if="engine && meta.solo && !alone">人不够时可以让 AI 补位。</template></p>
      </div>
    </form>
    <BaseDialog :open="house" title="本桌房规" room-layout wide @close="house = false">
      <GameOptions v-model="draft" panel :fields="fields" :hands="hands" :kind="meta.id" :summary="summary" />
      <template #footer><UiButton block variant="primary" @click="applyHouse">就这样</UiButton></template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.setup { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); align-items: center; align-content: center; gap: 18px 44px; max-width: 940px; min-height: 100%; margin: 0 auto; padding: 22px 24px 28px; }
.hero { display: grid; justify-items: start; gap: 5px; }
.board { grid-column: 1; align-self: start; } .board:empty { display: none; }
/* 封面像礼盒盖子一样有厚度 */
.lid { position: relative; width: min(330px, 100%); margin-bottom: 12px; border-radius: 16px; }
.big, .cover { width: 100%; aspect-ratio: 16 / 10; border: 2px solid var(--ink); border-radius: 16px; object-fit: cover; box-shadow: 0 5px 0 var(--edge-3d), 0 18px 34px -16px rgba(38, 28, 16, .45); }
/* 键盘聚焦时亮整张封面的边，不把方糖的位置说出来 */
.lid:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 7px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.seen { position: absolute; top: 8px; left: 8px; width: 42px; height: 42px; border-width: 2px; outline-width: 1px; outline-offset: -5px; background: color-mix(in srgb, var(--ivory) 82%, transparent); color: var(--accent-dark); border-color: currentColor; outline-color: currentColor; font-size: 10.5px; pointer-events: none; }
.seen:not(.fresh) { animation: none; }
h1 { font-size: clamp(24px, 3.6vw, 32px); font-weight: 800; letter-spacing: -.02em; line-height: 1.25; }
.hero p { margin-bottom: 4px; font-size: 14.5px; } .more { display: flex; gap: 6px; }
.house { width: 100%; min-height: 42px; padding: 0 9px 0 0; border: 0; background: none; text-align: left; } .house em { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); font-size: 13.5px; font-style: normal; font-weight: 700; }
.form, .play-config, .start-config { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr); align-content: center; gap: var(--form-gap); }
.form { --form-gap: 18px; grid-column: 2; grid-row: 1 / span 2; padding: 22px; }
.play-config:empty { display: none; }
.house em { min-width: 0; text-align: right; }
.house em svg { flex: none; }
.saved { display: flex; align-items: center; gap: 8px; padding: 9px 6px 9px 14px; border: 1.5px solid var(--pine); border-radius: 13px; background: linear-gradient(var(--pine-soft), var(--pine-soft)), var(--surface); } .saved span { flex: 1; min-width: 0; } .saved b { display: block; color: var(--text-h); font-size: 14px; font-weight: 800; line-height: 1.4; } .saved small { display: block; font-size: 12px; line-height: 1.45; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 14px; font-weight: 650; color: var(--text-h); }
.row > span:first-child { flex: none; } .row .segmented { min-width: 0; }
.row small { margin-left: 6px; color: var(--text-faint); font-weight: 400; }
.pw { width: 170px; }
.tip { display: flex; gap: 9px; font-size: 12.5px; line-height: 1.65; }
.tip svg { margin-top: 3px; }
@media (max-width: 760px), (orientation: portrait) { .setup { max-width: 560px; grid-template-columns: minmax(0, 1fr); align-content: center; gap: 14px; padding: 12px 15px; } .hero { grid-template: auto auto 1fr / 132px minmax(0, 1fr); gap: 2px 14px; align-items: center; } .lid { grid-row: 1 / 4; width: 132px; margin-bottom: 5px; border-radius: 13px; } .big, .cover { border-radius: 13px; } .seen { top: 5px; left: 5px; width: 32px; height: 32px; font-size: 9px; letter-spacing: 0; } h1 { align-self: end; font-size: 21px; } .hero p { margin: 0; font-size: 13px; line-height: 1.45; } .more { align-self: start; margin-left: -9px; } .form { grid-column: 1; grid-row: auto; --form-gap: 13px; padding: 14px 15px 16px; } .seats .segmented { gap: 0; } .seats :deep(button) { padding-inline: 11px; } }
@media (max-width: 760px) and (max-height: 700px) { .setup { gap: 10px; padding-block: 8px; } .lid { width: 116px; } .hero { grid-template-columns: 116px minmax(0, 1fr); } .form { --form-gap: 9px; padding-block: 12px 13px; } .tip { line-height: 1.5; } }
@media (orientation: landscape) and (max-height: 500px) {
  .setup { max-width: 940px; grid-template-columns: minmax(0, 1fr); align-content: safe center; gap: 4px; padding: 4px; }
  .hero { display: flex; align-items: center; justify-content: space-between; }
  .hero .lid, .hero p, .tip, .board { display: none; }
  .hero h1 { font-size: clamp(15px, 5vmin, 18px); }
  .hero .more { margin-left: 0; }
  .hero .more :deep(.ui-button) { padding-inline: 8px; }
  .setup .form { --form-gap: clamp(4px, 1.5vmin, 8px); grid-column: 1; grid-row: 2; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: clamp(8px, 3vmin, 18px); padding: var(--form-gap); }
  .start-config { grid-column: 2; }
  .form .row { gap: 5px; font-size: clamp(12px, 4vmin, 14px); }
  .form :deep(.segmented button) { padding-inline: clamp(6px, 2vmin, 10px); }
  .form .pw { min-width: 0; width: 52%; }
  .form :deep(.ui-button.lg) { min-height: 42px; }
  .form .saved { padding: 4px; gap: 4px; }
  .saved small { display: none; }
}
</style>
