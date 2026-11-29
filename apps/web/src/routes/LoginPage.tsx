import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import CaptchaChallenge from '../components/CaptchaChallenge'
import { signInWithPassword, signUpWithPassword } from '../lib/auth'

export default function LoginPage() {
  const nav = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const afterLogin = from && from.startsWith('/') && !from.startsWith('/login') ? from : '/'
  const fromInvite = !!from?.startsWith('/more/join')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [captchaInput, setCaptchaInput] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    if (!account.trim()) return false
    if (password.length < 6) return false
    if (mode === 'signup') {
      if (password !== confirmPassword) return false
      if (captchaInput.length !== captchaCode.length) return false
    }
    return true
  }, [account, password, confirmPassword, mode, captchaInput, captchaCode])

  function switchMode(next: 'login' | 'signup') {
    setMode(next)
    setError(null)
    setPassword('')
    setConfirmPassword('')
    setCaptchaInput('')
  }

  async function onSubmit() {
    setError(null)

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setError('兩次密碼不一致')
        return
      }
      if (captchaInput !== captchaCode) {
        setError('驗證碼錯誤，請重新輸入')
        setCaptchaInput('')
        return
      }
    }

    setBusy(true)
    try {
      if (mode === 'login') {
        const { error: e } = await signInWithPassword(account.trim(), password)
        if (e) throw e
        nav(afterLogin, { replace: true })
      } else {
        const { error: e } = await signUpWithPassword(account.trim(), password)
        if (e) throw e
        nav(afterLogin, { replace: true })
      }
    } catch (e: unknown) {
      let msg = e instanceof Error ? e.message : '發生未知錯誤'
      if (/rate limit|too many requests|429/i.test(msg)) {
        msg = '註冊請求過於頻繁，請稍後再試。若持續失敗，請確認後端 API 已啟動。'
      }
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <div className="login-hero">
          <img src="/icons/brand-avatar.jpg" alt="" />
          <span className="brand-name">Doggo Life</span>
          <span className="muted">全家一起記錄狗狗的每一天</span>
        </div>

        <div className={`card login-card accented ${mode === 'login' ? 'accent-feed' : 'accent-family'}`}>
          <h1 className="title title-with-icon">
            <span className="title-icon">{mode === 'login' ? '👋' : '✨'}</span>
            {mode === 'login' ? '歡迎回來' : '建立帳號'}
          </h1>
          <p className="muted">
            {mode === 'login' ? '輸入帳號與密碼登入。' : '填寫帳號、密碼並通過驗證碼即可註冊，無需信箱驗證。'}
          </p>
          {fromInvite ? (
            <div className="pill pill-wrap" style={{ marginTop: 8 }}>🐾 家人邀請你一起照顧狗狗，登入或註冊後就能加入</div>
          ) : null}

          <div style={{ height: 10 }} />
          <label className="muted">帳號</label>
          <input
            className="input"
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            placeholder="使用者名稱或信箱"
            autoComplete="username"
          />

          <div style={{ height: 10 }} />
          <label className="muted">密碼（至少 6 碼）</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />

          {mode === 'signup' ? (
            <>
              <div style={{ height: 10 }} />
              <label className="muted">確認密碼</label>
              <input
                className="input"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
              {confirmPassword && password !== confirmPassword ? (
                <div className="muted" style={{ marginTop: 6, color: '#7a2a1c' }}>
                  兩次密碼不一致
                </div>
              ) : null}

              <div style={{ height: 10 }} />
              <label className="muted">驗證碼（非機器人）</label>
              <CaptchaChallenge value={captchaInput} onChange={setCaptchaInput} onCodeChange={setCaptchaCode} />
            </>
          ) : null}

          <div style={{ height: 12 }} />
          <button className="btn" disabled={!canSubmit || busy} onClick={onSubmit}>
            {busy ? '處理中…' : mode === 'login' ? '登入' : '註冊'}
          </button>

          <div style={{ height: 10 }} />
          <button className="btn secondary" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
            {mode === 'login' ? '我要註冊' : '我有帳號，去登入'}
          </button>

          {mode === 'login' ? (
            <>
              <div style={{ height: 8 }} />
              <Link to="/forgot-password" className="muted" style={{ fontSize: 13 }}>
                忘記密碼？
              </Link>
            </>
          ) : null}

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
