import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import Toast from './Toast'

type ToastContextValue = {
  showToast: (message: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)

  const showToast = useCallback((text: string) => {
    setMessage(text)
    setVisible(true)
    window.setTimeout(() => setVisible(false), 2000)
    window.setTimeout(() => setMessage(null), 2300)
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {message ? <Toast message={message} visible={visible} /> : null}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
