import { defineStore } from 'pinia'
import type { User } from '../types/user'
import { isTokenUnexpired } from '../utils/jwt'

const TOKEN_KEY = 'recipe_token'

function initialToken() {
  const saved = localStorage.getItem(TOKEN_KEY) ?? ''
  if (isTokenUnexpired(saved)) return saved
  localStorage.removeItem(TOKEN_KEY)
  return ''
}

/**
 * 登录态有效期 24 小时，由后端 JWT exp 强制控制。
 * 前端只负责带 token；接口返回 401 时 request.ts / streamChat 会调用 logout() 清空。
 */
interface AuthState {
  sessionVersion: number
  token: string
  user: User | null
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    sessionVersion: 0,
    token: initialToken(),
    user: null,
  }),
  getters: {
    isLoggedIn: (state) => !!state.token,
  },
  actions: {
    setToken(token: string) {
      this.sessionVersion++
      this.token = token
      localStorage.setItem(TOKEN_KEY, token)
    },
    setUser(user: User | null) {
      this.user = user
    },
    logoutIfCurrent(token: string, version: number) {
      if (token && token === this.token && version === this.sessionVersion) this.logout()
    },
    logout() {
      const token = this.token
      this.sessionVersion++
      this.token = ''
      this.user = null
      localStorage.removeItem(TOKEN_KEY)
      // 通知后端吊销 token（fire-and-forget）。
      // 直接 fetch 不走 request()：401 时 request() 会回调 logout()，走它会无限递归
      if (token) {
        fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {})
      }
    },
  },
})
