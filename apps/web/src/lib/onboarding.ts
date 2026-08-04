const ONBOARDING_KEY = 'doggo_onboarding_v1'

export type OnboardingState = {
  dismissed: boolean
  createdDog: boolean
  triedWalk: boolean
  triedHealth: boolean
}

const DEFAULT: OnboardingState = {
  dismissed: false,
  createdDog: false,
  triedWalk: false,
  triedHealth: false
}

export function loadOnboarding(): OnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY)
    return raw ? { ...DEFAULT, ...(JSON.parse(raw) as Partial<OnboardingState>) } : { ...DEFAULT }
  } catch {
    return { ...DEFAULT }
  }
}

export function saveOnboarding(state: OnboardingState) {
  localStorage.setItem(ONBOARDING_KEY, JSON.stringify(state))
}

export function markOnboarding(field: keyof Omit<OnboardingState, 'dismissed'>) {
  const s = loadOnboarding()
  s[field] = true
  saveOnboarding(s)
}

export function dismissOnboarding() {
  const s = loadOnboarding()
  s.dismissed = true
  saveOnboarding(s)
}

export function onboardingProgress(state: OnboardingState, hasDog: boolean) {
  const steps = [
    { id: 'dog', label: '新增或加入狗狗', done: hasDog || state.createdDog },
    { id: 'walk', label: '記錄一次遛狗', done: state.triedWalk },
    { id: 'health', label: '記錄健康資訊', done: state.triedHealth }
  ]
  const done = steps.filter((s) => s.done).length
  return { steps, done, total: steps.length }
}
