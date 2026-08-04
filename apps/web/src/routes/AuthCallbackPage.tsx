import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { consumePendingSignup } from '../lib/auth'
import { supabase } from '../lib/supabase'

export default function AuthCallbackPage() {
  const nav = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function finish() {
      // 等待 Supabase 從 URL hash / code 建立 session
      await new Promise((r) => setTimeout(r, 300))

      const { data, error: sessionError } = await supabase.auth.getSession()
      if (cancelled) return

      if (sessionError) {
        setError(sessionError.message)
        return
      }

      if (!data.session) {
        setError('無法完成驗證。請確認連結未過期，或重新寄出確認信。')
        return
      }

      const params = new URLSearchParams(window.location.search)
      const isRecovery = params.get('recovery') === '1'
      const needPassword = params.get('signup') === '1' || isRecovery || consumePendingSignup()
      nav(needPassword ? `/set-password${isRecovery ? '?recovery=1' : ''}` : '/', { replace: true })
    }

    finish()
    return () => {
      cancelled = true
    }
  }, [nav])

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <div className="topbar">
          <div className="brand">
            <div className="brand-badge">✉️</div>
            驗證中
          </div>
        </div>
        <div className="card">
          {error ? (
            <>
              <div style={{ fontWeight: 800, color: '#7a2a1c' }}>驗證失敗</div>
              <div className="muted" style={{ marginTop: 8 }}>
                {error}
              </div>
              <div style={{ height: 12 }} />
              <a href="/login" className="btn secondary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
                回到登入
              </a>
            </>
          ) : (
            <div className="muted">正在完成信箱驗證，請稍候…</div>
          )}
        </div>
      </div>
    </div>
  )
}
