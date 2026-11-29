import { NavLink } from 'react-router-dom'

/** 「紀錄」分頁上方的餵食 / 遛狗切換 */
export default function RecordTabs() {
  return (
    <div className="record-tabs" role="tablist" aria-label="紀錄種類">
      <NavLink to="/foods" role="tab" className={({ isActive }) => `record-tab${isActive ? ' active' : ''}`}>
        🍽️ 餵食
      </NavLink>
      <NavLink to="/walks" role="tab" className={({ isActive }) => `record-tab${isActive ? ' active' : ''}`}>
        🦮 遛狗
      </NavLink>
    </div>
  )
}
