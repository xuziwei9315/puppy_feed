import { AuthRedirectBridge } from '../../../components/AuthRedirectBridge'

export default function AuthCallbackPage() {
  return (
    <AuthRedirectBridge>
      <main style={{ padding: 24, fontFamily: 'system-ui' }}>
        <p>正在導向 App…</p>
      </main>
    </AuthRedirectBridge>
  )
}
