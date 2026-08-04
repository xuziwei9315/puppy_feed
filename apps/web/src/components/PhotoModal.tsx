type Props = {
  src: string
  alt?: string
  onClose: () => void
}

export default function PhotoModal({ src, alt = '照片', onClose }: Props) {
  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="關閉">
          ✕
        </button>
        <img src={src} alt={alt} className="modal-image" />
      </div>
    </div>
  )
}
