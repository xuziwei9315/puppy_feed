import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell'
import WalkMap from '../components/WalkMap'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs } from '../lib/dogs'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import {
  deleteWalk,
  fetchRecentWalks,
  formatDistance,
  formatDuration,
  formatWalkDate,
  formatWalkTime,
  routeDistanceMeters,
  updateWalkNotes
} from '../lib/walks'
import type { DogWithRole } from '../lib/dogs'
import type { Walk } from '../types/database'

export default function WalkHistoryPage() {
  const { showToast } = useToast()
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [walks, setWalks] = useState<Walk[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editNotes, setEditNotes] = useState('')
  const [busy, setBusy] = useState(false)

  function reload(dogId: string) {
    fetchRecentWalks(dogId, 50).then(({ data }) => setWalks((data as Walk[]) ?? []))
  }

  useEffect(() => {
    fetchMyDogs().then(({ data }) => {
      setDogs(data)
      if (data.length > 0) setActiveDogId(pickPrimaryDogId(data))
    })
  }, [])

  useEffect(() => {
    if (!activeDogId) return
    reload(activeDogId)
  }, [activeDogId])

  async function onDelete(id: string) {
    if (!confirm('確定刪除此遛狗紀錄？')) return
    setBusy(true)
    const { error } = await deleteWalk(id)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setWalks((prev) => prev.filter((w) => w.id !== id))
      showToast('已刪除')
    }
  }

  async function onSaveNotes(id: string) {
    setBusy(true)
    const { error } = await updateWalkNotes(id, editNotes)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setEditingId(null)
      if (activeDogId) reload(activeDogId)
      showToast('備註已更新')
    }
  }

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">遛狗紀錄</h1>
          <Link to="/" className="link-btn">回首頁</Link>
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
          <div className="muted" style={{ marginTop: 8 }}>還沒有狗狗紀錄</div>
        )}
      </div>

      {walks.length === 0 ? (
        <div className="card"><div className="muted">尚無遛狗紀錄</div></div>
      ) : (
        walks.map((w) => (
          <div key={w.id} className="card">
            <div className="walk-item">
              <div style={{ flex: 1 }}>
                <div className="walk-item-title">{formatWalkDate(w.started_at)}</div>
                <div className="muted">
                  {formatWalkTime(w.started_at)}
                  {w.ended_at ? ` – ${formatWalkTime(w.ended_at)}` : ' – 進行中'}
                </div>
                <div className="muted" style={{ marginTop: 4 }}>
                  {w.is_manual ? '手動新增' : '計時器'}
                  {(w.route_points?.length ?? 0) > 0 ? ` ・ ${w.route_points.length} 個定位點` : ''}
                  {routeDistanceMeters(w.route_points) > 0 ? ` ・ ${formatDistance(routeDistanceMeters(w.route_points))}` : ''}
                </div>
                {w.notes ? <div className="muted" style={{ marginTop: 4 }}>備註：{w.notes}</div> : null}
              </div>
              <span className="pill">{formatDuration(w.started_at, w.ended_at)}</span>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              {(w.route_points?.length ?? 0) >= 2 ? (
                <button className="btn secondary btn-sm" onClick={() => setExpandedId(expandedId === w.id ? null : w.id)}>
                  {expandedId === w.id ? '隱藏地圖' : '查看地圖'}
                </button>
              ) : null}
              <button className="btn secondary btn-sm" onClick={() => { setEditingId(w.id); setEditNotes(w.notes ?? '') }} disabled={busy}>編輯備註</button>
              <button className="btn secondary btn-sm" onClick={() => onDelete(w.id)} disabled={busy}>刪除</button>
            </div>
            {expandedId === w.id ? <WalkMap points={w.route_points ?? []} /> : null}
            {editingId === w.id ? (
              <div style={{ marginTop: 10 }}>
                <input className="input" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="備註" />
                <div style={{ height: 8 }} />
                <button className="btn" onClick={() => onSaveNotes(w.id)} disabled={busy}>儲存備註</button>
              </div>
            ) : null}
          </div>
        ))
      )}
    </AppShell>
  )
}
