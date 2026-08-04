import { NavLink, useLocation } from 'react-router-dom'
import { signOut } from '../lib/auth'

type Props = {
  children: React.ReactNode
  pendingCount?: number
}

const NAV_ITEMS = [
  { to: '/', label: '首頁', icon: '🏠', end: true },
  { to: '/health', label: '健康', icon: '🩺', end: false },
  { to: '/more', label: '更多', icon: '☰', end: false, isMore: true }
] as const

export default function AppShell({ children, pendingCount = 0 }: Props) {
  const routeLocation = useLocation()
  const isMoreSection = routeLocation.pathname.startsWith('/more')

  async function onLogout() {
    await signOut()
    window.location.href = '/login'
  }

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <header className="topbar">
          <div className="brand">
            <div className="brand-badge">🐕</div>
            Doggo Life
          </div>
          <button className="btn secondary btn-sm" onClick={onLogout}>
            登出
          </button>
        </header>

        <main className="page-content">{children}</main>

        <nav className="bottom-nav bottom-nav-3">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => {
                const active = 'isMore' in item && item.isMore ? isMoreSection : isActive
                return `nav-item${active ? ' active' : ''}`
              }}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
              {'isMore' in item && item.isMore && pendingCount > 0 ? (
                <span className="nav-badge">{pendingCount}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
