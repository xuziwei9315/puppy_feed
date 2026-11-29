import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import LoginPage from './LoginPage'
import AuthCallbackPage from './AuthCallbackPage'
import SetPasswordPage from './SetPasswordPage'
import HomePage from './HomePage'
import MorePage from './MorePage'
import JoinPage from './JoinPage'
import WalkHistoryPage from './WalkHistoryPage'
import FoodHistoryPage from './FoodHistoryPage'
import CreateDogPage from './CreateDogPage'
import ForgotPasswordPage from './ForgotPasswordPage'
import AccountPage from './AccountPage'
import MembersPage from './MembersPage'
import InsightsPage from './InsightsPage'
import HealthPage from './HealthPage'

export default function App() {
  const location = useLocation()
  const [loading, setLoading] = useState(true)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    let mounted = true
    // 離線或網路不穩時換不到新 token，supabase 會回傳 session: null 但仍保留登入資料；
    // 這種情況不能把人踢回登入頁，等網路恢復會自動換新。只有手動登出或 token 被撤銷才算登出。
    const hasStoredSession = () => {
      try {
        return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k))
      } catch {
        return false
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setAuthed(!!data.session || hasStoredSession())
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) setAuthed(true)
      else if (event === 'SIGNED_OUT' || !hasStoredSession()) setAuthed(false)
    })
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  if (loading) {
    return (
      <div className="app-shell">
        <div className="phone-frame">
          <div className="topbar">
            <div className="brand">
              <div className="brand-badge brand-photo"><img src="/icons/brand-avatar.jpg" alt="" /></div>
              Doggo Life
            </div>
            <span className="pill">載入中</span>
          </div>
          <div className="card">正在準備你的奶茶色小宇宙…</div>
        </div>
      </div>
    )
  }

  // 未登入時記住原本要去的頁面（例如家人分享的邀請連結），登入後導回
  const guard = (el: React.ReactNode) =>
    authed ? el : <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  const from = (location.state as { from?: string } | null)?.from
  const afterLogin = from && from.startsWith('/') && !from.startsWith('/login') ? from : '/'

  return (
    <Routes>
      <Route path="/login" element={authed ? <Navigate to={afterLogin} replace /> : <LoginPage />} />
      <Route path="/forgot-password" element={authed ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
      <Route path="/verify" element={<Navigate to="/login" replace />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/set-password" element={authed ? <SetPasswordPage /> : <Navigate to="/login" replace />} />
      <Route path="/" element={guard(<HomePage />)} />
      <Route path="/health" element={guard(<HealthPage />)} />
      <Route path="/more" element={guard(<MorePage />)} />
      <Route path="/more/join" element={guard(<JoinPage />)} />
      <Route path="/more/requests" element={<Navigate to="/more/members" replace />} />
      <Route path="/more/create-dog" element={guard(<CreateDogPage />)} />
      <Route path="/more/account" element={guard(<AccountPage />)} />
      <Route path="/more/members" element={guard(<MembersPage />)} />
      <Route path="/insights" element={guard(<InsightsPage />)} />
      <Route path="/walks" element={guard(<WalkHistoryPage />)} />
      <Route path="/foods" element={guard(<FoodHistoryPage />)} />
      <Route path="/join" element={<Navigate to={`/more/join${location.search}`} replace />} />
      <Route path="/requests" element={<Navigate to="/more/members" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
