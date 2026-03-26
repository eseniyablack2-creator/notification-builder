import React, { useEffect, useRef, useState } from 'react'

type Option = { value: string; label: string }

type Props = {
  value: string
  onChange: (value: string) => void
  options: Option[]
  className?: string
  placeholder?: string
  id?: string
  /** Короткий список без прокрутки (как у «Роль», но без max-height) */
  listCompact?: boolean
}

export const SelectField: React.FC<Props> = ({
  value,
  onChange,
  options,
  className = '',
  placeholder = 'Выберите…',
  id,
  listCompact,
}) => {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  return (
    <div ref={rootRef} className={`select-field ${className}`.trim()} id={id}>
      <button
        type="button"
        className="select-field-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="select-field-value">{selected?.label ?? placeholder}</span>
        <span className="select-field-chevron" aria-hidden />
      </button>
      {open && (
        <div className={`select-field-list${listCompact ? ' select-field-list--compact' : ''}`.trim()} role="listbox">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              className={`select-field-option ${opt.value === value ? 'active' : ''}`}
              onClick={() => {
                onChange(opt.value)
                setOpen(false)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
