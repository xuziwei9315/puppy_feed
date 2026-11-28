import { useEffect, useRef, useState } from 'react'
import type { RoutePoint } from '../types/database'

type Props = {
  points: RoutePoint[]
  className?: string
}

/**
 * 遛狗路線：有網路時用 Leaflet + OpenStreetMap 底圖；
 * 底圖載入失敗（離線）時退回純 SVG 路線。Leaflet 用動態 import，不影響首頁載入速度。
 */
export default function WalkMap({ points, className = '' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)
  const enough = !!points && points.length >= 2

  useEffect(() => {
    if (!enough || !containerRef.current || fallback) return
    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      try {
        const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
        if (disposed || !containerRef.current) return

        const latlngs = points.map((p) => [p.lat, p.lng] as [number, number])
        const map = L.map(containerRef.current, {
          attributionControl: true,
          zoomControl: false,
          scrollWheelZoom: false
        })
        let tileErrors = 0
        const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap'
        })
        tiles.on('tileerror', () => {
          tileErrors++
          if (tileErrors >= 4 && !disposed) setFallback(true)
        })
        tiles.addTo(map)

        const line = L.polyline(latlngs, { color: '#8b5e3c', weight: 5, opacity: 0.9 }).addTo(map)
        L.circleMarker(latlngs[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#2d5a3a', fillOpacity: 1 })
          .bindTooltip('起點')
          .addTo(map)
        L.circleMarker(latlngs[latlngs.length - 1], {
          radius: 7,
          color: '#fff',
          weight: 2,
          fillColor: '#c45c3e',
          fillOpacity: 1
        })
          .bindTooltip('終點')
          .addTo(map)
        map.fitBounds(line.getBounds(), { padding: [20, 20], maxZoom: 17 })
        cleanup = () => map.remove()
      } catch {
        if (!disposed) setFallback(true)
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [points, enough, fallback])

  if (!enough) {
    return (
      <div className={`walk-map-empty ${className}`.trim()}>
        <span className="muted">路線點不足，無法顯示地圖</span>
      </div>
    )
  }

  if (!fallback) {
    return (
      <div className={`walk-map ${className}`.trim()}>
        <div ref={containerRef} className="walk-map-leaflet" role="img" aria-label="遛狗路線地圖" />
        <div className="walk-map-legend muted">
          <span>🟢 起點</span>
          <span>🔴 終點</span>
          <span>{points.length} 點</span>
        </div>
      </div>
    )
  }

  return <SvgRoute points={points} className={className} />
}

function SvgRoute({ points, className }: Props) {
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const pad = 0.00015
  const latRange = Math.max(maxLat - minLat, pad * 2)
  const lngRange = Math.max(maxLng - minLng, pad * 2)

  const toX = (lng: number) => ((lng - minLng + pad) / (lngRange + pad * 2)) * 100
  const toY = (lat: number) => 100 - ((lat - minLat + pad) / (latRange + pad * 2)) * 100

  const polyline = points.map((p) => `${toX(p.lng)},${toY(p.lat)}`).join(' ')
  const start = points[0]
  const end = points[points.length - 1]

  return (
    <div className={`walk-map ${className ?? ''}`.trim()}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="遛狗路線（離線）">
        <rect x="0" y="0" width="100" height="100" fill="rgba(234,211,187,0.35)" rx="4" />
        <polyline
          points={polyline}
          fill="none"
          stroke="rgba(139, 94, 60, 0.85)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={toX(start.lng)} cy={toY(start.lat)} r="3" fill="#2d5a3a" />
        <circle cx={toX(end.lng)} cy={toY(end.lat)} r="3" fill="#c45c3e" />
      </svg>
      <div className="walk-map-legend muted">
        <span>🟢 起點</span>
        <span>🔴 終點</span>
        <span>{points.length} 點（離線顯示）</span>
      </div>
    </div>
  )
}
