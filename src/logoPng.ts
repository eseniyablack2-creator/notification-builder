/**
 * Вписывает изображение в прямоугольник aspectW:aspectH (contain), фон белый.
 * Для SVG без ручного кадрирования — те же пропорции, что и у логотипа в письме (например 8:3).
 */
export async function fitImageToAspectContainDataUrl(
  dataUrl: string,
  aspectW: number,
  aspectH: number,
  canvasW = 800,
): Promise<string | null> {
  if (!dataUrl?.trim()) return null
  const canvasH = Math.max(1, Math.round((canvasW * aspectH) / aspectW))
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const w0 = img.naturalWidth || 120
        const h0 = img.naturalHeight || 40
        const canvas = document.createElement('canvas')
        canvas.width = canvasW
        canvas.height = canvasH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvasW, canvasH)
        const scale = Math.min(canvasW / w0, canvasH / h0)
        const dw = Math.max(1, Math.round(w0 * scale))
        const dh = Math.max(1, Math.round(h0 * scale))
        const dx = Math.round((canvasW - dw) / 2)
        const dy = Math.round((canvasH - dh) / 2)
        ctx.drawImage(img, dx, dy, dw, dh)
        resolve(canvas.toDataURL('image/png', 0.92))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

/** Растеризация любого поддерживаемого data URL (png, jpeg, svg) в PNG-блоб для logo.png в ZIP. */
export async function dataUrlToPngBlob(dataUrl: string, maxSide = 800): Promise<Blob | null> {
  if (!dataUrl?.trim()) return null
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const w0 = img.naturalWidth || 120
        const h0 = img.naturalHeight || 40
        let dw = w0
        let dh = h0
        const m = Math.max(dw, dh)
        if (m > maxSide) {
          const s = maxSide / m
          dw = Math.max(1, Math.round(dw * s))
          dh = Math.max(1, Math.round(dh * s))
        }
        const canvas = document.createElement('canvas')
        canvas.width = dw
        canvas.height = dh
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, dw, dh)
        ctx.drawImage(img, 0, 0, dw, dh)
        canvas.toBlob((b) => resolve(b), 'image/png', 0.92)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

/** Загрузка дефолтного логотипа из public/logo.svg как data URL. */
export async function fetchDefaultLogoDataUrl(): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}logo.svg`)
  if (!res.ok) return ''
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read logo.svg'))
    reader.readAsDataURL(blob)
  })
}
