<script setup lang="ts">
/**
 * 越玩越旧的桌子：四大空间最底下一层静态旧痕，深浅由个人总局数决定。
 * 空闲时画一次、存成图片，之后就是一张普通背景；局数、账号、明暗或屏幕宽度变了才重画。没登录、没玩过时什么都不渲染。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getStats } from '../../api/rooms'
import { theme } from '../../design-system/theme'
import { useAuthStore } from '../../stores/auth'
import { paintAged } from './agedTable'
import { SPACES } from './spaces'

const route = useRoute()
const auth = useAuthStore()
const onHub = computed(() => SPACES.some((s) => s.to === route.path))
const account = computed(() => (auth.isLoggedIn ? auth.user?.id ?? 0 : 0))
const plays = ref(0)
const size = ref({ w: innerWidth, h: innerHeight })
const picture = ref<{ url: string; w: number; h: number } | null>(null)

/** 排到浏览器空闲时再做；同一种活又来一次时，前一次作废 */
function whenIdle(run: () => void) {
  let cancel = () => {}
  const ask = () => {
    cancel()
    if (typeof requestIdleCallback === 'function') { const id = requestIdleCallback(run, { timeout: 4000 }); cancel = () => cancelIdleCallback(id) } else { const id = setTimeout(run, 500); cancel = () => clearTimeout(id) }
  }
  return { ask, cancel: () => cancel() }
}
const counting = whenIdle(() => void count()), drawing = whenIdle(draw)

// ---- 局数：每次登录取一次，从对局里出来再取一次 ----
let counted = 0
async function count() {
  const own = account.value
  if (!own || counted === own) return
  counted = own
  try {
    const stats = await getStats()
    if (own === account.value) plays.value = stats.reduce((n, s) => n + s.plays, 0)
  } catch { counted = 0 /* 取不到就先不画，下次回到四大空间再试 */ }
}

// ---- 画 ----
let drawn = '', alive = true
const key = computed(() => (onHub.value && account.value && plays.value > 0 ? `${account.value}|${plays.value}|${theme.value}|${size.value.w}x${size.value.h}` : ''))
function put(next: typeof picture.value) {
  const old = picture.value
  picture.value = next
  if (old) URL.revokeObjectURL(old.url)
}
function draw() {
  const own = key.value
  if (!own || own === drawn) return
  const { w, h } = size.value, canvas = document.createElement('canvas'), k = Math.min(w > 1000 ? 1.5 : 2, devicePixelRatio || 1)
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const g = canvas.getContext('2d')
  if (!g) return
  g.scale(k, k)
  paintAged(g, w, h, account.value, plays.value, theme.value === 'dark')
  canvas.toBlob((blob) => {
    if (!blob || !alive || own !== key.value) return
    drawn = own
    put({ url: URL.createObjectURL(blob), w, h })
  })
}
// 换账号立刻撤掉上一位的桌面
watch(account, () => { plays.value = 0; counted = 0; drawn = ''; put(null) })
watch([onHub, account, () => route.name], ([here, own], [, , from]) => {
  if (from === 'game') counted = 0
  if (here && own && counted !== own) counting.ask()
}, { immediate: true })
watch(key, (now) => { if (now && now !== drawn) drawing.ask() })

/** 宽度变了才重画；高度只认变高的，手机弹出键盘时画面不动 */
let resizing: ReturnType<typeof setTimeout> | undefined
function onResize() {
  clearTimeout(resizing)
  resizing = setTimeout(() => { if (innerWidth !== size.value.w || innerHeight > size.value.h) size.value = { w: innerWidth, h: innerHeight } }, 300)
}
onMounted(() => addEventListener('resize', onResize))
onBeforeUnmount(() => { alive = false; counting.cancel(); drawing.cancel(); clearTimeout(resizing); removeEventListener('resize', onResize); put(null) })
</script>

<template>
  <div v-if="picture" v-show="onHub" class="aged" aria-hidden="true">
    <Transition name="aged" appear><img :key="picture.url" :src="picture.url" alt="" decoding="async" draggable="false" :style="{ width: `${picture.w}px`, height: `${picture.h}px` }" /></Transition>
  </div>
</template>

<style scoped>
.aged { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.aged img { position: absolute; left: 0; top: 0; max-width: none; }
.aged-enter-active, .aged-leave-active { transition: opacity .7s ease; } .aged-enter-from, .aged-leave-to { opacity: 0; }
</style>
