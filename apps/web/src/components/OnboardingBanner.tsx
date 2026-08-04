import { Link } from 'react-router-dom'
import { dismissOnboarding, loadOnboarding, onboardingProgress } from '../lib/onboarding'

type Props = {
  hasDog: boolean
}

export default function OnboardingBanner({ hasDog }: Props) {
  const state = loadOnboarding()
  if (state.dismissed) return null

  const { steps, done, total } = onboardingProgress(state, hasDog)
  if (done >= total) return null

  return (
    <div className="card onboarding-card">
      <div className="section-header">
        <h2 className="title">新手引導</h2>
        <button className="btn secondary btn-sm" onClick={dismissOnboarding}>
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
      {!hasDog ? (
        <Link to="/more/create-dog" className="btn" style={{ marginTop: 10, display: 'block', textAlign: 'center', textDecoration: 'none' }}>
          新增第一隻狗狗
        </Link>
      ) : null}
    </div>
  )
}
