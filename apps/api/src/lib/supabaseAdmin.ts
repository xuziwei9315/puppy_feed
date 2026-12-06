import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/** 前後端在同一個 Vercel 專案時直接用前端的 VITE_SUPABASE_URL，不用再設一份 SUPABASE_URL */
export function supabaseUrl() {
  return process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || ''
}

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client

  const url = supabaseUrl()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceRoleKey) {
    throw new Error('缺少 SUPABASE_URL（或 VITE_SUPABASE_URL）或 SUPABASE_SERVICE_ROLE_KEY')
  }

  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Next.js 會快取 fetch 的結果；資料庫查詢一律要拿最新資料（否則排程會讀到舊的訂閱、成員）
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) }
  })
  return client
}
