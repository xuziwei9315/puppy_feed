import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useConfirm } from '../components/ConfirmProvider'
import DogSwitcher from '../components/DogSwitcher'
import { useToast } from '../components/ToastProvider'
import {
  deleteDog,
  formatInviteCode,
  leaveDog,
  regenerateInviteCode,
  removeDogMember,
  type DogMemberRow
} from '../lib/members'
import { useFamilyDog } from '../lib/useFamilyDog'

export default function MembersPage() {
  const nav = useNavigate()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const { dogs, dog, dogId, loaded, isOwner, members, myUserId, reload, reloadMembers, switchDog, replaceDog } =
    useFamilyDog()
  const [busy, setBusy] = useState(false)

  const inviteCode = dog ? formatInviteCode(dog.invite_code) : ''
  const joinUrl = `${window.location.origin}/more/join?code=${dog?.invite_code ?? ''}`

  async function onShare() {
    if (!dog) return
    const text = `一起來照顧 ${dog.name}！打開 Doggo Life，註冊後輸入邀請碼 ${inviteCode} 就能加入。`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Doggo Life 邀請', text, url: joinUrl })
        return
      } catch {
        // 使用者取消分享，改成複製
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${joinUrl}`)
      showToast('已複製邀請訊息')
    } catch {
      showToast(`邀請碼：${inviteCode}`)
    }
  }

  async function onRegenerate() {
    if (!dog) return
    const ok = await confirm({
      title: '更換邀請碼？',
      message: '舊的邀請碼會立刻失效，已經加入的家人不受影響。',
      confirmLabel: '更換'
    })
    if (!ok) return
    setBusy(true)
    const { code, error } = await regenerateInviteCode(dog.id)
    setBusy(false)
    if (error || !code) showToast(error?.message ?? '更換失敗')
    else {
      replaceDog({ ...dog, invite_code: code })
      showToast('已更換邀請碼')
    }
  }

  async function onRemove(member: DogMemberRow) {
    const ok = await confirm({
      title: `移除${member.display_name || '這位家人'}？`,
      message: '對方之前記的紀錄會保留，之後要用邀請碼才能重新加入。',
      confirmLabel: '移除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await removeDogMember(member.id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      await reloadMembers()
      showToast('已移除')
    }
  }

  async function onLeave() {
    if (!dog) return
    const ok = await confirm({
      title: `退出${dog.name}的家庭？`,
      message: '退出後就看不到紀錄了，之後要用邀請碼才能重新加入。',
      confirmLabel: '退出',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await leaveDog(dog.id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      showToast(`已退出${dog.name}的家庭`)
      await reload()
      nav('/')
    }
  }

  async function onDeleteDog() {
    if (!dog) return
    const ok = await confirm({
      title: `刪除${dog.name}？`,
      message: `所有遛狗、餵食、健康紀錄都會一起消失，家人也看不到了，無法復原。\n請輸入「${dog.name}」確認。`,
      confirmLabel: '永久刪除',
      danger: true,
      requireText: dog.name
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deleteDog(dog.id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      showToast(`${dog.name} 已刪除`)
      await reload()
      nav('/')
    }
  }

  return (
    <AppShell>
      <div className="card accented accent-family">
        <div className="section-header">
          <h1 className="title title-with-icon"><span className="title-icon">🏠</span>家人</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        {dog ? (
          <DogSwitcher dogs={dogs} dogId={dogId} onChange={switchDog} />
        ) : loaded ? (
          <div className="muted" style={{ marginTop: 8 }}>還沒有狗狗</div>
        ) : null}
      </div>

      {dog ? (
        <div className="card accented accent-family">
          <h2 className="title title-with-icon"><span className="title-icon">💌</span>邀請家人</h2>
          <p className="muted">家人註冊後，在「更多 → 用邀請碼加入」輸入這組碼，就能一起記錄{dog.name}的生活。</p>
          <div className="invite-code" aria-label="邀請碼">{inviteCode}</div>
          <div className="row">
            <button className="btn" onClick={onShare} disabled={busy}>分享邀請</button>
            {isOwner ? (
              <button className="btn secondary" onClick={onRegenerate} disabled={busy}>更換邀請碼</button>
            ) : null}
          </div>
        </div>
      ) : null}

      {dog ? (
        <div className="card accented accent-family">
          <h2 className="title title-with-icon"><span className="title-icon">🐾</span>家人（{members.length}）</h2>
          {members.map((m) => (
            <div key={m.id} className="member-row">
              <div>
                <div className="walk-item-title">
                  {m.display_name || `家人 ${m.user_id.slice(0, 4)}`}
                  {m.user_id === myUserId ? '（我）' : ''}
                </div>
                <div className="muted">{m.role === 'owner' ? '主人' : '家人'}</div>
              </div>
              {isOwner && m.role !== 'owner' ? (
                <button className="btn secondary btn-sm" onClick={() => onRemove(m)} disabled={busy}>移除</button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {dog && isOwner ? (
        <div className="card danger-card">
          <h2 className="title">危險區域</h2>
          <p className="muted">刪除狗狗會一併刪除所有遛狗、餵食、健康紀錄，所有家人都會看不到。</p>
          <div style={{ height: 8 }} />
          <button className="btn danger-btn" onClick={onDeleteDog} disabled={busy}>刪除 {dog.name}</button>
        </div>
      ) : null}

      {dog && !isOwner ? (
        <div className="card danger-card">
          <h2 className="title">退出家庭</h2>
          <p className="muted">退出後將看不到{dog.name}的紀錄，你之前記的紀錄會保留。</p>
          <div style={{ height: 8 }} />
          <button className="btn danger-btn" onClick={onLeave} disabled={busy}>退出</button>
        </div>
      ) : null}
    </AppShell>
  )
}
