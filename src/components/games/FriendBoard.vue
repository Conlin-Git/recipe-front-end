<script setup lang="ts">
/** 亲友战绩榜：本月 / 全部，附各游戏最高分，可以导出一张海报。 */
import { Download, Flame, Share2, Star } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getFriendBoard, type FriendBoard } from '../../api/rooms'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { imageUrl } from '../../design-system/wechat'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { drawGamePoster } from '../../utils/gamePoster'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'

/** bare：放在弹窗里用，标题由弹窗给 */
defineProps<{ bare?: boolean }>()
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
const file = () => new File([poster.value!.blob], `方桌战绩-${board.value!.label.replaceAll(' ', '')}.png`, { type: 'image/png' })
const canShare = computed(() => !!poster.value && !!navigator.canShare?.({ files: [file()] }))
async function draw() {
  if (!board.value || drawing.value) return
  drawing.value = true
  try { const blob = await drawGamePoster(board.value, nameOf), url = await imageUrl(blob); if (gone) return URL.revokeObjectURL(url); drop(); poster.value = { blob, url }; play('success') } catch (e) { toast.error(e instanceof Error ? e.message : '海报没有生成，请重试') } finally { drawing.value = false }
}
function drop() { if (poster.value) URL.revokeObjectURL(poster.value.url); poster.value = null }
function save() { const a = document.createElement('a'); a.href = poster.value!.url; a.download = file().name; a.click() }
const share = () => navigator.share({ files: [file()], title: '亲友战绩' }).catch(() => {})
let gone = false
onBeforeUnmount(() => { gone = true; version++; drop() })
</script>

<template>
  <section class="friend-board" :class="{ bare }" aria-label="亲友战绩榜">
    <header><h2 v-if="!bare">亲友战绩榜</h2>
      <div class="tools"><SegmentedControl v-model="period" small label="时间范围" :options="[{ value: 'month', label: '本月榜' }, { value: 'all', label: '全部时间' }]" /><UiButton size="sm" :loading="drawing" :disabled="!board?.players.length" @click="draw"><Download v-if="!drawing" :size="15" />生成海报</UiButton></div></header>
    <EmptyState v-if="failed" mood="mend" title="战绩榜没有取到" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!board" class="skeleton wait" />
    <EmptyState v-else-if="!board.players.length" mood="cheer" :title="period === 'month' ? '这个月还没有人开局' : '还没有联机战绩'" description="登录后和朋友联机打完一局，就会记在这里。" />
    <div v-else class="roster">
      <ol :key="`p-${period}`" class="podium"><li v-for="(p, i) in board.players.slice(0, 3)" :key="p.user_id" :class="[`p${i + 1}`, { me: p.user_id === auth.user?.id }]"><i class="medal-wax" :class="`wax-${i + 1}`">{{ i + 1 }}</i><UserAvatar role="user" :avatar-url="p.avatar" :size="i ? 40 : 50" /><b>{{ p.name }}</b><em class="num">{{ p.wins }}<small> 胜</small></em><span v-if="p.title" class="tag" :title="p.title.desc">{{ p.title.name }}</span><small>{{ p.plays }} 局 · 胜率 {{ p.rate }}%</small><small class="feats"><span :title="`最长连胜 ${p.streak} 局`"><Flame :size="12" />{{ p.streak }}</span><span :title="`MVP ${p.mvp} 次：三人及以上的局里独自夺冠`"><Star :size="12" />{{ p.mvp }}</span></small><small class="often">常玩 {{ p.games.map((g) => nameOf(g.game)).join('、') }}</small></li></ol>
      <ol v-if="board.players.length > 3" class="rows">
        <li v-for="(p, i) in board.players.slice(3)" :key="p.user_id" :class="{ me: p.user_id === auth.user?.id }" :style="{ '--ri': Math.min(i, 10) }">
          <span class="rank num">{{ i + 4 }}</span><UserAvatar role="user" :avatar-url="p.avatar" :size="34" />
          <div class="who"><b>{{ p.name }}<span v-if="p.title" class="tag" :title="p.title.desc">{{ p.title.name }}</span></b><small>常玩 {{ p.games.map((g) => nameOf(g.game)).join('、') }}</small></div>
          <span class="mark" :title="`最长连胜 ${p.streak} 局`"><Flame :size="14" /><i class="num">{{ p.streak }}</i></span><span class="mark" :title="`MVP ${p.mvp} 次：三人及以上的局里独自夺冠`"><Star :size="14" /><i class="num">{{ p.mvp }}</i></span>
          <span class="rate"><b class="num">{{ p.wins }}<small>/{{ p.plays }}</small></b><i class="bar"><u :style="{ transform: `scaleX(${p.rate / 100})` }" /></i></span><em class="num">{{ p.rate }}%</em>
        </li>
      </ol>
      <div v-if="records.length" class="records"><h3>各游戏最高分</h3><ul><li v-for="r in records" :key="r.game"><span>{{ nameOf(r.game) }}<small>{{ r.name }}</small></span><b class="num">{{ r.score.toLocaleString() }}</b></li></ul></div>
    </div>
    <BaseDialog :open="!!poster" title="战绩海报" @close="drop"><img v-if="poster" class="poster" :src="poster.url" :alt="`${board?.label}亲友战绩海报`" /><p class="tip">手机上也可以长按图片保存。</p><div class="acts"><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><UiButton variant="primary" @click="save"><Download :size="16" />保存图片</UiButton></div></BaseDialog>
  </section>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; margin: 28px 0 16px; } .bare header { margin: 0 0 16px; }
h2 { font-size: 16px; font-weight: 800; } .tools { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px; } .bare .tools { justify-content: space-between; }
.wait { height: 220px; border-radius: 16px; }
ol, ul { margin: 0; padding: 0; list-style: none; }
.podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; align-items: end; gap: 10px; max-width: 560px; margin: 0 auto; padding-top: 14px; }
.podium li { position: relative; display: grid; justify-items: center; gap: 5px; min-width: 0; padding: 22px 8px 12px; border: 1.5px solid var(--border); border-radius: 15px; background: var(--surface-2); text-align: center; box-shadow: 0 2.5px 0 var(--edge-3d); animation: rise .46s var(--ease-spring) backwards; } .podium .medal-wax { position: absolute; top: -13px; width: 32px; height: 32px; }
.podium .p2 { order: 1; animation-delay: 70ms; } .podium .p1 { order: 2; padding: 26px 8px 20px; border-color: var(--brass); background: linear-gradient(180deg, var(--brass-soft), var(--surface)); } .p1 .medal-wax { top: -16px; width: 38px; height: 38px; font-size: 17px; } .podium .p3 { order: 3; animation-delay: 140ms; } .podium .me { border-color: var(--sakura); }
.podium b { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 13.5px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; } .podium em { color: var(--accent); font-size: 21px; line-height: 1.1; } .podium small { font-size: 11px; line-height: 1.3; } .feats, .feats span { display: inline-flex; align-items: center; gap: 3px; } .feats { gap: 9px; } .feats svg { color: var(--amber); } .often { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@keyframes rise { from { opacity: 0; transform: translateY(22px) scale(.92); } }
.rows { display: grid; gap: 8px; margin-top: 16px; padding-bottom: 3px; }
.rows li { display: grid; grid-template-columns: 24px auto minmax(0, 1fr) auto auto 116px 44px; align-items: center; gap: 12px; padding: 9px 14px 9px 10px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface-2); animation: rise .36s var(--ease-spring) backwards; animation-delay: calc(var(--ri) * 40ms + 160ms); } .rows .me { border-color: var(--sakura); background: linear-gradient(var(--sakura-soft), var(--sakura-soft)), var(--surface); }
.rank { color: var(--text-faint); font-size: 13.5px; font-weight: 800; text-align: center; }
.who { min-width: 0; } .who b { display: flex; align-items: center; gap: 8px; color: var(--text-h); font-size: 14px; } .who > small { display: block; overflow: hidden; margin-top: 1px; font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
.mark { display: inline-flex; align-items: center; gap: 4px; min-width: 34px; font-size: 13px; } .mark i { font-style: normal; } .mark svg { color: var(--amber); }
.rate b { color: var(--text-h); font-size: 13.5px; } .rate small { color: var(--text-faint); font-weight: 400; } .bar { display: block; height: 7px; margin-top: 4px; overflow: hidden; border-radius: 99px; background: var(--surface-3); } .bar u { display: block; height: 100%; border-radius: 99px; background: var(--pine); transform-origin: left; animation: grow .6s var(--ease-out) backwards .2s; } @keyframes grow { from { transform: scaleX(0); } }
em { color: var(--text-h); font-size: 13.5px; font-style: normal; font-weight: 800; text-align: right; }
.records { margin-top: 20px; padding-top: 16px; border-top: 1.5px dashed var(--border-strong); } h3 { margin-bottom: 11px; font-size: 14px; font-weight: 800; }
.records ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 9px; } .records li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 13px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); color: var(--text-h); font-size: 13.5px; font-weight: 650; } .records small { display: block; margin-top: 1px; color: var(--text); font-size: 11.5px; font-weight: 400; } .records b { color: var(--amber); font-size: 16px; }
.poster { width: min(100%, 290px); height: auto; margin: 0 auto; border-radius: 14px; box-shadow: var(--shadow-2); }
.tip { margin-top: 14px; font-size: 12.5px; text-align: center; } .acts { display: flex; justify-content: center; gap: 10px; margin-top: 14px; }
@media (max-width: 720px) { .rows li { grid-template-columns: 20px auto minmax(0, 1fr) auto; gap: 6px 10px; } .mark, .rate { display: none; } .podium { gap: 7px; } }
/* 手机上标题单独一行，两个控件才能并排 */
@media (max-width: 480px) { h2 { flex: 1 0 100%; } .tools { justify-content: space-between; } }
</style>
