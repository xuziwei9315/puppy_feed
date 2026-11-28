import { supabase } from './supabase'

const API_BASE =(import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? 'http://localhost:3001'
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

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
      const data = (await res.json()) as { error?: string; ok?: boolean }
      if (res.ok) return { error: null }
      if (res.status !== 404) return { error: data.error ?? '註冊失敗' }
    } catch {
      // fallback to local API
    }
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/signup`, {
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
    const { data: sessionData } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token
    const res = await fetch(`${API_BASE}/api/recognize-food`, {
      method: 'POST',
      body: form,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined
    })
    if (!res.ok) return null
    const data = (await res.json()) as { label?: string; detail?: string }
    if (!data.label) return null
    return { label: data.label, detail: data.detail ?? '' }
  } catch {
    return null
  }
}
