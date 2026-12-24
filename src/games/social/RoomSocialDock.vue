<script setup lang="ts">
/** 互动悬浮坞：一个可以拖到任意边上的小按钮，点开是道具、动态表情和方言话术。位置记在本机，不挡牌桌。 */
import { Smile, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import { play, soundOn } from '../../design-system/sound'
import { preloadPack, voicePref } from '../../design-system/voicePack'
import { EMOTES } from './emotes'
import RingMenu from './RingMenu.vue'
import { PACKS, PHRASES, phraseText } from './phrases'
import { PROPS } from './props'
import type { DockTab, SocialRoom } from './social'
import { PLANE_LINES, type PlaneLine, type TableActs } from './tableActs'

/** home 是默认停靠高度（0–1）；掌机的手柄占着下半屏，要停高一点。acts 给了才能折纸飞机 */
const props = withDefaults(defineProps<{ social: SocialRoom; home?: number; acts?: TableActs | null }>(), { home: 0.62 })
const s = computed(() => props.social.state)
const people = computed(() => props.social.people)
const target = computed(() => people.value.find((p) => p.id === s.value.target) ?? null)
// 选中的人离开后，自动换成剩下的唯一一个；人多时让用户自己选
watch(people, (list) => { if (!list.some((p) => p.id === s.value.target)) props.social.state.target = list.length === 1 ? list[0]!.id : null }, { immediate: true })
const tabs = computed(() => [{ value: 'prop', label: '道具' }, { value: 'emote', label: '表情' }, { value: 'phrase', label: '话术' }, ...(props.acts ? [{ value: 'plane', label: '纸飞机' }] : [])] as Array<{ value: DockTab; label: string }>)
const lines = PHRASES.filter((p) => p.group !== 'egg')
// 打开话术页就把这套方言先下载好，点了马上能出声
watch([() => s.value.open && s.value.tab === 'phrase', () => voicePref.pack], ([on]) => { if (on && soundOn.value && voicePref.mode !== 'off') void preloadPack(voicePref.pack) }, { immediate: true })
const tab = computed({ get: () => (s.value.tab === 'plane' && !props.acts ? 'prop' : s.value.tab), set: (v: DockTab) => { props.social.state.tab = v } })
/** 这两页要先挑一个人 */
const aimed = computed(() => tab.value === 'prop' || tab.value === 'plane')
const panel = ref<HTMLElement | null>(null)
const fab = ref<HTMLElement | null>(null)

// ---- 拖动：松手吸到最近的左右边 ----
const KEY = 'afu_dock'
const place = ref<{ side: 'left' | 'right'; y: number }>(read())
function read() { try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if ((v.side === 'left' || v.side === 'right') && v.y >= 0 && v.y <= 1) return v } catch { /* 首次使用 */ } return { side: 'right' as const, y: props.home } }
const drag = ref<{ x: number; y: number; moved: boolean } | null>(null)
let start = { x: 0, y: 0 }
function down(e: PointerEvent) { if (e.button) return; start = { x: e.clientX, y: e.clientY }; drag.value = { x: e.clientX, y: e.clientY, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function move(e: PointerEvent) { if (drag.value) drag.value = { x: e.clientX, y: e.clientY, moved: drag.value.moved || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6 } }
let dragged = false
function up(e: PointerEvent) {
  const d = drag.value
  drag.value = null
  if (!d?.moved) return
  dragged = true
  setTimeout(() => { dragged = false })
  place.value = { side: e.clientX < innerWidth / 2 ? 'left' : 'right', y: Math.min(0.92, Math.max(0.12, e.clientY / innerHeight)) }
  try { localStorage.setItem(KEY, JSON.stringify(place.value)) } catch { /* 下次回到默认位置 */ }
}
const style = computed(() => (drag.value?.moved ? { left: `${drag.value.x - 23}px`, top: `${drag.value.y - 23}px` } : { [place.value.side]: 'max(8px, env(safe-area-inset-right))', top: `calc(${place.value.y * 100}dvh - 23px)` }))
function toggle() { if (dragged) return; props.social.state.open = !s.value.open; play('pop') }

function close(back = false) { props.social.state.open = false; if (back) fab.value?.focus() }
function outside(e: PointerEvent) { const el = e.target as Node; if (s.value.open && !panel.value?.contains(el) && !fab.value?.contains(el)) close() }
function key(e: KeyboardEvent) { if (e.key === 'Escape' && s.value.open) close(true) }
onMounted(() => { document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key) })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) })
watch(() => s.value.open, async (open) => { if (open) { await nextTick(); panel.value?.focus({ preventScroll: true }) } })

const waiting = computed(() => ((tab.value === 'plane' ? props.acts?.state.resting : s.value.resting) ? '歇一下再来' : aimed.value && !target.value ? (people.value.length ? '先选一个人' : '房间里还没有别人') : ''))
function throwAt(id: string) { if (!waiting.value) props.social.send('prop', id, target.value!.id) }
function speak(id: string) { if (!waiting.value) props.social.send('phrase', id, null, voicePref.pack) }
function emote(id: string) { if (!waiting.value) props.social.send('emote', id) }
function fold(line: PlaneLine) { if (!waiting.value) props.acts?.plane(target.value!.id, line) }
</script>

<template>
  <div class="social-dock" :class="[place.side, { open: s.open }]">
    <button ref="fab" type="button" class="fab" data-silent :class="{ dragging: drag?.moved }" :style="style" :aria-expanded="s.open" aria-label="互动：道具与表情，可拖动" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag = null" @click="toggle"><Smile :size="23" /></button>
    <Transition name="sheet">
      <section v-if="s.open" ref="panel" class="panel" tabindex="-1" role="dialog" aria-label="互动">
        <header><SegmentedControl v-model="tab" small label="互动类型" :options="tabs" /><span class="wait" aria-live="polite">{{ waiting }}</span><button type="button" class="icon-button" aria-label="关闭" @click="close(true)"><X :size="18" /></button></header>
        <div v-if="aimed && people.length > 1" class="people" role="radiogroup" aria-label="对谁用"><button v-for="p in people" :key="p.id" type="button" role="radio" :aria-checked="target?.id === p.id" @click="social.state.target = p.id"><UserAvatar role="user" :avatar-url="p.avatar" :size="24" />{{ p.name }}</button></div>
        <ul v-if="tab === 'prop'" class="items" :class="{ off: waiting }"><li v-for="p in PROPS" :key="p.id"><button type="button" data-silent :aria-disabled="!!waiting" :aria-label="target ? `对${target.name}${p.name}` : p.name" @click="throwAt(p.id)"><img :src="p.image" alt="" width="42" height="42" draggable="false" /><small>{{ p.name }}</small></button></li></ul>
        <template v-else-if="tab === 'plane'">
          <ul class="lines slips" :class="{ off: waiting }"><li v-for="l in PLANE_LINES" :key="l.id"><button type="button" data-silent :aria-disabled="!!waiting" :aria-label="target ? `折纸飞机飞给${target.name}：${l.text}` : l.text" @click="fold(l.id)"><span>{{ l.text }}</span></button></li></ul>
          <p class="made">折成纸飞机飞过去，全桌都看得见</p>
        </template>
        <template v-else-if="tab === 'phrase'">
          <SegmentedControl v-model="voicePref.pack" small class="packs" label="方言" :options="PACKS.map((p) => ({ value: p.id, label: p.name }))" />
          <ul class="lines" :class="{ off: waiting }"><li v-for="p in lines" :key="p.id"><button type="button" data-silent :aria-disabled="!!waiting" @click="speak(p.id)"><b>{{ p.label }}</b><span>{{ phraseText(voicePref.pack, p.id) }}</span></button></li></ul>
          <p class="made">AI 合成语音{{ !soundOn ? '，音效关着，只会显示文字' : voicePref.mode === 'off' ? '，你关掉了快捷语音，只会显示文字' : '' }}</p>
        </template>
        <ul v-else-if="tab === 'emote'" class="items faces" :class="{ off: waiting }"><li v-for="e in EMOTES" :key="e.id"><button type="button" data-silent :aria-disabled="!!waiting" :aria-label="e.label" @click="emote(e.id)">{{ e.glyph }}</button></li></ul>
      </section>
    </Transition>
    <RingMenu v-if="s.ring" :key="s.ring.id" :social="social" />
  </div>
</template>

<style scoped>
.fab { position: fixed; z-index: 40; display: grid; place-items: center; width: 46px; height: 46px; padding: 0; border: 1px solid var(--border-strong); border-radius: 50%; background: var(--glass); color: var(--accent); box-shadow: var(--shadow-2); opacity: .82; backdrop-filter: blur(12px); touch-action: none; transition: transform .28s var(--ease-spring), opacity .2s, top .3s var(--ease-out); }
.fab:active { transform: scale(.92); } .fab:hover, .fab:focus-visible, .open .fab { opacity: 1; } .dragging { transition: none; opacity: 1; cursor: grabbing; }
.panel { position: fixed; z-index: 41; right: 66px; bottom: 24px; display: grid; gap: 14px; width: 344px; padding: 16px 18px 18px; border: 1px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); outline: none; } .left .panel { right: auto; left: 66px; }
header { display: flex; align-items: center; gap: 10px; } .wait { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.35; color: var(--text); } header :deep(.segmented button) { padding-inline: 9px; } header .icon-button { margin: -4px -8px -4px 0; }
.people { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; } .people button { flex: none; display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 13px 0 8px; border: 1.5px solid var(--border); border-radius: 99px; background: var(--surface-2); color: var(--text-h); font-size: 13px; } .people [aria-checked='true'] { border-color: var(--accent); background: var(--accent-bg); color: var(--accent); }
.items { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; transition: opacity .2s; } .off { opacity: .5; }
.items button { display: grid; justify-items: center; gap: 5px; width: 100%; padding: 9px 2px 8px; border: 0; border-radius: 14px; background: var(--surface-2); color: var(--text-h); transition: transform .24s var(--ease-spring), background-color .15s; } .items button:active { transform: scale(.88); } .items small { font-size: 12px; }
.items img { width: 42px; height: 42px; }
.packs { max-width: 100%; } .packs :deep(button) { padding-inline: 11px; }
.lines { display: grid; gap: 4px; max-height: min(300px, 42dvh); margin: 0 -6px; padding: 0; overflow: auto; list-style: none; overscroll-behavior: contain; transition: opacity .2s; }
.lines button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 6px 10px; border: 0; border-radius: 12px; background: none; color: var(--text-h); text-align: left; } .lines button:active { background: var(--accent-bg); }
.lines b { flex: none; width: 46px; color: var(--accent); font-size: 12.5px; font-weight: 600; } .lines span { font-size: 13.5px; line-height: 1.45; }
.slips { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0; } .slips button { justify-content: center; border: 1.5px solid var(--border); background: var(--surface-2); text-align: center; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .slips button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.made { margin: 0; font-size: 12px; color: var(--text-faint); }
.faces { gap: 6px; } .faces button { min-height: 52px; padding: 0; place-content: center; background: none; font-size: 29px; line-height: 1; }
@media (hover: hover) { .items button:hover, .lines button:hover { background: var(--surface-3); } }
.sheet-enter-active { transition: transform .3s var(--ease-spring), opacity .16s; } .sheet-leave-active { transition: opacity .14s; } .sheet-enter-from { opacity: 0; transform: translateY(18px) scale(.96); } .sheet-leave-to { opacity: 0; }
/* 手机上贴边露出大半个，少挡牌桌；拖动或打开时完整显示 */
@media (max-width: 767px) { .fab { width: 44px; height: 44px; opacity: .62; } .right .fab:not(.dragging) { translate: 20px 0; padding-right: 12px; } .left .fab:not(.dragging) { translate: -20px 0; padding-left: 12px; } .open .fab { opacity: 1; } }
@media (max-width: 640px) { .panel, .left .panel { left: 10px; right: 10px; bottom: calc(var(--safe-b) + 10px); width: auto; } }
</style>
