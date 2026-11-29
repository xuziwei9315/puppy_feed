import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs } from '../lib/dogs'
import { joinWithInviteCode } from '../lib/members'
import { markOnboarding } from '../lib/onboarding'
import { setPrimaryDogId } from '../lib/primaryDog'

export default function JoinPage() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { showToast } = useToast()
  const [code, setCode] = useState(() => (params.get('code') ?? '').toUpperCase())
  const [hasDog, setHasDog] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchMyDogs().then(({ data }) => setHasDog(data.length > 0))
  }, [])

  const normalized = code.replace(/[\s-]/g, '').toUpperCase()

  async function onJoin() {
    if (normalized.length !== 8) return
    setBusy(true)
    const { dogId, error } = await joinWithInviteCode(normalized)
    setBusy(false)
    if (error || !dogId) {
      showToast(error?.message ?? '加入失敗')
      return
    }
    setPrimaryDogId(dogId)
    markOnboarding('createdDog')
    showToast('加入成功，歡迎成為家人！')
    nav('/')
  }

  return (
    <AppShell>
      <div className="card accented accent-family">
        <div className="section-header">
          <h1 className="title title-with-icon"><span className="title-icon">💌</span>用邀請碼加入</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        {hasDog ? (
          <p className="muted">你已經有狗狗了。一個帳號只能加入一隻狗狗，如要加入別的家庭，請先到「家人」頁退出。</p>
        ) : (
          <>
            <p className="muted">請家裡已經在用的人到「更多 → 家人」分享邀請碼給你。</p>
            <div style={{ height: 10 }} />
            <input
              className="input invite-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 9))}
              placeholder="ABCD-EFGH"
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
            />
            <div style={{ height: 10 }} />
            <button className="btn" onClick={onJoin} disabled={busy || normalized.length !== 8}>
              {busy ? '加入中…' : '加入'}
            </button>
          </>
        )}
      </div>
    </AppShell>
  )
}
