<script setup lang="ts">
import { Camera, ChefHat, Crown, Dices, Feather, Footprints, Gamepad2, Keyboard, KeyRound, LogOut, Music, Palette, Pencil, Refrigerator, Settings, StickyNote, Terminal, Trophy, type LucideIcon } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { changePassword } from '../../api/auth'
import { getAchievements, getStats, type Achievement } from '../../api/rooms'
import { getMe, updateMe, uploadAvatar } from '../../api/user'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
import FriendBoard from '../../components/games/FriendBoard.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { gameById } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'

const ICONS: Record<string, LucideIcon> = { gamepad: Gamepad2, terminal: Terminal, 'chef-hat': ChefHat, refrigerator: Refrigerator, music: Music, palette: Palette, 'sticky-note': StickyNote, trophy: Trophy, crown: Crown, dices: Dices, footprints: Footprints, feather: Feather, keyboard: Keyboard }
/** 行为型彩蛋没解锁时不剧透做法 */
const SECRET = new Set(['konami', 'terminal'])
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const stats = ref<Awaited<ReturnType<typeof getStats>>>([])
const achievements = ref<Achievement[]>([])
const ready = ref(false)

onMounted(async () => {
  const [me, s, a] = await Promise.allSettled([auth.user ? Promise.resolve(auth.user) : getMe(), getStats(), getAchievements()])
  if (me.status === 'fulfilled') auth.setUser(me.value)
  if (s.status === 'fulfilled') stats.value = s.value
  if (a.status === 'fulfilled') achievements.value = a.value
  if (s.status === 'rejected' || a.status === 'rejected') toast.error('战绩没有加载完整，刷新再试')
  ready.value = true
})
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
function logout() { auth.logout(); void router.push('/') }
const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <div class="page profile-page">
    <section class="card profile">
      <label class="avatar press" :class="{ busy: uploading }"><UserAvatar role="user" :avatar-url="auth.user?.avatar_url" :size="92" /><span><Camera :size="17" /></span><input type="file" accept="image/jpeg,image/png,image/webp" hidden :disabled="uploading" @change="pickAvatar(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
      <div class="who">
        <form v-if="editing" @submit.prevent="save"><input v-model="nickname" class="input" maxlength="20" aria-label="昵称" autofocus /><UiButton type="submit" size="sm" variant="primary" :loading="saving" :disabled="!nickname.trim()">保存</UiButton><UiButton size="sm" variant="ghost" @click="editing = false">取消</UiButton></form>
        <h1 v-else>{{ auth.user?.nickname || auth.user?.username }}<button class="icon-button" type="button" aria-label="改昵称" @click="nickname = auth.user?.nickname || auth.user?.username || ''; editing = true"><Pencil :size="17" /></button></h1>
        <p>@{{ auth.user?.username }}<template v-if="auth.user?.created_at">，{{ when(auth.user.created_at) }} 加入</template></p>
      </div>
      <dl><div><dt>联机局数</dt><dd class="num">{{ totals.plays }}</dd></div><div><dt>赢了</dt><dd class="num">{{ totals.wins }}</dd></div><div><dt>徽章</dt><dd class="num">{{ unlocked }}<small>/{{ achievements.length }}</small></dd></div></dl>
      <div class="acts"><UiButton size="sm" @click="router.push('/life/pixel')"><Palette :size="15" />画个像素头像</UiButton><UiButton size="sm" @click="passwordOpen = true"><KeyRound :size="15" />修改密码</UiButton><UiButton size="sm" @click="ui.settingsOpen = true"><Settings :size="15" />设置与关于</UiButton><UiButton size="sm" variant="ghost" @click="logout"><LogOut :size="15" />退出登录</UiButton></div>
    </section>

    <h2>徽章</h2>
    <ul class="badges">
      <li v-for="a in achievements" :key="a.code" class="card" :class="{ got: a.unlocked_at }" @pointerenter="a.unlocked_at && play('gem', achievements.indexOf(a) % 5)"><span class="medal"><component :is="ICONS[a.icon] ?? Trophy" :size="26" :stroke-width="1.8" /></span><b>{{ a.name }}</b><small>{{ !a.unlocked_at && SECRET.has(a.code) ? '藏在某个地方' : a.desc }}</small><em v-if="a.unlocked_at">{{ when(a.unlocked_at) }}</em></li>
      <li v-for="n in ready ? 0 : 8" :key="`s${n}`" class="skeleton wait" />
    </ul>

    <FriendBoard />

    <h2>我的战绩</h2>
    <ul v-if="rows.length" class="card stats"><li v-for="r in rows" :key="r.game + r.mode"><b>{{ r.name }}</b><span v-if="r.mode === 'online'" class="bar"><i :style="{ transform: `scaleX(${r.plays ? r.wins / r.plays : 0})` }" /></span><span class="text num">{{ r.text }}</span></li></ul>
    <EmptyState v-else-if="ready" :icon="Gamepad2" title="还没有战绩" description="去大厅开一局，成绩会记在这里。"><UiButton variant="primary" @click="router.push('/games')">去游戏大厅</UiButton></EmptyState>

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
.profile-page { max-width: 980px; }
.profile { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 22px 28px; padding: 32px; }
.avatar { position: relative; cursor: pointer; } .avatar > span { position: absolute; right: -2px; bottom: -2px; display: grid; place-items: center; width: 32px; height: 32px; border: 3px solid var(--surface); border-radius: 50%; background: var(--text-h); color: var(--surface); } .busy { opacity: .5; }
h1 { display: flex; align-items: center; gap: 4px; font-size: clamp(22px, 3.4vw, 30px); overflow-wrap: anywhere; } .who p { margin-top: 3px; font-size: 14px; }
.who form { display: flex; flex-wrap: wrap; gap: 8px; } .who .input { flex: 1 1 160px; min-height: 36px; }
dl { display: flex; gap: 38px; margin: 0; text-align: center; } dt { font-size: 13px; } dd { margin: 0; font-size: 28px; font-weight: 700; line-height: 1.2; color: var(--text-h); } dd small { font-size: 15px; font-weight: 400; color: var(--text-faint); }
.acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 11px; padding-top: 22px; border-top: 1px solid var(--border); }
h2 { margin: 38px 0 17px; font-size: 19px; }
.badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; margin: 0; padding: 0; list-style: none; }
.badges li { display: grid; justify-items: center; align-content: start; gap: 5px; min-height: 192px; padding: 25px 16px 20px; text-align: center; } .wait { border-radius: 20px; }
.medal { display: grid; place-items: center; width: 60px; height: 60px; margin-bottom: 11px; border-radius: 50%; background: var(--surface-3); color: var(--text-faint); }
.got .medal { background: conic-gradient(from 210deg, #f6d477, #d8981e, #fbe7a4, #c9820f, #f6d477); color: #5b3a05; box-shadow: inset 0 0 0 4px #ffffff55, 0 5px 14px #b8780f40; transition: transform .34s var(--ease-spring); } .got:hover .medal { transform: rotateY(180deg); }
.badges b { font-size: 15px; color: var(--text-h); } .badges li:not(.got) b { color: var(--text); font-weight: 500; } .badges small { font-size: 12.5px; line-height: 1.6; } .badges em { margin-top: 5px; font-size: 12px; font-style: normal; color: var(--text-faint); }
.stats { margin: 0; padding: 9px 28px; list-style: none; } .stats li { display: flex; align-items: center; gap: 20px; min-height: 57px; } .stats li + li { border-top: 1px solid var(--border); } .stats b { flex: 0 0 110px; color: var(--text-h); font-weight: 550; } .bar { flex: 1; height: 8px; overflow: hidden; border-radius: 9px; background: var(--surface-3); } .bar i { display: block; height: 100%; border-radius: 9px; background: var(--success); transform-origin: left; } .text { margin-left: auto; font-size: 14px; }
.pw { display: grid; gap: 19px; } .error { font-size: 14px; color: var(--danger); }
@media (max-width: 720px) { .profile { grid-template-columns: auto minmax(0, 1fr); padding: 23px 20px; } dl { grid-column: 1 / -1; justify-content: space-around; padding-top: 20px; border-top: 1px solid var(--border); } .badges { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 11px; } .badges li { min-height: 164px; padding: 18px 9px 15px; } .medal { width: 50px; height: 50px; } .badges b { font-size: 14px; } .badges small { font-size: 11.5px; } .stats { padding-inline: 19px; } .stats b { flex-basis: 84px; font-size: 14px; } .text { font-size: 13px; } }
</style>
