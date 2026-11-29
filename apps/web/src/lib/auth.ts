import { disablePush } from './push'
import { supabase } from './supabase'
import { registerAccount } from './api'

/** 將帳號轉為 Supabase 使用的 email（純帳號會加上 @doggo.local） */
export function accountToEmail(account: string) {
  const trimmed = account.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  return `${trimmed}@doggo.local`
}

/** 註冊信確認連結必須指向前端，不能指到 Next.js 後端 */
function appOrigin() {
  const fromEnv = import.meta.env.VITE_APP_URL as string | undefined
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  return window.location.origin
}

const redirectTo = () => `${appOrigin()}/auth/callback?signup=1`

export async function signInWithPassword(account: string, password: string) {
  const email = accountToEmail(account)
  const result = await supabase.auth.signInWithPassword({ email, password })
  if (!result.error && result.data.user) {
    const username =
      (result.data.user.user_metadata?.username as string | undefined)?.trim() ||
      account.trim() ||
      email.replace('@doggo.local', '')
    // 只在還沒有 profile 時建立；不能覆寫使用者自己改過的顯示名稱
    await supabase
      .from('profiles')
      .upsert({ id: result.data.user.id, display_name: username }, { onConflict: 'id', ignoreDuplicates: true })
  }
  return result
}

export async function signUpWithPassword(account: string, password: string) {
  const { error: registerErr } = await registerAccount(account, password)
  if (registerErr) return { data: { user: null, session: null }, error: new Error(registerErr) }

  const email = accountToEmail(account)
  const username = account.trim()
  const result = await supabase.auth.signInWithPassword({ email, password })
  if (result.error) return result

  if (result.data.user && !result.data.user.user_metadata?.username) {
    await supabase.auth.updateUser({ data: { username } })
  }

  if (result.data.user) {
    await supabase
      .from('profiles')
      .upsert({ id: result.data.user.id, display_name: username }, { onConflict: 'id', ignoreDuplicates: true })
  }

  return result
}

/** @deprecated 舊版信箱連結註冊，保留供相容 */
export async function signUpWithEmailLink(email: string) {
  return await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: redirectTo()
    }
  })
}

export async function verifyEmailOtp(email: string, token: string) {
  return await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email'
  })
}

export async function updatePassword(newPassword: string) {
  return await supabase.auth.updateUser({ password: newPassword })
}

export async function resetPasswordForEmail(email: string) {
  const origin = import.meta.env.VITE_APP_URL?.replace(/\/$/, '') || window.location.origin
  return await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${origin}/auth/callback?recovery=1`
  })
}

export async function fetchUserEmail() {
  const { data } = await supabase.auth.getUser()
  return data.user?.email ?? null
}

export function formatAccountLabel(email: string | null, username?: string | null) {
  if (username?.trim()) return username.trim()
  if (!email) return ''
  if (email.endsWith('@doggo.local')) return email.replace('@doggo.local', '')
  return email
}

export async function fetchAccountLabel() {
  const { data } = await supabase.auth.getUser()
  const user = data.user
  if (!user) return ''
  const username = (user.user_metadata?.username as string | undefined) ?? null
  return formatAccountLabel(user.email ?? null, username)
}

export async function updateDisplayName(displayName: string) {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return { error: new Error('請先登入') }

  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, display_name: displayName.trim(), updated_at: new Date().toISOString() })

  return { error }
}

export async function fetchDisplayName() {
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) return null

  const { data } = await supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()
  return data?.display_name ?? null
}

/**
 * 只登出這台裝置；預設的 global 會把同帳號在其他手機、平板上也一起登出。
 * 登出前先取消這台裝置的推播（否則登出後還會收到狗狗的提醒），
 * 並清掉這台裝置記住的個人狀態，下一個登入的家人才不會沿用。
 */
export async function signOut() {
  try {
    await disablePush()
  } catch {
    // 推播取消失敗不影響登出
  }
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('doggo_')) localStorage.removeItem(key)
    }
  } catch {
    // localStorage 不能用就略過
  }
  return await supabase.auth.signOut({ scope: 'local' })
}

export const PENDING_SIGNUP_KEY = 'doggo_pending_signup'

export function markPendingSignup() {
  sessionStorage.setItem(PENDING_SIGNUP_KEY, '1')
}

export function consumePendingSignup() {
  const v = sessionStorage.getItem(PENDING_SIGNUP_KEY)
  sessionStorage.removeItem(PENDING_SIGNUP_KEY)
  return v === '1'
}
