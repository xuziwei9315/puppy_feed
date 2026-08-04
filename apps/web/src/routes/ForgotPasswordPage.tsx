import { useState } from 'react'
import { Link } from 'react-router-dom'
import { resetPasswordForEmail } from '../lib/auth'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function onSubmit() {
    if (!email.includes('@')) return
    setBusy(true)
    setError(null)
    const { error: e } = await resetPasswordForEmail(email.trim())
    setBusy(false)
    if (e) {
      setError(e.message)
      return
    }
    setSent(true)
  }

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <div className="topbar">
          <div className="brand">
            <div className="brand-badge">🔑</div>
            重設密碼
          </div>
        </div>
        <div className="card">
          <h1 className="title">忘記密碼</h1>
          <p className="muted">輸入註冊信箱，我們會寄重設密碼連結給你。</p>
          <div style={{ height: 10 }} />
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" placeholder="信箱" />
          <div style={{ height: 12 }} />
          <button className="btn" disabled={!email.includes('@') || busy} onClick={onSubmit}>
            {busy ? '寄送中…' : '寄出重設連結'}
          </button>
          <div style={{ height: 10 }} />
          <Link to="/login" className="btn secondary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            返回登入
          </Link>
          {sent ? <div className="muted" style={{ marginTop: 12 }}>已寄出，請查收信箱並點擊連結重設密碼。</div> : null}
          {error ? <div className="muted" style={{ marginTop: 12, color: '#7a2a1c' }}>{error}</div> : null}
        </div>
      </div>
    </div>
  )
}
