import { useCallback, useEffect, useRef, useState } from 'react'
import { drawCaptcha, generateCaptchaCode } from '../lib/captcha'

type Props = {
  value: string
  onChange: (value: string) => void
  onCodeChange?: (code: string) => void
}

export default function CaptchaChallenge({ value, onChange, onCodeChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [code, setCode] = useState(() => generateCaptchaCode())

  const refresh = useCallback(() => {
    const next = generateCaptchaCode()
    setCode(next)
    onChange('')
    onCodeChange?.(next)
  }, [onChange, onCodeChange])

  useEffect(() => {
    onCodeChange?.(code)
  }, [code, onCodeChange])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) drawCaptcha(canvas, code)
  }, [code])

  return (
    <div className="captcha-box">
      <div className="captcha-image-row">
        <canvas ref={canvasRef} className="captcha-canvas" width={160} height={52} aria-label="驗證碼圖片" />
        <button type="button" className="btn secondary btn-sm captcha-refresh" onClick={refresh} aria-label="換一張驗證碼">
          換一張
        </button>
      </div>
      <input
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        inputMode="numeric"
        placeholder="請輸入圖片中的數字"
        autoComplete="off"
      />
    </div>
  )
}
