import { defineStore } from 'pinia'

/** 应用壳的全局开关：登录弹窗、命令面板、设置，以及登录后要继续的动作。 */
export const useUiStore = defineStore('ui', {
  state: () => ({
    authOpen: false,
    commandOpen: false,
    settingsOpen: false,
    profileOpen: false,
    aboutOpen: false,
    /** 登录成功后跳转的地址 */
    redirect: '' as string,
    /** 首页输入框的草稿：未登录时保留，登录后自动带入对话 */
    draft: '',
    /** 手机上进入对局时隐藏底部导航，把高度让给棋盘 */
    immersive: false,
  }),
  actions: {
    requireLogin(redirect = '') {
      this.redirect = redirect
      this.authOpen = true
    },
  },
})
