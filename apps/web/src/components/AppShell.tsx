import { NavLink, useLocation } from 'react-router-dom'
import { signOut } from '../lib/auth'
import { useConfirm } from './ConfirmProvider'

type Props = {
  children: React.ReactNode
}

// 分頁底下的子頁面，也讓該分頁保持選取狀態
const SECTIONS: Record<string, string[]> = {
  records: ['/foods', '/walks'],
  more: ['/more', '/insights']
}

const NAV_ITEMS: { to: string; label: string; icon: string; end: boolean; section?: keyof typeof SECTIONS }[] = [
  { to: '/', label: '首頁', icon: '🏠', end: true },
  { to: '/health', label: '健康', icon: '🩺', end: false },
  { to: '/foods', label: '紀錄', icon: '📋', end: false, section: 'records' },
  { to: '/more', label: '更多', icon: '🐾', end: false, section: 'more' }
]

export default function AppShell({ children }: Props) {
  const routeLocation = useLocation()
  const confirm = useConfirm()
  const inSection = (section: keyof typeof SECTIONS) =>
    SECTIONS[section].some((p) => routeLocation.pathname.startsWith(p))

  async function onLogout() {
    const ok = await confirm({
      title: '確定要登出嗎？',
      message: '登出後要重新輸入帳號密碼才能使用。只會登出這台裝置。',
      confirmLabel: '登出',
      danger: true
    })
    if (!ok) return
    await signOut()
    window.location.href = '/login'
  }

  return (
    <div className="app-shell">
      <div className="phone-frame">
        <header className="topbar">
          <div className="brand">
            <div className="brand-badge brand-photo">
              <img src="/icons/brand-avatar.jpg" alt="" />
            </div>
            <span className="brand-name">Doggo Life</span>
          </div>
          <button className="btn secondary btn-sm" onClick={onLogout}>
            登出
          </button>
        </header>

        <main className="page-content">{children}</main>

        <nav className="bottom-nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => {
                const active = item.section ? inSection(item.section) : isActive
                return `nav-item${active ? ' active' : ''}`
              }}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
