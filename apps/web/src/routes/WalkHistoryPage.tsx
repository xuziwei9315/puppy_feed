import { Link } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import { useConfirm } from '../components/ConfirmProvider'
import DogSwitcher from '../components/DogSwitcher'
import RecordRow, { RecordActions } from '../components/RecordRow'
import WalkMap from '../components/WalkMap'
import { useToast } from '../components/ToastProvider'
import { fromDatetimeLocal, groupByDay, shortTime, toDatetimeLocal } from '../lib/datetime'
import { useFamilyDog } from '../lib/useFamilyDog'
import { deleteWalk, fetchRecentWalks, formatDistance, routeDistanceMeters, updateWalk } from '../lib/walks'
import type { Walk } from '../types/database'

function minutesOf(w: Walk) {
  if (!w.ended_at) return null
  return Math.max(0, Math.round((Date.parse(w.ended_at) - Date.parse(w.started_at)) / 60000))
}

export default function WalkHistoryPage() {
  const { showToast } = useToast()
  const confirm = useConfirm()
  const { dogs, dog, dogId, loaded, isOwner, myUserId, nameOf, switchDog } = useFamilyDog()
  const [walks, setWalks] = useState<Walk[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [editStart, setEditStart] = useState('')
  const [editEnd, setEditEnd] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async (id: string) => {
    const { data } = await fetchRecentWalks(id, 50)
    setWalks((data as Walk[]) ?? [])
  }, [])

  useEffect(() => {
    if (dogId) reload(dogId)
  }, [dogId, reload])

  function toggle(w: Walk) {
    if (openId === w.id) {
      setOpenId(null)
      return
    }
    setOpenId(w.id)
    setEditStart(toDatetimeLocal(w.started_at))
    setEditEnd(w.ended_at ? toDatetimeLocal(w.ended_at) : '')
    setEditNotes(w.notes ?? '')
  }

  async function onSave(w: Walk) {
    const startedAt = fromDatetimeLocal(editStart)
    const endedAt = fromDatetimeLocal(editEnd)
    if (!startedAt || !endedAt) {
      showToast('請填寫開始與結束時間')
      return
    }
    setBusy(true)
    const { error } = await updateWalk(w.id, { startedAt, endedAt, notes: editNotes })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setOpenId(null)
    if (dogId) await reload(dogId)
    showToast('已更新')
  }

  async function onDelete(w: Walk) {
    const mins = minutesOf(w)
    const ok = await confirm({
      title: '刪除這筆遛狗紀錄？',
      message: `${shortTime(w.started_at)}${mins !== null ? `・${mins} 分鐘` : ''}，連同路線一起刪除，無法復原。`,
      confirmLabel: '刪除',
      danger: true
    })
    if (!ok) return
    setBusy(true)
    const { error } = await deleteWalk(w.id)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setOpenId(null)
    setWalks((prev) => prev.filter((x) => x.id !== w.id))
    showToast('已刪除')
  }

  const groups = groupByDay(walks, (w) => w.started_at)

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title title-with-icon">
            <span className="title-icon">🦮</span>遛狗紀錄
          </h1>
          <Link to="/" className="link-btn">
            回首頁
          </Link>
        </div>
        {dog ? <DogSwitcher dogs={dogs} dogId={dogId} onChange={switchDog} /> : null}
      </div>

      {loaded && !dog ? <div className="rec-list rec-empty">還沒有狗狗</div> : null}
      {dog && walks.length === 0 ? <div className="rec-list rec-empty">還沒有遛狗紀錄</div> : null}

      {groups.map((g) => (
        <div key={g.heading} className="rec-group">
          <div className="rec-day">
            <span>{g.heading}</span>
            <span>{g.items.length} 次</span>
          </div>
          <div className="rec-list">
            {g.items.map((w) => {
              const mins = minutesOf(w)
              const meters = routeDistanceMeters(w.route_points)
              const canEdit = (isOwner || w.user_id === myUserId) && !!w.ended_at
              const hasRoute = (w.route_points?.length ?? 0) >= 2
              return (
                <RecordRow
                  key={w.id}
                  lead={shortTime(w.started_at)}
                  title={
                    mins === null
                      ? '進行中'
                      : `${mins} 分鐘${meters > 0 ? ` ・ ${formatDistance(meters)}` : ''}`
                  }
                  sub={`${nameOf(w.user_id)}${w.is_manual ? ' ・ 手動新增' : ''}${w.notes ? ` ・ ${w.notes}` : ''}`}
                  open={openId === w.id}
                  editable={canEdit || hasRoute}
                  onToggle={() => toggle(w)}
                >
                  {hasRoute ? <WalkMap points={w.route_points} /> : null}
                  {canEdit ? (
                  <>
                  <label>
                    開始
                    <input className="input" type="datetime-local" value={editStart} onChange={(e) => setEditStart(e.target.value)} />
                  </label>
                  <label>
                    結束
                    <input className="input" type="datetime-local" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} />
                  </label>
                  <label>
                    備註
                    <input className="input" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="例如：在公園遇到柯基朋友" />
                  </label>
                  <RecordActions busy={busy} onSave={() => onSave(w)} onDelete={() => onDelete(w)} />
                  </>
                  ) : null}
                </RecordRow>
              )
            })}
          </div>
        </div>
      ))}
    </AppShell>
  )
}
