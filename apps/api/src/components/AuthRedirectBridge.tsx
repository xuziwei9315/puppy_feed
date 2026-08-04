'use client'

import { useEffect, useState } from 'react'

const frontendBase = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:5173'

function hasAuthParams() {
  const { search, hash } = window.location
  return (
    search.includes('code=') ||
    search.includes('token_hash=') ||
    search.includes('type=') ||
    hash.includes('access_token=') ||
    hash.includes('error=')
  )
}

export function AuthRedirectBridge({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<'checking' | 'redirect' | 'idle'>('checking')

  useEffect(() => {
    if (!hasAuthParams()) {
      setPhase('idle')
      return
    }
    setPhase('redirect')
    const { search, hash } = window.location
    window.location.replace(`${frontendBase}/auth/callback${search}${hash}`)
  }, [])

  if (phase === 'checking' || phase === 'redirect') {
    return (
      <main style={{ padding: 24, fontFamily: 'system-ui' }}>
        <p>正在導向 Doggo Life App…</p>
      </main>
    )
  }

  return <>{children}</>
}
