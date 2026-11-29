// 資料庫權限測試：在記憶體裡的 Postgres（PGlite）依序套用全部 migration，
// 模擬 Supabase 的 auth / storage，再以不同使用者身分驗證 RLS 與 RPC。
// 執行：npm run test:db
//       npm run test:db:legacy（先建出線上專案的舊 schema 與資料，再套 migration，確認能升級）
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const migDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')
const db = new PGlite()
const legacy = process.argv.includes('--legacy')

// --- Supabase 環境 stub ---
await db.exec(`
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO authenticated;
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`)

if (legacy) {
  await db.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'legacy-remote-baseline.sql'), 'utf8'))
  console.log('ok   舊 schema 與既有資料（legacy-remote-baseline.sql）')
}

const A = '00000000-0000-0000-0000-00000000000a' // 主人
const B = '00000000-0000-0000-0000-00000000000b' // 家人
const C = '00000000-0000-0000-0000-00000000000c' // 外人
// 先有一位舊使用者（測試 profile 補建）
await db.exec(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('${A}', 'alice@doggo.local', '{"username":"alice"}')`)

for (const f of readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(migDir, f), 'utf8'))
    console.log('ok   migration', f)
  } catch (e) {
    console.log('FAIL migration', f, e.message)
    process.exit(1)
  }
}
// 清理舊 schema 的 migration 在已升級的資料庫上重跑，不能誤刪同名的新 policy
{
  const countPolicies = async () => Number((await db.query('SELECT count(*) AS n FROM pg_policies')).rows[0].n)
  const before = await countPolicies()
  await db.exec(readFileSync(join(migDir, '20260630000000_reconcile_legacy_dashboard_schema.sql'), 'utf8'))
  const after = await countPolicies()
  if (before !== after) {
    console.log('FAIL 重跑舊 schema 清理會刪掉新 policy', before, '->', after)
    process.exit(1)
  }
  console.log('ok   重跑舊 schema 清理不影響新 policy')
}
// Supabase 預設會把 public schema 的表授權給 authenticated
await db.exec(`
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
 ('${B}', 'bob@doggo.local', '{"username":"bob"}'),
 ('${C}', 'carol@doggo.local', '{}');
`)

let fails = 0
let passes = 0
async function run(role, user, sql) {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '${user ?? ''}', false); SET ROLE ${role};`)
  try {
    const r = await db.query(sql)
    return { rows: r.rows, affected: r.affectedRows }
  } finally {
    await db.exec('RESET ROLE')
  }
}
const as = (user, sql) => run('authenticated', user, sql)
async function ok(name, user, sql, check, role = 'authenticated') {
  try {
    const r = await run(role, user, sql)
    if (check && !check(r)) {
      fails++
      console.log('FAIL', name, JSON.stringify(r))
    } else {
      passes++
      console.log('pass', name)
    }
    return r
  } catch (e) {
    fails++
    console.log('FAIL', name, '-> error:', e.message)
    return { rows: [], affected: 0 }
  }
}
async function err(name, user, sql, role = 'authenticated') {
  try {
    const r = await run(role, user, sql)
    fails++
    console.log('FAIL', name, '-> expected error, got', JSON.stringify(r))
  } catch (e) {
    passes++
    console.log('pass', name, `(${e.message.slice(0, 60)})`)
  }
}

// --- profiles ---
const profiles = await db.query(`SELECT display_name FROM public.profiles WHERE id IN ('${A}', '${B}', '${C}') ORDER BY id`)
if (profiles.rows.map((r) => r.display_name).join(',') !== 'alice,bob,carol') {
  fails++
  console.log('FAIL profile 自動建立', JSON.stringify(profiles.rows))
} else {
  passes++
  console.log('pass profile 自動建立（含舊使用者補建）')
}

// --- 建立狗狗 ---
const dog = await ok('A 建立狗狗（RETURNING 讀得到）', A,
  `INSERT INTO dogs (owner_id, name, gender) VALUES ('${A}', '奶茶', 'female') RETURNING id, invite_code`,
  (r) => r.rows.length === 1 && /^[A-Z2-9]{8}$/.test(r.rows[0].invite_code))
const dogId = dog.rows[0]?.id
const code = dog.rows[0]?.invite_code
await ok('trigger 自動加主人', A, `SELECT role FROM dog_members WHERE dog_id='${dogId}'`, (r) => r.rows[0]?.role === 'owner')
await err('A 不能再建第二隻', A, `INSERT INTO dogs (owner_id, name) VALUES ('${A}', '第二隻')`)
await err('B 冒名建立 A 的狗', B, `INSERT INTO dogs (owner_id, name) VALUES ('${A}', 'x')`)
await ok('外人看不到狗狗（不再公開列出）', C, `SELECT id FROM dogs`, (r) => r.rows.length === 0)
await ok('外人看不到主人名字', C, `SELECT * FROM profiles WHERE id='${A}'`, (r) => r.rows.length === 0)
await ok('A 更新狀態', A, `UPDATE dogs SET current_status='playing' WHERE id='${dogId}' RETURNING current_status`, (r) => r.rows[0]?.current_status === 'playing')
await ok('UPDATE 改不了 owner_id', A, `UPDATE dogs SET owner_id='${B}' WHERE id='${dogId}' RETURNING owner_id`, (r) => r.rows[0]?.owner_id === A)
await ok('UPDATE 改不了邀請碼', A, `UPDATE dogs SET invite_code='AAAAAAAA' WHERE id='${dogId}' RETURNING invite_code`, (r) => r.rows[0]?.invite_code === code)

// --- 紀錄 ---
await ok('A 新增便便', A, `INSERT INTO potty_logs (dog_id, user_id, log_type, poop_condition) VALUES ('${dogId}', '${A}', 'poop', 'normal')`)
await ok('A 新增就醫', A, `INSERT INTO vet_visits (dog_id, user_id, visit_date) VALUES ('${dogId}', '${A}', '2026-11-01')`)
for (const due of ['2026-12-01', '2026-12-05']) {
  await ok(`A upsert 疫苗（${due}）`, A, `INSERT INTO health_schedules (dog_id, schedule_type, next_due_date) VALUES ('${dogId}', 'rabies', '${due}')
    ON CONFLICT (dog_id, schedule_type) DO UPDATE SET next_due_date = EXCLUDED.next_due_date`)
}
await ok('疫苗只有一筆且已更新', A, `SELECT next_due_date::text AS d FROM health_schedules`, (r) => r.rows.length === 1 && r.rows[0].d === '2026-12-05')
await ok('A 遛狗', A, `INSERT INTO walks (dog_id, user_id, started_at, ended_at) VALUES ('${dogId}', '${A}', now() - interval '20 min', now())`)
await ok('A 拍照記餵食', A, `INSERT INTO food_records (dog_id, user_id, image_url) VALUES ('${dogId}', '${A}', 'https://x/y.jpg')`)
await ok('A 不拍照快速記餵食', A, `INSERT INTO food_records (dog_id, user_id, note) VALUES ('${dogId}', '${A}', '早餐半碗')`)
await ok('A 上傳照片到自己狗的資料夾', A, `INSERT INTO storage.objects (bucket_id, name) VALUES ('food-images', '${dogId}/1.jpg')`)
await ok('A 讀得到自己狗的照片紀錄（覆蓋、刪除需要）', A, `SELECT name FROM storage.objects WHERE bucket_id='food-images'`, (r) => r.rows.length === 1)

await ok('外人看不到任何紀錄', C, `SELECT (SELECT count(*) FROM potty_logs) + (SELECT count(*) FROM walks) + (SELECT count(*) FROM food_records) AS n`, (r) => Number(r.rows[0].n) === 0)
await err('外人不能新增便便', C, `INSERT INTO potty_logs (dog_id, user_id, log_type) VALUES ('${dogId}', '${C}', 'pee')`)
await ok('外人讀不到別人狗的照片紀錄', C, `SELECT name FROM storage.objects`, (r) => r.rows.length === 0)
await ok('外人刪不掉別人狗的照片', C, `DELETE FROM storage.objects`, (r) => r.affected === 0)
await err('外人不能上傳照片', C, `INSERT INTO storage.objects (bucket_id, name) VALUES ('food-images', '${dogId}/2.jpg')`)
await err('亂填路徑上傳會被擋', C, `INSERT INTO storage.objects (bucket_id, name) VALUES ('food-images', 'not-a-uuid/2.jpg')`)
await err('舊的申請流程已停用', C, `INSERT INTO caretaker_requests (dog_id, requester_id) VALUES ('${dogId}', '${C}')`)

// --- 邀請碼加入 ---
await err('錯誤的邀請碼', B, `SELECT join_dog_with_code('ZZZZZZZZ')`)
await ok('B 用邀請碼加入（小寫、含空白也可以）', B, `SELECT join_dog_with_code(' ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} ') AS id`, (r) => r.rows[0]?.id === dogId)
await ok('B 是家人', B, `SELECT role FROM dog_members WHERE user_id='${B}'`, (r) => r.rows[0]?.role === 'caretaker')
await err('B 不能再加入（已有狗）', B, `SELECT join_dog_with_code('${code}')`)
await err('B 已有狗不能自己建', B, `INSERT INTO dogs (owner_id, name) VALUES ('${B}', 'x')`)
await ok('B 看得到狗狗與邀請碼', B, `SELECT invite_code FROM dogs`, (r) => r.rows[0]?.invite_code === code)
await ok('B 看得到所有家人名字', B, `SELECT display_name FROM profiles ORDER BY display_name`, (r) => r.rows.map((x) => x.display_name).join(',') === 'alice,bob')
await ok('A 看得到 B 的名字', A, `SELECT display_name FROM profiles WHERE id='${B}'`, (r) => r.rows[0]?.display_name === 'bob')
await ok('B 看得到紀錄', B, `SELECT count(*) AS n FROM potty_logs`, (r) => Number(r.rows[0].n) === 1)
await ok('B 新增尿尿', B, `INSERT INTO potty_logs (dog_id, user_id, log_type) VALUES ('${dogId}', '${B}', 'pee')`)
await ok('B 可修正 A 記的便便狀況', B, `UPDATE potty_logs SET poop_condition='soft' WHERE log_type='poop'`, (r) => r.affected === 1)
await ok('B 不能刪 A 的餵食紀錄', B, `DELETE FROM food_records`, (r) => r.affected === 0)
await ok('B 不能刪 A 的遛狗', B, `DELETE FROM walks`, (r) => r.affected === 0)
await ok('B 不能改 A 的餵食紀錄', B, `UPDATE food_records SET note='改掉' WHERE user_id='${A}'`, (r) => r.affected === 0)
await ok('B 可以改自己記的尿尿時間', B, `UPDATE potty_logs SET recorded_at = now() - interval '1 hour' WHERE user_id='${B}'`, (r) => r.affected === 1)
await ok('改紀錄時不能冒名（user_id 不會被改）', B, `UPDATE potty_logs SET user_id='${A}' WHERE user_id='${B}' RETURNING user_id`, (r) => r.rows[0]?.user_id === B)
await ok('A（主人）可以改 B 記的紀錄時間', A, `UPDATE potty_logs SET recorded_at = now() - interval '2 hour' WHERE user_id='${B}'`, (r) => r.affected === 1)
await ok('A 可以改自己的餵食內容與時間', A, `UPDATE food_records SET note='早餐半碗', recorded_at = now() - interval '3 hour' WHERE note='早餐半碗' RETURNING note`, (r) => r.rows[0]?.note === '早餐半碗')
await ok('A 可以改遛狗起訖時間', A, `UPDATE walks SET started_at = now() - interval '40 min', ended_at = now() - interval '5 min' RETURNING id`, (r) => r.rows.length === 1)
await err('遛狗結束時間不能早於開始', A, `UPDATE walks SET started_at = now(), ended_at = now() - interval '1 hour'`)
await ok('B 上傳頭貼', B, `INSERT INTO storage.objects (bucket_id, name) VALUES ('dog-avatars', '${dogId}/avatar.jpg')`)
await ok('B 可刪除家裡狗狗的舊頭貼', B, `DELETE FROM storage.objects WHERE name='${dogId}/avatar.jpg'`, (r) => r.affected === 1)
await err('B 不能更換邀請碼', B, `SELECT regenerate_invite_code('${dogId}')`)
await ok('B 不能移除主人', B, `DELETE FROM dog_members WHERE role='owner'`, (r) => r.affected === 0)
await ok('B 不能刪狗', B, `DELETE FROM dogs`, (r) => r.affected === 0)

// --- 主人更換邀請碼、移除家人 ---
const regen = await ok('A 更換邀請碼', A, `SELECT regenerate_invite_code('${dogId}') AS c`, (r) => /^[A-Z2-9]{8}$/.test(r.rows[0]?.c) && r.rows[0]?.c !== code)
await ok('新邀請碼已生效', A, `SELECT invite_code FROM dogs`, (r) => r.rows[0]?.invite_code === regen.rows[0]?.c)
await err('舊邀請碼失效', C, `SELECT join_dog_with_code('${code}')`)
await ok('A 移除 B', A, `DELETE FROM dog_members WHERE user_id='${B}'`, (r) => r.affected === 1)
await ok('B 被移除後看不到紀錄', B, `SELECT count(*) AS n FROM potty_logs`, (r) => Number(r.rows[0].n) === 0)
await ok('B 被移除後看不到狗', B, `SELECT count(*) AS n FROM dogs`, (r) => Number(r.rows[0].n) === 0)
await ok('B 用新邀請碼重新加入', B, `SELECT join_dog_with_code('${regen.rows[0]?.c}') AS id`, (r) => r.rows[0]?.id === dogId)
await ok('B 自行退出', B, `DELETE FROM dog_members WHERE user_id='${B}'`, (r) => r.affected === 1)

// --- 註冊頻率限制 ---
await err('一般使用者不能呼叫註冊限流', C, `SELECT record_signup_attempt('1.2.3.4')`)
await ok('一般使用者讀不到註冊紀錄', C, `SELECT * FROM signup_attempts`, (r) => r.rows.length === 0)
await err('一般使用者不能寫註冊紀錄', C, `INSERT INTO signup_attempts (ip) VALUES ('x')`)
const attempts = []
for (let i = 0; i < 6; i++) {
  const r = await run('service_role', null, `SELECT record_signup_attempt('9.9.9.9') AS ok`)
  attempts.push(r.rows[0].ok)
}
if (attempts.join(',') === 'true,true,true,true,true,false') {
  passes++
  console.log('pass 同一 IP 每小時第 6 次註冊被擋')
} else {
  fails++
  console.log('FAIL 註冊限流', attempts.join(','))
}
await ok('其他 IP 不受影響', null, `SELECT record_signup_attempt('8.8.8.8') AS ok`, (r) => r.rows[0]?.ok === true, 'service_role')

// --- 救援碼 ---
await ok('尚未設定救援碼', C, `SELECT my_recovery_status() AS t`, (r) => r.rows[0]?.t === null)
await ok('後端寫入救援碼雜湊', null, `INSERT INTO account_recovery (user_id, code_hash) VALUES ('${C}', 'abc123')`, null, 'service_role')
await ok('使用者看得到設定時間', C, `SELECT my_recovery_status() AS t`, (r) => r.rows[0]?.t !== null)
await ok('使用者讀不到雜湊', C, `SELECT * FROM account_recovery`, (r) => r.rows.length === 0)
await err('使用者不能寫救援碼', C, `INSERT INTO account_recovery (user_id, code_hash) VALUES ('${C}', 'x')`)
await err('使用者不能查別人的救援碼', C, `SELECT * FROM recovery_lookup('alice@doggo.local')`)
await ok('後端可依帳號查救援碼', null, `SELECT * FROM recovery_lookup(' CAROL@doggo.local ')`, (r) => r.rows[0]?.user_id === C && r.rows[0]?.code_hash === 'abc123', 'service_role')
await ok('查無帳號回傳空', null, `SELECT * FROM recovery_lookup('nobody@doggo.local')`, (r) => r.rows.length === 0, 'service_role')

// --- 推播訂閱 ---
await ok('A 儲存推播訂閱', A, `SELECT save_push_subscription('https://push.example/abc', 'p', 'a', 'test-ua')`)
await ok('B 看不到 A 的訂閱', B, `SELECT * FROM push_subscriptions`, (r) => r.rows.length === 0)
await err('B 不能冒名新增訂閱', B, `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ('${A}', 'https://push.example/x', 'p', 'a')`)
await ok('同一裝置換 B 登入，訂閱轉給 B', B, `SELECT save_push_subscription('https://push.example/abc', 'p2', 'a2', 'test-ua')`)
await ok('訂閱現在屬於 B', B, `SELECT p256dh FROM push_subscriptions`, (r) => r.rows.length === 1 && r.rows[0].p256dh === 'p2')
await ok('A 已經沒有這筆訂閱', A, `SELECT * FROM push_subscriptions`, (r) => r.rows.length === 0)
await ok('B 取消訂閱', B, `DELETE FROM push_subscriptions WHERE endpoint='https://push.example/abc'`, (r) => r.affected === 1)
await ok('推播去重紀錄對使用者不可見', C, `SELECT * FROM push_sent`, (r) => r.rows.length === 0)

// --- 刪除 ---
await ok('A 刪狗（cascade）', A, `DELETE FROM dogs WHERE id='${dogId}'`, (r) => r.affected === 1)
const left = await db.query(`SELECT
  (SELECT count(*) FROM potty_logs WHERE dog_id='${dogId}') + (SELECT count(*) FROM dog_members WHERE dog_id='${dogId}') +
  (SELECT count(*) FROM walks WHERE dog_id='${dogId}') + (SELECT count(*) FROM food_records WHERE dog_id='${dogId}') AS n`)
if (Number(left.rows[0].n) === 0) {
  passes++
  console.log('pass 刪狗後紀錄一併刪除')
} else {
  fails++
  console.log('FAIL cascade', JSON.stringify(left.rows))
}
await ok('刪狗後 A 可以重新建立', A, `INSERT INTO dogs (owner_id, name) VALUES ('${A}', '新狗狗') RETURNING id`, (r) => r.rows.length === 1)

// --- 線上舊資料升級後（只在 --legacy）---
if (legacy) {
  const L1 = '11111111-0000-0000-0000-000000000001' // 舊狗一的主人
  const L2 = '11111111-0000-0000-0000-000000000002' // 自己狗的主人 + 舊狗一的照顧者
  const LD1 = '22222222-0000-0000-0000-000000000001'
  const check = (name, pass, detail) => {
    if (pass) {
      passes++
      console.log('pass', name)
    } else {
      fails++
      console.log('FAIL', name, JSON.stringify(detail))
    }
  }

  const counts = await db.query(`SELECT
    (SELECT count(*) FROM dogs WHERE id::text LIKE '22222222%') AS dogs,
    (SELECT count(*) FROM dog_members WHERE user_id::text LIKE '11111111%') AS members,
    (SELECT count(*) FROM walks WHERE dog_id::text LIKE '22222222%') AS walks,
    (SELECT count(*) FROM food_records WHERE dog_id::text LIKE '22222222%') AS food,
    (SELECT count(*) FROM potty_logs WHERE dog_id::text LIKE '22222222%') AS potty,
    (SELECT count(*) FROM health_schedules WHERE dog_id::text LIKE '22222222%') AS sched,
    (SELECT count(*) FROM dogs WHERE id::text LIKE '22222222%' AND invite_code IS NULL) AS no_code`)
  const c = counts.rows[0]
  check(
    '舊資料完整保留，舊狗狗都補上邀請碼',
    Number(c.dogs) === 3 && Number(c.members) === 4 && Number(c.walks) === 1 && Number(c.food) === 3 &&
      Number(c.potty) === 2 && Number(c.sched) === 2 && Number(c.no_code) === 0,
    c
  )

  const leftover = await db.query(`
    SELECT policyname AS name FROM pg_policies WHERE policyname IN (
      'profiles_select_own', 'dogs_select_authenticated', 'dogs_insert_authenticated', 'dogs_update_owner',
      'dog_members_insert_owner', 'dog_members_delete_owner', 'walks_select_member', 'walks_insert_member',
      'walks_update_member', 'walks_delete_member', 'vet_visits_all', 'health_schedules_all', 'potty_logs_all',
      'dog_avatars_authenticated_upload', 'dog_avatars_owner_update', 'dog_avatars_owner_delete', 'dog_avatars_public_read')
    UNION ALL SELECT tgname FROM pg_trigger WHERE tgname = 'on_dog_created'
    UNION ALL SELECT proname FROM pg_proc WHERE proname = 'handle_new_dog'`)
  check('舊 policy / trigger 都已移除', leftover.rows.length === 0, leftover.rows)

  await ok('舊主人看得到自己的狗與紀錄', L1, `SELECT (SELECT count(*) FROM dogs) AS d, (SELECT count(*) FROM food_records) AS f`,
    (r) => Number(r.rows[0].d) === 1 && Number(r.rows[0].f) === 2)
  await ok('同時屬於兩隻狗的人兩隻都看得到', L2, `SELECT count(*) AS n FROM dogs`, (r) => Number(r.rows[0].n) === 2)
  await ok('舊主人看不到別人的狗（舊 dogs_select_authenticated 已移除）', L1,
    `SELECT count(*) AS n FROM dogs WHERE id <> '${LD1}'`, (r) => Number(r.rows[0].n) === 0)
  await err('舊主人不能再建第二隻狗（舊 dogs_insert_authenticated 已移除）', L1,
    `INSERT INTO dogs (owner_id, name) VALUES ('${L1}', '第二隻')`)
  await err('不能上傳頭貼到別隻狗的資料夾（舊 dog_avatars_authenticated_upload 已移除）', L1,
    `INSERT INTO storage.objects (bucket_id, name) VALUES ('dog-avatars', '22222222-0000-0000-0000-000000000003/x.jpg')`)
  await ok('舊主人可以換自己狗的頭貼', L1,
    `INSERT INTO storage.objects (bucket_id, name) VALUES ('dog-avatars', '${LD1}/avatar-2.jpg') RETURNING id`, (r) => r.rows.length === 1)
}

console.log(fails === 0 ? `\nALL ${passes} PASSED` : `\n${fails} FAILED, ${passes} passed`)
process.exit(fails === 0 ? 0 : 1)
