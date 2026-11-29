import type { ReactNode } from 'react'

type Props = {
  /** 左側：時間或小圖示 */
  lead: ReactNode
  title: ReactNode
  sub?: ReactNode
  /** 右側附加：照片縮圖、時長等 */
  trail?: ReactNode
  open: boolean
  /** 沒有權限編輯時不給點 */
  editable?: boolean
  onToggle: () => void
  /** 展開後的編輯區 */
  children?: ReactNode
}

/** 所有紀錄共用的清單列：點一下展開編輯區，不再每列擠一排按鈕 */
export default function RecordRow({ lead, title, sub, trail, open, editable = true, onToggle, children }: Props) {
  return (
    <div className={`rec-row${open ? ' open' : ''}`}>
      <button
        type="button"
        className="rec-head"
        onClick={editable ? onToggle : undefined}
        aria-expanded={editable ? open : undefined}
        disabled={!editable && !open}
      >
        <span className="rec-lead">{lead}</span>
        <span className="rec-main">
          <span className="rec-title">{title}</span>
          {sub ? <span className="rec-sub">{sub}</span> : null}
        </span>
        {trail ? <span className="rec-trail">{trail}</span> : null}
        {editable ? (
          <span className="rec-chevron" aria-hidden>
            ›
          </span>
        ) : null}
      </button>
      {open && children ? <div className="rec-editor">{children}</div> : null}
    </div>
  )
}

/** 編輯區底部的「儲存 / 刪除」 */
export function RecordActions({
  busy,
  onSave,
  onDelete,
  saveLabel = '儲存'
}: {
  busy?: boolean
  onSave?: () => void
  onDelete?: () => void
  saveLabel?: string
}) {
  return (
    <div className="rec-actions">
      {onDelete ? (
        <button type="button" className="rec-delete" onClick={onDelete} disabled={busy}>
          刪除
        </button>
      ) : (
        <span />
      )}
      {onSave ? (
        <button type="button" className="btn btn-sm" onClick={onSave} disabled={busy}>
          {saveLabel}
        </button>
      ) : null}
    </div>
  )
}
