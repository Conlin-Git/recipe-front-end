import { defineStore } from 'pinia'

/** 整页重开时暂存要带去对话页的问题，新页面取回后就删掉 */
const DRAFT_KEY = 'fz_draft'
export function stashDraft(text: string) { try { if (text) sessionStorage.setItem(DRAFT_KEY, text) } catch { /* 存不了就要重新输入 */ } }
function takeDraft() { try { const text = sessionStorage.getItem(DRAFT_KEY) ?? ''; sessionStorage.removeItem(DRAFT_KEY); return text } catch { return '' } }

/** 应用壳的全局开关：登录弹窗、命令面板、设置，以及登录后要继续的动作。 */
export const useUiStore = defineStore('ui', {
  state: () => ({
    authOpen: false,
    commandOpen: false,
    settingsOpen: false,
    aboutOpen: false,
    /** 登录成功后跳转的地址 */
    redirect: '' as string,
    /** 要带到对话页自动发出的问题：未登录时保留到登录成功，取消登录即作废 */
    draft: takeDraft(),
    /** 手机上进入对局时隐藏底部导航，把高度让给棋盘 */
    immersive: false,
    /** 桌面小物：玻璃沙漏、御神签、决策骰子 */
    hourglassOpen: false,
    omikujiOpen: false,
    deciderOpen: false,
    /** 桌子的抽屉：票根、徽章、纸带、御神签 */
    drawerOpen: false,
    /** 打开抽屉时直接看哪一处，看过就清掉 */
    drawerView: '' as '' | 'plates' | 'toys' | 'under' | 'trophies',
    /** 借桌灵的口说一句话，首页看板读到后显示 */
    say: '',
  }),
  actions: {
    requireLogin(redirect = '') {
      this.redirect = redirect
      this.authOpen = true
    },
  },
})
