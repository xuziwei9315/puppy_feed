import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!supabaseUrl || !supabaseAnonKey) {
  // 讓開發者在一啟動就知道缺 env
  // eslint-disable-next-line no-console
  console.warn('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in apps/web/.env')
}

/**
 * 登入狀態存在 localStorage（不是 sessionStorage），關掉 App 再開也還在；
 * access token 過期時用 refresh token 自動換新，除非手動登出，否則一直保持登入。
 */
export const supabase = createClient(supabaseUrl ?? '', supabaseAnonKey ?? '', {
  auth: {
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined
  }
})

/**
 * 請瀏覽器把這個網站的資料標成「持久保存」，
 * 避免空間不足或 Safari 長時間沒開時把登入資料清掉。
 */
export function keepLoginAlive() {
  try {
    if (navigator.storage?.persist) {
      navigator.storage.persisted().then((already) => {
        if (!already) navigator.storage.persist().catch(() => undefined)
      })
    }
  } catch {
    // 不支援就算了，登入一樣會保存在 localStorage
  }
}
