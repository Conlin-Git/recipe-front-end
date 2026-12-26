<script setup lang="ts">
/** 对局里的「更多」：不常用的都收在这儿。对局中没有顶栏，原来顶栏上的东西也从这里走，一样不少。 */
import { ChevronsDown, ChevronsUp, PanelRightClose, PanelRightOpen, UserPlus } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { listenShake, ringBell, tableBell, toggleTableBell } from '../../composables/useDinnerBell'
import { flipSound, flipTheme, nextSeason } from '../../composables/useShellTools'
import { toast } from '../../composables/useToast'
import { feast, festival, look, season } from '../../design-system/season'
import { soundOn } from '../../design-system/sound'
import { theme } from '../../design-system/theme'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import { ambience, SEASON_DISC, setPlaying, usePreset } from '../toys/ambience'
import { SPACES } from '../shell/spaces'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import { slim, type TableForm } from './tableForm'

/** form 不给就是自带界面的那几款（掌机、放映室、跳一跳），没有桌沿可收 */
const props = defineProps<{ open: boolean; form?: TableForm; rules?: boolean; board?: boolean; voice?: boolean; /** 联机才有：把这桌的邀请发给朋友 */ invite?: boolean; /** 去别处以后这桌留不留得住 */ keeps?: 'seat' | 'pause' | '' }>()
const emit = defineEmits<{ close: []; rules: []; board: []; voice: []; invite: [] }>()
const auth = useAuthStore(), ui = useUiStore(), router = useRouter()
const folded = computed(() => (props.form === 'side' ? slim.side : slim.edge))
const hasTable = computed(() => !!(props.rules || props.board || props.voice || props.form))
const crackers = computed(() => festival.value === 'eve' || festival.value === 'newyear')

/** 先收起面板再做，后开的弹窗才不会叠在底下 */
function pick(run: () => void) { emit('close'); run() }
function fold() {
  emit('close')
  if (props.form === 'side') { slim.side = !slim.side; return }
  slim.edge = !slim.edge
  if (slim.edge) toast.success('点一下细边就展开；想恢复，在「更多」里点「恢复桌沿」', { silent: true, duration: 4500 })
}
function disc() { if (ambience.playing) setPlaying(false); else usePreset(SEASON_DISC[season.value ?? 'winter'].mix) }
/** 走之前会先问：暂时离开还是不玩了 */
const go = (path: string) => pick(() => void router.push(path))
</script>

<template>
  <BaseDialog :open="open" title="更多" @close="emit('close')">
    <div class="more-groups">
      <section v-if="hasTable"><h3>这一局</h3><div class="grid">
        <button v-if="rules" type="button" @click="pick(() => emit('rules'))"><HandIcon name="book" :size="24" />规则</button>
        <button v-if="board" type="button" @click="pick(() => emit('board'))"><HandIcon name="trophy" :size="24" />排行榜</button>
        <button v-if="invite" type="button" @click="pick(() => emit('invite'))"><UserPlus :size="23" />邀请朋友</button>
        <button v-if="voice" type="button" @click="pick(() => emit('voice'))"><HandIcon name="mic" :size="24" />语音设置</button>
        <button v-if="form" type="button" :aria-pressed="folded" @click="fold"><component :is="form === 'side' ? (folded ? PanelRightOpen : PanelRightClose) : folded ? ChevronsDown : ChevronsUp" :size="23" />{{ form === 'side' ? (folded ? '展开侧栏' : '收起侧栏') : folded ? '恢复桌沿' : '收薄桌沿' }}</button>
      </div></section>
      <section><h3>桌上的小东西</h3><div class="grid">
        <button type="button" data-silent :title="tableBell ? '提醒同桌，每人每 30 秒一次' : '仅自己可见'" @click="ringBell($event); listenShake(); emit('close')"><HandIcon :name="crackers ? 'firecracker' : 'bell'" :size="24" />{{ crackers ? '放鞭炮' : tableBell ? '摇铃提醒' : '摇铃' }}</button>
        <button v-if="tableBell" type="button" :aria-pressed="tableBell.muted" title="只影响自己收到的本桌铃声和提示" @click="toggleTableBell"><HandIcon :name="tableBell.muted ? 'bell' : 'mute'" :size="24" />{{ tableBell.muted ? '恢复桌铃' : '屏蔽桌铃' }}</button>
        <button type="button" @click="pick(() => { ui.hourglassOpen = true })"><HandIcon name="hourglass" :size="24" />沙漏</button>
        <button type="button" @click="pick(() => { ui.deciderOpen = true })"><HandIcon name="dice" :size="24" />骰子</button>
        <button type="button" :aria-pressed="ambience.playing" @click="disc"><svg class="disc" viewBox="0 0 32 32" width="24" height="24" aria-hidden="true" stroke="#211b16" stroke-width="1.9"><circle cx="16" cy="16" r="12.500" fill="#4a4037" /><circle cx="16" cy="16" r="8" fill="none" stroke="#756b5e" stroke-width="1.2" /><circle cx="16" cy="16" r="4.500" fill="#d94a2b" /></svg>唱机</button>
      </div></section>
      <section><h3>环境</h3><div class="grid">
        <button type="button" data-silent :aria-pressed="soundOn" @click="flipSound"><HandIcon :name="soundOn ? 'sound' : 'mute'" :size="24" />音效</button>
        <button type="button" data-silent :aria-label="theme === 'dark' ? '切换到浅色' : '切换到深色'" @click="flipTheme"><HandIcon :name="theme === 'dark' ? 'moon' : 'sun'" :size="24" />昼夜</button>
        <button type="button" data-silent @click="nextSeason"><HandIcon :name="look?.icon ?? 'leaf'" :size="24" />{{ feast ? '过年' : look ? `${look.name}季` : '四季' }}</button>
        <button type="button" @click="pick(() => { ui.commandOpen = true })"><HandIcon name="search" :size="24" />快速跳转</button>
      </div></section>
      <section><h3>去别处转转<small v-if="keeps === 'seat'">座位和语音都留着</small><small v-else-if="keeps === 'pause'">这一局停着等你</small></h3><div class="grid">
        <button v-for="s in SPACES" :key="s.to" type="button" @click="go(s.to)"><HandIcon :name="s.icon" :size="24" />{{ s.label }}</button>
        <button v-if="auth.isLoggedIn" type="button" @click="go('/me')"><HandIcon name="medal" :size="24" />我的</button>
        <button v-else type="button" @click="pick(() => ui.requireLogin())"><HandIcon name="medal" :size="24" />登录</button>
      </div></section>
    </div>
  </BaseDialog>
</template>

<style scoped>
.more-groups { display: grid; gap: 14px; }
h3 { margin-bottom: 8px; color: var(--text); font-size: 12px; font-weight: 700; line-height: 1.4; } h3 small { margin-left: 8px; color: var(--pine); font-size: 12px; font-weight: 650; }
.grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.grid button { display: grid; justify-items: center; align-content: center; gap: 5px; min-width: 0; min-height: 60px; padding: 6px 2px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); color: var(--text-h); font-size: 11.5px; font-weight: 700; line-height: 1.2; white-space: nowrap; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; }
.grid button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.grid [aria-pressed='true'] { border-color: var(--pine); background: linear-gradient(var(--pine-soft), var(--pine-soft)), var(--surface); }
/* 手机横屏只有三百多像素高：两组并排 */
@media (max-height: 500px) and (orientation: landscape) {
  :global(.dialog:has(.more-groups)) { max-width: 760px; max-height: 96dvh; }
  .more-groups { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; } .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; } .grid button { min-height: 54px; } h3 { margin-bottom: 6px; }
}
</style>
