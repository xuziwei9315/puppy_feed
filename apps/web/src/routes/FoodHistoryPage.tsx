import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import PhotoModal from '../components/PhotoModal'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs } from '../lib/dogs'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import {
  deleteFoodRecord,
  fetchFoodRecords,
  formatFoodTime,
  getTodayRecords,
  groupFoodByDate
} from '../lib/foods'
import type { DogWithRole } from '../lib/dogs'
import type { FoodRecord } from '../types/database'

export default function FoodHistoryPage() {
  const { showToast } = useToast()
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [records, setRecords] = useState<FoodRecord[]>([])
  const [preview, setPreview] = useState<FoodRecord | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchMyDogs().then(({ data }) => {
      setDogs(data)
      if (data.length > 0) setActiveDogId(pickPrimaryDogId(data))
    })
  }, [])

  useEffect(() => {
    if (!activeDogId) return
    fetchFoodRecords(activeDogId, 100).then(({ data }) => setRecords((data as FoodRecord[]) ?? []))
  }, [activeDogId])

  async function onDelete(record: FoodRecord) {
    if (!confirm('確定刪除此食物紀錄？')) return
    setBusy(true)
    const { error } = await deleteFoodRecord(record)
    setBusy(false)
    if (error) showToast(error.message)
    else {
      setRecords((prev) => prev.filter((r) => r.id !== record.id))
      showToast('已刪除')
    }
  }

  const today = new Date().toLocaleDateString('zh-TW')
  const todayRecords = getTodayRecords(records)
  const otherGroups = groupFoodByDate(records).filter((g) => g.date !== today)

  function renderRow(r: FoodRecord) {
    return (
      <div key={r.id} className="record-table-row">
        <span onClick={() => setPreview(r)}>{formatFoodTime(r.recorded_at)}</span>
        <span onClick={() => setPreview(r)}>{r.recognition_label ?? '—'}</span>
        <span className="record-actions">
          <button className="thumb-btn" onClick={() => setPreview(r)}>
            <img src={r.image_url} alt="" />
          </button>
          <button className="btn secondary btn-sm" onClick={() => onDelete(r)} disabled={busy}>刪除</button>
        </span>
      </div>
    )
  }

  return (
    <AppShell>
      <div className="card">
        <div className="section-header">
          <h1 className="title">食物紀錄</h1>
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
          <div className="muted" style={{ marginTop: 8 }}>還沒有狗狗</div>
        )}
      </div>

      {todayRecords.length > 0 ? (
        <div className="card">
          <h2 className="title">今日 ({todayRecords.length})</h2>
          <div className="record-table">
            <div className="record-table-head">
              <span>時間</span>
              <span>辨識結果</span>
              <span>操作</span>
            </div>
            {todayRecords.map(renderRow)}
          </div>
        </div>
      ) : null}

      {otherGroups.map((group) => (
        <div key={group.date} className="card">
          <h2 className="title">{group.date}</h2>
          <div className="record-table">
            <div className="record-table-head">
              <span>時間</span>
              <span>辨識結果</span>
              <span>操作</span>
            </div>
            {group.items.map(renderRow)}
          </div>
        </div>
      ))}

      {records.length === 0 ? (
        <div className="card">
          <div className="muted">尚無食物紀錄，可在首頁拍照上傳。</div>
        </div>
      ) : null}

      {preview ? (
        <PhotoModal src={preview.image_url} alt={preview.recognition_label ?? '食物照片'} onClose={() => setPreview(null)} />
      ) : null}
    </AppShell>
  )
}
