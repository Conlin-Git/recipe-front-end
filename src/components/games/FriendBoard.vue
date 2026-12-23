<script setup lang="ts">
/** 亲友战绩榜：本月 / 全部，附各游戏最高分，可以导出一张海报。 */
import { Download, Flame, Share2, Star, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getFriendBoard, type FriendBoard } from '../../api/rooms'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { drawGamePoster } from '../../utils/gamePoster'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'

const auth = useAuthStore()
const period = ref<'month' | 'all'>('month')
const board = ref<FriendBoard | null>(null)
const failed = ref('')
const nameOf = (game: string) => gameById(game)?.name ?? game
const records = computed(() => [...(board.value?.records ?? [])].sort((a, b) => nameOf(a.game).localeCompare(nameOf(b.game), 'zh')))
let version = 0
async function load() {
  const own = ++version
  failed.value = ''
  try { const data = await getFriendBoard(period.value); if (own === version) board.value = data } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '战绩榜加载失败' }
}
watch(period, load)
onMounted(load)

// ---- 海报 ----
const drawing = ref(false)
const poster = ref<{ url: string; blob: Blob } | null>(null)
const file = () => new File([poster.value!.blob], `阿福战绩-${board.value!.label.replaceAll(' ', '')}.png`, { type: 'image/png' })
const canShare = computed(() => !!poster.value && !!navigator.canShare?.({ files: [file()] }))
async function draw() {
  if (!board.value || drawing.value) return
  drawing.value = true
  try { const blob = await drawGamePoster(board.value, nameOf); if (gone) return; drop(); poster.value = { blob, url: URL.createObjectURL(blob) }; play('success') } catch (e) { toast.error(e instanceof Error ? e.message : '海报没有生成，请重试') } finally { drawing.value = false }
}
function drop() { if (poster.value) URL.revokeObjectURL(poster.value.url); poster.value = null }
function save() { const a = document.createElement('a'); a.href = poster.value!.url; a.download = file().name; a.click() }
const share = () => navigator.share({ files: [file()], title: '亲友战绩' }).catch(() => {})
let gone = false
onBeforeUnmount(() => { gone = true; version++; drop() })
</script>

<template>
  <section class="friend-board" aria-labelledby="friend-board-title">
    <header><h2 id="friend-board-title">亲友战绩榜</h2>
      <div class="tools"><SegmentedControl v-model="period" small label="时间范围" :options="[{ value: 'month', label: '本月' }, { value: 'all', label: '全部' }]" /><UiButton size="sm" :loading="drawing" :disabled="!board?.players.length" @click="draw"><Download v-if="!drawing" :size="15" />生成海报</UiButton></div></header>
    <EmptyState v-if="failed" title="战绩榜没有取到" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!board" class="skeleton wait" />
    <EmptyState v-else-if="!board.players.length" :icon="Trophy" :title="period === 'month' ? '这个月还没有人开局' : '还没有联机战绩'" description="登录后和朋友联机打完一局，就会记在这里。" />
    <div v-else class="card roster">
      <ol>
        <li v-for="(p, i) in board.players" :key="p.user_id" :class="{ me: p.user_id === auth.user?.id }">
          <span class="rank num" :class="`r${i + 1}`">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="p.avatar" :size="38" />
          <div class="who"><b>{{ p.name }}<span v-if="p.title" class="tag" :title="p.title.desc">{{ p.title.name }}</span></b><small>常玩 {{ p.games.map((g) => nameOf(g.game)).join('、') }}</small></div>
          <span class="mark" :title="`最长连胜 ${p.streak} 局`"><Flame :size="15" /><i class="num">{{ p.streak }}</i></span><span class="mark" :title="`MVP ${p.mvp} 次：三人及以上的局里独自夺冠`"><Star :size="15" /><i class="num">{{ p.mvp }}</i></span>
          <span class="rate"><b class="num">{{ p.wins }}<small>/{{ p.plays }}</small></b><i class="bar"><u :style="{ transform: `scaleX(${p.rate / 100})` }" /></i></span><em class="num">{{ p.rate }}%</em>
        </li>
      </ol>
      <div v-if="records.length" class="records"><h3>各游戏最高分</h3><ul><li v-for="r in records" :key="r.game"><span>{{ nameOf(r.game) }}<small>{{ r.name }}</small></span><b class="num">{{ r.score.toLocaleString() }}</b></li></ul></div>
    </div>
    <BaseDialog :open="!!poster" title="战绩海报" @close="drop"><img v-if="poster" class="poster" :src="poster.url" :alt="`${board?.label}亲友战绩海报`" /><p class="tip">手机上也可以长按图片保存。</p><div class="acts"><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><UiButton variant="primary" @click="save"><Download :size="16" />保存图片</UiButton></div></BaseDialog>
  </section>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin: 38px 0 17px; }
h2 { font-size: 19px; } .tools { display: flex; align-items: center; gap: 10px; }
.wait { height: 220px; border-radius: 20px; }
.roster { padding: 8px 26px; }
ol, ul { margin: 0; padding: 0; list-style: none; }
ol li { display: grid; grid-template-columns: 26px auto minmax(0, 1fr) auto auto 132px 48px; align-items: center; gap: 16px; min-height: 72px; } ol li + li { border-top: 1px solid var(--border); }
.me .who > b { color: var(--accent); }
.rank { color: var(--text-faint); font-size: 16px; font-weight: 700; text-align: center; } .r1 { color: #d9940f; } .r2 { color: #8894a6; } .r3 { color: #b56d3c; }
.who { min-width: 0; } .who b { display: flex; align-items: center; gap: 9px; color: var(--text-h); font-size: 15px; } .who > small { display: block; overflow: hidden; margin-top: 3px; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
.mark { display: inline-flex; align-items: center; gap: 5px; min-width: 40px; color: var(--text); font-size: 14px; } .mark i { font-style: normal; } .mark svg { color: var(--amber); }
.rate b { color: var(--text-h); font-size: 14.5px; } .rate small { color: var(--text-faint); font-weight: 400; } .bar { display: block; height: 6px; margin-top: 6px; overflow: hidden; border-radius: 9px; background: var(--surface-3); } .bar u { display: block; height: 100%; border-radius: 9px; background: var(--success); transform-origin: left; }
em { color: var(--text-h); font-size: 14.5px; font-style: normal; font-weight: 650; text-align: right; }
.records { padding: 22px 0 18px; border-top: 1px solid var(--border); } h3 { margin-bottom: 12px; font-size: 14.5px; }
.records ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; } .records li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 15px; border-radius: 12px; background: var(--surface-2); color: var(--text-h); font-size: 14px; } .records small { display: block; margin-top: 1px; color: var(--text); font-size: 12px; } .records b { font-size: 17px; }
.poster { width: min(100%, 290px); height: auto; margin: 0 auto; border-radius: 16px; box-shadow: var(--shadow-2); }
.tip { margin-top: 14px; font-size: 13px; text-align: center; } .acts { display: flex; justify-content: center; gap: 10px; margin-top: 16px; }
@media (max-width: 720px) { .roster { padding: 4px 16px; } ol li { grid-template-columns: 20px auto minmax(0, 1fr) auto; gap: 6px 12px; padding: 13px 0; } .mark { display: none; } .rate { display: none; } }
</style>
