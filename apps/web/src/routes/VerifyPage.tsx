import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { updatePassword, verifyEmailOtp } from '../lib/auth'

function useQuery() {
  const { search } = useLocation()
  return useMemo(() => new URLSearchParams(search), [search])
}

export default function VerifyPage() {
  const nav = useNavigate()
  const q = useQuery()
  const [email, setEmail] = useState(q.get('email') ?? '')
  const [token, setToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    if (!email.includes('@')) return false
    if (token.trim().length < 4) return false
    if (newPassword.length < 6) return false
    return true
  }, [email, token, newPassword.length])

  async function onSubmit() {
    setError(null)
    setOk(null)
    setBusy(true)
    try {
      const { error: e1 } = await verifyEmailOtp(email.trim(), token.trim())
      if (e1) throw e1
      const { error: e2 } = await updatePassword(newPassword)
      if (e2) throw e2
      setOk('設定密碼成功，已完成登入。')
      setTimeout(() => nav('/'), 600)
    } catch (e: any) {
      setError(e?.message ?? '發生未知錯誤')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <div className="topbar">
          <div className="brand">
            <div className="brand-badge">🔐</div>
            驗證信箱
          </div>
          <span className="pill">設定密碼</span>
        </div>

        <div className="card">
          <h1 className="title">輸入驗證碼</h1>
          <p className="muted">
            若你的確認信有 6 位數驗證碼（而非連結），請在此輸入。一般情況請直接點信中的確認連結即可。
          </p>

          <div style={{ height: 10 }} />
          <label className="muted">信箱</label>
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" />

          <div style={{ height: 10 }} />
          <label className="muted">驗證碼</label>
          <input className="input" value={token} onChange={(e) => setToken(e.target.value)} inputMode="numeric" />

          <div style={{ height: 10 }} />
          <label className="muted">新密碼（至少 6 碼）</label>
          <input
            className="input"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />

          <div style={{ height: 12 }} />
          <button className="btn" disabled={!canSubmit || busy} onClick={onSubmit}>
            {busy ? '驗證中…' : '完成'}
          </button>

          {error ? (
            <div style={{ marginTop: 12 }} className="card">
              <div style={{ fontWeight: 800, color: '#7a2a1c' }}>錯誤</div>
              <div className="muted">{error}</div>
            </div>
          ) : null}

          {ok ? (
            <div style={{ marginTop: 12 }} className="card">
              <div style={{ fontWeight: 800, color: '#2d5a3a' }}>完成</div>
              <div className="muted">{ok}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

