import React, { useCallback, useEffect, useState } from 'react'
import Cropper, { Area, Point } from 'react-easy-crop'
import { getCroppedImg } from './canvasUtils'

type Props = {
  imageSrc: string | null
  open: boolean
  onClose: () => void
  onApply: (dataUrl: string) => void
  /** Соотношение сторон кадра, например 16/9 или 8/3 для логотипа */
  aspect?: number
  title?: string
  hint?: string
  /** false — свободнее сдвиг картинки под рамку (меньше «прилипания» к центру) */
  restrictPosition?: boolean
  objectFit?: 'contain' | 'cover' | 'horizontal-cover' | 'vertical-cover'
}

export const ImageCropModal: React.FC<Props> = ({
  imageSrc,
  open,
  onClose,
  onApply,
  aspect = 16 / 9,
  title = 'Кадрирование изображения',
  hint = 'Перетаскивайте изображение внутри области кадрирования и используйте масштаб для выбора нужной части.',
  restrictPosition = false,
  objectFit = 'contain',
}) => {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)
  const [zoomPctInput, setZoomPctInput] = useState('100')

  useEffect(() => {
    if (open && imageSrc) {
      setZoom(1)
      setZoomPctInput('100')
      setCrop({ x: 0, y: 0 })
      setCroppedAreaPixels(null)
    }
  }, [open, imageSrc, aspect])

  useEffect(() => {
    setZoomPctInput(String(Math.round(zoom * 100)))
  }, [zoom])

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels)
  }, [])

  const applyZoomPercent = (pct: number) => {
    const clamped = Math.min(400, Math.max(25, Math.round(pct)))
    setZoom(clamped / 100)
    setZoomPctInput(String(clamped))
  }

  const handleApply = async () => {
    if (!imageSrc || !croppedAreaPixels) return
    setBusy(true)
    try {
      const dataUrl = await getCroppedImg(imageSrc, croppedAreaPixels)
      onApply(dataUrl)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  if (!open || !imageSrc) return null

  return (
    <div className="crop-modal-overlay" role="dialog" aria-modal aria-labelledby="crop-modal-title">
      <div className="crop-modal">
        <div className="crop-modal-header">
          <h2 id="crop-modal-title" className="crop-modal-title">
            {title}
          </h2>
          <button type="button" className="crop-modal-close" onClick={onClose} aria-label="Закрыть">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="crop-modal-stage">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            showGrid
            minZoom={0.25}
            maxZoom={4}
            zoomWithScroll
            restrictPosition={restrictPosition}
            objectFit={objectFit}
          />
        </div>
        {hint ? <p className="crop-modal-hint">{hint}</p> : null}
        <div className="crop-modal-footer">
          <div className="crop-modal-zoom">
            <button
              type="button"
              className="crop-modal-zoom-btn"
              aria-label="Уменьшить"
              onClick={() => applyZoomPercent(Math.round(zoom * 100) - 10)}
            >
              −
            </button>
            <input
              type="range"
              className="crop-modal-zoom-slider"
              min={25}
              max={400}
              step={1}
              value={Math.round(zoom * 100)}
              onChange={(e) => applyZoomPercent(Number(e.target.value))}
            />
            <button
              type="button"
              className="crop-modal-zoom-btn"
              aria-label="Увеличить"
              onClick={() => applyZoomPercent(Math.round(zoom * 100) + 10)}
            >
              +
            </button>
            <label className="crop-modal-zoom-pct">
              <input
                type="text"
                inputMode="numeric"
                className="crop-modal-zoom-pct-input"
                value={zoomPctInput}
                onChange={(e) => setZoomPctInput(e.target.value.replace(/\D/g, '').slice(0, 3))}
                onBlur={() => applyZoomPercent(Number(zoomPctInput) || 100)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyZoomPercent(Number(zoomPctInput) || 100)
                }}
              />
              <span className="crop-modal-zoom-pct-suffix">%</span>
            </label>
          </div>
          <div className="crop-modal-actions">
            <button type="button" className="crop-modal-btn crop-modal-btn--secondary" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button type="button" className="crop-modal-btn crop-modal-btn--primary" onClick={handleApply} disabled={busy || !croppedAreaPixels}>
              {busy ? '…' : 'Применить'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** @deprecated используйте ImageCropModal */
export const HeroCropModal = ImageCropModal
