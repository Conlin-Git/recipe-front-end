<script setup lang="ts">
import { Archive, Camera, KeyRound, LogOut, Palette, Pencil, Settings, UserX } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { changePassword } from '../../api/auth'
import { getAchievements, getStats, type Achievement } from '../../api/rooms'
import { getMe, updateMe, uploadAvatar } from '../../api/user'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
import FriendBoard from '../../components/games/FriendBoard.vue'
import FoilGlint from '../../components/desk/FoilGlint.vue'
import DeleteAccount from '../../components/me/DeleteAccount.vue'
import { badgeIcon } from '../../components/table/badges'
import TicketAlbum from '../../components/table/TicketAlbum.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'

/** 行为型彩蛋没解锁时不剧透做法 */
const SECRET = new Set(['konami', 'terminal', 'night_owl', 'sugar'])
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const stats = ref<Awaited<ReturnType<typeof getStats>>>([])
const achievements = ref<Achievement[]>([])
const ready = ref(false)
/** 没取到和真的一局没玩过要分清：取不到时不能摆一排 0 出来 */
const lost = ref(false)

async function load() {
  const [me, s, a] = await Promise.allSettled([auth.user ? Promise.resolve(auth.user) : getMe(), getStats(), getAchievements()])
  if (me.status === 'fulfilled') auth.setUser(me.value)
  if (s.status === 'fulfilled') stats.value = s.value
  if (a.status === 'fulfilled') achievements.value = a.value
  lost.value = s.status === 'rejected' || a.status === 'rejected'
  ready.value = true
}
onMounted(load)
// ---- 手机上分三个标签，一次只看一块；电脑上全摆着，切换条不出现 ----
type Tab = 'record' | 'shelf' | 'setup'
const TABS: Array<{ value: Tab; label: string }> = [{ value: 'record', label: '战绩' }, { value: 'shelf', label: '收藏' }, { value: 'setup', label: '设置' }]
/** 记在这一条浏览历史上：从像素画板退回来还停在「设置」，重新点进来从「战绩」开始 */
const kept = TABS.find((t) => t.value === history.state?.meTab)?.value
const tab = ref<Tab>(kept ?? 'record')
watch(tab, (meTab) => history.replaceState({ ...history.state, meTab }, ''))
const board = ref<'mine' | 'friends'>('mine')
const shelf = ref<'badges' | 'tickets'>('badges')
const album = ref<InstanceType<typeof TicketAlbum>>()
const showing = computed(() => ({ record: board.value, shelf: shelf.value, setup: '' })[tab.value])

/** 点徽章翻面看解锁条件；没解锁的也能翻，背面写怎么拿 */
const flipped = ref(new Set<string>())
function flip(a: Achievement, i: number, e: Event) {
  const next = new Set(flipped.value)
  if (!next.delete(a.code)) next.add(a.code)
  flipped.value = next
  play('gem', i % 6)
  vibrate(6)
  if (a.unlocked_at) echoAt(e, '✨', TINTS.brass)
}
const unlocked = computed(() => achievements.value.filter((a) => a.unlocked_at).length)
const online = computed(() => stats.value.filter((s) => s.mode === 'online'))
const totals = computed(() => ({ plays: online.value.reduce((n, s) => n + s.plays, 0), wins: online.value.reduce((n, s) => n + s.wins, 0) }))
const rows = computed(() => stats.value.map((s) => ({ ...s, name: gameById(s.game)?.name ?? s.game, text: s.mode === 'online' ? `${s.plays} 局，赢 ${s.wins} 局` : `玩过 ${s.plays} 次，最好 ${s.best}` })).sort((a, b) => b.plays - a.plays))

// ---- 资料 ----
const editing = ref(false)
const nickname = ref('')
const saving = ref(false)
const uploading = ref(false)
async function save() {
  const value = nickname.value.trim()
  if (!value || saving.value) return
  saving.value = true
  try { auth.setUser(await updateMe({ nickname: value })); editing.value = false; toast.success('昵称已更新') } catch (e) { toast.error(e instanceof Error ? e.message : '没有保存成功') } finally { saving.value = false }
}
async function pickAvatar(files: FileList | null) {
  const file = files?.[0]
  if (!file) return
  if (file.size > 10 * 1024 * 1024) { toast.error('头像不能超过 10MB'); return }
  uploading.value = true
  try { auth.setUser(await uploadAvatar(file)); toast.success('头像已更新') } catch (e) { toast.error(e instanceof Error ? e.message : '头像上传失败') } finally { uploading.value = false }
}

// ---- 改密 ----
const passwordOpen = ref(false)
const form = reactive({ old: '', next: '', again: '', error: '', busy: false })
async function submitPassword() {
  form.error = ''
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(form.next)) { form.error = '新密码至少 8 位，且同时包含字母和数字'; return }
  if (form.next !== form.again) { form.error = '两次输入的新密码不一致'; return }
  form.busy = true
  try {
    auth.setToken((await changePassword(form.old, form.next)).access_token)
    Object.assign(form, { old: '', next: '', again: '' })
    passwordOpen.value = false
    toast.success('密码已修改，其他设备需要重新登录')
  } catch (e) { form.error = e instanceof Error ? e.message : '修改失败，请重试' } finally { form.busy = false }
}
const leaving = ref(false)
function logout() { auth.logout(); void router.push('/') }
const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <div class="page fit-page profile-page" :data-tab="tab">
    <section class="card profile">
      <label class="portrait press" :class="{ busy: uploading }"><UserAvatar role="user" :avatar-url="auth.user?.avatar_url" :size="92" /><span><Camera :size="17" /></span><input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" :disabled="uploading" @change="pickAvatar(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
      <div class="who">
        <form v-if="editing" @submit.prevent="save"><input v-model="nickname" class="input" maxlength="20" aria-label="昵称" autofocus /><UiButton type="submit" size="sm" variant="primary" :loading="saving" :disabled="!nickname.trim()">保存</UiButton><UiButton size="sm" variant="ghost" @click="editing = false">取消</UiButton></form>
        <h1 v-else>{{ auth.user?.nickname || auth.user?.username }}<button class="icon-button" type="button" aria-label="改昵称" @click="nickname = auth.user?.nickname || auth.user?.username || ''; editing = true"><Pencil :size="17" /></button></h1>
        <p>@{{ auth.user?.username }}<template v-if="auth.user?.created_at">，{{ when(auth.user.created_at) }} 加入</template></p>
      </div>
      <SegmentedControl v-model="tab" class="tabs" block label="我的" :options="TABS" />
      <dl><div><dt>联机局数</dt><dd class="num">{{ lost && !stats.length ? '–' : totals.plays }}</dd></div><div><dt>赢了</dt><dd class="num">{{ lost && !stats.length ? '–' : totals.wins }}</dd></div><div><dt>徽章</dt><dd class="num"><template v-if="lost && !achievements.length">–</template><template v-else>{{ unlocked }}<small>/{{ achievements.length }}</small></template></dd></div></dl>
      <div class="acts"><UiButton size="sm" @click="router.push('/life/pixel')"><Palette :size="15" />画个像素头像</UiButton><UiButton size="sm" @click="passwordOpen = true"><KeyRound :size="15" />修改密码</UiButton><UiButton size="sm" @click="ui.drawerOpen = true"><Archive :size="15" />拉开抽屉</UiButton><UiButton size="sm" @click="ui.settingsOpen = true"><Settings :size="15" />设置与关于</UiButton><UiButton size="sm" variant="ghost" @click="logout"><LogOut :size="15" />退出登录</UiButton><UiButton size="sm" variant="ghost" @click="leaving = true"><UserX :size="15" />注销账号</UiButton></div>
    </section>

    <div class="shelves">
      <SegmentedControl v-if="tab === 'shelf'" v-model="shelf" small label="看哪样收藏" :options="[{ value: 'badges', label: '徽章墙' }, { value: 'tickets', label: '票根册' }]" /><SegmentedControl v-else v-model="board" small label="看谁的战绩" :options="[{ value: 'mine', label: '我的战绩' }, { value: 'friends', label: '亲友榜' }]" />
      <small v-if="tab === 'shelf'">{{ shelf === 'badges' ? '点一下翻到背面' : '联机打完一局，撕一张留下' }}</small>
    </div>

    <div class="part" :class="{ off: showing !== 'badges' }">
      <h2>徽章墙 <small>点一下翻到背面</small></h2>
      <ul class="badges">
        <li v-for="(a, i) in achievements" :key="a.code" class="stagger-item" :class="{ got: a.unlocked_at }" :style="{ '--si': Math.min(i, 12) }">
          <button type="button" class="flip" :class="{ flipped: flipped.has(a.code) }" data-silent :aria-pressed="flipped.has(a.code)" :aria-label="`${a.name}，${a.unlocked_at ? `${when(a.unlocked_at)} 解锁` : '还没解锁'}`" @click="flip(a, i, $event)">
            <span class="face"><span class="coin"><component :is="badgeIcon(a.icon)" :size="24" :stroke-width="1.9" /></span><b>{{ a.name }}</b><FoilGlint v-if="a.code === 'explorer' && a.unlocked_at" paper /></span>
            <span class="face back"><b>{{ a.name }}</b><small>{{ !a.unlocked_at && SECRET.has(a.code) ? '藏在某个地方' : a.desc }}</small><em>{{ a.unlocked_at ? when(a.unlocked_at) : '未解锁' }}</em></span>
          </button>
        </li>
        <li v-for="n in ready ? 0 : 8" :key="`s${n}`" class="skeleton wait" />
      </ul>
      <EmptyState v-if="ready && !achievements.length && tab === 'shelf'" mood="mend" title="徽章没有取到" description="多半是网络断了一下。"><UiButton variant="primary" @click="load">再取一次</UiButton></EmptyState>
    </div>

    <div class="part" :class="{ off: showing !== 'tickets' }">
      <TicketAlbum ref="album" />
      <EmptyState v-if="showing === 'tickets' && album?.state === 'missing'" class="no-ticket" mood="mend" title="票根没有取到" description="票根都还在，检查一下网络再翻一次。"><UiButton size="sm" @click="album.load()">再翻一次</UiButton></EmptyState>
      <EmptyState v-else-if="showing === 'tickets' && album?.state === 'ready'" class="no-ticket" mood="search" title="还没有翻到票根" description="联机打完一局，就会撕一张留在这里。" />
    </div>

    <div class="part" :class="{ off: showing !== 'friends' }"><FriendBoard /></div>

    <div class="part" :class="{ off: showing !== 'mine' }">
      <h2>我的战绩</h2>
      <ul v-if="rows.length" class="card stats"><li v-for="r in rows" :key="r.game + r.mode"><b>{{ r.name }}</b><span v-if="r.mode === 'online'" class="bar"><i :style="{ transform: `scaleX(${r.plays ? r.wins / r.plays : 0})` }" /></span><span class="text num">{{ r.text }}</span></li></ul>
      <EmptyState v-else-if="ready && lost" mood="mend" title="战绩没有取到" description="多半是网络断了一下，记下的成绩都还在。"><UiButton variant="primary" @click="load">再取一次</UiButton></EmptyState>
      <EmptyState v-else-if="ready" mood="cheer" title="还没有战绩" description="去开桌玩一局，成绩会记在这里。"><UiButton variant="primary" @click="router.push('/games')">去开桌</UiButton></EmptyState>
    </div>

    <DeleteAccount :open="leaving" @close="leaving = false" />
    <BaseDialog :open="passwordOpen" title="修改密码" @close="passwordOpen = false">
      <form class="pw" @submit.prevent="submitPassword">
        <input type="text" name="username" autocomplete="username" :value="auth.user?.username" hidden />
        <label><span class="field-label">当前密码</span><input v-model="form.old" class="input" type="password" autocomplete="current-password" required /></label>
        <label><span class="field-label">新密码</span><input v-model="form.next" class="input" type="password" autocomplete="new-password" required minlength="8" maxlength="64" /></label>
        <label><span class="field-label">再输一遍</span><input v-model="form.again" class="input" type="password" autocomplete="new-password" required /></label>
        <p v-if="form.error" class="error" role="alert">{{ form.error }}</p>
        <UiButton type="submit" variant="primary" size="lg" block :loading="form.busy" :disabled="!form.old || !form.next || !form.again">确认修改</UiButton>
      </form>
    </BaseDialog>
  </div>
</template>

<style scoped>
.profile-page { max-width: 900px; }
.profile { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 16px 22px; padding: 20px 22px; background: linear-gradient(115deg, var(--sakura-soft), transparent 55%), var(--surface); }
/* 手账本左侧的装订孔 */
.profile::after { content: ''; position: absolute; left: 7px; top: 14px; bottom: 14px; width: 6px; background: radial-gradient(circle, var(--canvas-deep) 2.6px, transparent 3px) 0 0 / 6px 18px; pointer-events: none; }
.portrait { position: relative; margin-left: 6px; border: 3px solid var(--sakura); border-radius: 50%; cursor: pointer; } .portrait > span { position: absolute; right: -5px; bottom: -5px; display: grid; place-items: center; width: 30px; height: 30px; border: 2.5px solid var(--surface); border-radius: 50%; background: var(--sakura); color: #fffdf7; } .busy { opacity: .5; }
h1 { display: flex; align-items: center; gap: 4px; font-size: 20px; font-weight: 800; overflow-wrap: anywhere; } .who p { margin-top: 2px; font-size: 13px; }
.who form { display: flex; flex-wrap: wrap; gap: 8px; } .who .input { flex: 1 1 160px; min-height: 38px; }
dl { display: flex; gap: 10px; margin: 0; text-align: center; } dl > div { min-width: 74px; padding: 8px 12px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); } dt { font-size: 11.5px; } dd { margin: 0; color: var(--text-h); font-size: 21px; font-weight: 800; line-height: 1.25; } dd small { font-size: 12.5px; font-weight: 500; color: var(--text-faint); }
.acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 9px; padding-top: 16px; border-top: 1.5px dashed var(--border-strong); }
h2 { margin: 26px 0 13px; font-size: 16px; font-weight: 800; } h2 small { margin-left: 8px; color: var(--text-faint); font-size: 12px; font-weight: 500; }
.badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; perspective: 900px; } .wait { height: 118px; border-radius: 14px; }
/* 金属烤漆徽章：整块 3D 翻面 */
.flip { position: relative; display: block; width: 100%; height: 118px; padding: 0; border: 0; background: none; transform-style: preserve-3d; transition: transform .55s var(--ease-spring); } .flipped { transform: rotateY(180deg); }
.face { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 10px 9px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface-2); text-align: center; box-shadow: 0 2.5px 0 var(--edge-3d); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.back { gap: 4px; transform: rotateY(180deg); } .got .back { border-color: var(--brass); background: linear-gradient(135deg, var(--brass-soft), var(--surface)); }
.coin { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: var(--surface-3); color: var(--text-faint); box-shadow: inset 0 0 0 3px rgba(255, 253, 247, .4); }
.got .coin { background: conic-gradient(from 200deg, #f6d477, #d6941b, #fce8a8, #c47e0d, #f6d477); color: #5b3a05; box-shadow: inset 0 0 0 3px rgba(255, 255, 255, .45), 0 4px 10px rgba(180, 120, 15, .3); }
.face b { color: var(--text-h); font-size: 13px; font-weight: 750; line-height: 1.3; } li:not(.got) .face b { color: var(--text); } .face small { font-size: 11px; line-height: 1.4; } .face em { color: var(--accent); font-size: 10.5px; font-style: normal; font-weight: 700; } li:not(.got) .face em { color: var(--text-faint); }
.stats { margin: 0; padding: 5px 18px; list-style: none; } .stats li { display: flex; align-items: center; gap: 16px; min-height: 46px; font-size: 13.5px; } .stats li + li { border-top: 1px solid var(--border); } .stats b { flex: 0 0 104px; color: var(--text-h); font-weight: 700; } .bar { flex: 1; height: 7px; overflow: hidden; border-radius: 99px; background: var(--surface-3); } .bar i { display: block; height: 100%; border-radius: 99px; background: var(--pine); transform-origin: left; } .text { margin-left: auto; font-size: 12.5px; }
.pw { display: grid; gap: 16px; } .error { font-size: 13.5px; color: var(--danger); }
@media (max-width: 720px) { .profile { grid-template-columns: auto minmax(0, 1fr); padding: 16px 15px; } .portrait > :first-child { width: 68px !important; height: 68px !important; } dl { grid-column: 1 / -1; } dl > div { flex: 1; min-width: 0; } .acts { gap: 8px; } .badges { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; } .stats { padding-inline: 14px; } .stats b { flex-basis: 84px; } }
/* 手机：头像昵称和标签一直在上面，标签下面一次只放一块 */
.profile > .tabs, .shelves { display: none; }
@media (max-width: 767px) {
  .profile { grid-template-columns: auto minmax(0, 1fr); gap: 11px 14px; padding: 13px; } .profile > .tabs { grid-column: 1 / -1; display: flex; } dl { grid-column: 1 / -1; } dl > div { flex: 1; min-width: 0; }
  .portrait > :first-child { width: 58px !important; height: 58px !important; } .portrait > span { width: 27px; height: 27px; } h1 { font-size: 18px; line-height: 1.3; } .who p { overflow-wrap: anywhere; text-wrap: balance; } .who .input { flex-basis: 100%; }
  .profile-page:not([data-tab='record']) dl, .profile-page:not([data-tab='setup']) .acts, .profile-page[data-tab='setup'] .shelves, .part.off { display: none; }
  .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 10px; padding: 3px 0 5px; border: 0; } .acts > * { min-height: 50px; }
  /* 切换条的按钮本来是 38px，手机上补到 40px */
  .fit-page :deep(.segmented button) { min-height: 40px; }
  .shelves { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 11px 0; } .shelves small { overflow: hidden; color: var(--text-faint); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
  /* 标签已经写着名字，各块自己的标题收起来 */
  .part > h2, .part :deep(.album > h2), .part :deep(.friend-board > header > h2) { display: none; } .part :deep(.friend-board > header) { margin: 0 0 8px; }
  .album + .no-ticket { display: none; }
}
/* 手机一屏：标签下面那一块吃掉剩下的高度，放不下的长列表在里面自己滚 */
@media (max-width: 767px) and (min-height: 600px) {
  .profile, .shelves { flex: none; }
  .part { --side: 15px; flex: 1; min-height: 0; margin: 0 calc(-1 * var(--side)) -12px; padding: 0 var(--side) 14px; overflow: hidden auto; overscroll-behavior: contain; }
  .part :deep(.empty) { padding-block: 2px; }
  /* 十六枚徽章四乘四正好一屏，再矮就滚 */
  .badges { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(90px, 1fr); gap: 8px; height: 100%; max-height: 500px; } .flip, .wait { height: 100%; }
  .face { gap: 6px; padding: 7px 5px; } .face b { font-size: 12px; word-break: keep-all; overflow-wrap: anywhere; } .back { gap: 3px; } .face small { font-size: 10.5px; line-height: 1.35; } .coin { width: 40px; height: 40px; }
}
@media (max-width: 375px) and (min-height: 600px) { .part { --side: 12px; } }
label:has(> input[type='file']:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
label:has(> input[type='file']) { position: relative; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
