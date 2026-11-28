import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { fetchMyDogs } from '../lib/dogs'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import { POOP_CONDITION_LABELS } from '../lib/health'
import {
  fetchMonthlyVetCount,
  fetchWeeklyPottyStats,
  fetchWeeklyWalkStats,
  formatPottyConditionSummary
} from '../lib/stats'
import { fetchPendingRequestsForOwner } from '../lib/requests'
import { formatDistance } from '../lib/walks'
import type { DogWithRole } from '../lib/dogs'

export default function InsightsPage() {
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [potty, setPotty] = useState({ poop: 0, pee: 0, byCondition: { diarrhea: 0, normal: 0, soft: 0, hard: 0 } })
  const [walks, setWalks] = useState({ count: 0, totalMinutes: 0, totalMeters: 0 })
  const [vetCount, setVetCount] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    Promise.all([fetchMyDogs(), fetchPendingRequestsForOwner()]).then(([{ data }, { data: pending }]) => {
      setDogs(data)
      setPendingCount(pending?.length ?? 0)
      if (data.length > 0) setActiveDogId(pickPrimaryDogId(data))
    })
  }, [])

  useEffect(() => {
    if (!activeDogId) return
    Promise.all([
      fetchWeeklyPottyStats(activeDogId),
      fetchWeeklyWalkStats(activeDogId),
      fetchMonthlyVetCount(activeDogId)
    ]).then(([p, w, v]) => {
      setPotty(p)
      setWalks(w)
      setVetCount(v)
    })
  }, [activeDogId])

  const condSummary = formatPottyConditionSummary(potty.byCondition)

  return (
    <AppShell pendingCount={pendingCount}>
      <div className="card">
        <div className="section-header">
          <h1 className="title">趨勢回顧</h1>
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
        ) : null}
      </div>

      {activeDogId ? (
        <>
          <div className="card">
            <h2 className="title">過去 7 天排泄</h2>
            <div className="stats-grid">
              <div className="stat-item"><div className="stat-value">{potty.poop}</div><div className="stat-label">便便</div></div>
              <div className="stat-item"><div className="stat-value">{potty.pee}</div><div className="stat-label">尿尿</div></div>
            </div>
            {condSummary ? <div className="muted" style={{ marginTop: 8 }}>{condSummary}</div> : null}
            <div className="condition-breakdown">
              {(Object.entries(potty.byCondition) as [keyof typeof potty.byCondition, number][])
                .filter(([, n]) => n > 0)
                .map(([k, n]) => (
                  <span key={k} className="pill">{POOP_CONDITION_LABELS[k]} {n}</span>
                ))}
            </div>
          </div>

          <div className="card">
            <h2 className="title">過去 7 天遛狗</h2>
            <div className="stats-grid">
              <div className="stat-item"><div className="stat-value">{walks.count}</div><div className="stat-label">次數</div></div>
              <div className="stat-item"><div className="stat-value">{walks.totalMinutes}</div><div className="stat-label">總分鐘</div></div>
            </div>
            {walks.count > 0 ? (
              <div className="muted" style={{ marginTop: 8 }}>
                平均每次約 {Math.round(walks.totalMinutes / walks.count)} 分鐘
                {walks.totalMeters > 0 ? ` ・ 總距離 ${formatDistance(walks.totalMeters)}` : ''}
              </div>
            ) : null}
          </div>

          <div className="card">
            <h2 className="title">本月就醫</h2>
            <div className="stat-value" style={{ fontSize: 32 }}>{vetCount}</div>
            <div className="muted">次就醫紀錄</div>
          </div>
        </>
      ) : null}
    </AppShell>
  )
}
