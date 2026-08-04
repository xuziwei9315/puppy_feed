export function accountToEmail(account: string) {
  const trimmed = account.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  return `${trimmed}@doggo.local`
}

export function generateCaptchaCode(length = 4) {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += String(Math.floor(Math.random() * 10))
  }
  return code
}

export function drawCaptcha(canvas: HTMLCanvasElement, code: string) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const w = canvas.width
  const h = canvas.height

  ctx.clearRect(0, 0, w, h)

  const gradient = ctx.createLinearGradient(0, 0, w, h)
  gradient.addColorStop(0, '#fffaf4')
  gradient.addColorStop(1, '#ead3bb')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)

  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = `rgba(139, 94, 60, ${0.15 + Math.random() * 0.2})`
    ctx.beginPath()
    ctx.moveTo(Math.random() * w, Math.random() * h)
    ctx.lineTo(Math.random() * w, Math.random() * h)
    ctx.stroke()
  }

  const chars = code.split('')
  const spacing = w / (chars.length + 1)
  chars.forEach((ch, i) => {
    const x = spacing * (i + 1)
    const y = h / 2 + (Math.random() * 10 - 5)
    const angle = (Math.random() - 0.5) * 0.5
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.font = `bold ${28 + Math.floor(Math.random() * 6)}px sans-serif`
    ctx.fillStyle = `rgba(${80 + Math.random() * 60}, ${50 + Math.random() * 40}, ${30 + Math.random() * 30}, 0.9)`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  })

  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(139, 94, 60, ${Math.random() * 0.3})`
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2)
  }
}
