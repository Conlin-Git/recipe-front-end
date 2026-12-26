<script setup lang="ts">
import { ChevronRight, Info, LogOut, Volume2 } from 'lucide-vue-next'
import { computed } from 'vue'
import { drained, LIVELY, livelyPref, setLively } from '../../design-system/lively'
import { canRehearse, feast, rehearse, rehearsing, SEASON_META, seasonPref, SEASONS, setSeason, type SeasonPref } from '../../design-system/season'
import { soundOn } from '../../design-system/sound'
import { theme, toggleTheme } from '../../design-system/theme'
import { cardVoiceOn, playPhrase, voicePref } from '../../design-system/voicePack'
import { PACKS } from '../../games/social/phrases'
import { useAuthStore } from '../../stores/auth'
import BaseDialog from '../common/BaseDialog.vue'
import FilingLinks from '../common/FilingLinks.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import UiButton from '../ui/UiButton.vue'
import UiSelect from '../ui/UiSelect.vue'
import UiSwitch from '../ui/UiSwitch.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; about: [] }>()
const auth = useAuthStore()
type SeasonChoice = SeasonPref | 'eve'
/** 平时只有管理员多一个「过年」，用来提前看效果 */
const SEASON_CHOICES = computed<Array<{ value: SeasonChoice; label: string }>>(() => [{ value: 'auto', label: '跟月份' }, ...SEASONS.map((s) => ({ value: s, label: SEASON_META[s].name })), { value: 'off', label: '关闭' }, ...(canRehearse.value ? [{ value: 'eve' as const, label: '过年' }] : [])])
const chosen = computed<SeasonChoice>({ get: () => (rehearsing.value ? 'eve' : seasonPref.value), set: (next) => { rehearse(next === 'eve'); if (next !== 'eve') setSeason(next) } })
const dark = computed({ get: () => theme.value === 'dark', set: () => toggleTheme() })
function logout() { auth.logout(); emit('close') }
</script>

<template>
  <BaseDialog :open="open" title="设置" @close="emit('close')">
    <div class="settings">
      <UiSwitch v-model="soundOn" label="音效与震动" description="按钮、棋子、骰子等操作的合成音" />
      <UiSwitch v-model="dark" label="深夜暖灯" description="黑胡桃木与暖橘灯火" />
      <section class="voice" aria-label="四季物候">
        <p><b>四季物候</b><small>{{ rehearsing ? '正在试穿过年的装扮，只有你看得到；换到别的或关掉标签页就脱下' : feast ? '过年这几天全站都穿年装，过完年自动换回你原来选的' : '雪花、樱花、风铃和落叶，桌灵和按钮的笔触也跟着换' }}</small></p>
        <SegmentedControl v-if="!feast || rehearsing" v-model="chosen" block small label="季节" :options="SEASON_CHOICES" />
      </section>
      <section class="voice" aria-label="热闹程度">
        <p><b>热闹程度</b><small>{{ drained ? '手机快没电了，先安静一会儿，充上电就恢复' : '管着落叶、飞蛾、偷玩的方糖这些自己会动的小东西' }}</small></p>
        <SegmentedControl :model-value="livelyPref" block small label="热闹程度" :options="LIVELY" @update:model-value="setLively" />
      </section>
      <section class="voice" aria-label="快捷语音">
        <p><b>快捷语音</b><small>AI 合成语音，选择「不听」也会关闭斗地主报牌</small></p>
        <SegmentedControl v-model="voicePref.mode" block small label="收听方式" :options="[{ value: 'original', label: '听对方的方言' }, { value: 'mine', label: '都换成我的' }, { value: 'off', label: '不听' }]" />
        <div class="pack"><span>我的方言<UiSelect v-model="voicePref.pack" label="我的方言" :options="PACKS.map((p) => ({ value: p.id, label: p.name }))" /></span><UiButton size="sm" :disabled="!soundOn || voicePref.mode === 'off'" @click="playPhrase({ pack: voicePref.pack, id: 'hello', from: `preview-${voicePref.pack}` })"><Volume2 :size="15" />试听</UiButton></div>
      </section>
      <UiSwitch v-model="cardVoiceOn" label="斗地主报牌" description="普通话播报叫抢、加倍、牌型和剩牌" />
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
.voice { display: grid; gap: 11px; padding: 13px 0 15px; border-top: 1.5px dashed var(--border-strong); } .voice + .row { border-top: 1.5px dashed var(--border-strong); } .voice p { display: grid; gap: 3px; } .voice b { color: var(--text-h); font-size: 15px; font-weight: 500; } .voice small { font-size: 12.5px; }
.voice :deep(.segmented button) { padding-inline: 8px; } .pack { display: flex; align-items: center; justify-content: space-between; gap: 12px; } .pack > span { display: flex; align-items: center; gap: 12px; color: var(--text-h); font-size: 14px; } .pack .ui-select { min-width: 126px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 48px; border: 0; background: none; text-align: left; color: var(--text-h); font-size: 15px; }
.row span { flex: 1; }
.row svg { color: var(--text); }
.danger, .danger svg { color: var(--danger); }
.about { display: grid; gap: 6px; margin-top: 8px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 12px; }
.about a { color: var(--text); }
</style>
