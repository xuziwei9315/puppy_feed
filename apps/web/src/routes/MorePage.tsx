import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useFamilyDog } from '../lib/useFamilyDog'

type Accent = 'accent-feed' | 'accent-walk' | 'accent-health' | 'accent-family' | 'accent-alert'

function MenuLink({ to, title, desc, icon, accent }: { to: string; title: string; desc: string; icon: string; accent: Accent }) {
  return (
    <Link to={to} className={`menu-card ${accent}`}>
      <div className="menu-main">
        <span className="menu-icon" aria-hidden>
          {icon}
        </span>
        <div>
          <div className="menu-card-title">{title}</div>
          <div className="muted">{desc}</div>
        </div>
      </div>
      <span className="menu-arrow">›</span>
    </Link>
  )
}

export default function MorePage() {
  const { dog, loaded } = useFamilyDog()

  return (
    <AppShell>
      <div className="card accented accent-family">
        <h1 className="title title-with-icon">
          <span className="title-icon">🐾</span>更多
        </h1>
        <p className="muted">{dog ? `${dog.name}的家人、紀錄與帳號設定。` : '建立狗狗，或用邀請碼加入家人的狗狗。'}</p>
      </div>

      {loaded && !dog ? (
        <>
          <MenuLink to="/more/create-dog" title="建立我家狗狗" desc="第一位家人先建立，再邀請其他家人" icon="🐶" accent="accent-feed" />
          <MenuLink to="/more/join" title="用邀請碼加入" desc="家人已經在用了？輸入邀請碼加入" icon="💌" accent="accent-family" />
        </>
      ) : null}

      {dog ? (
        <>
          <MenuLink to="/more/members" title="家人" desc="邀請家人一起記錄、管理家人" icon="🏠" accent="accent-family" />
          <MenuLink to="/foods" title="餵食紀錄" desc="誰在什麼時候餵了什麼" icon="🍽️" accent="accent-feed" />
          <MenuLink to="/walks" title="遛狗紀錄" desc="路線、距離與時間" icon="🦮" accent="accent-walk" />
          <MenuLink to="/insights" title="趨勢回顧" desc="本週排泄、遛狗與就醫統計" icon="📈" accent="accent-health" />
        </>
      ) : null}

      <MenuLink to="/more/account" title="帳號設定" desc="顯示名稱、密碼、救援碼與推播提醒" icon="⚙️" accent="accent-alert" />
    </AppShell>
  )
}
