import { supabase } from './supabase'
import { apiFetch } from './api'

export type PushState = 'unsupported' | 'ios-needs-install' | 'server-off' | 'denied' | 'off' | 'on'

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function base64UrlToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function fetchPublicKey(): Promise<string | null> {
  try {
    const res = await apiFetch('/api/push/public-key')
    if (!res.ok) return null
    const data = (await res.json()) as { publicKey?: string }
    return data.publicKey ?? null
  } catch {
    return null
  }
}

async function getRegistration() {
  if (!('serviceWorker' in navigator)) return null
  // 完全沒註冊過 service worker（例如開發模式）就不用等
  if (!(await navigator.serviceWorker.getRegistration())) return null
  // 開發模式沒有 service worker，ready 會一直等，所以設個上限
  return await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))
  ])
}

export async function getPushState(): Promise<PushState> {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    // iOS Safari 沒加到主畫面前不支援 Push
    return isIos() && !isStandalone() ? 'ios-needs-install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'denied'
  const reg = await getRegistration()
  if (!reg) return 'unsupported'
  const sub = await reg.pushManager.getSubscription()
  if (sub) {
    // 瀏覽器有訂閱不代表伺服器有：重存一次（冪等），也順便綁定到目前登入的人
    const { error } = await saveSubscription(sub)
    if (!error || /fetch|network/i.test(error)) return 'on'
    return 'off'
  }
  const key = await fetchPublicKey()
  return key ? 'off' : 'server-off'
}

export async function enablePush(): Promise<{ error: string | null }> {
  const key = await fetchPublicKey()
  if (!key) return { error: '伺服器尚未設定推播' }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { error: '沒有取得通知權限，請到瀏覽器設定中允許' }

  const reg = await getRegistration()
  if (!reg) return { error: '這個瀏覽器不支援推播' }

  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(key)
    })
  }
  return await saveSubscription(sub)
}

async function saveSubscription(sub: PushSubscription): Promise<{ error: string | null }> {
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return { error: '訂閱資料不完整' }

  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent
  })
  return { error: error?.message ?? null }
}

export async function disablePush(): Promise<{ error: string | null }> {
  const reg = await getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return { error: null }
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  return { error: null }
}

export async function sendTestPush(): Promise<{ error: string | null }> {
  try {
    const res = await apiFetch('/api/push/test', { method: 'POST', auth: true })
    const data = (await res.json()) as { sent?: number; error?: string }
    if (!res.ok) return { error: data.error ?? '測試失敗' }
    if (!data.sent) return { error: '沒有可送達的裝置，請重新開啟推播' }
    return { error: null }
  } catch {
    return { error: '無法連線推播服務' }
  }
}
