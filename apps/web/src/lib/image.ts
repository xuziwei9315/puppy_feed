/**
 * 手機拍的照片常常 3–8 MB，先在瀏覽器縮圖再上傳。
 * 解碼失敗（例如部分瀏覽器不支援 HEIC）時回傳原檔，交給 Storage 判斷。
 */
export async function compressImage(file: File, maxSize = 1280, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/')) return file

  let bitmap: ImageBitmap | HTMLImageElement
  try {
    bitmap = await loadImage(file)
  } catch {
    return file
  }

  const w = bitmap.width
  const h = bitmap.height
  if (!w || !h) return file
  const scale = Math.min(1, maxSize / Math.max(w, h))
  // 已經夠小且是 jpeg 就不重新編碼
  if (scale === 1 && file.type === 'image/jpeg' && file.size < 600 * 1024) return file

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  if ('close' in bitmap) bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob || blob.size >= file.size) return file

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // imageOrientation 讓 iOS 直拍照片不會轉向
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // fallback 到 <img>
    }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('無法讀取圖片'))
    }
    img.src = url
  })
}

export function fileExtension(file: File) {
  if (file.type === 'image/jpeg') return 'jpg'
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  return (file.name.split('.').pop() || 'jpg').toLowerCase()
}

export function storageErrorMessage(message: string) {
  if (/bucket not found/i.test(message)) return '尚未建立照片儲存空間，請先套用 Supabase migration'
  if (/row-level security|unauthorized|not allowed/i.test(message)) return '沒有權限上傳這隻狗狗的照片'
  if (/too large|exceeded|payload/i.test(message)) return '照片太大，請換一張（上限 5MB）'
  if (/mime|type/i.test(message)) return '不支援的圖片格式'
  return `照片上傳失敗：${message}`
}
