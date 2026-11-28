import { Link } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppShell from '../components/AppShell'
import DogProfileCard from '../components/DogProfileCard'
import OnboardingBanner from '../components/OnboardingBanner'
import { markOnboarding } from '../lib/onboarding'
import ReminderBanner from '../components/ReminderBanner'
import StatsCard from '../components/StatsCard'
import { useToast } from '../components/ToastProvider'
import { fetchMyDogs, updateDogStatus } from '../lib/dogs'
import { pickPrimaryDogId, setPrimaryDogId, primaryDogLabel } from '../lib/primaryDog'
import type { DogWithRole } from '../lib/dogs'
import { clearWatch, requestLocationPermission, watchRoute } from '../lib/geolocation'
import { fetchLatestFoodRecord, formatFoodTime, uploadFoodPhoto } from '../lib/foods'
import { checkAndNotifyReminders, fetchUpcomingReminders } from '../lib/notifications'
import { fetchPendingRequestsForOwner } from '../lib/requests'
import { fetchMonthlyVetCount, fetchWeeklyPottyStats, fetchWeeklyWalkStats } from '../lib/stats'
import {
  createManualWalk,
  endWalk,
  fetchActiveWalk,
  formatDistance,
  routeDistanceMeters,
  startWalk,
  syncWalkRoute
} from '../lib/walks'
import type { HealthReminder } from '../lib/notifications'
import type { DogStatus, FoodRecord, RoutePoint } from '../types/database'
import type { WeeklyPottyStats, WeeklyWalkStats } from '../lib/stats'

export default function HomePage() {
  const { showToast } = useToast()
  const [dogs, setDogs] = useState<DogWithRole[]>([])
  const [dogsLoaded, setDogsLoaded] = useState(false)
  const [activeDogId, setActiveDogId] = useState<string | null>(null)
  const [latestFood, setLatestFood] = useState<FoodRecord | null>(null)
  const [pendingCount, setPendingCount] = useState(0)
  const [reminders, setReminders] = useState<HealthReminder[]>([])
  const [pottyStats, setPottyStats] = useState<WeeklyPottyStats | null>(null)
  const [walkStats, setWalkStats] = useState<WeeklyWalkStats | null>(null)
  const [vetCount, setVetCount] = useState(0)

  const [activeWalkId, setActiveWalkId] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [timer, setTimer] = useState(0)
  const routePointsRef = useRef<RoutePoint[]>([])
  const watchIdRef = useRef<number | null>(null)
  const syncRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [showManual, setShowManual] = useState(false)
  const [manualStart, setManualStart] = useState('')
  const [manualEnd, setManualEnd] = useState('')
  const [manualNotes, setManualNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const activeDog = useMemo(() => dogs.find((d) => d.id === activeDogId) ?? null, [dogs, activeDogId])
  const walking = activeWalkId !== null

  const startGpsWatch = useCallback(() => {
    clearWatch(watchIdRef.current)
    watchIdRef.current = watchRoute((point) => routePointsRef.current.push(point))
  }, [])

  const loadData = useCallback(async () => {
    const [{ data: myDogs }, { data: pending }] = await Promise.all([
      fetchMyDogs(),
      fetchPendingRequestsForOwner()
    ])
    setDogs(myDogs)
    setDogsLoaded(true)
    setPendingCount(pending?.length ?? 0)
    return myDogs
  }, [])

  const loadFood = useCallback(async (dogId: string) => {
    const { data } = await fetchLatestFoodRecord(dogId)
    setLatestFood((data as FoodRecord) ?? null)
  }, [])

  const loadExtras = useCallback(async (dogId: string, dogName: string) => {
    const [r, p, w, v] = await Promise.all([
      fetchUpcomingReminders(dogId, 7),
      fetchWeeklyPottyStats(dogId),
      fetchWeeklyWalkStats(dogId),
      fetchMonthlyVetCount(dogId)
    ])
    setReminders(r)
    setPottyStats(p)
    setWalkStats(w)
    setVetCount(v)
    checkAndNotifyReminders(dogId, dogName)
  }, [])

  const checkActiveWalk = useCallback(
    async (dogId: string) => {
      const { data } = await fetchActiveWalk(dogId)
      if (data) {
        setActiveWalkId(data.id)
        setStartedAt(new Date(data.started_at).getTime())
        routePointsRef.current = (data.route_points as RoutePoint[]) ?? []
        const ok = await requestLocationPermission()
        if (ok) startGpsWatch()
      } else {
        setActiveWalkId(null)
        setStartedAt(null)
        routePointsRef.current = []
        clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
    },
    [startGpsWatch]
  )

  useEffect(() => {
    loadData().then((myDogs) => {
      if (myDogs.length > 0) {
        setActiveDogId((prev) => prev ?? pickPrimaryDogId(myDogs))
      }
    })
  }, [loadData])

  useEffect(() => {
    if (!activeDogId || !activeDog) return
    loadFood(activeDogId)
    checkActiveWalk(activeDogId)
    loadExtras(activeDogId, activeDog.name)
  }, [activeDogId, activeDog, loadFood, checkActiveWalk, loadExtras])

  useEffect(() => {
    let t: ReturnType<typeof setInterval> | null = null
    if (walking && startedAt) {
      t = setInterval(() => setTimer(Date.now() - startedAt), 250)
    } else {
      setTimer(0)
    }
    return () => {
      if (t) clearInterval(t)
    }
  }, [walking, startedAt])

  useEffect(() => {
    if (!activeWalkId || !walking) {
      if (syncRef.current) clearInterval(syncRef.current)
      syncRef.current = null
      return
    }
    syncRef.current = setInterval(() => {
      syncWalkRoute(activeWalkId, routePointsRef.current)
    }, 30000)
    return () => {
      if (syncRef.current) clearInterval(syncRef.current)
    }
  }, [activeWalkId, walking])

  useEffect(
    () => () => {
      clearWatch(watchIdRef.current)
      if (syncRef.current) clearInterval(syncRef.current)
    },
    []
  )

  async function onSetStatus(status: DogStatus) {
    if (!activeDog) return
    setBusy(true)
    const { data, error } = await updateDogStatus(activeDog.id, status)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      setDogs((prev) =>
        prev.map((d) => (d.id === data.id ? { ...data, member_role: d.member_role } : d))
      )
      showToast('狀態已更新')
    }
  }

  async function onStartWalk() {
    if (!activeDog) {
      showToast('請先選擇一隻狗狗')
      return
    }
    setBusy(true)
    const allow = confirm('要開啟定位來記錄路線嗎？')
    if (allow) {
      const ok = await requestLocationPermission()
      if (!ok) showToast('無法取得定位，仍會記錄時間')
    }
    const { data, error } = await startWalk(activeDog.id)
    setBusy(false)
    if (error || !data) {
      showToast(error?.message ?? '無法開始遛狗')
      return
    }
    setActiveWalkId(data.id)
    setStartedAt(new Date(data.started_at).getTime())
    routePointsRef.current = []
    if (allow) startGpsWatch()
    showToast('開始遛狗')
  }

  async function onEndWalk() {
    if (!activeWalkId) return
    setBusy(true)
    clearWatch(watchIdRef.current)
    watchIdRef.current = null
    const { error } = await endWalk(activeWalkId, routePointsRef.current)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    const meters = routeDistanceMeters(routePointsRef.current)
    setActiveWalkId(null)
    setStartedAt(null)
    routePointsRef.current = []
    markOnboarding('triedWalk')
    if (activeDogId && activeDog) {
      loadExtras(activeDogId, activeDog.name)
    }
    showToast(meters > 0 ? `遛狗結束，走了 ${formatDistance(meters)}` : '遛狗結束，已儲存紀錄')
  }

  async function onManualWalk() {
    if (!activeDog || !manualStart || !manualEnd) {
      showToast('請填寫開始與結束時間')
      return
    }
    if (new Date(manualEnd) <= new Date(manualStart)) {
      showToast('結束時間必須晚於開始時間')
      return
    }
    setBusy(true)
    const { error } = await createManualWalk({
      dogId: activeDog.id,
      startedAt: new Date(manualStart).toISOString(),
      endedAt: new Date(manualEnd).toISOString(),
      notes: manualNotes
    })
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setShowManual(false)
    setManualStart('')
    setManualEnd('')
    setManualNotes('')
    markOnboarding('triedWalk')
    if (activeDogId) loadExtras(activeDogId, activeDog.name)
    showToast('手動紀錄已新增')
  }

  async function onFoodPhoto(file: File) {
    if (!activeDog) return
    setBusy(true)
    const { data, error } = await uploadFoodPhoto(activeDog.id, file)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      setLatestFood(data)
      showToast('已上傳並完成食物辨識')
    }
  }

  const mm = Math.floor(timer / 1000 / 60)
  const ss = Math.floor((timer / 1000) % 60)
  const timerText = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`

  return (
    <AppShell pendingCount={pendingCount}>
      {dogsLoaded ? <OnboardingBanner hasDog={dogs.length > 0} /> : null}

      {activeDog && reminders.length > 0 ? (
        <ReminderBanner reminders={reminders} dogName={activeDog.name} />
      ) : null}

      {activeDog && pottyStats && walkStats ? (
        <StatsCard potty={pottyStats} walks={walkStats} vetCount={vetCount} />
      ) : null}

      {!dogsLoaded ? null : dogs.length > 0 ? (
        <div className="card compact-card">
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
              <option key={d.id} value={d.id}>
                {primaryDogLabel(dogs, d.id)}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="card">
          <div className="muted">你還沒有狗狗，請到「更多 → 新增狗狗」或「加入狗狗」。</div>
          <div style={{ height: 10 }} />
          <Link to="/more/create-dog" className="btn" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            立即新增狗狗
          </Link>
        </div>
      )}

      {activeDog ? (
        <DogProfileCard
          dog={activeDog}
          onUpdated={(dog) =>
            setDogs((prev) =>
              prev.map((d) => (d.id === dog.id ? { ...dog, member_role: d.member_role } : d))
            )
          }
          onStatusChange={onSetStatus}
          statusBusy={busy}
        />
      ) : null}

      {activeDog ? (
        <div className="card">
          <div className="section-header">
            <h2 className="title">遛狗</h2>
            <Link to="/walks" className="link-btn">
              遛狗紀錄
            </Link>
          </div>
          <div className="timer-row">
            <div className="timer-display">{walking ? timerText : '00:00'}</div>
          </div>
          {walking ? (
            <div className="muted" style={{ marginTop: 4 }}>
              定位追蹤中 ・ {routePointsRef.current.length} 個點
              {routeDistanceMeters(routePointsRef.current) > 0
                ? ` ・ ${formatDistance(routeDistanceMeters(routePointsRef.current))}`
                : ''}
            </div>
          ) : null}
          <div className="row" style={{ marginTop: 12 }}>
            {!walking ? (
              <button className="btn" onClick={onStartWalk} disabled={busy}>
                開始
              </button>
            ) : (
              <button className="btn" onClick={onEndWalk} disabled={busy}>
                結束
              </button>
            )}
            <button className="btn secondary" onClick={() => setShowManual(!showManual)} disabled={walking}>
              手動新增
            </button>
          </div>
          {showManual ? (
            <div style={{ marginTop: 12 }}>
              <input className="input" type="datetime-local" value={manualStart} onChange={(e) => setManualStart(e.target.value)} />
              <div style={{ height: 8 }} />
              <input className="input" type="datetime-local" value={manualEnd} onChange={(e) => setManualEnd(e.target.value)} />
              <div style={{ height: 8 }} />
              <input className="input" value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} placeholder="備註（選填）" />
              <div style={{ height: 8 }} />
              <button className="btn" onClick={onManualWalk} disabled={busy}>
                儲存
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeDog ? (
        <div className="card">
          <div className="section-header">
            <h2 className="title">每日食物紀錄</h2>
            <Link to="/foods" className="link-btn">
              查看紀錄
            </Link>
          </div>

          {latestFood ? (
            <Link to="/foods" className="food-preview">
              <span className="food-thumb">
                <img src={latestFood.image_url} alt={latestFood.recognition_label ?? '食物'} />
              </span>
              <div style={{ flex: 1 }}>
                <div className="food-label">{latestFood.recognition_label ?? '辨識中'}</div>
                <div className="muted">{latestFood.recognition_detail ?? '尚無說明'}</div>
                <div className="muted" style={{ marginTop: 4 }}>
                  {formatFoodTime(latestFood.recorded_at)}
                </div>
              </div>
            </Link>
          ) : (
            <div className="muted" style={{ marginTop: 8 }}>
              尚無食物紀錄，拍張照片開始記錄吧！
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onFoodPhoto(file)
              e.target.value = ''
            }}
          />
          <div style={{ height: 10 }} />
          <button className="btn secondary" onClick={() => fileInputRef.current?.click()} disabled={busy}>
            拍照上傳食物
          </button>
        </div>
      ) : null}
    </AppShell>
  )
}
