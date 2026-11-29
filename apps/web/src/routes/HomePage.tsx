import { Link } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import AppShell from '../components/AppShell'
import DogProfileCard from '../components/DogProfileCard'
import DogSwitcher from '../components/DogSwitcher'
import OnboardingBanner from '../components/OnboardingBanner'
import ReminderBanner from '../components/ReminderBanner'
import { useConfirm } from '../components/ConfirmProvider'
import { useToast } from '../components/ToastProvider'
import { updateDogStatus } from '../lib/dogs'
import { clearWatch, requestLocationPermission, watchRoute } from '../lib/geolocation'
import {
  addQuickFeeding,
  feedingTitle,
  fetchFoodRecords,
  formatAgo,
  formatFoodTime,
  getTodayRecords,
  minutesSince,
  uploadFoodPhoto
} from '../lib/foods'
import { checkAndNotifyReminders, fetchUpcomingReminders } from '../lib/notifications'
import { markOnboarding } from '../lib/onboarding'
import { fetchMonthlyVetCount, fetchWeeklyPottyStats, fetchWeeklyWalkStats } from '../lib/stats'
import { useFamilyDog } from '../lib/useFamilyDog'
import { fetchWeeklyTrend, type TrendDay } from '../lib/trends'
import TrendCard from '../components/TrendCard'
import {
  createManualWalk,
  deleteWalk,
  endWalk,
  fetchActiveWalk,
  fetchFamilyOngoingWalks,
  formatDistance,
  routeDistanceMeters,
  startWalk,
  syncWalkRoute
} from '../lib/walks'
import type { HealthReminder } from '../lib/notifications'
import type { WeeklyPottyStats, WeeklyWalkStats } from '../lib/stats'
import type { DogStatus, FoodRecord, RoutePoint, Walk } from '../types/database'

/** 距離上次餵食多久內，再記一筆要先確認（避免家人重複餵） */
const RECENT_FEED_MINUTES = 120

export default function HomePage() {
  const { showToast } = useToast()
  const confirm = useConfirm()
  const { dogs, dog, dogId, loaded, myUserId, nameOf, switchDog, replaceDog } = useFamilyDog()

  const [todayFeeds, setTodayFeeds] = useState<FoodRecord[]>([])
  const [lastFeed, setLastFeed] = useState<FoodRecord | null>(null)
  const [reminders, setReminders] = useState<HealthReminder[]>([])
  const [pottyStats, setPottyStats] = useState<WeeklyPottyStats | null>(null)
  const [walkStats, setWalkStats] = useState<WeeklyWalkStats | null>(null)
  const [vetCount, setVetCount] = useState(0)
  const [familyWalks, setFamilyWalks] = useState<Pick<Walk, 'id' | 'user_id' | 'started_at'>[]>([])
  const [trend, setTrend] = useState<TrendDay[] | null>(null)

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
  const [showQuickFeed, setShowQuickFeed] = useState(false)
  const [feedNote, setFeedNote] = useState('')
  const [busy, setBusy] = useState(false)

  const walking = activeWalkId !== null
  const dogName = dog?.name ?? ''

  const [gpsOn, setGpsOn] = useState(false)

  const startGpsWatch = useCallback(() => {
    clearWatch(watchIdRef.current)
    watchIdRef.current = watchRoute((point) => routePointsRef.current.push(point))
    setGpsOn(watchIdRef.current !== null)
  }, [])

  const stopGpsWatch = useCallback(() => {
    clearWatch(watchIdRef.current)
    watchIdRef.current = null
    setGpsOn(false)
  }, [])

  const loadFeeds = useCallback(async (id: string) => {
    const { data } = await fetchFoodRecords(id, 30)
    const records = (data as FoodRecord[]) ?? []
    setLastFeed(records[0] ?? null)
    setTodayFeeds(getTodayRecords(records))
  }, [])

  const loadExtras = useCallback(
    async (id: string) => {
      const [r, p, w, v, fw, t] = await Promise.all([
        fetchUpcomingReminders(id, 7),
        fetchWeeklyPottyStats(id),
        fetchWeeklyWalkStats(id),
        fetchMonthlyVetCount(id),
        fetchFamilyOngoingWalks(id, myUserId),
        fetchWeeklyTrend(id)
      ])
      setTrend(t)
      setReminders(r)
      setPottyStats(p)
      setWalkStats(w)
      setVetCount(v)
      setFamilyWalks(fw)
    },
    [myUserId]
  )

  const checkActiveWalk = useCallback(
    async (id: string) => {
      const { data } = await fetchActiveWalk(id)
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
        stopGpsWatch()
      }
    },
    [startGpsWatch, stopGpsWatch]
  )

  // 換狗（或第一次載入）時才重新抓；改狀態、改資料不會重抓
  useEffect(() => {
    if (!dogId) return
    loadFeeds(dogId)
    checkActiveWalk(dogId)
  }, [dogId, loadFeeds, checkActiveWalk])

  useEffect(() => {
    if (!dogId || !myUserId) return
    loadExtras(dogId)
  }, [dogId, myUserId, loadExtras])

  useEffect(() => {
    if (!dogId || !dogName) return
    checkAndNotifyReminders(dogId, dogName)
  }, [dogId, dogName])

  // 家人可能在別支手機記了東西：切回 App 時自動刷新
  useEffect(() => {
    if (!dogId) return
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      loadFeeds(dogId)
      loadExtras(dogId)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [dogId, loadFeeds, loadExtras])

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
    if (!dog) return
    setBusy(true)
    const { data, error } = await updateDogStatus(dog.id, status)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      replaceDog(data)
      showToast('狀態已更新')
    }
  }

  async function onStartWalk() {
    if (!dog) return
    if (familyWalks.length > 0) {
      const who = nameOf(familyWalks[0].user_id)
      const ok = await confirm({
        title: `${who}正在遛${dog.name}`,
        message: '你也要開始記錄一筆遛狗嗎？',
        confirmLabel: '也要記錄'
      })
      if (!ok) return
    }
    const wantGps = await confirm({
      title: '要記錄路線嗎？',
      message: '開啟定位就能在遛狗紀錄裡看到走過的路線和距離。',
      confirmLabel: '開啟定位',
      cancelLabel: '只記時間'
    })
    setBusy(true)
    let gps = false
    if (wantGps) {
      gps = await requestLocationPermission()
      if (!gps) showToast('無法取得定位，仍會記錄時間')
    }
    const { data, error } = await startWalk(dog.id)
    setBusy(false)
    if (error || !data) {
      showToast(error?.message ?? '無法開始遛狗')
      return
    }
    setActiveWalkId(data.id)
    setStartedAt(new Date(data.started_at).getTime())
    routePointsRef.current = []
    if (gps) startGpsWatch()
    showToast('開始遛狗')
  }

  async function onEndWalk() {
    if (!activeWalkId) return
    const walkId = activeWalkId
    const elapsedMin = startedAt !== null ? Math.floor((Date.now() - startedAt) / 60000) : null
    const tooShort = elapsedMin !== null && elapsedMin < 1
    // 按「繼續遛」或點旁邊都只是關掉視窗，不會誤刪或誤結束
    const ok = await confirm(
      tooShort
        ? {
            title: '不到 1 分鐘，要取消這次遛狗嗎？',
            message: '多半是按錯了，取消就不會留下紀錄。',
            confirmLabel: '取消這次',
            cancelLabel: '繼續遛',
            danger: true
          }
        : {
            title: '結束遛狗？',
            message: elapsedMin !== null ? `已經遛了 ${elapsedMin} 分鐘。` : undefined,
            confirmLabel: '結束並儲存',
            cancelLabel: '繼續遛'
          }
    )
    if (!ok) return
    const keep = !tooShort
    setBusy(true)
    stopGpsWatch()
    const { error } = keep ? await endWalk(walkId, routePointsRef.current) : await deleteWalk(walkId)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    const meters = routeDistanceMeters(routePointsRef.current)
    setActiveWalkId(null)
    setStartedAt(null)
    routePointsRef.current = []
    if (dogId) loadExtras(dogId)
    if (!keep) {
      showToast('已取消這次遛狗')
      return
    }
    markOnboarding('triedWalk')
    showToast(meters > 0 ? `遛狗結束，走了 ${formatDistance(meters)}` : '遛狗結束，已儲存紀錄')
  }

  async function onManualWalk() {
    if (!dog || !manualStart || !manualEnd) {
      showToast('請填寫開始與結束時間')
      return
    }
    if (new Date(manualEnd) <= new Date(manualStart)) {
      showToast('結束時間必須晚於開始時間')
      return
    }
    setBusy(true)
    const { error } = await createManualWalk({
      dogId: dog.id,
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
    if (dogId) loadExtras(dogId)
    showToast('手動紀錄已新增')
  }

  /** 最近才有人餵過時先確認，避免重複餵 */
  async function confirmNotRecentlyFed() {
    if (!lastFeed || !dog) return true
    const mins = minutesSince(lastFeed.recorded_at)
    if (mins >= RECENT_FEED_MINUTES) return true
    return await confirm({
      title: `${dog.name}${formatAgo(lastFeed.recorded_at)}才吃過`,
      message: `${nameOf(lastFeed.user_id)}已經記過一筆了，確定要再記一筆嗎？`,
      confirmLabel: '再記一筆'
    })
  }

  async function onQuickFeed() {
    if (!dog) return
    setBusy(true)
    const { error } = await addQuickFeeding(dog.id, feedNote)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    setShowQuickFeed(false)
    setFeedNote('')
    await Promise.all([loadFeeds(dog.id), loadExtras(dog.id)])
    showToast('已記錄餵食')
  }

  async function onFoodPhoto(file: File) {
    if (!dog) return
    setBusy(true)
    const { data, error } = await uploadFoodPhoto(dog.id, file)
    setBusy(false)
    if (error) {
      showToast(error.message)
      return
    }
    if (data) {
      await Promise.all([loadFeeds(dog.id), loadExtras(dog.id)])
      showToast('已上傳並完成食物辨識')
    }
  }

  const mm = Math.floor(timer / 1000 / 60)
  const ss = Math.floor((timer / 1000) % 60)
  const timerText = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`

  return (
    <AppShell>
      {loaded && (!dog || (walkStats && pottyStats)) ? (
        <OnboardingBanner
          hasDog={dogs.length > 0}
          hasWalk={(walkStats?.count ?? 0) > 0}
          hasHealth={(pottyStats?.poop ?? 0) + (pottyStats?.pee ?? 0) > 0 || reminders.length > 0 || vetCount > 0}
        />
      ) : null}

      {!loaded ? null : !dog ? (
        <div className="card accented accent-feed">
          <h2 className="title title-with-icon"><span className="title-icon">🐶</span>還沒有狗狗</h2>
          <p className="muted">一個家庭共用一隻狗狗的紀錄。第一位家人先建立狗狗，其他家人用邀請碼加入。</p>
          <div style={{ height: 10 }} />
          <Link to="/more/create-dog" className="btn" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            建立我家狗狗
          </Link>
          <div style={{ height: 8 }} />
          <Link to="/more/join" className="btn secondary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>
            我有邀請碼
          </Link>
        </div>
      ) : null}

      {dog && reminders.length > 0 ? <ReminderBanner reminders={reminders} dogName={dog.name} /> : null}

      {dog ? (
        <>
          <DogSwitcher dogs={dogs} dogId={dogId} onChange={switchDog} />
          <DogProfileCard dog={dog} onUpdated={replaceDog} onStatusChange={onSetStatus} statusBusy={busy} />
        </>
      ) : null}

      {dog ? (
        <div className="card accented accent-feed">
          <div className="section-header">
            <h2 className="title title-with-icon"><span className="title-icon">🍽️</span>今日餵食</h2>
            <Link to="/foods" className="link-btn">
              餵食紀錄
            </Link>
          </div>

          <div className="feed-summary">
            <div className="stat-value">{todayFeeds.length}</div>
            <div className="muted feed-last">
              {lastFeed ? (
                <>
                  上次 {formatFoodTime(lastFeed.recorded_at)}（{formatAgo(lastFeed.recorded_at)}）・ {nameOf(lastFeed.user_id)}
                  <br />
                  {feedingTitle(lastFeed)}
                </>
              ) : (
                '今天還沒有人記錄，餵完記一筆，家人就知道吃過了！'
              )}
            </div>
          </div>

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
          <div className="row" style={{ marginTop: 10 }}>
            <button
              className="btn"
              onClick={async () => {
                if (showQuickFeed || (await confirmNotRecentlyFed())) setShowQuickFeed(!showQuickFeed)
              }}
              disabled={busy}
            >
              記一筆餵食
            </button>
            <button
              className="btn secondary"
              onClick={async () => {
                if (await confirmNotRecentlyFed()) fileInputRef.current?.click()
              }}
              disabled={busy}
            >
              拍照記錄
            </button>
          </div>
          {showQuickFeed ? (
            <div style={{ marginTop: 10 }}>
              <input
                className="input"
                value={feedNote}
                maxLength={100}
                onChange={(e) => setFeedNote(e.target.value)}
                placeholder="吃了什麼（選填，例如：乾糧一碗）"
              />
              <div style={{ height: 8 }} />
              <button className="btn" onClick={onQuickFeed} disabled={busy}>
                儲存
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {dog ? (
        <div className="card accented accent-walk">
          <div className="section-header">
            <h2 className="title title-with-icon"><span className="title-icon">🦮</span>遛狗</h2>
            <Link to="/walks" className="link-btn">
              遛狗紀錄
            </Link>
          </div>
          {familyWalks.length > 0 && !walking ? (
            <div className="family-walking">
              🦮 {nameOf(familyWalks[0].user_id)} 正在遛狗（{formatAgo(familyWalks[0].started_at).replace('前', '')}）
            </div>
          ) : null}
          {walking ? (
            <div className="timer-row">
              <div className="timer-display">{timerText}</div>
            </div>
          ) : null}
          {walking ? (
            <div className="muted" style={{ marginTop: 4 }}>
              {gpsOn ? (
                <>
                  定位追蹤中 ・ {routePointsRef.current.length} 個點
                  {routeDistanceMeters(routePointsRef.current) > 0
                    ? ` ・ ${formatDistance(routeDistanceMeters(routePointsRef.current))}`
                    : ''}
                </>
              ) : (
                '只記錄時間（未開啟定位）'
              )}
            </div>
          ) : null}
          <div className="row" style={{ marginTop: walking ? 12 : 0 }}>
            {!walking ? (
              <button className="btn" onClick={onStartWalk} disabled={busy}>
                開始遛狗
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
              <label className="muted">開始時間</label>
              <input className="input" type="datetime-local" value={manualStart} onChange={(e) => setManualStart(e.target.value)} />
              <div style={{ height: 8 }} />
              <label className="muted">結束時間</label>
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

      {dog && trend ? <TrendCard days={trend} /> : null}
    </AppShell>
  )
}
