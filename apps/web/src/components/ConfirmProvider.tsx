import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

export type ConfirmOptions = {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** 紅色按鈕：刪除、登出、移除等 */
  danger?: boolean
  /** 需要輸入這段文字才能按確認（例如刪除狗狗時輸入名字） */
  requireText?: string
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void }

/** App 內的確認視窗，取代瀏覽器原生的 confirm()／prompt()（手機上醜且會顯示網址） */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [typed, setTyped] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setTyped('')
      // 已經有視窗開著時，舊的當作取消，避免呼叫端永遠等不到結果
      setPending((prev) => {
        prev?.resolve(false)
        return { ...options, resolve }
      })
    })
  }, [])

  const close = useCallback(
    (ok: boolean) => {
      if (!pending) return
      pending.resolve(ok)
      setPending(null)
    },
    [pending]
  )

  useEffect(() => {
    if (!pending) return
    // 有輸入框才自動聚焦；不自動聚焦確認鍵，避免按 Enter 誤觸
    if (pending.requireText) inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending, close])

  const textOk = !pending?.requireText || typed.trim() === pending.requireText

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending ? (
        <div className="confirm-overlay" onClick={() => close(false)} role="presentation">
          <div
            className="confirm-sheet"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="confirm-title" className="confirm-title">
              {pending.title}
            </h2>
            {pending.message ? <p className="confirm-message">{pending.message}</p> : null}
            {pending.requireText ? (
              <input
                ref={inputRef}
                className="input"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={`輸入「${pending.requireText}」`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && textOk) close(true)
                }}
              />
            ) : null}
            <div className="confirm-actions">
              <button type="button" className="btn secondary" onClick={() => close(false)}>
                {pending.cancelLabel ?? '取消'}
              </button>
              <button
                type="button"
                className={`btn${pending.danger ? ' danger-btn' : ''}`}
                onClick={() => close(true)}
                disabled={!textOk}
              >
                {pending.confirmLabel ?? '確定'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider')
  return ctx
}
