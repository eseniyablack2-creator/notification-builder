/** Центральный кроп изображения под соотношение 4:3, выход — data URL (jpeg). */
export function cropImageFileTo43DataUrl(file: File, maxWidth = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const aspect = 4 / 3
      let sw = img.naturalWidth
      let sh = img.naturalHeight
      const imgAspect = sw / sh
      let sx = 0
      let sy = 0
      if (imgAspect > aspect) {
        sw = sh * aspect
        sx = (img.naturalWidth - sw) / 2
      } else {
        sh = sw / aspect
        sy = (img.naturalHeight - sh) / 2
      }
      const dw = Math.min(maxWidth, sw)
      const dh = dw / aspect
      const canvas = document.createElement('canvas')
      canvas.width = dw
      canvas.height = dh
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('canvas'))
        return
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh)
      resolve(canvas.toDataURL('image/jpeg', 0.92))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('load'))
    }
    img.src = url
  })
}
