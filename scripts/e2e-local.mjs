// 本機端到端測試：打真正的 Supabase（Auth / PostgREST / Storage）與 apps/api。
// 需要：`npx supabase start`、`npm run seed:demo`、`npm run dev:api`（http://localhost:3001）
// 用法：npm run test:e2e
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const readEnv = (p) =>
  Object.fromEntries(
    readFileSync(join(root, p), 'utf8')
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
  )
const apiEnv = readEnv('apps/api/.env')
const webEnv = readEnv('apps/web/.env')
const URL_ = apiEnv.SUPABASE_URL || webEnv.VITE_SUPABASE_URL
const ANON = webEnv.VITE_SUPABASE_ANON_KEY || apiEnv.SUPABASE_ANON_KEY
const API = process.env.API_BASE ?? 'http://localhost:3001'
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_)) {
  console.error('只允許對本機 Supabase 執行')
  process.exit(1)
}
const admin = createClient(URL_, apiEnv.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const client = () => createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } })

let fails = 0
let passes = 0
function check(name, cond, detail = '') {
  if (cond) {
    passes++
    console.log('pass', name)
  } else {
    fails++
    console.log('FAIL', name, detail)
  }
}

// 1x1 JPEG
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
)
// 每次測試用不同的假 IP，避免吃掉本機真正註冊時的頻率額度
const fakeIp = `198.51.100.${1 + (randomBytes(1)[0] % 250)}`
const outsiderName = `e2e${randomBytes(3).toString('hex')}`

async function signupApi(account, password, ip = fakeIp) {
  const res = await fetch(`${API}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ account, password })
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

async function login(account, password) {
  const c = client()
  const { data, error } = await c.auth.signInWithPassword({ email: `${account}@doggo.local`, password })
  if (error) throw new Error(`${account} 登入失敗：${error.message}`)
  return { c, user: data.user, token: data.session.access_token }
}

/** 清掉測試用 IP（RFC 5737 文件保留網段）的頻率紀錄，讓測試可以重複跑、也不佔全站額度 */
async function clearTestAttempts() {
  for (const prefix of ['signup:198.51.100.', 'signup:203.0.113.', 'recover:198.51.100.']) {
    await admin.from('signup_attempts').delete().like('ip', `${prefix}%`)
  }
}

await clearTestAttempts()
try {
  // --- 註冊 ---
  const s1 = await signupApi(outsiderName, 'e2e-pass-123')
  check('API 註冊新帳號', s1.status === 200, JSON.stringify(s1))
  const dup = await signupApi(outsiderName, 'e2e-pass-123')
  check('重複註冊被拒', dup.status === 400 && /已被註冊/.test(dup.body.error ?? ''), JSON.stringify(dup))
  const bad = await signupApi('a b<script>', 'e2e-pass-123')
  check('帳號含奇怪字元被拒', bad.status === 400, JSON.stringify(bad))

  // --- 外人 ---
  const out = await login(outsiderName, 'e2e-pass-123')
  const { data: profile } = await out.c.from('profiles').select('display_name').eq('id', out.user.id).single()
  check('註冊時自動建立 profile', profile?.display_name === outsiderName, JSON.stringify(profile))
  const { data: seenDogs } = await out.c.from('dogs').select('id')
  check('外人看不到任何狗狗', (seenDogs ?? []).length === 0, JSON.stringify(seenDogs))

  const mom = await login('mom', 'doggo123')
  const { data: momDog } = await mom.c.from('dogs').select('id, invite_code, name').single()
  check('主人看得到自己的狗與邀請碼', !!momDog?.invite_code)

  const up1 = await out.c.storage.from('food-images').upload(`${momDog.id}/e2e-out.jpg`, JPEG, { contentType: 'image/jpeg' })
  check('外人不能上傳到別人狗狗的資料夾', !!up1.error, JSON.stringify(up1))
  const wrong = await out.c.rpc('join_dog_with_code', { p_code: 'ZZZZZZZZ' })
  check('錯誤邀請碼加入失敗', !!wrong.error)

  // --- 主人上傳照片 ---
  const path = `${momDog.id}/e2e-${Date.now()}.jpg`
  const up2 = await mom.c.storage.from('food-images').upload(path, JPEG, { contentType: 'image/jpeg' })
  check('主人上傳照片到 Storage', !up2.error, JSON.stringify(up2.error))
  const publicUrl = mom.c.storage.from('food-images').getPublicUrl(path).data.publicUrl
  const img = await fetch(publicUrl)
  const rmOut = await out.c.storage.from('food-images').remove([path])
  check('外人刪不掉別人狗的照片', (rmOut.data ?? []).length === 0, JSON.stringify(rmOut))
  check('照片可透過公開網址讀取', img.status === 200 && img.headers.get('content-type')?.includes('image'), String(img.status))
  const txt = await mom.c.storage.from('food-images').upload(`${momDog.id}/x.txt`, Buffer.from('hi'), { contentType: 'text/plain' })
  check('非圖片檔被 bucket 拒絕', !!txt.error)
  const { data: rec, error: recErr } = await mom.c
    .from('food_records')
    .insert({ dog_id: momDog.id, user_id: mom.user.id, image_url: publicUrl, recognition_label: 'e2e' })
    .select()
    .single()
  check('新增有照片的餵食紀錄', !recErr && !!rec, JSON.stringify(recErr))

  // --- 食物辨識 API（需要登入）---
  const form = new FormData()
  form.append('image', new Blob([JPEG], { type: 'image/jpeg' }), 'a.jpg')
  const noAuth = await fetch(`${API}/api/recognize-food`, { method: 'POST', body: form })
  check('食物辨識未登入回 401', noAuth.status === 401, String(noAuth.status))
  const form2 = new FormData()
  form2.append('image', new Blob([JPEG], { type: 'image/jpeg' }), 'a.jpg')
  const withAuth = await fetch(`${API}/api/recognize-food`, {
    method: 'POST',
    body: form2,
    headers: { Authorization: `Bearer ${mom.token}` }
  })
  check('食物辨識登入後可呼叫（未設 AI 時回 503 讓前端改用本機分析）', [200, 503].includes(withAuth.status), String(withAuth.status))

  // --- 外人用邀請碼加入 ---
  const joined = await out.c.rpc('join_dog_with_code', { p_code: momDog.invite_code.toLowerCase() })
  check('用邀請碼加入（不分大小寫）', joined.data === momDog.id, JSON.stringify(joined.error))
  const { data: famRecs } = await out.c.from('food_records').select('id').eq('id', rec.id)
  check('加入後看得到家人的紀錄', (famRecs ?? []).length === 1)
  const delOther = await out.c.from('food_records').delete().eq('id', rec.id).select('id')
  check('家人不能刪別人記的餵食', (delOther.data ?? []).length === 0)
  const updOther = await out.c.from('food_records').update({ note: '偷改' }).eq('id', rec.id).select('id')
  check('家人不能改別人記的餵食', (updOther.data ?? []).length === 0)
  const updMine = await mom.c.from('food_records').update({ note: 'e2e 改過' }).eq('id', rec.id).select('note')
  check('記錄的人可以改餵食內容', updMine.data?.[0]?.note === 'e2e 改過', JSON.stringify(updMine.error))
  const { data: names } = await out.c.from('profiles').select('display_name')
  check('看得到全家人的名字', (names ?? []).some((n) => n.display_name === '媽媽'), JSON.stringify(names))
  const up3 = await out.c.storage.from('food-images').upload(`${momDog.id}/e2e-out2-${Date.now()}.jpg`, JPEG, { contentType: 'image/jpeg' })
  check('加入後可以上傳照片', !up3.error, JSON.stringify(up3.error))
  const avatarPath = `${momDog.id}/e2e-avatar.jpg`
  const av1 = await out.c.storage.from('dog-avatars').upload(avatarPath, JPEG, { contentType: 'image/jpeg', upsert: true })
  const av2 = await out.c.storage.from('dog-avatars').upload(avatarPath, JPEG, { contentType: 'image/jpeg', upsert: true })
  check('家人可以覆蓋（upsert）頭貼', !av1.error && !av2.error, JSON.stringify(av1.error ?? av2.error))
  const rmAv = await out.c.storage.from('dog-avatars').remove([avatarPath])
  check('家人可以刪除頭貼檔案', !rmAv.error && (rmAv.data ?? []).length === 1, JSON.stringify(rmAv))
  const second = await out.c.from('dogs').insert({ owner_id: out.user.id, name: '第二隻' })
  check('已有狗的帳號不能再建狗', !!second.error)

  // --- 推播訂閱 ---
  const save = await out.c.rpc('save_push_subscription', {
    p_endpoint: `https://push.example/e2e-${outsiderName}`,
    p_p256dh: 'x',
    p_auth: 'y',
    p_user_agent: 'e2e'
  })
  check('儲存推播訂閱', !save.error, JSON.stringify(save.error))
  const { data: momSubs } = await mom.c.from('push_subscriptions').select('id').eq('endpoint', `https://push.example/e2e-${outsiderName}`)
  check('看不到別人的推播訂閱', (momSubs ?? []).length === 0)

  // --- 救援碼 ---
  const rc = await fetch(`${API}/api/auth/recovery-code`, { method: 'POST', headers: { Authorization: `Bearer ${out.token}` } })
  const { code } = await rc.json()
  check('產生救援碼', rc.status === 200 && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(code ?? ''), code)
  const { data: status } = await out.c.rpc('my_recovery_status')
  check('救援碼狀態顯示已設定', !!status)
  const rec1 = await fetch(`${API}/api/auth/recover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': fakeIp },
    body: JSON.stringify({ account: outsiderName, code, password: 'e2e-new-pass' })
  })
  check('救援碼重設密碼', rec1.status === 200, String(rec1.status))
  const refreshed = await out.c.auth.refreshSession()
  check('重設密碼後舊裝置的登入失效', !!refreshed.error && !refreshed.data.session, refreshed.error?.message ?? 'refresh succeeded')
  const out2 = await login(outsiderName, 'e2e-new-pass').then(
    (r) => (check('新密碼可以登入', true), r),
    (e) => (check('新密碼可以登入', false, e.message), null)
  )

  // --- 邀請碼格式（密碼學亂數產生，8 碼、不含易混淆字元）---
  const { data: codes } = await admin.rpc('generate_invite_code').then(async (first) => {
    const list = [first.data]
    for (let i = 0; i < 49; i++) list.push((await admin.rpc('generate_invite_code')).data)
    return { data: list }
  })
  check(
    '邀請碼 8 碼且不重複',
    codes.every((c) => /^[A-HJ-KM-NP-Z2-9]{8}$/.test(c ?? '')) && new Set(codes).size === codes.length,
    codes.slice(0, 3).join(',')
  )

  // --- 退出 ---
  const leave = await (out2 ?? out).c.from('dog_members').delete().eq('user_id', out.user.id).select('id')
  check('家人自行退出', (leave.data ?? []).length === 1)

  // --- 註冊頻率限制（同一個假 IP；前面成功註冊 + 重複註冊共計 2 次，格式錯誤不計）---
  const results = []
  for (let i = 0; i < 4; i++) results.push((await signupApi(`e2erl${randomBytes(3).toString('hex')}`, 'e2e-pass-123')).status)
  check('同一 IP 每小時前 5 次可註冊、第 6 次被擋（429）', results.join(',') === '200,200,200,429', results.join(','))
  const otherIp = await signupApi(`e2erl${randomBytes(3).toString('hex')}`, 'e2e-pass-123', '203.0.113.7')
  check('其他 IP 不受影響', otherIp.status === 200, JSON.stringify(otherIp))

} catch (e) {
  fails++
  console.log('FAIL 例外', e)
} finally {
  // --- 清理（中途失敗也要清掉測試資料）---
  await admin.from('food_records').delete().eq('recognition_label', 'e2e')
  const { data: files } = await admin.storage.from('food-images').list('', { limit: 100 })
  for (const folder of files ?? []) {
    const { data: inner } = await admin.storage.from('food-images').list(folder.name, { limit: 1000 })
    const mine = (inner ?? []).filter((f) => f.name.startsWith('e2e')).map((f) => `${folder.name}/${f.name}`)
    if (mine.length) await admin.storage.from('food-images').remove(mine)
  }
  await admin.from('push_subscriptions').delete().like('endpoint', 'https://push.example/e2e-%')
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 })
  for (const u of list.users.filter((u) => /^e2e/.test(u.email ?? ''))) await admin.auth.admin.deleteUser(u.id)
  await clearTestAttempts()
}

console.log(fails === 0 ? `\nALL ${passes} PASSED` : `\n${fails} FAILED, ${passes} passed`)
process.exit(fails === 0 ? 0 : 1)
