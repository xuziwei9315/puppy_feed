import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import {
  fetchAccountLabel,
  fetchDisplayName,
  fetchUserEmail,
  updateDisplayName,
  updatePassword
} from '../lib/auth'
import { requestNotificationPermission } from '../lib/notifications'

export default function AccountPage() {
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [accountLabel, setAccountLabel] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notifyOn, setNotifyOn] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchUserEmail().then((e) => setEmail(e ?? ''))
    fetchAccountLabel().then((label) => setAccountLabel(label))
    fetchDisplayName().then((n) => setDisplayName(n ?? ''))
    if ('Notification' in window) setNotifyOn(Notification.permission === 'granted')
  }, [])

  async function onSaveProfile() {
    setBusy(true)
    const { error } = await updateDisplayName(displayName)
    setBusy(false)
    if (error) showToast(error.message)
    else showToast('顯示名稱已更新')
  }

  async function onChangePassword() {
    if (password.length < 6) {
      showToast('密碼至少 6 碼')
      return
    }
    if (password !== confirm) {
      showToast('兩次密碼不一致')
      return
    }
    setBusy(true)
    const { error } = await updatePassword(password)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setPassword('')
      setConfirm('')
      showToast('密碼已更新')
    }
  }

  async function onToggleNotify() {
    const ok = await requestNotificationPermission()
    setNotifyOn(ok)
    showToast(ok ? '已開啟推播提醒' : '無法開啟推播，請在瀏覽器設定中允許')
  }

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">帳號設定</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
      </div>

      <div className="card">
        <h2 className="title">個人資料</h2>
        <label className="muted">帳號</label>
        <input className="input" value={accountLabel || email} disabled />
        <div style={{ height: 8 }} />
        <label className="muted">顯示名稱</label>
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="你的名字" />
        <div style={{ height: 8 }} />
        <button className="btn secondary" onClick={onSaveProfile} disabled={busy}>儲存名稱</button>
      </div>

      <div className="card">
        <h2 className="title">修改密碼</h2>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="新密碼（至少 6 碼）" />
        <div style={{ height: 8 }} />
        <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="確認新密碼" />
        <div style={{ height: 8 }} />
        <button className="btn" onClick={onChangePassword} disabled={busy}>更新密碼</button>
      </div>

      <div className="card">
        <h2 className="title">推播提醒</h2>
        <p className="muted">疫苗與用藥到期前 3 天會發送瀏覽器通知。</p>
        <div style={{ height: 8 }} />
        <button className="btn secondary" onClick={onToggleNotify} disabled={busy}>
          {notifyOn ? '推播已開啟' : '開啟推播提醒'}
        </button>
      </div>
    </AppShell>
  )
}
