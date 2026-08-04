import type { RoutePoint } from '../types/database'

type Props = {
  points: RoutePoint[]
  className?: string
}

export default function WalkMap({ points, className = '' }: Props) {
  if (!points || points.length < 2) {
    return (
      <div className={`walk-map-empty ${className}`.trim()}>
        <span className="muted">路線點不足，無法顯示地圖</span>
      </div>
    )
  }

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
    <div className={`walk-map ${className}`.trim()}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="遛狗路線地圖">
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
        <span>{points.length} 點</span>
      </div>
    </div>
  )
}
