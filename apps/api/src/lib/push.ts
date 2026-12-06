import webpush from 'web-push'
import { getSupabaseAdmin } from './supabaseAdmin'

let configured: boolean | null = null

export function pushConfigured() {
  if (configured !== null) return configured
  const pub = process.env.VAPID_PUBLIC_KEY?.trim()
  const priv = process.env.VAPID_PRIVATE_KEY?.trim()
  if (!pub || !priv) {
    configured = false
    return false
  }
  webpush.setVapidDetails(vapidSubject(), pub, priv)
  configured = true
  return true
}

/** 推播服務用來聯絡發送者的網址；沒設 VAPID_SUBJECT 時用網站網址（必須是 https: 或 mailto:） */
function vapidSubject() {
  const candidates = [
    process.env.VAPID_SUBJECT,
    process.env.VITE_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  ]
  for (const c of candidates) {
    const v = c?.trim()
    if (v && /^(https:|mailto:)/.test(v)) return v
  }
  return 'mailto:admin@example.com'
}

export type PushPayload = {
  title: string
  body: string
  url?: string
  tag?: string
}

type SubscriptionRow = { id: string; endpoint: string; p256dh: string; auth: string }

/** 推播給一群使用者的所有裝置；失效的訂閱（404/410）會自動刪除。回傳成功送出的數量 */
export async function sendToUsers(userIds: string[], payload: PushPayload) {
  if (!pushConfigured() || userIds.length === 0) return 0
  const admin = getSupabaseAdmin()
  const { data } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('user_id', userIds)

  const subs = (data ?? []) as SubscriptionRow[]
  const expired: string[] = []
  let sent = 0

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 12 }
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) expired.push(s.id)
        else console.warn('[push] 送出失敗', status, (e as Error).message)
      }
    })
  )

  if (expired.length > 0) await admin.from('push_subscriptions').delete().in('id', expired)
  return sent
}

/** 台灣時間的日期字串 YYYY-MM-DD */
export function taipeiDate(offsetDays = 0, now = new Date()) {
  const d = new Date(now.getTime() + 8 * 3600 * 1000 + offsetDays * 86400 * 1000)
  return d.toISOString().slice(0, 10)
}

/** 台灣時間今天 00:00 對應的 UTC ISO 時間 */
export function taipeiDayStartIso(now = new Date()) {
  return new Date(`${taipeiDate(0, now)}T00:00:00+08:00`).toISOString()
}
