import { Navigate, Route, Routes } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import LoginPage from './LoginPage'
import AuthCallbackPage from './AuthCallbackPage'
import SetPasswordPage from './SetPasswordPage'
import HomePage from './HomePage'
import MorePage from './MorePage'
import JoinPage from './JoinPage'
import RequestsPage from './RequestsPage'
import WalkHistoryPage from './WalkHistoryPage'
import FoodHistoryPage from './FoodHistoryPage'
import CreateDogPage from './CreateDogPage'
import ForgotPasswordPage from './ForgotPasswordPage'
import AccountPage from './AccountPage'
import MembersPage from './MembersPage'
import InsightsPage from './InsightsPage'
import HealthPage from './HealthPage'

export default function App() {
  const [loading, setLoading] = useState(true)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setAuthed(!!data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(!!session)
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
              <div className="brand-badge">🐕</div>
              Doggo Life
            </div>
            <span className="pill">載入中</span>
          </div>
          <div className="card">正在準備你的奶茶色小宇宙…</div>
        </div>
      </div>
    )
  }

  const guard = (el: React.ReactNode) => (authed ? el : <Navigate to="/login" replace />)

  return (
    <Routes>
      <Route path="/login" element={authed ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/forgot-password" element={authed ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
      <Route path="/verify" element={<Navigate to="/login" replace />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/set-password" element={authed ? <SetPasswordPage /> : <Navigate to="/login" replace />} />
      <Route path="/" element={guard(<HomePage />)} />
      <Route path="/health" element={guard(<HealthPage />)} />
      <Route path="/more" element={guard(<MorePage />)} />
      <Route path="/more/join" element={guard(<JoinPage />)} />
      <Route path="/more/requests" element={guard(<RequestsPage />)} />
      <Route path="/more/create-dog" element={guard(<CreateDogPage />)} />
      <Route path="/more/account" element={guard(<AccountPage />)} />
      <Route path="/more/members" element={guard(<MembersPage />)} />
      <Route path="/insights" element={guard(<InsightsPage />)} />
      <Route path="/walks" element={guard(<WalkHistoryPage />)} />
      <Route path="/foods" element={guard(<FoodHistoryPage />)} />
      <Route path="/join" element={<Navigate to="/more/join" replace />} />
      <Route path="/requests" element={<Navigate to="/more/requests" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
