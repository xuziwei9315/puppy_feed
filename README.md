## Doggo Life（PWA）

以手機為主要使用情境的 Web App（PWA），記錄狗狗的生活：遛狗、吃飯、排泄、就醫與疫苗，並且可以邀請家人朋友一起「共同扶養」。

## 專案結構

- `apps/web`：React + Vite（PWA 前端，直接透過 Supabase client 讀寫資料，權限由 RLS 把關）
- `apps/api`：Next.js（後端 API：帳號註冊、食物照片 AI 辨識）
- `supabase/migrations`：資料庫 schema、RLS policy、Storage bucket
- `supabase/functions/auth-signup`：註冊用 Edge Function（可取代 `apps/api` 的註冊 API）

## 開發前置

- Node.js 20+
- 一個 Supabase 專案（免費方案即可）
- 選用：[Supabase CLI](https://supabase.com/docs/guides/cli)，用來套用 migration 與部署 Edge Function

## 1. 建立資料庫

用 Supabase CLI 套用全部 migration：

```bash
supabase link --project-ref <你的 project ref>
supabase db push
```

或在 Supabase Dashboard → SQL Editor 依檔名順序貼上 `supabase/migrations/*.sql` 執行。

Migration 會建立：

| 項目 | 說明 |
| --- | --- |
| `profiles` | 顯示名稱（註冊時由 trigger 自動建立） |
| `dogs` / `dog_members` | 狗狗與成員（建立狗狗時由 trigger 自動加為主人） |
| `caretaker_requests` | 共同扶養申請；批准用 `approve_caretaker_request()` RPC 一次完成 |
| `walks` | 遛狗紀錄與 GPS 路線 |
| `food_records` | 食物照片與辨識結果 |
| `potty_logs` / `vet_visits` / `health_schedules` | 排泄、就醫、疫苗與用藥提醒 |
| Storage `food-images` / `dog-avatars` | 公開讀取，只有該狗狗的成員能上傳（上限 5MB） |

權限規則摘要：

- 所有登入者都看得到狗狗清單（「加入狗狗」頁需要），但紀錄只有成員看得到
- 成員可以新增、修正彼此的健康紀錄；遛狗、食物紀錄只有本人或主人能刪
- 主人可以移除共同扶養者、刪除狗狗；共同扶養者可以自行退出
- 申請者可以撤回尚未審核的申請

## 2. 環境變數

```bash
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
```

- `apps/web/.env`：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（Dashboard → Project Settings → API）
- `apps/api/.env`：`SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`
- 選填 `OPENAI_API_KEY`：設定後食物辨識改用 AI；沒設定時前端會用照片色調做簡易判斷

> `SUPABASE_SERVICE_ROLE_KEY` 只能放在後端，不能放進 `apps/web`。

## 3. 開始開發

```bash
npm install
npm run dev
```

- 前端：`http://localhost:5173`（若被佔用會自動換埠）
- 後端：`http://localhost:3001/api/health`

手機測試：用終端顯示的 `Network` 連結（例如 `http://你的IP:5173/`）開啟。GPS 與通知在手機上需要 HTTPS（或 localhost）才能使用。

### 註冊服務

前端註冊時會先呼叫 Supabase Edge Function `auth-signup`，不存在時改打 `apps/api` 的 `/api/auth/signup`。若只想用 Edge Function：

```bash
supabase functions deploy auth-signup
```

帳號可以是使用者名稱或信箱；純使用者名稱會轉成 `<名稱>@doggo.local` 存在 Supabase Auth，所以「忘記密碼」只適用於用真實信箱註冊的帳號。

## 功能一覽

- 帳號：帳號密碼註冊（圖形驗證碼）、登入、修改密碼與顯示名稱、信箱重設密碼
- 狗狗：新增、編輯資料與頭貼、目前狀態（睡覺 / 發呆 / 玩耍）、多隻狗切換
- 共同扶養：瀏覽並申請加入、主人批准 / 拒絕、撤回申請、移除成員、自行退出
- 遛狗：計時器 + GPS 路線（中途重新整理會接續）、距離計算、手動補登、路線圖、備註
- 食物：拍照上傳（自動縮圖）、AI 或色調辨識、依日期瀏覽、刪除
- 健康：便便（含狀況）/ 尿尿計數、就醫紀錄、疫苗與用藥到期提醒（首頁提示 + 瀏覽器通知）
- 統計：本週排泄、遛狗次數 / 分鐘 / 距離、本月就醫次數
- 新手引導：首頁顯示待完成的步驟

## 部署

- 前端：`npm run build:web`，把 `apps/web/dist` 部署到任何靜態主機（需設定 SPA fallback 到 `index.html`）
- 後端：`apps/api` 可直接部署到 Vercel（Root Directory 設為 `apps/api`）
- 部署後記得把前端的 `VITE_API_BASE_URL`、`VITE_APP_URL` 改成正式網址，並在 Supabase → Authentication → URL Configuration 加入前端網址
