<script setup lang="ts">
/** 点别人头像弹出的环形转盘：常用道具一键直达；屏蔽只对自己生效；房主多一个「管理」。扔出去后不收起，方便连击。 */
import { Ellipsis, EyeOff, Eye, Settings2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
import { PROPS } from './props'
import type { SocialRoom } from './social'

const props = defineProps<{ social: SocialRoom }>()
const before = document.activeElement as HTMLElement | null
const R = 92, HALF = R + 30
const root = ref<HTMLElement | null>(null)
const ring = computed(() => props.social.state.ring!)
const person = computed(() => props.social.people.find((p) => p.id === ring.value.id) ?? null)
const muted = computed(() => props.social.muted.has(ring.value.id))
const quick = ['tomato', 'egg', 'flowers', 'cheers'].map((id) => PROPS.find((p) => p.id === id)!)
const count = computed(() => quick.length + 2 + (props.social.canManage ? 1 : 0))
/** 放在头像下方，不盖住他；下面放不下就放上面，左右都收在屏幕里 */
const center = computed(() => {
  const { box } = ring.value, clamp = (v: number, max: number) => Math.max(HALF + 6, Math.min(max - HALF - 6, v))
  const below = box.bottom + HALF + 4
  return { x: clamp(box.left + box.width / 2, innerWidth), y: clamp(below + HALF > innerHeight && box.top > HALF * 2 ? box.top - HALF - 4 : below, innerHeight) }
})
const at = (i: number) => { const a = (i / count.value) * Math.PI * 2 - Math.PI / 2; return { '--x': `${Math.cos(a) * R}px`, '--y': `${Math.sin(a) * R}px`, '--i': i } }
function close() { props.social.state.ring = null }
// 他离开了就收起，免得他回来时转盘又自己冒出来
watch(person, (p) => { if (!p) close() })
// 先把焦点还给玩家格，管理弹窗关掉后才能回到那里
function manage() { before?.focus?.({ preventScroll: true }); props.social.state.managing = ring.value.id; close() }
function key(e: KeyboardEvent) { if (e.key === 'Escape') { e.stopPropagation(); close() } }
onMounted(async () => { await nextTick(); root.value?.focus({ preventScroll: true }); addEventListener('resize', close) })
onBeforeUnmount(() => { removeEventListener('resize', close); before?.focus?.({ preventScroll: true }) })
</script>

<template>
  <div v-if="person" ref="root" class="ring-menu" tabindex="-1" role="dialog" :aria-label="`和${person.name}互动`" @keydown="key" @click.self="close">
    <div class="hub" :style="{ left: `${center.x}px`, top: `${center.y}px` }">
      <i class="plate" aria-hidden="true" />
      <span class="who"><UserAvatar role="user" :avatar-url="person.avatar" :size="40" /><b>{{ person.name }}</b></span>
      <button v-for="(p, i) in quick" :key="p.id" type="button" data-silent :style="at(i)" :aria-disabled="social.state.resting" :aria-label="p.name" @click="social.send('prop', p.id, person.id)"><img :src="p.image" alt="" draggable="false" /></button>
      <button type="button" class="tool" :style="at(4)" @click="social.openFor(person.id)"><Ellipsis :size="18" />更多</button>
      <button type="button" class="tool" :style="at(5)" :aria-pressed="muted" @click="social.toggleMute(person.id)"><component :is="muted ? Eye : EyeOff" :size="18" />{{ muted ? '恢复' : '屏蔽' }}</button>
      <button v-if="social.canManage" type="button" class="tool" :style="at(6)" @click="manage"><Settings2 :size="18" />管理</button>
    </div>
  </div>
</template>

<style scoped>
.ring-menu { position: fixed; z-index: 90; inset: 0; outline: none; }
.hub { position: absolute; width: 0; height: 0; }
.plate { position: absolute; width: 244px; height: 244px; border: 1px solid var(--border-strong); border-radius: 50%; background: radial-gradient(circle, var(--surface) 34%, var(--glass) 100%); box-shadow: var(--shadow-3); translate: -50% -50%; backdrop-filter: blur(14px); animation: plate .26s var(--ease-out) both; }
@keyframes plate { from { opacity: 0; transform: scale(.6); } }
.who { position: absolute; display: grid; justify-items: center; gap: 5px; width: 96px; translate: -50% -50%; } b { max-width: 100%; overflow: hidden; font-size: 12.5px; font-weight: 600; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
button { position: absolute; display: grid; place-content: center; justify-items: center; gap: 2px; width: 52px; height: 52px; padding: 0; border: 0; border-radius: 50%; background: var(--surface-2); color: var(--text-h); translate: calc(-50% + var(--x)) calc(-50% + var(--y)); transition: transform .24s var(--ease-spring), background-color .15s, opacity .2s; animation: petal .34s var(--ease-spring) both; animation-delay: calc(var(--i) * 18ms); }
@keyframes petal { from { opacity: 0; translate: -50% -50%; } }
button:active { transform: scale(.86); } [aria-disabled='true'] { opacity: .5; } img { width: 34px; height: 34px; }
.tool { font-size: 11px; line-height: 1.2; } .tool[aria-pressed='true'] { background: var(--accent-bg); color: var(--accent); }
@media (hover: hover) { button:hover { background: var(--surface-3); } }
@media (prefers-reduced-motion: reduce) { .plate, button { animation: none; } }
</style>
