import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import DogSwitcher from '../components/DogSwitcher'
import PhotoModal from '../components/PhotoModal'
import { useToast } from '../components/ToastProvider'
import { useFamilyDog } from '../lib/useFamilyDog'
import { deleteFoodRecord, feedingTitle, fetchFoodRecords, formatFoodTime, getTodayRecords, groupFoodByDate } from '../lib/foods'
import type { FoodRecord } from '../types/database'

export default function FoodHistoryPage() {
  const { showToast } = useToast()
  const { dogs, dog, dogId, loaded, isOwner, myUserId, nameOf, switchDog } = useFamilyDog()
  const [records, setRecords] = useState<FoodRecord[]>([])
  const [preview, setPreview] = useState<FoodRecord | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dogId) return
    fetchFoodRecords(dogId, 100).then(({ data }) => setRecords((data as FoodRecord[]) ?? []))
  }, [dogId])

  async function onDelete(record: FoodRecord) {
    if (!confirm('確定刪除此餵食紀錄？')) return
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
    const canDelete = isOwner || r.user_id === myUserId
    const open = () => r.image_url && setPreview(r)
    return (
      <div key={r.id} className="record-table-row">
        <span onClick={open}>{formatFoodTime(r.recorded_at)}</span>
        <span onClick={open}>
          {feedingTitle(r)}
          <span className="muted record-by"> ・ {nameOf(r.user_id)}</span>
        </span>
        <span className="record-actions">
          {r.image_url ? (
            <button className="thumb-btn" onClick={open} aria-label="查看照片">
              <img src={r.image_url} alt="" />
            </button>
          ) : null}
          {canDelete ? (
            <button className="btn secondary btn-sm" onClick={() => onDelete(r)} disabled={busy}>刪除</button>
          ) : null}
        </span>
      </div>
    )
  }

  function renderTable(items: FoodRecord[]) {
    return (
      <div className="record-table">
        <div className="record-table-head">
          <span>時間</span>
          <span>內容 ・ 誰餵的</span>
          <span>操作</span>
        </div>
        {items.map(renderRow)}
      </div>
    )
  }

  return (
    <AppShell>
      <div className="card accented accent-feed">
        <div className="section-header">
          <h1 className="title title-with-icon"><span className="title-icon">🍽️</span>餵食紀錄</h1>
          <Link to="/" className="link-btn">回首頁</Link>
        </div>
        {dog ? (
          <DogSwitcher dogs={dogs} dogId={dogId} onChange={switchDog} />
        ) : loaded ? (
          <div className="muted" style={{ marginTop: 8 }}>還沒有狗狗</div>
        ) : null}
      </div>

      {dog ? (
        <div className="card accented accent-feed">
          <h2 className="title title-with-icon"><span className="title-icon">📅</span>今日（{todayRecords.length} 次）</h2>
          {todayRecords.length > 0 ? renderTable(todayRecords) : <div className="muted" style={{ marginTop: 8 }}>今天還沒有人餵</div>}
        </div>
      ) : null}

      {otherGroups.map((group) => (
        <div key={group.date} className="card accented accent-feed">
          <h2 className="title title-with-icon"><span className="title-icon">🗓️</span>{group.date}（{group.items.length} 次）</h2>
          {renderTable(group.items)}
        </div>
      ))}

      {preview?.image_url ? (
        <PhotoModal src={preview.image_url} alt={feedingTitle(preview)} onClose={() => setPreview(null)} />
      ) : null}
    </AppShell>
  )
}
