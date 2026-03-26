import React, { useEffect, useRef, useState } from 'react'
import { BUTTON_PRESETS, type ButtonPresetLike } from '../buttonPresets'
import type { StoredCustomButtonPreset } from '../customButtonPresetsStorage'

type Props = {
  value: string
  customPresets: StoredCustomButtonPreset[]
  /** Выбор встроенного или своего пресета — сразу подставляет href и тексты в кнопку */
  onApplyPreset: (preset: ButtonPresetLike) => void
  onSaveCustomPreset: (preset: StoredCustomButtonPreset, mode: 'create' | 'edit') => void
  onDeleteCustomPreset: (id: string) => void
  randomId: () => string
}

type PanelMode = 'list' | 'form'

const emptyForm = () => ({ name: '', href: '[[MyUrl]]', textRu: 'Кнопка' })

export function EditablePresetSelect({
  value,
  customPresets,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  randomId,
}: Props) {
  const [open, setOpen] = useState(false)
  const [panelMode, setPanelMode] = useState<PanelMode>('list')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const rootRef = useRef<HTMLDivElement | null>(null)

  const allKnown = [...BUTTON_PRESETS, ...customPresets] as ButtonPresetLike[]
  const selected = allKnown.find((o) => o.id === value)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setPanelMode('list')
        setEditingId(null)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm())
    setPanelMode('form')
  }

  const openEdit = (p: StoredCustomButtonPreset, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingId(p.id)
    setForm({ name: p.name, href: p.href, textRu: p.text.ru })
    setPanelMode('form')
  }

  const saveForm = () => {
    const name = form.name.trim()
    const href = form.href.trim()
    const ru = form.textRu.trim() || 'Кнопка'
    if (!name || !href) {
      window.alert('Укажите название и href.')
      return
    }
    const text = { ru, en: ru, ar: ru, be: ru }
    if (editingId) {
      const updated: StoredCustomButtonPreset = { id: editingId, name, href, text }
      onSaveCustomPreset(updated, 'edit')
      onApplyPreset(updated)
    } else {
      const id = `custom-${randomId()}`
      const created: StoredCustomButtonPreset = { id, name, href, text }
      onSaveCustomPreset(created, 'create')
      onApplyPreset(created)
    }
    setPanelMode('list')
    setEditingId(null)
    setOpen(false)
  }

  const cancelForm = () => {
    setPanelMode('list')
    setEditingId(null)
  }

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm('Удалить этот пресет? Кнопки с ним переключатся на «Профиль».')) return
    onDeleteCustomPreset(id)
    if (value === id) onApplyPreset(BUTTON_PRESETS[0])
    setOpen(false)
  }

  return (
    <div ref={rootRef} className="select-field editable-preset-select">
      <button
        type="button"
        className="select-field-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o)
          if (!open) {
            setPanelMode('list')
            setEditingId(null)
          }
        }}
      >
        <span className={`select-field-value${!selected ? ' is-placeholder' : ''}`}>{selected?.name ?? 'Выберите пресет'}</span>
        <span className="select-field-chevron" aria-hidden />
      </button>
      {open && (
        <div className="select-field-list editable-preset-select-list" role="listbox">
          {panelMode === 'form' ? (
            <div className="editable-preset-form" onMouseDown={(e) => e.stopPropagation()}>
              <div className="editable-preset-form-title">{editingId ? 'Редактировать пресет' : 'Новый пресет'}</div>
              <label className="editable-preset-form-label">Название</label>
              <input
                className="editable-preset-form-input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Страница бонусов"
              />
              <label className="editable-preset-form-label">Href</label>
              <input
                className="editable-preset-form-input"
                value={form.href}
                onChange={(e) => setForm((f) => ({ ...f, href: e.target.value }))}
                placeholder="[[BonusPageUrl]]"
              />
              <label className="editable-preset-form-label">Текст кнопки (ru)</label>
              <input
                className="editable-preset-form-input"
                value={form.textRu}
                onChange={(e) => setForm((f) => ({ ...f, textRu: e.target.value }))}
                placeholder="Перейти"
              />
              <div className="editable-preset-form-actions">
                <button type="button" className="ghost-btn ghost-btn--small" onClick={cancelForm}>
                  Отмена
                </button>
                <button type="button" className="mini-btn" onClick={saveForm}>
                  Сохранить
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="editable-preset-options-scroll">
                <div className="editable-preset-group-label">Стандартные</div>
                {BUTTON_PRESETS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    className={`select-field-option ${opt.id === value ? 'active' : ''}`}
                    onClick={() => {
                      onApplyPreset(opt)
                      setOpen(false)
                    }}
                  >
                    {opt.name}
                  </button>
                ))}
                <div className="editable-preset-group-label">Свои (в этом браузере)</div>
                {customPresets.length === 0 ? (
                  <div className="editable-preset-empty">Пока нет — «Создать пресет…»</div>
                ) : (
                  customPresets.map((p) => (
                    <div key={p.id} className={`editable-preset-custom-row ${p.id === value ? 'active' : ''}`}>
                      <button
                        type="button"
                        className="editable-preset-custom-select"
                        role="option"
                        onClick={() => {
                          onApplyPreset(p)
                          setOpen(false)
                        }}
                      >
                        {p.name}
                      </button>
                      <div className="editable-preset-custom-actions">
                        <button type="button" className="editable-preset-icon-btn" title="Изменить" onClick={(e) => openEdit(p, e)}>
                          ✎
                        </button>
                        <button
                          type="button"
                          className="editable-preset-icon-btn editable-preset-icon-btn--danger"
                          title="Удалить"
                          onClick={(e) => handleDelete(p.id, e)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <button type="button" className="select-field-option editable-preset-create" onClick={openCreate}>
                + Создать пресет…
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
