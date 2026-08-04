## Doggo Life（PWA）

以手機為主要使用情境的 Web App（PWA），用來記錄狗狗生活：登入、建立/加入狗狗、共同扶養申請與審核、遛狗計時與軌跡（後續擴充）、照片上傳與辨識（後續擴充）。

## 專案結構

- `apps/web`: React + Vite（PWA 前端）
- `apps/api`: Next.js（後端 BFF / API）

## 開發前置

- Node.js 20+

## 開始開發

安裝依賴：

```bash
npm install
```

同時啟動前端 + 後端：

```bash
npm run dev
```

- 前端：`http://localhost:5173`（若被佔用會自動換埠）
- 後端：`http://localhost:3001/api/health`

手機測試：用終端顯示的 `Network` 連結（例如 `http://你的IP:5173/`）開啟。

## 環境變數

複製並填入（本地已預填 Supabase 連線）：

- `apps/web/.env.example` → `apps/web/.env`
- `apps/api/.env.example` → `apps/api/.env`

## 功能一覽（本地可用）

- 登入 / 註冊（信箱 OTP 驗證 + 設定密碼）
- 新增狗狗（自動成為主人）
- 加入現有狗狗 → 申請共同扶養
- 主人審核申請（批准 / 拒絕）
- 遛狗計時器 + GPS 路線記錄
- 手動新增遛狗紀錄
- 每日紀錄 / 完整紀錄頁

