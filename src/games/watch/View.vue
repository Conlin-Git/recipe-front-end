<script setup lang="ts">
/** 同步放映室：直链 / 本地同片源 / WebRTC 共享标签页，三种来源共用一套播放控制与弹幕。 */
import { BookOpen, ChevronLeft, Copy, Ellipsis, FileVideo, Link2, Maximize, MessageCircle, MessageSquareOff, MonitorUp, Pause, Play, RefreshCw, SendHorizontal, Square, Users, Volume2, VolumeX } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import ChatPanel from '../../components/games/ChatPanel.vue'
import TableMore from '../../components/games/TableMore.vue'
import DanmakuLayer from '../../components/games/DanmakuLayer.vue'
import OnboardingTour from '../../components/games/OnboardingTour.vue'
import RulesDialog from '../../components/games/RulesDialog.vue'
import VoiceControl from '../../components/games/VoiceControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
import UiSwitch from '../../components/ui/UiSwitch.vue'
import { toast } from '../../composables/useToast'
import { play as sound } from '../../design-system/sound'
import { useUiStore } from '../../stores/ui'
import { copyText, inviteOf, inviteText } from '../../utils/share'
import { award } from '../../utils/trophies'
import type { GameMeta } from '../catalog'
import type { RoomConnection } from '../core/connection'
import type { CustomModule, GameGuide } from '../core/registry'
import { rtcSupported, StreamHost, StreamViewer, type ViewerState } from '../core/rtc'
import type { VoiceRoom } from '../core/voice'
import { parseUrl, RATES, targetOf, WatchSync, type WatchOptions, type WatchState } from './sync'

const props = defineProps<{ options?: WatchOptions; conn: RoomConnection | null; meta: GameMeta; rules: CustomModule['rules']; guide?: GameGuide; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ exit: [] }>()
const help = ref(false)
const more = ref(false)
const tour = ref<InstanceType<typeof OnboardingTour> | null>(null)
const ui = useUiStore()
const sync = new WatchSync(props.conn, props.options)
const state = ref<WatchState>(sync.state)
const video = ref<HTMLVideoElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const bullets = ref<InstanceType<typeof DanmakuLayer> | null>(null)
const source = computed(() => state.value.source)
const isHost = computed(() => !props.conn || props.conn.isHost)
const canControl = computed(() => isHost.value || state.value.open)
const members = computed(() => { const i = props.conn?.room.info; return i ? [...i.seats.filter((s) => s.kind === 'human' && s.connected), ...i.spectators] : [] })
const sharing = computed(() => source.value?.kind === 'share' && (!props.conn || source.value.by === props.conn.room.you))
const watchingShare = computed(() => source.value?.kind === 'share' && !sharing.value)
const canShare = !!navigator.mediaDevices?.getDisplayMedia && rtcSupported()

const url = ref('')
const danmaku = ref(true)
const chat = ref(false)
const settings = ref(false)
const text = ref('')
const muted = ref(false)
const volume = ref(1)
const current = ref(0)
const duration = ref(0)
const bookmarkOpen = ref(false)
const canBookmark = computed(() => !!source.value && sync.available(duration.value))
const showBookmarks = () => { bookmarkOpen.value = true }
function revisit(at: number, lead = false) {
  if (!canBookmark.value || !canControl.value) return
  sync.revisit(at, lead)
  bookmarkOpen.value = false
}
const waiting = ref(false)
const problem = ref('')
/** 浏览器要求先有点击才能出声播放 */
const blocked = ref(false)
const localFile = ref<File | null>(null)
const needFile = computed(() => source.value?.kind === 'file' && (!localFile.value || localFile.value.size !== source.value.size))
const audioOnly = computed(() => /\.(mp3|m4a|aac|ogg|flac|wav)(\?|$)/i.test(source.value?.kind === 'url' ? source.value.url : source.value?.kind === 'file' ? source.value.name : ''))
const title = computed(() => {
  const s = source.value
  if (!s) return ''
  if (s.kind === 'file') return s.name
  if (s.kind === 'share') return sharing.value ? '你正在共享' : `${members.value.find((m) => m.id === s.by)?.name ?? '朋友'}正在共享`
  try { return decodeURIComponent(new URL(s.url).pathname.split('/').pop() || s.url) } catch { return s.url }
})

// ---------------- 加载片源 ----------------
let hls: { destroy: () => void } | null = null
let blobUrl = ''
let loaded = ''
let applying = false
function unload() {
  hls?.destroy(); hls = null
  if (blobUrl) URL.revokeObjectURL(blobUrl)
  blobUrl = ''
  loaded = ''
  problem.value = ''
  const v = video.value
  if (v) { v.pause(); v.removeAttribute('src'); v.srcObject = null; v.load() }
  current.value = duration.value = 0
}
async function load() {
  const s = source.value, v = video.value
  if (!v) return
  const key = JSON.stringify([s, s?.kind === 'file' ? !needFile.value : 0])
  if (key === loaded) return
  unload()
  loaded = key
  // 不是房主的人共享，要等房主点头才换片源，这时预览已经挂上、刚被清掉：挂回去
  if (s?.kind === 'share' && shareStream && s.by === props.conn?.room.you) { v.srcObject = shareStream; muted.value = true; void v.play().catch(() => {}) }
  if (!s || s.kind === 'share') return
  if (s.kind === 'file') {
    if (needFile.value) return
    blobUrl = URL.createObjectURL(localFile.value!)
    v.src = blobUrl
  } else if (/\.m3u8(\?|$)/i.test(s.url) && !v.canPlayType('application/vnd.apple.mpegurl')) {
    const { default: Hls } = await import('hls.js/light')
    if (loaded !== key) return
    if (!Hls.isSupported()) { problem.value = '这个浏览器不能播放 m3u8'; return }
    const player = new Hls()
    player.on(Hls.Events.ERROR, (_e, data) => { if (data.fatal) problem.value = '直播流或列表加载失败，可能是对方网站不允许外部播放' })
    player.loadSource(s.url)
    player.attachMedia(v)
    hls = player
  } else v.src = s.url
}
function onError() {
  const s = source.value
  if (!s || s.kind === 'share' || !video.value?.error) return
  problem.value = s.kind === 'file' ? '浏览器解不开这个文件，换成 H.264 编码的 mp4 试试' : location.protocol === 'https:' && s.url.startsWith('http:') ? '链接是 http 的，浏览器不允许在 https 网页里加载' : '这个链接放不出来，可能不是直链，或对方网站做了防盗链'
}

// ---------------- 同步 ----------------
/** 进度偏差在 0.35–2 秒之间用微调倍速追平，超过才跳转，避免画面一顿一顿。 */
function align(force = false) {
  const v = video.value, s = state.value
  if (!v || !s.source || s.source.kind === 'share' || v.readyState < 1) return
  const target = Math.max(0, Math.min(targetOf(s, sync.now()), Number.isFinite(v.duration) ? Math.max(0, v.duration - 0.05) : Infinity))
  const drift = v.currentTime - target
  applying = true
  if (force || Math.abs(drift) > (s.paused ? 0.15 : 2)) v.currentTime = target
  v.playbackRate = !s.paused && Math.abs(drift) > 0.35 && !force ? s.rate * (drift > 0 ? 0.94 : 1.06) : s.rate
  if (s.paused && !v.paused) v.pause()
  if (!s.paused && v.paused && !v.ended && target < (v.duration || Infinity) - 0.2) v.play().then(() => { blocked.value = false }, (e: DOMException) => { if (e.name === 'NotAllowedError') blocked.value = true })
  queueMicrotask(() => { applying = false })
}
sync.onChange = async (next, from) => {
  const before = state.value.source
  if (JSON.stringify(before) !== JSON.stringify(next.source)) bookmarkOpen.value = false
  state.value = next
  if (from && JSON.stringify(before) !== JSON.stringify(next.source)) sound('notify')
  if (shareHost && !sharing.value) stopShare(false)
  // 共享者自己刷新过页面：画面已经没有了，把「正在共享」一并撤掉
  if (from && sharing.value && !shareHost) { stopShare(true); return }
  await nextTick()
  await load()
  align(true)
  syncViewer()
}
const position = () => video.value?.currentTime ?? 0
/** 已经播完了：再点播放就从头来 */
const finished = () => { const v = video.value; return !!v && Number.isFinite(v.duration) && (v.ended || v.currentTime >= v.duration - 0.3) }
function toggle() { if (!source.value || !canControl.value) return; sound('tap'); const { paused } = state.value; sync.update({ paused: !paused, position: paused && finished() ? 0 : position() }) }
function seek(value: number) { sync.update({ position: value }) }
function onEnded() { if (isHost.value && !state.value.paused) sync.update({ paused: true, position: duration.value }) }
/** 系统媒体键、画中画等外部操作也要同步出去 */
function onNative(paused: boolean) {
  const v = video.value
  if (applying || !v || v.ended || document.hidden || v.seeking || state.value.paused === paused || !source.value || source.value.kind === 'share' || blocked.value) return
  if (canControl.value) sync.update({ paused, position: v.currentTime })
}
function setRate(rate: number) { sync.update({ rate, position: position() }) }

function openUrl() {
  const parsed = parseUrl(url.value)
  if (!parsed) { toast.error('请贴一个 http 或 https 开头的完整链接'); return }
  sync.update({ source: { kind: 'url', url: parsed }, paused: true, position: 0, rate: 1 })
  url.value = ''
}
function openFile(files: FileList | null | undefined) {
  const file = files?.[0]
  if (!file) return
  if (!/^(video|audio)\//.test(file.type) && !/\.(mp4|mkv|webm|mov|mp3|m4a|flac|ogg|wav)$/i.test(file.name)) { toast.error('请选择视频或音频文件'); return }
  const expected = source.value?.kind === 'file' ? source.value : null
  localFile.value = file
  if (expected && !needFile.value) { void load().then(() => align(true)); return }
  if (expected && expected.name === file.name) toast.error('文件大小和房主的不一样，可能不是同一个版本')
  if (!canControl.value) return
  if (expected) localFile.value = file
  sync.update({ source: { kind: 'file', name: file.name.slice(0, 200), size: file.size }, paused: true, position: 0, rate: 1 })
}
const close = () => { if (sharing.value) stopShare(true); else sync.update({ source: null, paused: true, position: 0 }) }

// ---------------- 共享标签页 ----------------
let shareHost: StreamHost | null = null
/** 页面还在不在 */
let here = true
let shareStream: MediaStream | null = null
let viewer: StreamViewer | null = null
const viewerState = ref<ViewerState>('waiting')
const viewerCount = ref(0)
async function share() {
  if (!props.conn) return
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })
  } catch { return /* 用户取消选择 */ }
  // 挑窗口要好一会儿：这期间离开了、或者房主收回了控制权，就不能再共享，采集也要停掉
  if (!here || !canControl.value) {
    stream.getTracks().forEach((t) => t.stop())
    if (here) toast.error('现在只有房主能选片，没有开始共享')
    return
  }
  shareStream = stream
  if (!shareStream.getAudioTracks().length) toast.error('没有共享声音。选择标签页时勾上「同时分享标签页音频」')
  shareStream.getVideoTracks()[0]!.addEventListener('ended', () => stopShare(true))
  shareHost = new StreamHost(props.conn, 'share', shareStream)
  shareHost.onPeers = (n) => { viewerCount.value = n }
  sync.update({ source: { kind: 'share', by: props.conn.room.you }, paused: false, position: 0 })
  await nextTick()
  if (video.value) { video.value.srcObject = shareStream; muted.value = true; void video.value.play().catch(() => {}) }
}
function stopShare(announce: boolean) {
  shareHost?.dispose(); shareHost = null
  shareStream?.getTracks().forEach((t) => t.stop()); shareStream = null
  viewerCount.value = 0
  if (video.value) video.value.srcObject = null
  if (announce && source.value?.kind === 'share') sync.update({ source: null, paused: true, position: 0 })
}
/** 正放着、正共享：外壳据此先问一句。真要离开时先停共享，断开房间以后就通知不到其他人了 */
defineExpose({ busy: computed(() => !!source.value), beforeExit: () => { if (sharing.value) stopShare(true) } })
function syncViewer() {
  if (watchingShare.value && !viewer && props.conn && rtcSupported()) {
    viewer = new StreamViewer(props.conn, 'share', (stream) => {
      if (!video.value) return
      video.value.srcObject = stream
      if (stream) video.value.play().then(() => { blocked.value = false }, () => { blocked.value = true })
    }, (s) => { viewerState.value = s })
  } else if (!watchingShare.value && viewer) { viewer.dispose(); viewer = null; if (video.value) video.value.srcObject = null }
}
const VIEWER_TEXT: Record<ViewerState, string> = { waiting: '等对方的画面…', connecting: '正在建立直连…', live: '', failed: '直连没有成功，双方网络可能都比较严格。换成手机热点通常可以解决。' }
const retry = () => viewer?.retry()
function unblock() { blocked.value = false; if (watchingShare.value) void video.value?.play().catch(() => {}); else align(true) }

// ---------------- 弹幕与界面 ----------------
if (props.conn) watch(() => props.conn!.chat.at(-1)?.id, () => {
  const last = props.conn!.chat.at(-1)
  if (last && danmaku.value) bullets.value?.fire(last.text, { mine: last.from === props.conn!.room.you })
})
function send() { const value = text.value.trim(); if (value && props.conn?.send({ t: 'chat', text: value })) { text.value = ''; sound('pop') } }
watch([volume, muted], () => { if (video.value) { video.value.volume = volume.value; video.value.muted = muted.value } })
const clock = (sec: number) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${h ? String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const fullscreen = () => {
  if (document.fullscreenElement) return void document.exitFullscreen()
  const el = stage.value
  if (el?.requestFullscreen) void el.requestFullscreen().catch(() => {})
  // iPhone 只支持 video 元素全屏
  else (video.value as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.()
}
async function copyLink() { if (await copyText(inviteText(inviteOf(props.conn!.room.info!, props.meta)))) toast.success('邀请链接已复制'); else toast.error('复制失败，请手动复制地址栏') }
function onKey(e: KeyboardEvent) {
  // 按住空格说话时，语音控件已经用掉了这次空格，不再顺带暂停影片
  if (e.defaultPrevented || (e.target as HTMLElement).closest('input, textarea, button, [role=dialog]') || !source.value || source.value.kind === 'share') return
  if (e.code === 'Space') { e.preventDefault(); toggle() }
  if (e.code === 'ArrowLeft' && canControl.value) seek(Math.max(0, position() - 10))
  if (e.code === 'ArrowRight' && canControl.value) seek(position() + 10)
  if (e.code === 'KeyF') fullscreen()
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  ui.immersive = true
  award('watch') // 没有输赢，坐下来就有一件纪念品
  void load()
  timer = setInterval(() => { if (!document.hidden && !waiting.value) align() }, 1500)
  addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisible)
})
const onVisible = () => { if (!document.hidden) align() }
onBeforeUnmount(() => {
  here = false
  ui.immersive = false
  clearInterval(timer)
  removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onVisible)
  if (sharing.value) stopShare(true)
  viewer?.dispose()
  sync.dispose()
  unload()
})
</script>

<template>
  <div class="watch">
    <header data-tour="step-2">
      <button class="icon-button" type="button" aria-label="离开" @click="emit('exit')"><ChevronLeft :size="21" /></button>
      <strong>{{ title || '同步放映室' }}</strong>
      <template v-if="conn"><button class="chip code" type="button" @click="copyLink"><Copy :size="14" />{{ conn.code }}</button>
        <button class="icon-button people" type="button" :aria-label="`${members.length} 人在看`" @click="settings = true"><Users :size="18" /><i class="num">{{ members.length }}</i></button>
        <VoiceControl v-if="voice" :voice="voice" />
        <button class="icon-button chat-btn" type="button" aria-label="聊天" @click="chat = true"><MessageCircle :size="19" /></button></template>
      <button class="icon-button" type="button" aria-label="规则" @click="help = true"><BookOpen :size="19" /></button>
      <button class="icon-button" type="button" aria-label="更多：小工具、去别处" title="更多" @click="more = true"><Ellipsis :size="20" /></button>
    </header>
    <TableMore :open="more" rules @close="more = false" @rules="help = true" />

    <div class="body">
      <div class="left">
        <div ref="stage" class="stage" data-tour="step-1" @dragover.prevent @drop.prevent="openFile($event.dataTransfer?.files)">
          <video ref="video" playsinline preload="auto" :class="{ hide: !source || needFile || audioOnly }" @click="toggle" @error="onError" @loadedmetadata="duration = video!.duration; problem = ''; align(true)" @timeupdate="current = video!.currentTime" @waiting="waiting = true" @playing="waiting = false; blocked = false" @ended="onEnded" @play="onNative(false)" @pause="onNative(true)" />
          <div v-if="audioOnly && source && !needFile" class="vinyl" :class="{ on: !state.paused }" aria-hidden="true"><i /></div>
          <DanmakuLayer ref="bullets" />

          <div v-if="!source" class="pick">
            <template v-if="canControl">
              <h2>{{ conn ? '想一起看点什么' : '打开一个片源' }}</h2>
              <form @submit.prevent="openUrl"><Link2 :size="19" /><input v-model="url" inputmode="url" placeholder="贴 mp4、m3u8 或 mp3 直链" aria-label="影音链接" /><UiButton type="submit" size="sm" variant="primary" :disabled="!url.trim()">打开</UiButton></form>
              <div class="ways"><label class="press"><FileVideo :size="22" /><b>本地文件</b><small>{{ conn ? '每人打开同一个文件，只同步进度' : '不上传，直接播放' }}</small><input type="file" accept="video/*,audio/*,.mkv" hidden @change="openFile(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
                <button v-if="conn" type="button" class="press" :disabled="!canShare" @click="share"><MonitorUp :size="22" /><b>共享标签页</b><small>{{ canShare ? '把网页画面直接传给朋友' : '需要在电脑浏览器上发起' }}</small></button></div>
            </template>
            <p v-else>等房主选片</p>
          </div>
          <div v-else-if="needFile" class="pick">
            <h2>打开你自己的那一份</h2><p>{{ source.kind === 'file' ? source.name : '' }}<br />{{ source.kind === 'file' ? `${(source.size / 1024 / 1024).toFixed(1)} MB` : '' }}</p>
            <label class="open press"><FileVideo :size="19" />选择文件<input type="file" accept="video/*,audio/*,.mkv" hidden @change="openFile(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" /></label>
          </div>
          <div v-else-if="problem" class="pick"><p>{{ problem }}</p><UiButton v-if="canControl" size="sm" @click="close">换一个片源</UiButton></div>
          <div v-else-if="watchingShare && viewerState !== 'live'" class="pick"><p>{{ rtcSupported() ? VIEWER_TEXT[viewerState] : '这个浏览器不支持点对点画面' }}</p><UiButton v-if="viewerState === 'failed'" size="sm" @click="retry"><RefreshCw :size="15" />重试</UiButton></div>
          <button v-else-if="blocked" class="pick tap" type="button" @click="unblock"><Play :size="44" />点一下加入播放</button>
        </div>

        <div v-if="source && !needFile" class="controls">
          <template v-if="source.kind !== 'share'">
            <button class="icon-button" type="button" :disabled="!canControl" :aria-label="state.paused ? '播放' : '暂停'" @click="toggle"><Play v-if="state.paused" :size="22" /><Pause v-else :size="22" /></button>
            <span class="num">{{ clock(current) }}</span>
            <UiButton v-if="canBookmark" size="sm" @click="showBookmarks">书签 {{ state.bookmarks?.length ?? 0 }}</UiButton>
            <input type="range" class="seek" min="0" :max="Number.isFinite(duration) ? duration || 1 : 1" step="0.5" :value="current" :disabled="!canControl || !Number.isFinite(duration)" aria-label="进度" :style="{ '--p': `${duration ? (current / duration) * 100 : 0}%` }" @change="seek(Number(($event.target as HTMLInputElement).value))" />
            <span class="num">{{ Number.isFinite(duration) ? clock(duration) : '直播' }}</span>
            <UiSelect :model-value="state.rate" shape="mini" label="倍速" :options="RATES.map((value) => ({ value, label: `${value}×` }))" :disabled="!canControl" @update:model-value="setRate" />
          </template>
          <span v-else class="grow">{{ title }}<template v-if="sharing">，{{ viewerCount }} 人连上了</template></span>
          <button class="icon-button" type="button" :aria-label="muted ? '打开声音' : '静音'" @click="muted = !muted"><VolumeX v-if="muted" :size="19" /><Volume2 v-else :size="19" /></button>
          <input v-model.number="volume" class="vol" type="range" min="0" max="1" step="0.05" aria-label="音量" :style="{ '--p': `${volume * 100}%` }" />
          <button v-if="conn" class="icon-button dm" type="button" :aria-pressed="danmaku" :aria-label="danmaku ? '关闭弹幕' : '打开弹幕'" @click="danmaku = !danmaku"><MessageCircle v-if="danmaku" :size="19" /><MessageSquareOff v-else :size="19" /></button>
          <button class="icon-button" type="button" aria-label="全屏" @click="fullscreen"><Maximize :size="19" /></button>
          <button v-if="canControl" class="icon-button" type="button" aria-label="换片" @click="close"><Square :size="17" /></button>
        </div>
        <form v-if="conn && source" class="say" @submit.prevent="send"><input v-model="text" class="input" maxlength="60" placeholder="发条弹幕" aria-label="弹幕" enterkeyhint="send" autocomplete="off" /><UiButton type="submit" variant="primary" :disabled="!text.trim()" aria-label="发送"><SendHorizontal :size="17" /></UiButton></form>
      </div>
      <aside v-if="conn" class="side"><ChatPanel :conn="conn" /></aside>
    </div>

    <BaseDialog :open="bookmarkOpen && canBookmark" title="共看书签" @close="bookmarkOpen = false">
      <div class="bookmarks">
        <UiButton v-if="isHost" :disabled="(state.bookmarks?.length ?? 0) >= sync.limit || state.bookmarks?.includes(Math.floor(current))" @click="sync.mark(position(), duration)">标记 {{ clock(current) }} · {{ state.bookmarks?.length ?? 0 }}/{{ sync.limit }}</UiButton>
        <p v-if="!state.bookmarks?.length">还没有书签，房主可以标记当前播放位置。</p>
        <div v-for="at in state.bookmarks" :key="at">
          <span class="num">{{ clock(at) }}</span>
          <UiButton v-if="canControl" size="sm" @click="revisit(at)">跳转</UiButton>
          <UiButton v-if="sync.lead && canControl" size="sm" @click="revisit(at, true)">从 {{ clock(Math.max(0, at - sync.lead)) }} 回看</UiButton>
          <UiButton v-if="isHost" size="sm" variant="ghost" @click="sync.remove(at)">移除</UiButton>
        </div>
      </div>
    </BaseDialog>
    <RulesDialog :open="help" :name="meta.name" :rules="rules" :guide="guide" :tour="!!guide" @close="help = false" @tour="tour?.start()" />
    <OnboardingTour v-if="guide" ref="tour" :id="meta.id" :steps="guide.tour" />
    <BaseDialog v-if="conn" :open="chat" title="聊天" @close="chat = false"><div class="sheet"><ChatPanel :conn="conn" /></div></BaseDialog>
    <BaseDialog v-if="conn" :open="settings" :title="`${members.length} 人在看`" @close="settings = false">
      <ul class="members"><li v-for="m in members" :key="m.id">{{ m.name }}<small v-if="m.id === conn.room.info?.host">房主</small><UiButton v-if="conn.isHost && m.id !== conn.room.you" size="sm" variant="ghost" @click="conn.send({ t: 'kick', member: m.id })">请离</UiButton></li></ul>
      <UiSwitch v-if="conn.isHost" :model-value="state.open" label="大家都能控制播放" description="关掉后只有你能播放、暂停和换片" @update:model-value="sync.update({ open: $event, position: position() })" />
    </BaseDialog>
  </div>
</template>

<style scoped>
.watch { display: flex; flex-direction: column; height: 100%; min-height: 0; }
header { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 12px; }
header strong { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
/* 手机竖屏放不下：片名单独占一行 */
@media (max-width: 480px) { header { flex-wrap: wrap; } header strong:has(+ .chip) { order: 1; flex: 1 0 100%; padding-inline: 10px; font-size: 14px; } header .chip { margin-right: auto; } }
.code { min-height: 32px; font-family: var(--mono); font-size: 13px; }
.people { display: inline-flex; align-items: center; justify-content: center; gap: 4px; width: auto; padding: 0 8px; } .people i { font-style: normal; font-size: 13px; }
.body { flex: 1; min-height: 0; display: flex; gap: 14px; padding: 0 14px 14px; }
.left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.stage { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; border: 6px solid #6b4e38; outline: 2px solid var(--ink); border-radius: 16px; background: #17110d; }
.stage:fullscreen { border-radius: 0; }
video { width: 100%; height: 100%; object-fit: contain; } .hide { visibility: hidden; position: absolute; }
.pick { position: absolute; z-index: 4; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 20px; border: 1px solid var(--border); border-radius: inherit; background: var(--surface); color: var(--text); text-align: center; overflow: auto; }
.pick h2 { color: var(--text-h); font-size: clamp(20px, 3vw, 28px); }
.pick p { max-width: 40ch; overflow-wrap: anywhere; }
.pick form { display: flex; align-items: center; gap: 8px; width: min(520px, 86vw); padding: 6px 6px 6px 16px; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--surface-2); }
.pick form input { flex: 1; min-width: 0; height: 40px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; }
.pick form .ui-button { border-radius: 99px; border-image: var(--nib-pill-on); }
.ways { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
.ways > * { display: grid; justify-items: start; gap: 3px; width: 232px; padding: 16px 18px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface-2); color: var(--text); text-align: left; cursor: pointer; }
.ways > *:hover { border-color: var(--accent-border); } .ways b { margin-top: 6px; color: var(--text-h); font-size: 16px; } .ways small { font-size: 13px; line-height: 1.5; } .ways button:disabled { opacity: .55; cursor: default; }
.open { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 22px; border-radius: 14px; background: var(--accent-solid); color: var(--on-accent); font-weight: 700; cursor: pointer; box-shadow: 0 3px 0 var(--accent-dark); }
.tap { width: 100%; border: 0; background: #0009; color: #fff; font-size: 17px; }
.vinyl { width: min(46vh, 56%); aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: repeating-radial-gradient(circle, #2c2520 0 3px, #1c1713 3px 6px); animation: spin 6s linear infinite paused; } .vinyl i { width: 34%; aspect-ratio: 1; border-radius: 50%; background: conic-gradient(var(--accent), #e3b23c, var(--accent)); } .vinyl.on { animation-play-state: running; }
@keyframes spin { to { transform: rotate(1turn); } }
.controls { flex: none; display: flex; align-items: center; gap: 11px; padding: 7px 12px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); font-size: 13px; }
.grow { flex: 1; padding-left: 8px; font-size: 14px; color: var(--text-h); }
input[type='range'] { appearance: none; height: 24px; margin: 0; background: linear-gradient(var(--accent), var(--accent)) 0 50% / var(--p, 0%) 5px no-repeat, linear-gradient(var(--surface-3), var(--surface-3)) 0 50% / 100% 5px no-repeat; border-radius: 9px; cursor: pointer; }
input[type='range']::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px; border-radius: 50%; background: var(--accent); }
input[type='range']::-moz-range-thumb { width: 16px; height: 16px; border: 0; border-radius: 50%; background: var(--accent); }
.seek { flex: 1; min-width: 60px; } .vol { width: 84px; }
.say { flex: none; display: flex; gap: 8px; }
.side { display: none; }
.sheet { height: min(60dvh, 460px); }
.members { display: grid; gap: 4px; margin: 0 0 14px; padding: 0; list-style: none; } .members li { display: flex; align-items: center; gap: 8px; min-height: 40px; color: var(--text-h); } .members small { font-size: 12.5px; color: var(--accent); } .members .ui-button { margin-left: auto; }
@media (min-width: 1080px) { .side { flex: none; display: block; width: 300px; padding: 14px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); } .chat-btn { display: none; } }
/* 手机：画面在上、聊天在下常驻，弹幕直接用聊天框发；进度条独占一行 */
@media (max-width: 640px) {
  .body { flex-direction: column; gap: 12px; padding: 0 0 max(10px, env(safe-area-inset-bottom)); }
  .left { flex: none; gap: 12px; } .left:has(.pick form) { flex: 1; }
  .stage { flex: none; aspect-ratio: 16 / 9; border-radius: 0; } .stage:has(.pick form) { flex: 1; aspect-ratio: auto; }
  .controls { flex-wrap: wrap; margin: 0 12px; padding: 10px 10px 6px; gap: 6px 4px; justify-content: space-between; } .dm { display: none; } .seek { order: -1; flex: 1 0 100%; } .vol { display: none; }
  .say, .chat-btn { display: none; }
  .side { flex: 1; display: block; min-height: 0; margin: 0 12px; } .body:has(.pick form) .side { display: none; }
}
.bookmarks { display: grid; gap: .75rem; }
.bookmarks > div { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; justify-content: space-between; }
@media (orientation: landscape) and (max-height: 500px) { .controls { gap: clamp(.2rem, 1vmin, .5rem); padding-block: .25rem; } }
</style>
