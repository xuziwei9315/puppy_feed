import { supabase } from './supabase'

// 沒設定時：開發用本機的 apps/api；正式環境前後端在同一個網域（根目錄 vercel.json 把 /api 交給後端）
const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ??
  (import.meta.env.DEV ? 'http://localhost:3001' : '')
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** 呼叫 apps/api；auth: true 時帶上登入者的 access token */
export async function apiFetch(path: string, init: RequestInit & { auth?: boolean } = {}) {
  const { auth, headers, ...rest } = init
  const h = new Headers(headers)
  if (auth) {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (token) h.set('Authorization', `Bearer ${token}`)
  }
  return await fetch(`${API_BASE}${path}`, { ...rest, headers: h })
}

export async function registerAccount(account: string, password: string): Promise<{ error: string | null }> {
  const payload = { account: account.trim(), password }

  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/auth-signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          apikey: SUPABASE_ANON_KEY
        },
        body: JSON.stringify(payload)
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean }
      if (res.ok) return { error: null }
      // 404 = 沒部署 Edge Function；5xx = Edge Function 壞了 → 都改用後端 API
      if (res.status !== 404 && res.status < 500) return { error: data.error ?? '註冊失敗' }
    } catch {
      // fallback to local API
    }
  }

  try {
    const res = await apiFetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = (await res.json()) as { error?: string; ok?: boolean }
    if (!res.ok) return { error: data.error ?? '註冊失敗' }
    return { error: null }
  } catch {
    return { error: '無法連線註冊服務，請確認網路或稍後再試' }
  }
}

export async function recognizeFoodImage(file: File): Promise<{ label: string; detail: string } | null> {
  const form = new FormData()
  form.append('image', file)
  try {
    // 後端會驗證登入者身分，避免辨識 API 被外人濫用
    const res = await apiFetch('/api/recognize-food', { method: 'POST', body: form, auth: true })
    if (!res.ok) return null
    const data = (await res.json()) as { label?: string; detail?: string }
    if (!data.label) return null
    return { label: data.label, detail: data.detail ?? '' }
  } catch {
    return null
  }
}

/** 產生救援碼（明碼只會出現這一次） */
export async function createRecoveryCode(): Promise<{ code: string | null; error: string | null }> {
  try {
    const res = await apiFetch('/api/auth/recovery-code', { method: 'POST', auth: true })
    const data = (await res.json()) as { code?: string; error?: string }
    if (!res.ok || !data.code) return { code: null, error: data.error ?? '產生失敗' }
    return { code: data.code, error: null }
  } catch {
    return { code: null, error: '無法連線服務，請確認後端 API 已啟動' }
  }
}

/** 救援碼設定時間；沒設定回傳 null */
export async function fetchRecoveryStatus(): Promise<string | null> {
  const { data, error } = await supabase.rpc('my_recovery_status')
  if (error) return null
  return (data as string | null) ?? null
}

export async function recoverWithCode(account: string, code: string, password: string): Promise<{ error: string | null }> {
  try {
    const res = await apiFetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: account.trim(), code: code.trim(), password })
    })
    const data = (await res.json()) as { ok?: boolean; error?: string }
    if (!res.ok) return { error: data.error ?? '重設失敗' }
    return { error: null }
  } catch {
    return { error: '無法連線服務，請稍後再試' }
  }
}
