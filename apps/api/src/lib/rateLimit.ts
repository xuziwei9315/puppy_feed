import { getSupabaseAdmin } from './supabaseAdmin'

export function clientIp(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

/**
 * 以資料庫記錄嘗試次數（serverless 每次可能是不同機器，記在記憶體沒用）。
 * key 會加上用途前綴，例如 signup:1.2.3.4、recover:1.2.3.4。
 * 回傳 true 表示允許。若 migration 尚未套用（找不到函式），放行並記錄警告。
 */
export async function allowAttempt(key: string, perKey: number, global: number) {
  const { data, error } = await getSupabaseAdmin().rpc('record_signup_attempt', {
    p_ip: key,
    p_per_ip: perKey,
    p_global: global
  })
  if (error) {
    // 只有「migration 還沒套用、找不到函式」才放行；其他錯誤一律擋下，避免限流失效被暴力嘗試
    const missing = error.code === 'PGRST202' || error.code === '42883'
    console.warn(`[rate-limit] record_signup_attempt 失敗（${error.code}），${missing ? '函式不存在，暫時放行' : '暫時拒絕'}：`, error.message)
    return missing
  }
  return data === true
}
