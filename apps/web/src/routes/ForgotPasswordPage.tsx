import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { recoverWithCode } from '../lib/api'
import { resetPasswordForEmail } from '../lib/auth'

type Mode = 'code' | 'email'

export default function ForgotPasswordPage() {
  const nav = useNavigate()
  const [mode, setMode] = useState<Mode>('code')
  const [account, setAccount] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function onRecover() {
    setError(null)
    if (password.length < 6) return setError('新密碼至少 6 碼')
    if (password !== confirmPassword) return setError('兩次密碼不一致')
    setBusy(true)
    const { error: e } = await recoverWithCode(account, code, password)
    setBusy(false)
    if (e) return setError(e)
    setDone('密碼已重設！救援碼已作廢，登入後請到「帳號設定」產生新的救援碼。')
    setTimeout(() => nav('/login'), 2500)
  }

  async function onSendEmail() {
    if (!email.includes('@')) return
    setBusy(true)
    setError(null)
    const { error: e } = await resetPasswordForEmail(email.trim())
    setBusy(false)
    if (e) return setError(e.message)
    setDone('已寄出，請查收信箱並點擊連結重設密碼。')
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
          <div className="row" style={{ marginTop: 10 }}>
            <button className={`btn${mode === 'code' ? '' : ' secondary'}`} onClick={() => setMode('code')}>
              用救援碼
            </button>
            <button className={`btn${mode === 'email' ? '' : ' secondary'}`} onClick={() => setMode('email')}>
              用信箱
            </button>
          </div>

          {mode === 'code' ? (
            <>
              <p className="muted" style={{ marginTop: 10 }}>
                救援碼是在「帳號設定」產生的 16 碼。沒有救援碼的話，請家裡的主人移除你後重新註冊加入。
              </p>
              <label className="muted">帳號</label>
              <input className="input" value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="username" />
              <div style={{ height: 8 }} />
              <label className="muted">救援碼</label>
              <input
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
              />
              <div style={{ height: 8 }} />
              <label className="muted">新密碼（至少 6 碼）</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <div style={{ height: 8 }} />
              <label className="muted">確認新密碼</label>
              <input className="input" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
              <div style={{ height: 12 }} />
              <button className="btn" disabled={busy || !account.trim() || code.replace(/[^A-Z0-9]/gi, '').length < 16} onClick={onRecover}>
                {busy ? '處理中…' : '重設密碼'}
              </button>
            </>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 10 }}>只適用於用真實信箱註冊的帳號。</p>
              <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" placeholder="信箱" />
              <div style={{ height: 12 }} />
              <button className="btn" disabled={!email.includes('@') || busy} onClick={onSendEmail}>
                {busy ? '寄送中…' : '寄出重設連結'}
              </button>
            </>
          )}

          <div style={{ height: 10 }} />
          <Link to="/login" className="btn secondary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            返回登入
          </Link>
          {done ? <div className="muted" style={{ marginTop: 12, color: '#2d5a3a' }}>{done}</div> : null}
          {error ? <div className="muted" style={{ marginTop: 12, color: '#7a2a1c' }}>{error}</div> : null}
        </div>
      </div>
    </div>
  )
}
