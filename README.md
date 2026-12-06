<p align="center">
  <img src="apps/web/public/icons/icon-192.png" width="96" height="96" alt="Doggo Life 圖示">
</p>

<h1 align="center">Doggo Life</h1>

<p align="center">
  全家一起記錄狗狗生活的手機 Web App（PWA）<br>
  誰餵了、誰遛了、便便正不正常，家人打開就知道
</p>

<p align="center">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white">
  <img alt="Vite 5" src="https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white">
  <img alt="Next.js 14" src="https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-可安裝到主畫面-5a0fc8?logo=pwa&logoColor=white">
</p>

<p align="center">
  <a href="https://doggo-life-app.vercel.app"><b>線上試用</b></a> ·
  <a href="#畫面">畫面</a> ·
  <a href="#功能">功能</a> ·
  <a href="#本機開發推薦本機-supabase">本機開發</a> ·
  <a href="#部署到正式環境">部署</a> ·
  <a href="https://doggo-life-app.vercel.app/api/health">後端 API 狀態</a>
</p>

**一個家庭共養一隻狗**：第一位家人建立狗狗，其他家人用邀請碼加入，所有紀錄全家共享，每筆都看得到是誰記的。

## 畫面

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.jpg" width="240" alt="首頁：狗狗狀態、今日餵食、遛狗"><br><sub>首頁：狀態、今日餵食、遛狗</sub></td>
    <td align="center"><img src="docs/screenshots/trends.jpg" width="240" alt="這 7 天的餵食與遛狗趨勢"><br><sub>這 7 天的餵食與遛狗</sub></td>
    <td align="center"><img src="docs/screenshots/health.jpg" width="240" alt="健康：排泄計數、就醫紀錄、排泄歷史"><br><sub>健康：排泄、就醫紀錄</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/foods.jpg" width="240" alt="紀錄分頁：餵食與遛狗切換，依日期分組"><br><sub>紀錄：餵食 / 遛狗，點開可編輯</sub></td>
    <td align="center"><img src="docs/screenshots/family.jpg" width="240" alt="家人：邀請碼與成員管理"><br><sub>家人：邀請碼、成員管理</sub></td>
    <td align="center"><img src="docs/screenshots/confirm.jpg" width="240" alt="移除家人前的確認視窗"><br><sub>危險動作都會先確認</sub></td>
  </tr>
</table>

<sub>截圖使用 `npm run seed:demo` 建立的示範資料。</sub>

## 功能

- **今日餵食**：拍照或快速記一筆；顯示今天餵了幾次、上次是誰餵的；兩小時內有人餵過會先提醒，避免重複餵
- **遛狗**：計時器 + GPS 路線（OpenStreetMap 底圖、距離計算）、手動補登；首頁顯示「爸爸正在遛狗」
- **健康**：便便（含狀況）/ 尿尿計數、就醫紀錄、疫苗與用藥到期提醒
- **家人**：邀請碼 / 分享連結加入、主人可更換邀請碼與移除家人、家人可自行退出；每筆紀錄都顯示是誰記的
- **推播**：疫苗快到期、晚上還沒人記錄餵食時，即使沒開 App 也會通知全家（Web Push）
- **帳號**：帳號密碼註冊（有頻率限制）、救援碼重設密碼（用帳號名稱註冊也能用）、信箱重設密碼
- **統計**：首頁「這 7 天」餵食與遛狗趨勢；本週排泄、遛狗次數 / 分鐘 / 距離、本月就醫次數
- **可編輯紀錄**：餵食、遛狗、排泄、就醫紀錄都能點開修改時間與內容或刪除
- **不怕誤觸**：刪除、登出、移除家人等動作都會先跳確認視窗，刪除狗狗要輸入名字
- **一直保持登入**：除非手動登出；離線或伺服器暫時連不上也不會被登出

## 專案結構

- `apps/web`：React + Vite（PWA 前端，直接透過 Supabase client 讀寫資料，權限由 RLS 把關）
- `apps/api`：Next.js（註冊、救援碼、食物照片 AI 辨識、推播與每日排程）
- `supabase/migrations`：資料庫 schema、RLS policy、Storage bucket、RPC
- `supabase/functions/auth-signup`：註冊用 Edge Function（可取代 `apps/api` 的註冊 API）
- `supabase/tests`：資料庫權限測試；`scripts/`：示範資料與端到端測試

## 本機開發（推薦：本機 Supabase）

需要 Node.js 20+ 與 Docker。

```bash
npm install
npx supabase start          # 第一次會下載映像檔；會自動套用所有 migration
npx supabase status -o env  # 取得 API_URL / ANON_KEY / SERVICE_ROLE_KEY
```

把上面的值填進 `apps/web/.env` 與 `apps/api/.env`（參考各自的 `.env.example`），然後：

```bash
npm run dev          # 前端 http://localhost:5173、後端 http://localhost:3001
npm run seed:demo    # 建立示範家庭（只能對本機 Supabase 執行）
```

示範帳號 `mom`（主人）、`dad`（家人）、`kid`（還沒加入，可以試邀請碼），密碼寫在 `scripts/seed-demo.mjs` 開頭。本機 Supabase 後台：http://127.0.0.1:54323

手機測試：用終端顯示的 `Network` 連結開啟。GPS、通知、推播在手機上需要 HTTPS（或 localhost）。

## 測試

```bash
npm run test:db    # 資料庫權限測試：PGlite 跑全部 migration，模擬多位使用者驗證 RLS / RPC（不需要 Docker）
npm run test:db:legacy  # 同上，但先建出線上專案的舊 schema 與資料，確認 migration 能在既有資料上升級
npm run test:e2e   # 端到端測試：打本機的 Supabase 與 apps/api（需要先 supabase start、seed:demo、dev:api）
npm run build:web && npm run lint:web && npm run build:api
```

## 部署到正式環境

### 1. Supabase

```bash
supabase link --project-ref <你的 project ref>
supabase db push
supabase functions deploy auth-signup   # 選用
```

#### 線上專案已經有用 Dashboard 手動建的舊表時

> 線上專案已於 2026-11-29 完成升級（12 個 migration 全部套用，既有資料保留）。下面是當時的做法，留作紀錄。

線上專案原本就是這種情況。舊表的 migration 紀錄只有 `20260703132512 initial_dog_life_schema` 和 `20260711054946 potty_condition` 兩筆，repo 裡沒有這兩個版本，所以 `supabase db push` 會拒絕執行。

`20260630000000_reconcile_legacy_dashboard_schema.sql` 會先清掉舊的函式、trigger 和 policy，資料表與資料都不動。它只在偵測到舊版 `is_dog_member(dog_uuid)` 時才會動作，所以在全新的資料庫上是空操作。`npm run test:db:legacy` 會在 PGlite 裡重建這份舊 schema 和同樣形狀的資料，再套用全部 migration 並跑權限測試。

```bash
# 1. 先在 Dashboard 的 Database → Backups 確認有備份（免費方案沒有自動備份時，先 supabase db dump 一份）
supabase link --project-ref <你的 project ref>
# 2. 把兩筆舊紀錄標成「已撤銷」，只改 migration 紀錄表，不會動到資料
supabase migration repair --status reverted 20260703132512 20260711054946
# 3. 套用 repo 裡全部的 migration（依時間順序，清理檔會最先跑）
supabase db push
```

### 2. 前端 + 後端：一個 Vercel 專案

根目錄的 `vercel.json` 用 Vercel Services（Beta，Hobby 方案可用）把兩個 app 放進同一個專案、同一個網域：`/api/*` 交給 `apps/api`（Next.js），其他路徑交給 `apps/web`（Vite，SPA fallback 到 `index.html`）。每天 UTC 11:00（台灣 19:00）的推播排程 `/api/cron/reminders` 也寫在這裡。

- 在 Vercel 匯入 repo，Root Directory 保持 `./`，Application Preset 選 **Services**
- 環境變數整個專案共用，Environments 勾 Production 和 Preview，一共 7 個：
  - 前端（會打包進網頁，只放公開的值，類型選 Config）：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`、`VITE_APP_URL`（網站網址）。後端也會讀 `VITE_SUPABASE_URL`，不用再設 `SUPABASE_URL`；也不用設 `VITE_API_BASE_URL`，正式環境會直接呼叫同網域的 `/api`
  - 後端（類型選 Secret）：`SUPABASE_SERVICE_ROLE_KEY`、`VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY`、`CRON_SECRET`
  - 推播金鑰用 `npx web-push generate-vapid-keys` 產生；`VAPID_SUBJECT` 沒設時會用網站網址
  - 選填：`OPENAI_API_KEY`（Secret），設定後食物照片改用 OpenAI Vision 辨識
- Supabase → Authentication → URL Configuration：Site URL 填網站網址，Redirect URLs 加上 `<網站網址>/**`
- 也可以 `npm run build:web` 後把 `apps/web/dist` 放到任何靜態主機（需設定 SPA fallback），後端另外部署，再用 `VITE_API_BASE_URL` 指過去

## 資料庫重點

| 項目 | 說明 |
| --- | --- |
| `dogs` / `dog_members` | 一隻狗 + 家人；建立狗狗時 trigger 自動加主人；每個帳號只能屬於一隻狗 |
| `join_dog_with_code()` / `regenerate_invite_code()` | 邀請碼加入 / 主人更換邀請碼 |
| `walks` / `food_records` / `potty_logs` / `vet_visits` / `health_schedules` | 各種紀錄，只有家人看得到 |
| `push_subscriptions` / `push_sent` | 推播訂閱與去重 |
| `account_recovery` | 救援碼雜湊（只有後端碰得到） |
| `signup_attempts` | 註冊 / 重設密碼的頻率限制 |
| Storage `food-images` / `dog-avatars` | 公開讀取；只有該狗狗的家人能上傳；限圖片、5MB |

權限摘要：外人看不到任何狗狗與紀錄；家人可以新增、修正健康紀錄；遛狗、餵食紀錄只有本人或主人能刪；只有主人能移除家人、更換邀請碼、刪除狗狗。

> 頻率限制以 `x-forwarded-for` 判斷 IP。部署在 Vercel / Supabase 時這個標頭由平台設定；若自架在沒有反向代理的環境，請在代理層覆寫這個標頭。

## 帳號說明

帳號可以是使用者名稱或信箱；純使用者名稱會轉成 `<名稱>@doggo.local` 存在 Supabase Auth，收不到信，所以請到「帳號設定」產生救援碼保存。
