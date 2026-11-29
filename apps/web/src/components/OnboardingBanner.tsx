import { useState } from 'react'
import { Link } from 'react-router-dom'
import { dismissOnboarding, loadOnboarding, onboardingProgress } from '../lib/onboarding'

type Props = {
  hasDog: boolean
  hasWalk?: boolean
  hasHealth?: boolean
}

const STEP_LINKS: Record<string, { to: string; label: string }> = {
  dog: { to: '/more/create-dog', label: '新增第一隻狗狗' },
  health: { to: '/health', label: '去記錄健康' }
}

export default function OnboardingBanner({ hasDog, hasWalk, hasHealth }: Props) {
  const [state, setState] = useState(loadOnboarding)
  if (state.dismissed) return null

  const { steps, done, total } = onboardingProgress(state, hasDog, { walk: hasWalk, health: hasHealth })
  if (done >= total) return null

  const next = steps.find((s) => !s.done)
  const nextLink = next ? STEP_LINKS[next.id] : undefined

  function onDismiss() {
    dismissOnboarding()
    setState(loadOnboarding())
  }

  return (
    <div className="card onboarding-card accented accent-walk">
      <div className="section-header">
        <h2 className="title">新手引導</h2>
        <button className="btn secondary btn-sm" onClick={onDismiss}>
          略過
        </button>
      </div>
      <p className="muted">完成以下步驟，快速上手 Doggo Life（{done}/{total}）</p>
      <div className="onboarding-steps">
        {steps.map((step) => (
          <div key={step.id} className={`onboarding-step${step.done ? ' done' : ''}`}>
            <span className="onboarding-check">{step.done ? '✓' : '○'}</span>
            <span>{step.label}</span>
          </div>
        ))}
      </div>
      {next?.id === 'walk' ? (
        <div className="muted" style={{ marginTop: 8 }}>
          下一步：在下方「遛狗」按「開始」，或用「手動新增」補一筆紀錄。
        </div>
      ) : null}
      {nextLink ? (
        <Link
          to={nextLink.to}
          className="btn"
          style={{ marginTop: 10, display: 'block', textAlign: 'center', textDecoration: 'none' }}
        >
          {nextLink.label}
        </Link>
      ) : null}
    </div>
  )
}
