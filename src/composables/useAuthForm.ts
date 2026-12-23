import { computed, ref } from 'vue'
import { getAuthConfig, login, register } from '../api/auth'
import { getMe } from '../api/user'
import { useAuthStore } from '../stores/auth'

/** 保留已成功的阶段：注册后只重试登录，拿到 token 后只重试个人资料。 */
export function useAuthForm(onSuccess: () => void) {
  const auth = useAuthStore()
  const mode = ref<'login' | 'register'>('login')
  const username = ref('')
  const password = ref('')
  const confirmPassword = ref('')
  const inviteCode = ref('')
  const inviteRequired = ref(false)
  const error = ref('')
  const loading = ref(false)
  const profileToken = ref('')
  const needsProfile = computed(() => !!profileToken.value && profileToken.value === auth.token)

  function switchMode(target: 'login' | 'register') {
    if (loading.value || needsProfile.value) return
    mode.value = target
    error.value = ''
    if (target === 'register') void loadConfig()
  }

  async function loadConfig() {
    try {
      inviteRequired.value = (await getAuthConfig()).invite_required
    } catch {
      // 读不到配置时先不展示邀请码；若服务端要求，会在提交时返回明确提示
    }
  }

  function reset() {
    if (loading.value || needsProfile.value) return
    mode.value = 'login'
    username.value = password.value = confirmPassword.value = inviteCode.value = error.value = ''
  }

  async function handleSubmit() {
    if (loading.value) return
    error.value = ''
    const name = username.value.trim()
    if (!needsProfile.value && (!name || !password.value)) return
    if (mode.value === 'register' && password.value !== confirmPassword.value) {
      error.value = '两次输入的密码不一致'
      return
    }
    if (mode.value === 'register' && !/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(password.value)) {
      error.value = '密码至少 8 位，且同时包含字母和数字'
      return
    }

    loading.value = true
    let registered = false
    try {
      if (!needsProfile.value) {
        if (mode.value === 'register') {
          await register({ username: name, password: password.value, invite_code: inviteCode.value.trim() || undefined })
          registered = true
          mode.value = 'login'
          confirmPassword.value = ''
        }
        const { access_token } = await login({ username: name, password: password.value })
        auth.setToken(access_token)
        auth.setUser(null)
        profileToken.value = access_token
        password.value = ''
      }
      auth.setUser(await getMe())
      profileToken.value = ''
      onSuccess()
    } catch (e) {
      const message = e instanceof Error ? e.message : '操作失败，请稍后重试'
      if (needsProfile.value) {
        error.value = `已登录，个人信息暂未加载成功：${message}。请重试加载`
      } else if (registered) {
        error.value = `注册已成功，自动登录未完成：${message}。请直接登录`
      } else {
        error.value = message
      }
    } finally {
      loading.value = false
    }
  }

  return { mode, username, password, confirmPassword, inviteCode, inviteRequired, error, loading, needsProfile, switchMode, reset, handleSubmit }
}
