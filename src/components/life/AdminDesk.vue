<script setup lang="ts">
/** 管理台：处理举报；给账号禁言或停用；便条的回收站和批量管理也从这儿进。只有管理员能打开。 */
import { ArchiveRestore, ListChecks, Search } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { banAccount, dismissReport, findAccounts, getReports, muteAccount, type Account, type Report } from '../../api/admin'
import { deleteCheckin, deleteNote } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'
import { DOODLE_MAP } from './journalAssets'
import { NOTE_COLORS as COLORS } from './noteColors'
import { artUrl } from './pixelNote'
import TapeNote from './TapeNote.vue'

const props = defineProps<{ open: boolean; /** 本子上一张便条都没有，没什么可批量管理的 */ empty?: boolean }>()
const emit = defineEmits<{ close: []; count: [n: number]; removed: []; trash: []; batch: [] }>()
const tab = ref<'reports' | 'people'>('reports')
const reports = ref<Report[]>([])
const people = ref<Account[]>([])
const keyword = ref('')
const loading = ref(false)
const failed = ref('')
/** 正在处理哪一行；asking 是点开了、等着选或再确认的那一行 */
const busy = ref('')
const asking = ref('')
const DAYS = [1, 7, 30]
const tabs = computed(() => [{ value: 'reports' as const, label: '举报', count: reports.value.length || undefined }, { value: 'people' as const, label: '成员' }])
const keyOf = (r: Report) => `${r.kind}${r.id}`

/** 打字很快时，先发出去的查询可能后回来，不能盖掉新的 */
let version = 0
async function load() {
  const own = ++version
  loading.value = true
  failed.value = ''
  try {
    if (tab.value === 'reports') {
      const list = await getReports()
      if (own !== version) return
      reports.value = list
      emit('count', list.length)
    } else {
      const list = await findAccounts(keyword.value.trim())
      if (own === version) people.value = list
    }
  } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '没有取到' } finally { if (own === version) loading.value = false }
}
watch(() => props.open, (open) => { if (open) { tab.value = 'reports'; asking.value = ''; void load() } else version++ })
watch(tab, () => { asking.value = ''; if (props.open) void load() })
let typing: ReturnType<typeof setTimeout> | undefined
watch(keyword, () => { clearTimeout(typing); typing = setTimeout(() => { if (tab.value === 'people' && props.open) void load() }, 250) })
onBeforeUnmount(() => { version++; clearTimeout(typing) })

async function act(key: string, work: () => Promise<void>) {
  if (busy.value) return
  busy.value = key
  try { await work(); asking.value = '' } catch (e) { toast.error(e instanceof Error ? e.message : '没有成功，请重试') } finally { busy.value = '' }
}
function settle(r: Report) {
  reports.value = reports.value.filter((x) => x !== r)
  emit('count', reports.value.length)
}
const pass = (r: Report) => act(keyOf(r), async () => { await dismissReport(r); settle(r); play('stamp') })
const remove = (r: Report) => act(keyOf(r), async () => {
  await (r.kind === 'note' ? deleteNote : deleteCheckin)(r.id)
  settle(r)
  play('card')
  emit('removed')
  toast.success(r.kind === 'checkin' ? '打卡已删除' : r.mine ? '揭掉了' : '揭掉了，30 天内可以在回收站找回')
})
function visit(r: Report) { keyword.value = r.author; tab.value = 'people' }
const put = (next: Account) => { people.value = people.value.map((a) => (a.id === next.id ? next : a)) }
const nameOf = (a: Account) => a.nickname || a.username
const mute = (a: Account, days: number) => act(`u${a.id}`, async () => { put(await muteAccount(a.id, days)); toast.success(days ? `${nameOf(a)} 禁言 ${days} 天` : `${nameOf(a)} 可以发言了`) })
const ban = (a: Account, on: boolean) => act(`u${a.id}`, async () => { put(await banAccount(a.id, on)); toast.success(on ? `${nameOf(a)} 已停用，所有设备都下线了` : `${nameOf(a)} 可以登录了`) })
const when = (iso: string) => new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const day = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <BaseDialog :open="open" title="管理台" wide @close="emit('close')">
    <div class="top">
      <SegmentedControl v-model="tab" label="看什么" :options="tabs" />
      <label v-if="tab === 'people'" class="find"><Search :size="16" /><input v-model="keyword" class="input" type="search" maxlength="32" placeholder="用户名或昵称" aria-label="找成员" /></label>
    </div>
    <EmptyState v-if="failed" mood="mend" title="没有取到" :description="failed"><UiButton @click="load">重试</UiButton></EmptyState>
    <template v-else-if="tab === 'reports'">
      <EmptyState v-if="!reports.length && !loading" mood="sleepy" title="没有要处理的举报" description="有人举报便条或打卡时，会出现在这里。" />
      <ul v-else>
        <li v-for="r in reports" :key="keyOf(r)" class="row">
          <img v-if="r.kind === 'checkin' && r.photo" class="shot" :src="r.photo" :alt="r.dish" loading="lazy" />
          <span v-else-if="r.kind === 'note'" class="chip" :style="{ background: COLORS[r.color] ?? COLORS.yellow }"><img v-if="r.art && artUrl(r.art)" :src="artUrl(r.art)" alt="像素贴纸" /><i v-else-if="r.doodle && DOODLE_MAP[r.doodle]" class="doodle" aria-hidden="true" v-html="DOODLE_MAP[r.doodle]" /><template v-else>{{ r.emoji }}</template></span>
          <div class="what">
            <b v-if="r.kind === 'checkin'">{{ r.dish }}</b><p v-if="r.text || (r.kind === 'note' && r.art)">{{ r.text || '贴了一张像素画' }}</p><TapeNote v-if="r.kind === 'note' && r.voice" :voice="r.voice" class="tape" />
            <small>{{ r.author }} {{ when(r.created_at) }} {{ r.kind === 'note' && r.page ? `贴在第 ${r.page} 页` : '发的' }}，{{ r.times }} 人举报</small>
          </div>
          <div class="acts">
            <template v-if="asking === keyOf(r)"><span role="alert">{{ r.kind === 'note' ? '自己的便条揭掉就找不回了。' : '照片和笔记会一起删掉，不能恢复。' }}</span><UiButton size="sm" @click="asking = ''">留着</UiButton><UiButton size="sm" variant="danger" :loading="busy === keyOf(r)" @click="remove(r)">{{ r.kind === 'note' ? '揭掉' : '删除' }}</UiButton></template>
            <template v-else><UiButton size="sm" variant="ghost" @click="visit(r)">看作者</UiButton><UiButton size="sm" :disabled="!!busy" @click="pass(r)">没问题</UiButton><UiButton size="sm" variant="danger" :disabled="!!busy" @click="r.kind === 'note' && !r.mine ? remove(r) : (asking = keyOf(r))">{{ r.kind === 'note' ? '揭掉' : '删除' }}</UiButton></template>
          </div>
        </li>
      </ul>
    </template>
    <template v-else>
      <EmptyState v-if="!people.length && !loading" mood="search" title="没有找到" description="换个名字试试。" />
      <ul v-else>
        <li v-for="a in people" :key="a.id" class="row">
          <UserAvatar role="user" :avatar-url="a.avatar_url" :size="40" />
          <div class="what"><b>{{ nameOf(a) }}<i v-if="a.admin">管理员</i><i v-if="a.banned" class="bad">已停用</i><i v-else-if="a.muted_until" class="bad">禁言到 {{ when(a.muted_until) }}</i></b><small>@{{ a.username }}，{{ day(a.created_at) }} 加入</small></div>
          <div v-if="!a.admin" class="acts">
            <template v-if="asking === `mute${a.id}`"><span>还能看和玩，不能发内容、打字说话。</span><UiButton v-for="d in DAYS" :key="d" size="sm" :disabled="!!busy" @click="mute(a, d)">{{ d }} 天</UiButton><UiButton size="sm" variant="ghost" @click="asking = ''">算了</UiButton></template>
            <template v-else-if="asking === `ban${a.id}`"><span role="alert">马上下线，不能再登录。发过的内容还在。</span><UiButton size="sm" @click="asking = ''">算了</UiButton><UiButton size="sm" variant="danger" :loading="busy === `u${a.id}`" @click="ban(a, true)">停用</UiButton></template>
            <UiButton v-else-if="a.banned" size="sm" :disabled="!!busy" @click="ban(a, false)">恢复账号</UiButton>
            <template v-else><UiButton v-if="a.muted_until" size="sm" :disabled="!!busy" @click="mute(a, 0)">解除禁言</UiButton><UiButton v-else size="sm" :disabled="!!busy" @click="asking = `mute${a.id}`">禁言</UiButton><UiButton size="sm" variant="ghost" :disabled="!!busy" @click="asking = `ban${a.id}`">停用账号</UiButton></template>
          </div>
        </li>
      </ul>
    </template>
    <div class="more"><UiButton size="sm" @click="emit('trash')"><ArchiveRestore :size="16" />回收站</UiButton><UiButton size="sm" :disabled="empty" @click="emit('batch')"><ListChecks :size="16" />批量管理</UiButton></div>
  </BaseDialog>
</template>

<style scoped>
.top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.find { position: relative; flex: 1 1 200px; max-width: 280px; } .find svg { position: absolute; left: 13px; top: 50%; margin-top: -8px; color: var(--text-faint); pointer-events: none; } .find .input { width: 100%; min-height: 42px; padding-left: 38px; }
.more { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 18px; padding-top: 14px; border-top: 1px dashed var(--border-strong); }
ul { display: grid; gap: 10px; margin: 18px 0 0; padding: 0; list-style: none; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 14px; }
.shot, .chip { flex: none; width: 56px; height: 56px; object-fit: cover; border-radius: 10px; }
.chip { display: grid; place-items: center; border-image-source: none; border-radius: 3px 3px 13px 3px; font-size: 24px; line-height: 1; } .chip img { width: 44px; image-rendering: pixelated; } .doodle { display: block; width: 38px; height: 38px; }
.what { flex: 1 1 200px; min-width: 0; display: grid; gap: 4px; }
.what b { color: var(--text-h); font-size: 14.5px; font-weight: 700; overflow-wrap: anywhere; } .what p { color: var(--text-h); font-size: 14px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; } .what small { font-size: 12.5px; }
.what i { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 99px; background: var(--surface-3); color: var(--text); font-size: 11.5px; font-style: normal; font-weight: 600; } .what .bad { background: var(--danger); color: #fff; }
.tape { max-width: 260px; }
.acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-left: auto; } .acts span { font-size: 13px; }
@media (max-width: 640px) { .row { padding: 13px; } .find { max-width: none; } .acts { width: 100%; } }
</style>
