import { AuthRedirectBridge } from '../components/AuthRedirectBridge'

export default function Page() {
  return (
    <AuthRedirectBridge>
      <main style={{ padding: 24, fontFamily: 'system-ui' }}>
        <h1 style={{ margin: 0 }}>Doggo Life API</h1>
        <p style={{ marginTop: 8 }}>
          後端已啟動。請用 <code>/api/health</code> 檢查健康狀態。
        </p>
        <p style={{ marginTop: 8, color: '#6f5443' }}>
          前端 App 請開 <code>{process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:5173'}</code>
        </p>
      </main>
    </AuthRedirectBridge>
  )
}
