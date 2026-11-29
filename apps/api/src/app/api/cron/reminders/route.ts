import { NextResponse } from 'next/server'
import { hasSupabaseAdmin } from '../../../../lib/auth'
import { pushConfigured, sendToUsers, taipeiDate, taipeiDayStartIso } from '../../../../lib/push'
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin'

export const dynamic = 'force-dynamic'

const SCHEDULE_LABELS: Record<string, string> = {
  combo_11: '11合1疫苗',
  rabies: '狂犬病疫苗',
  heartworm: '心絲蟲預防',
  flea: '跳蚤藥'
}

/**
 * 每日排程（Vercel Cron 見 vercel.json；也可以用任何排程服務帶 Bearer CRON_SECRET 呼叫）：
 * 1. 疫苗 / 用藥 3 天內到期或已逾期 1 天 → 通知所有家人
 * 2. 晚上還沒有人記錄餵食 → 通知所有家人（台灣時間 17:00 之後才檢查，可用 ?force=1 測試）
 * 每則提醒每天只送一次（push_sent 去重）。
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!hasSupabaseAdmin() || !pushConfigured()) {
    return NextResponse.json({ error: '伺服器未設定 Supabase 或推播' }, { status: 500 })
  }

  const admin = getSupabaseAdmin()
  const url = new URL(req.url)
  const now = new Date()
  const today = taipeiDate(0, now)
  const taipeiHour = (now.getUTCHours() + 8) % 24
  const checkFeeding = taipeiHour >= 17 || url.searchParams.get('force') === '1'

  const { data: dogs } = await admin.from('dogs').select('id, name')
  const { data: members } = await admin.from('dog_members').select('dog_id, user_id')
  const familyOf = new Map<string, string[]>()
  for (const m of members ?? []) {
    const list = familyOf.get(m.dog_id) ?? []
    list.push(m.user_id)
    familyOf.set(m.dog_id, list)
  }
  const dogName = new Map((dogs ?? []).map((d) => [d.id as string, d.name as string]))

  type Job = { key: string; dogId: string; title: string; body: string; url: string; tag: string }
  const jobs: Job[] = []

  // 1. 疫苗 / 用藥
  const { data: schedules } = await admin
    .from('health_schedules')
    .select('id, dog_id, schedule_type, next_due_date')
    .gte('next_due_date', taipeiDate(-1, now))
    .lte('next_due_date', taipeiDate(3, now))
  for (const s of schedules ?? []) {
    const days = Math.round((Date.parse(s.next_due_date) - Date.parse(today)) / 86400000)
    const name = dogName.get(s.dog_id) ?? '狗狗'
    const label = SCHEDULE_LABELS[s.schedule_type] ?? s.schedule_type
    const when = days < 0 ? `已逾期 ${-days} 天` : days === 0 ? '今天到期' : `${days} 天後到期`
    jobs.push({
      key: `vax:${s.id}:${s.next_due_date}:${today}`,
      dogId: s.dog_id,
      title: `${name} 的${label}${when}`,
      body: '記得安排時間，完成後到「健康」更新紀錄。',
      url: '/health',
      tag: `vax-${s.id}`
    })
  }

  // 2. 今天還沒餵
  if (checkFeeding) {
    const { data: fed } = await admin.from('food_records').select('dog_id').gte('recorded_at', taipeiDayStartIso(now))
    const fedSet = new Set((fed ?? []).map((r) => r.dog_id as string))
    for (const d of dogs ?? []) {
      if (fedSet.has(d.id)) continue
      jobs.push({
        key: `fed:${d.id}:${today}`,
        dogId: d.id,
        title: `今天還沒有人記錄餵 ${d.name}`,
        body: '餵過了嗎？記一筆，讓家人知道。',
        url: '/',
        tag: `fed-${d.id}`
      })
    }
  }

  let sent = 0
  let skipped = 0
  for (const job of jobs) {
    // 先佔用去重 key，佔不到代表今天送過了
    const { error } = await admin.from('push_sent').insert({ key: job.key })
    if (error) {
      skipped++
      continue
    }
    const delivered = await sendToUsers(familyOf.get(job.dogId) ?? [], {
      title: job.title,
      body: job.body,
      url: job.url,
      tag: job.tag
    })
    // 一則都沒送到（推播服務暫時故障、或還沒有人開推播）就釋放去重 key，重跑時可以再送
    if (delivered === 0) await admin.from('push_sent').delete().eq('key', job.key)
    sent += delivered
  }

  // 清掉一個月前的去重紀錄
  await admin.from('push_sent').delete().lt('sent_at', new Date(now.getTime() - 30 * 86400000).toISOString())

  return NextResponse.json({ ok: true, jobs: jobs.length, skipped, sent })
}
