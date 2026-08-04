import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { updatePassword } from '../lib/auth'

export default function SetPasswordPage() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const isRecovery = params.get('recovery') === '1'
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    return password.length >= 6 && password === confirm
  }, [password, confirm])

  async function onSubmit() {
    setError(null)
    setBusy(true)
    try {
      const { error: e } = await updatePassword(password)
      if (e) throw e
      nav('/', { replace: true })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '設定密碼失敗'
      setError(msg)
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
            設定密碼
          </div>
          <span className="pill">最後一步</span>
        </div>

        <div className="card">
          <h1 className="title">{isRecovery ? '重設密碼' : '信箱已驗證！'}</h1>
          <p className="muted">
            {isRecovery ? '請設定新的登入密碼。' : '請設定登入密碼，之後就能用信箱 + 密碼登入。'}
          </p>

          <div style={{ height: 10 }} />
          <label className="muted">新密碼（至少 6 碼）</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />

          <div style={{ height: 10 }} />
          <label className="muted">確認密碼</label>
          <input
            className="input"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />

          {password && confirm && password !== confirm ? (
            <div className="muted" style={{ marginTop: 8, color: '#7a2a1c' }}>
              兩次密碼不一致
            </div>
          ) : null}

          <div style={{ height: 12 }} />
          <button className="btn" disabled={!canSubmit || busy} onClick={onSubmit}>
            {busy ? '儲存中…' : isRecovery ? '完成重設' : '完成註冊'}
          </button>

          {error ? (
            <div style={{ marginTop: 12 }} className="card">
              <div style={{ fontWeight: 800, color: '#7a2a1c' }}>錯誤</div>
              <div className="muted">{error}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
