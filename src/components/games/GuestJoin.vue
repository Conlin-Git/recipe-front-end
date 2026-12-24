<script setup lang="ts">
/** 邀请链接落地页：看到谁邀请你玩什么，登录或只填昵称即可加入。 */
import { computed, ref } from 'vue'
import { joinAsGuest, type RoomPreview } from '../../api/rooms'
import type { GameMeta } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import UiButton from '../ui/UiButton.vue'
import GameArt from './GameArt.vue'

const props = defineProps<{ preview: RoomPreview; meta: GameMeta }>()
const emit = defineEmits<{ guest: [token: string]; member: [password: string] }>()
const auth = useAuthStore()
const ui = useUiStore()
const nickname = ref(readName())
const password = ref('')
const error = ref('')
const loading = ref(false)
const state = computed(() => ({ waiting: `${props.preview.seated}/${props.preview.capacity} 人已就位`, playing: '对局已经开始，可以先观战', finished: '上一局刚结束' })[props.preview.status])
function readName() { try { return localStorage.getItem('afu_nickname') ?? '' } catch { return '' } }

async function join() {
  error.value = ''
  if (auth.isLoggedIn) return emit('member', password.value)
  loading.value = true
  try {
    const { token } = await joinAsGuest(props.preview.code, nickname.value.trim(), password.value)
    try { localStorage.setItem('afu_nickname', nickname.value.trim()) } catch { /* 只影响下次自动填充 */ }
    emit('guest', token)
  } catch (e) { error.value = e instanceof Error ? e.message : '加入失败，请重试' } finally { loading.value = false }
}
</script>

<template>
  <div class="invite" :style="{ '--hue': meta.hue }">
    <form class="card" @submit.prevent="join">
      <GameArt :kind="meta.id" />
      <h1>{{ preview.host || '朋友' }}邀请你玩{{ meta.name }}</h1>
      <p>{{ meta.tagline }}。{{ state }}。</p>
      <label v-if="!auth.isLoggedIn"><span class="field-label">怎么称呼你</span><input v-model="nickname" class="input" maxlength="12" required placeholder="填个昵称就能玩" autocomplete="nickname" /></label>
      <label v-if="preview.hasPassword"><span class="field-label">房间密码</span><input v-model="password" class="input" maxlength="20" required autocomplete="off" /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <UiButton type="submit" variant="primary" size="lg" block :loading="loading">加入房间</UiButton>
      <UiButton v-if="!auth.isLoggedIn" variant="ghost" block @click="ui.requireLogin($route.fullPath)">我有账号，登录后加入（保存战绩）</UiButton>
    </form>
  </div>
</template>

<style scoped>
.invite { display: grid; place-items: center; min-height: 100%; padding: 20px; overflow: auto; }
form { display: grid; gap: 15px; width: 100%; max-width: 420px; padding: 22px; }
form :deep(.art) { justify-self: center; width: 230px; border: 2px solid var(--ink); border-radius: 14px; box-shadow: 0 4px 0 var(--edge-3d); }
h1 { font-size: 20px; font-weight: 800; letter-spacing: -.02em; text-align: center; } form > p:not(.error) { text-align: center; font-size: 13.5px; }
.error { color: var(--danger); font-size: 14px; }
</style>
