import { request, ApiError } from './request'
import { clearCachedPublicKey, encryptPassword } from '../utils/passwordCrypto'
import type { LoginParams, RegisterParams, TokenResult, User } from '../types/user'

/** 只有密文无效（400，后端重启换钥）才清公钥缓存，下次点击会重拉；
 *  密码错误（401）等业务失败不动缓存——否则每次登录失败都会白拉一次公钥 */
function clearKeyOnRotation(e: unknown) {
  if (e instanceof ApiError && e.status === 400) clearCachedPublicKey()
}

export async function login(params: LoginParams) {
  // 密码 RSA 加密后传输，不落明文
  try {
    const password = await encryptPassword(params.password)
    return await request<TokenResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...params, password }),
    })
  } catch (e) {
    clearKeyOnRotation(e)
    throw e
  }
}

export async function register(params: RegisterParams) {
  try {
    const password = await encryptPassword(params.password)
    return await request<User>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...params, password }),
    })
  } catch (e) {
    clearKeyOnRotation(e)
    throw e
  }
}

export function getAuthConfig() {
  return request<{ invite_required: boolean }>('/auth/config')
}

/** 改密成功后服务端吊销旧 token 并换发新 token。 */
export async function changePassword(oldPassword: string, newPassword: string) {
  try {
    const [old_password, new_password] = await Promise.all([encryptPassword(oldPassword), encryptPassword(newPassword)])
    return await request<TokenResult>('/auth/change-password', { method: 'POST', body: JSON.stringify({ old_password, new_password }) })
  } catch (e) {
    if (e instanceof ApiError && e.status === 400 && /密文/.test(e.message)) clearCachedPublicKey()
    throw e
  }
}

/** 注销账号：再输一次密码，成功后这个账号的所有凭证都失效。 */
export async function deleteAccount(password: string) {
  try {
    return await request<void>('/users/me/delete', { method: 'POST', body: JSON.stringify({ password: await encryptPassword(password) }) })
  } catch (e) {
    if (e instanceof ApiError && e.status === 400 && /密文/.test(e.message)) clearCachedPublicKey()
    throw e
  }
}

export function logout() {
  return request<void>('/auth/logout', { method: 'POST' })
}
