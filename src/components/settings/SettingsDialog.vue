<script setup lang="ts">
import { ChevronRight, Info, LogOut } from 'lucide-vue-next'
import { computed } from 'vue'
import { soundOn } from '../../design-system/sound'
import { theme, toggleTheme } from '../../design-system/theme'
import { useAuthStore } from '../../stores/auth'
import BaseDialog from '../common/BaseDialog.vue'
import FilingLinks from '../common/FilingLinks.vue'
import UiSwitch from '../ui/UiSwitch.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; about: [] }>()
const auth = useAuthStore()
const dark = computed({ get: () => theme.value === 'dark', set: () => toggleTheme() })
function logout() { auth.logout(); emit('close') }
</script>

<template>
  <BaseDialog :open="open" title="设置" @close="emit('close')">
    <div class="settings">
      <UiSwitch v-model="soundOn" label="音效与震动" description="按钮、棋子、骰子等操作的合成音" />
      <UiSwitch v-model="dark" label="深色模式" />
      <button class="row" type="button" @click="emit('close'); emit('about')"><Info :size="18" /><span>关于与模型来源</span><ChevronRight :size="17" /></button>
      <button v-if="auth.isLoggedIn" class="row danger" type="button" @click="logout"><LogOut :size="18" /><span>退出登录</span></button>
      <div class="about">
        <a href="https://github.com/Conlin-Git" target="_blank" rel="noopener noreferrer">github.com/Conlin-Git</a>
        <FilingLinks align="start" />
      </div>
    </div>
  </BaseDialog>
</template>

<style scoped>
.settings { display: grid; gap: 6px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 48px; border: 0; background: none; text-align: left; color: var(--text-h); font-size: 15px; }
.row span { flex: 1; }
.row svg { color: var(--text); }
.danger, .danger svg { color: var(--danger); }
.about { display: grid; gap: 6px; margin-top: 8px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 12px; }
.about a { color: var(--text); }
</style>
