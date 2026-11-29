import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useConfirm } from '../components/ConfirmProvider'
import { useToast } from '../components/ToastProvider'
import { createRecoveryCode, fetchRecoveryStatus } from '../lib/api'
import { fetchAccountLabel, fetchDisplayName, fetchUserEmail, updateDisplayName, updatePassword } from '../lib/auth'
import { requestNotificationPermission } from '../lib/notifications'
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from '../lib/push'

const PUSH_HINT: Record<PushState, string> = {
  unsupported: '這個瀏覽器不支援推播，只會在開啟 App 時提醒。',
  'ios-needs-install': 'iPhone 需要先用 Safari「分享 → 加入主畫面」，從主畫面開啟後才能開啟推播。',
  'server-off': '伺服器尚未設定推播，目前只會在開啟 App 時提醒。',
  denied: '通知權限被封鎖了，請到瀏覽器或系統設定中允許 Doggo Life 通知。',
  off: '開啟後，疫苗到期、晚上還沒人記錄餵食時，即使沒開 App 也會通知你。',
  on: '推播已開啟：疫苗到期、晚上還沒人記錄餵食時會通知你。'
}

export default function AccountPage() {
  const { showToast } = useToast()
  const ask = useConfirm()
  const [email, setEmail] = useState('')
  const [accountLabel, setAccountLabel] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pushState, setPushState] = useState<PushState | null>(null)
  const [recoveryAt, setRecoveryAt] = useState<string | null | undefined>(undefined)
  const [newCode, setNewCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchUserEmail().then((e) => setEmail(e ?? ''))
    fetchAccountLabel().then((label) => setAccountLabel(label))
    fetchDisplayName().then((n) => setDisplayName(n ?? ''))
    fetchRecoveryStatus().then(setRecoveryAt)
    getPushState().then(setPushState)
  }, [])

  async function onSaveProfile() {
    if (!displayName.trim()) {
      showToast('請輸入顯示名稱')
      return
    }
    setBusy(true)
    const { error } = await updateDisplayName(displayName)
    setBusy(false)
    if (error) showToast(error.message)
    else showToast('顯示名稱已更新，家人會看到這個名字')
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
    const ok = await ask({
      title: '更新密碼？',
      message: '這台裝置會保持登入；其他裝置可能需要用新密碼重新登入。',
      confirmLabel: '更新密碼'
    })
    if (!ok) return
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

  async function onCreateRecovery() {
    if (recoveryAt) {
      const ok = await ask({
        title: '重新產生救援碼？',
        message: '舊的救援碼會立刻失效，記得把新的那組抄下來。',
        confirmLabel: '重新產生'
      })
      if (!ok) return
    }
    setBusy(true)
    const { code, error } = await createRecoveryCode()
    setBusy(false)
    if (error || !code) {
      showToast(error ?? '產生失敗')
      return
    }
    setNewCode(code)
    setRecoveryAt(new Date().toISOString())
  }

  async function onCopyCode() {
    if (!newCode) return
    try {
      await navigator.clipboard.writeText(newCode)
      showToast('已複製救援碼')
    } catch {
      showToast('請手動記下救援碼')
    }
  }

  async function onTogglePush() {
    if (pushState === 'on') {
      const ok = await ask({
        title: '關閉推播？',
        message: '關閉後，疫苗到期、晚上還沒餵食時就不會通知這台裝置。',
        confirmLabel: '關閉推播',
        danger: true
      })
      if (!ok) return
    }
    setBusy(true)
    if (pushState === 'on') {
      await disablePush()
      showToast('已關閉推播')
    } else if (pushState === 'off') {
      const { error } = await enablePush()
      showToast(error ?? '已開啟推播')
    } else {
      // 不支援推播時，至少開啟 App 內的瀏覽器通知
      const ok = await requestNotificationPermission()
      showToast(ok ? '已允許通知（開啟 App 時提醒）' : '無法開啟通知，請在瀏覽器設定中允許')
    }
    setPushState(await getPushState())
    setBusy(false)
  }

  async function onTestPush() {
    setBusy(true)
    const { error } = await sendTestPush()
    setBusy(false)
    showToast(error ?? '已送出測試推播，請看手機通知')
  }

  return (
    <AppShell>
      <div className="card accented accent-family">
        <div className="section-header">
          <h1 className="title title-with-icon"><span className="title-icon">⚙️</span>帳號設定</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
      </div>

      <div className="card accented accent-family">
        <h2 className="title title-with-icon"><span className="title-icon">🙂</span>個人資料</h2>
        <label className="muted">帳號</label>
        <input className="input" value={accountLabel || email} disabled />
        <div style={{ height: 8 }} />
        <label className="muted">顯示名稱（家人看到的名字，例如：媽媽、哥哥）</label>
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="你的名字" maxLength={20} />
        <div style={{ height: 8 }} />
        <button className="btn secondary" onClick={onSaveProfile} disabled={busy}>儲存名稱</button>
      </div>

      <div className="card accented accent-alert">
        <h2 className="title title-with-icon"><span className="title-icon">🔔</span>推播提醒</h2>
        <p className="muted">{pushState ? PUSH_HINT[pushState] : '檢查中…'}</p>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn secondary" onClick={onTogglePush} disabled={busy || !pushState || pushState === 'ios-needs-install' || pushState === 'denied'}>
            {pushState === 'on' ? '關閉推播' : '開啟提醒'}
          </button>
          {pushState === 'on' ? (
            <button className="btn secondary" onClick={onTestPush} disabled={busy}>送測試推播</button>
          ) : null}
        </div>
      </div>

      <div className="card accented accent-health">
        <h2 className="title title-with-icon"><span className="title-icon">🛟</span>救援碼</h2>
        <p className="muted">
          忘記密碼時，可以用帳號 + 救援碼重設。用帳號名稱註冊的人收不到重設信，建議一定要產生並保存。
        </p>
        {newCode ? (
          <>
            <div className="recovery-code">{newCode}</div>
            <p className="muted" style={{ color: '#7a2a1c' }}>這組碼只會顯示這一次，請截圖或抄下來存好。</p>
            <button className="btn secondary" onClick={onCopyCode}>複製救援碼</button>
          </>
        ) : (
          <>
            <div className="muted" style={{ margin: '6px 0 10px' }}>
              {recoveryAt === undefined
                ? '檢查中…'
                : recoveryAt
                  ? `已設定（${new Date(recoveryAt).toLocaleDateString('zh-TW')}）`
                  : '尚未設定'}
            </div>
            <button className="btn secondary" onClick={onCreateRecovery} disabled={busy}>
              {recoveryAt ? '重新產生救援碼' : '產生救援碼'}
            </button>
          </>
        )}
      </div>

      <div className="card accented accent-family">
        <h2 className="title title-with-icon"><span className="title-icon">🔑</span>修改密碼</h2>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="新密碼（至少 6 碼）" autoComplete="new-password" />
        <div style={{ height: 8 }} />
        <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="確認新密碼" autoComplete="new-password" />
        <div style={{ height: 8 }} />
        <button className="btn" onClick={onChangePassword} disabled={busy}>更新密碼</button>
      </div>
    </AppShell>
  )
}
