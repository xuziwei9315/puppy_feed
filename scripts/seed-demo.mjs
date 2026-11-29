// 本機示範資料：建立一個示範家庭（媽媽是主人、爸爸是家人）和一週的紀錄。
// 只能對本機 Supabase（127.0.0.1 / localhost）執行，避免誤灌到正式資料庫。
//
// 用法：先 `npx supabase start`，填好 apps/api/.env，然後 `npm run seed:demo`
//
// 示範帳號（密碼都是 doggo123）：
//   mom  — 媽媽（主人）
//   dad  — 爸爸（家人）
//   kid  — 小明（還沒加入，用來試邀請碼）
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = Object.fromEntries(
  readFileSync(join(root, 'apps/api/.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const url = env.SUPABASE_URL
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url ?? '')) {
  console.error('只允許對本機 Supabase 執行，目前 SUPABASE_URL =', url)
  process.exit(1)
}
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const PASSWORD = 'doggo123'
const people = [
  { account: 'mom', name: '媽媽' },
  { account: 'dad', name: '爸爸' },
  { account: 'kid', name: '小明' }
]

async function ensureUser({ account, name }) {
  const email = `${account}@doggo.local`
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 })
  const existing = list.users.find((u) => u.email === email)
  if (existing) await admin.auth.admin.deleteUser(existing.id)
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { username: account }
  })
  if (error) throw error
  await admin.from('profiles').upsert({ id: data.user.id, display_name: name })
  return data.user.id
}

const now = Date.now()
// 用本地日期（台灣），不要用 toISOString 的 UTC 日期，否則凌晨執行會差一天
const daysFromNow = (d) => {
  const t = new Date(now + d * 86400000)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
/** daysAgo 天前的本地 hh:mm；如果是未來的時間，改成「現在往前 fallbackMin 分鐘」 */
function at(daysAgo, hh, mm, fallbackMin = null) {
  const t = new Date(now - daysAgo * 86400000)
  t.setHours(hh, mm, 0, 0)
  if (t.getTime() > now) return fallbackMin === null ? null : new Date(now - fallbackMin * 60000)
  return t
}

// 大安森林公園附近繞一圈
function route(startAt, minutes, seed) {
  const base = { lat: 25.0298 + seed * 0.0006, lng: 121.5355 - seed * 0.0004 }
  const pts = []
  const steps = Math.max(8, Math.round(minutes * 1.5))
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    pts.push({
      lat: base.lat + Math.sin(t) * 0.0028 + Math.sin(t * 3) * 0.0003,
      lng: base.lng + Math.cos(t) * 0.0034 - 0.0034,
      accuracy: 8,
      recorded_at: new Date(startAt.getTime() + ((minutes * i) / steps) * 60000).toISOString()
    })
  }
  return pts
}

const [mom, dad] = await Promise.all(people.map(ensureUser))

const { data: dog, error: dogErr } = await admin
  .from('dogs')
  .insert({ owner_id: mom, name: '奶茶', breed: '柴犬', gender: 'female', birth_date: '2022-03-14', current_status: 'idle' })
  .select()
  .single()
if (dogErr) throw dogErr
await admin.from('dog_members').insert({ dog_id: dog.id, user_id: dad, role: 'caretaker' })

// 頭貼：用 App 圖示那張奶茶照片
const avatarPath = `${dog.id}/avatar-demo.jpg`
const { error: avatarErr } = await admin.storage
  .from('dog-avatars')
  .upload(avatarPath, readFileSync(join(root, 'apps/web/public/icons/brand-avatar.jpg')), {
    contentType: 'image/jpeg',
    upsert: true
  })
if (!avatarErr) {
  const avatarUrl = admin.storage.from('dog-avatars').getPublicUrl(avatarPath).data.publicUrl
  await admin.from('dogs').update({ avatar_url: avatarUrl }).eq('id', dog.id)
}

// 每天傍晚遛一次，爸媽輪流；今天早上媽媽先遛了一趟
const walkPlan = [
  { d: 6, hh: 19, mm: 5, who: mom, min: 28 },
  { d: 5, hh: 19, mm: 40, who: dad, min: 35 },
  { d: 4, hh: 18, mm: 50, who: mom, min: 22 },
  { d: 3, hh: 20, mm: 10, who: dad, min: 41 },
  { d: 2, hh: 19, mm: 15, who: mom, min: 30 },
  { d: 1, hh: 19, mm: 30, who: dad, min: 26 },
  { d: 0, hh: 7, mm: 20, who: mom, min: 33, fallback: 150, note: '在公園遇到柯基朋友' }
]
const walks = walkPlan
  .map((w, i) => ({ ...w, i, startAt: at(w.d, w.hh, w.mm, w.fallback ?? null) }))
  .filter((w) => w.startAt)
await admin.from('walks').insert(
  walks.map((w) => ({
    dog_id: dog.id,
    user_id: w.who,
    started_at: w.startAt.toISOString(),
    ended_at: new Date(w.startAt.getTime() + w.min * 60000).toISOString(),
    route_points: route(w.startAt, w.min, w.i % 3),
    is_manual: false,
    notes: w.note ?? null
  }))
)

// 早餐 8:10、晚餐 18:30；今天早餐爸爸餵（還沒到 8 點就算 90 分鐘前）
const feeds = []
for (let d = 6; d >= 1; d--) {
  feeds.push({ user_id: d % 2 ? mom : dad, recorded_at: at(d, 8, 10), note: '早餐 乾糧一碗' })
  feeds.push({ user_id: d % 2 ? dad : mom, recorded_at: at(d, 18, 30), note: '晚餐 乾糧 + 雞胸肉' })
}
feeds.push({ user_id: dad, recorded_at: at(0, 8, 10, 90), note: '早餐 乾糧一碗' })
await admin.from('food_records').insert(feeds.map((f) => ({ dog_id: dog.id, ...f, recorded_at: f.recorded_at.toISOString() })))

const potty = []
const conds = ['normal', 'normal', 'soft', 'normal', 'hard', 'normal', 'normal']
for (let d = 6; d >= 0; d--) {
  const items = [
    { log_type: 'poop', poop_condition: conds[d], t: at(d, 7, 40, 120), user_id: d % 2 ? mom : dad },
    { log_type: 'pee', poop_condition: null, t: at(d, 7, 35, 125), user_id: d % 2 ? dad : mom },
    { log_type: 'pee', poop_condition: null, t: at(d, 19, 20), user_id: d % 2 ? mom : dad }
  ]
  for (const it of items) {
    if (!it.t) continue
    potty.push({ log_type: it.log_type, poop_condition: it.poop_condition, recorded_at: it.t.toISOString(), user_id: it.user_id })
  }
}
await admin.from('potty_logs').insert(potty.map((p) => ({ dog_id: dog.id, ...p })))

await admin.from('vet_visits').insert([
  { dog_id: dog.id, user_id: mom, visit_date: daysFromNow(-20), clinic_name: '安心動物醫院', reason: '年度健檢', notes: '體重 9.2kg，一切正常' }
])
await admin.from('health_schedules').insert([
  { dog_id: dog.id, schedule_type: 'heartworm', last_date: daysFromNow(-28), next_due_date: daysFromNow(2), notes: '每月口服一顆' },
  { dog_id: dog.id, schedule_type: 'rabies', last_date: daysFromNow(-300), next_due_date: daysFromNow(65), notes: '安心動物醫院' },
  { dog_id: dog.id, schedule_type: 'combo_11', last_date: daysFromNow(-200), next_due_date: daysFromNow(165), notes: null }
])

console.log(`示範家庭建立完成：狗狗「${dog.name}」，邀請碼 ${dog.invite_code}`)
console.log('帳號 mom / dad / kid，密碼見 scripts/seed-demo.mjs 開頭說明')
