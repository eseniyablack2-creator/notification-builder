import React, { useEffect, useRef, useState } from 'react'

export type MultiSelectOption = { value: string; label: string }

type Props = {
  values: string[]
  onChange: (values: string[]) => void
  options: MultiSelectOption[]
  className?: string
  placeholder?: string
  id?: string
  disabled?: boolean
}

/** Кастомный мультиселект в стиле `SelectField` (как селект «Роль»). */
export const MultiSelectField: React.FC<Props> = ({
  values,
  onChange,
  options,
  className = '',
  placeholder = 'Выберите…',
  id,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const selectedSet = new Set(values)

  const summary =
    values.length === 0
      ? placeholder
      : options
          .filter((o) => selectedSet.has(o.value))
          .map((o) => o.label)
          .join(', ')

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const toggle = (value: string) => {
    const next = new Set(selectedSet)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    const ordered = options.map((o) => o.value).filter((v) => next.has(v))
    onChange(ordered)
  }

  return (
    <div ref={rootRef} className={`select-field select-field--multi ${className}`.trim()}>
      <button
        id={id}
        type="button"
        className="select-field-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-multiselectable="true"
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className={`select-field-value ${values.length === 0 ? 'is-placeholder' : ''}`}>{summary}</span>
        <span className="select-field-chevron" aria-hidden />
      </button>
      {open && !disabled && (
        <div className="select-field-list" role="listbox" aria-multiselectable="true">
          {options.map((opt) => {
            const isOn = selectedSet.has(opt.value)
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isOn}
                className={`select-field-option select-field-option--multi ${isOn ? 'is-selected' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  toggle(opt.value)
                }}
              >
                <span className={`select-field-multi-tick ${isOn ? 'is-on' : ''}`} aria-hidden />
                <span className="select-field-multi-label">{opt.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
