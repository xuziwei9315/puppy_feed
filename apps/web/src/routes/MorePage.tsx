import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { fetchPendingRequestsForOwner } from '../lib/requests'

export default function MorePage() {
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    fetchPendingRequestsForOwner().then(({ data }) => setPendingCount(data?.length ?? 0))
  }, [])

  return (
    <AppShell pendingCount={pendingCount}>
      <div className="card">
        <h1 className="title">更多</h1>
        <p className="muted">管理狗狗、申請與帳號相關功能。</p>
      </div>

      <Link to="/more/create-dog" className="menu-card">
        <div>
          <div className="menu-card-title">新增狗狗</div>
          <div className="muted">建立新狗狗並成為主人</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>

      <Link to="/more/join" className="menu-card">
        <div>
          <div className="menu-card-title">加入狗狗</div>
          <div className="muted">瀏覽系統中的狗狗，申請共同扶養</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>

      <Link to="/more/members" className="menu-card">
        <div>
          <div className="menu-card-title">成員與狗狗管理</div>
          <div className="muted">查看共同扶養者、移除成員或刪除狗狗</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>

      <Link to="/more/requests" className="menu-card">
        <div>
          <div className="menu-card-title">
            共同扶養申請
            {pendingCount > 0 ? <span className="nav-badge inline-badge">{pendingCount}</span> : null}
          </div>
          <div className="muted">審核申請或查看自己的申請紀錄</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>

      <Link to="/insights" className="menu-card">
        <div>
          <div className="menu-card-title">趨勢回顧</div>
          <div className="muted">本週排泄、遛狗與就醫統計</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>

      <Link to="/more/account" className="menu-card">
        <div>
          <div className="menu-card-title">帳號設定</div>
          <div className="muted">修改密碼、顯示名稱與推播提醒</div>
        </div>
        <span className="menu-arrow">›</span>
      </Link>
    </AppShell>
  )
}
