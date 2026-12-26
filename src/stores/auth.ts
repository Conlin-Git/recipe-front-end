import { defineStore } from 'pinia'
import type { User } from '../types/user'
import { isTokenUnexpired, userIdOf } from '../utils/jwt'

const TOKEN_KEY = 'recipe_token'

/** 浏览器禁用站点存储时读写都会抛错：登录态只留在内存里，刷新后重新登录，但不能让整站打不开 */
function store(token: string) {
  try { localStorage.setItem(TOKEN_KEY, token) } catch { /* 仅本次有效 */ }
}
const saved = () => { try { return localStorage.getItem(TOKEN_KEY) ?? '' } catch { return '' } }
/** 只清自己那一份：别的标签页可能刚登录过、改过密码，存的已经是新的 */
function erase(own: string) {
  try { if (saved() === own) localStorage.removeItem(TOKEN_KEY) } catch { /* 本来也没存下 */ }
}
function initialToken() {
  const token = saved()
  if (isTokenUnexpired(token)) return token
  erase(token)
  return ''
}
/** 这个凭证是谁的；认不出来的就拿它自己当记号 */
export const whoOf = (token: string) => token && String(userIdOf(token) ?? token)

/**
 * 账号登录默认保持 30 天。只认后端签发的 exp，刷新或重新打开网页不延长有效期。
 * 接口返回 401 时 request.ts / subscribeStream 会调用 expire()。
 */
interface AuthState {
  sessionVersion: number
  token: string
  user: User | null
  /** 页面上留着的是谁的东西。登录过期时先不清，他登回来接着用；换了人、退出了才变。按人清数据的都看它，不看 token */
  who: string
  /** 登录过期了，正等他登回来 */
  expired: boolean
  /** 本机时钟偏差太大时，刚登录就显示过期，此时只听接口的。 */
  timely: boolean
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => {
    const token = initialToken()
    return { sessionVersion: 0, token, user: null, who: whoOf(token), expired: false, timely: true }
  },
  getters: {
    isLoggedIn: (state) => !!state.token,
  },
  actions: {
    setToken(token: string) {
      this.sessionVersion++
      this.expired = false
      // 先换人再给凭证：盯着 who 的要赶在新账号开始取数据之前，把上一位的清掉
      const who = whoOf(token)
      if (who !== this.who) this.user = null
      this.who = who
      this.timely = isTokenUnexpired(token)
      this.token = token
      store(token)
    },
    setUser(user: User | null) {
      this.user = user
    },
    /** 长时间挂在后台的页面，回来时也按原签发时间判断。 */
    checkExpiry() {
      if (this.token && this.timely && !isTokenUnexpired(this.token)) this.expire(this.token, this.sessionVersion)
    },
    /** 接口说这份凭证不认了。本机已经有更新的一份就换上，不把人踢出去；没有就先停在这里等他登回来 */
    expire(token: string, version: number) {
      if (!token || token !== this.token || version !== this.sessionVersion) return
      const newer = saved()
      if (newer !== token && isTokenUnexpired(newer)) { this.setToken(newer); return }
      this.sessionVersion++
      this.token = ''
      erase(token)
      this.expired = true
    },
    /** 过期以后，别的标签页里已经登回来了：直接换上那一份，不用再登一遍 */
    catchUp() {
      const newer = saved()
      if (!this.expired || !isTokenUnexpired(newer)) return false
      this.setToken(newer)
      return true
    },
    /** 过期以后不打算登回来了 */
    giveUp() {
      if (this.catchUp()) return
      this.expired = false
      this.user = null
      this.who = ''
    },
    logout() {
      const token = this.token
      this.sessionVersion++
      this.token = ''
      this.giveUp()
      erase(token)
      // 通知后端吊销 token（fire-and-forget）。
      // 直接 fetch 不走 request()：401 时 request() 会回调 logout()，走它会无限递归
      if (token) {
        fetch('/api/v1/auth/logout', {
          method: 'POST',
          keepalive: true,
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {})
      }
    },
  },
})
