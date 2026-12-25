export interface User {
  id: number
  username: string
  email: string | null
  nickname: string | null
  avatar_url: string | null
  created_at: string
  /** 是不是管理员；旧后端不给。只用来决定露不露出入口，能不能做由后端把关 */
  admin?: boolean
}

export interface LoginParams {
  username: string
  password: string
}

export interface RegisterParams extends LoginParams {
  email?: string
  invite_code?: string
}

export interface TokenResult {
  access_token: string
  token_type: string
}
