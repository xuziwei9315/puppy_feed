import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs } from '../lib/dogs'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import { deleteDog, fetchDogMembers, isDogOwner, leaveDog, removeDogMember, type DogMemberRow } from '../lib/members'
import type { DogWithRole } from '../lib/dogs'

export default function MembersPage() {
  const { showToast } = useToast()
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [members, setMembers] = useState<DogMemberRow[]>([])
  const [isOwner, setIsOwner] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchMyDogs().then(({ data }) => {
      setDogs(data)
      if (data.length > 0) setActiveDogId(pickPrimaryDogId(data))
    })
  }, [])

  useEffect(() => {
    if (!activeDogId) return
    Promise.all([fetchDogMembers(activeDogId), isDogOwner(activeDogId)]).then(([{ data }, owner]) => {
      setMembers(data)
      setIsOwner(owner)
    })
  }, [activeDogId])

  async function onRemove(member: DogMemberRow) {
    if (!confirm(`確定移除 ${member.display_name || '此成員'}？`)) return
    setBusy(true)
    const { error } = await removeDogMember(member.id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setMembers((prev) => prev.filter((m) => m.id !== member.id))
      showToast('已移除成員')
    }
  }

  async function onDeleteDog() {
    if (!activeDogId) return
    const dog = dogs.find((d) => d.id === activeDogId)
    if (!confirm(`確定刪除 ${dog?.name}？此操作無法復原，所有紀錄將一併刪除。`)) return
    setBusy(true)
    const { error } = await deleteDog(activeDogId)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      showToast('狗狗已刪除')
      const remaining = dogs.filter((d) => d.id !== activeDogId)
      setDogs(remaining)
      setActiveDogId(pickPrimaryDogId(remaining))
    }
  }

  async function onLeave() {
    if (!activeDogId) return
    const dog = dogs.find((d) => d.id === activeDogId)
    if (!confirm(`確定退出 ${dog?.name} 的共同扶養？之後需要重新申請才能看到紀錄。`)) return
    setBusy(true)
    const { error } = await leaveDog(activeDogId)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      showToast(`已退出 ${dog?.name ?? '狗狗'} 的共同扶養`)
      const remaining = dogs.filter((d) => d.id !== activeDogId)
      setDogs(remaining)
      setActiveDogId(pickPrimaryDogId(remaining))
      if (remaining.length === 0) setMembers([])
    }
  }

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">成員與狗狗管理</h1>
          <Link to="/more" className="link-btn">返回</Link>
        </div>
        {dogs.length > 0 ? (
          <>
            <div style={{ height: 10 }} />
            <select
              className="input"
              value={activeDogId ?? ''}
              onChange={(e) => {
                const id = e.target.value || null
                setActiveDogId(id)
                if (id) setPrimaryDogId(id)
              }}
            >
              {dogs.map((d) => (
                <option key={d.id} value={d.id}>{primaryDogLabel(dogs, d.id)}</option>
              ))}
            </select>
          </>
        ) : (
          <div className="muted" style={{ marginTop: 8 }}>尚無狗狗</div>
        )}
      </div>

      {activeDogId ? (
        <div className="card">
          <h2 className="title">共同扶養成員</h2>
          {members.length === 0 ? (
            <div className="muted">尚無成員資料</div>
          ) : (
            members.map((m) => (
              <div key={m.id} className="member-row">
                <div>
                  <div className="walk-item-title">{m.display_name || `使用者 ${m.user_id.slice(0, 6)}`}</div>
                  <div className="muted">{m.role === 'owner' ? '主人' : '共同扶養者'}</div>
                </div>
                {isOwner && m.role !== 'owner' ? (
                  <button className="btn secondary btn-sm" onClick={() => onRemove(m)} disabled={busy}>移除</button>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}

      {activeDogId && isOwner ? (
        <div className="card danger-card">
          <h2 className="title">危險區域</h2>
          <p className="muted">刪除狗狗會一併刪除所有遛狗、食物、健康紀錄。</p>
          <div style={{ height: 8 }} />
          <button className="btn danger-btn" onClick={onDeleteDog} disabled={busy}>刪除此狗狗</button>
        </div>
      ) : null}

      {dogs.find((d) => d.id === activeDogId)?.member_role === 'caretaker' ? (
        <div className="card danger-card">
          <h2 className="title">退出共同扶養</h2>
          <p className="muted">退出後將看不到這隻狗狗的紀錄，你之前新增的紀錄會保留。</p>
          <div style={{ height: 8 }} />
          <button className="btn danger-btn" onClick={onLeave} disabled={busy}>退出共同扶養</button>
        </div>
      ) : null}
    </AppShell>
  )
}
