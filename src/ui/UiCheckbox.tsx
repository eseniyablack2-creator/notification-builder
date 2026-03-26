import React, { useEffect, useRef } from 'react'

type Props = {
  checked: boolean
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  indeterminate?: boolean
  disabled?: boolean
  id?: string
  className?: string
  children?: React.ReactNode
}

/** Единый чекбокс: 18×18, скругление 6px, зелёная заливка и SVG-галочка при включении. */
export const UiCheckbox: React.FC<Props> = ({
  checked,
  onChange,
  indeterminate = false,
  disabled = false,
  id,
  className = '',
  children,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = Boolean(indeterminate)
  }, [indeterminate])

  return (
    <label className={`ui-checkbox ${disabled ? 'ui-checkbox--disabled' : ''} ${className}`.trim()}>
      <input
        ref={inputRef}
        id={id}
        type="checkbox"
        className="ui-checkbox-native"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      <span className={`ui-checkbox-box ${checked ? 'is-checked' : ''} ${!checked && indeterminate ? 'is-indeterminate' : ''}`} aria-hidden>
        {checked ? (
          <svg className="ui-checkbox-icon" width="20" height="20" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="0.5" y="0.5" width="17" height="17" rx="5.5" fill="#009B65" />
            <rect x="0.5" y="0.5" width="17" height="17" rx="5.5" stroke="#009B65" />
            <path d="M5.4 9.2L4 10.6L8.3 14L14 6.2L12.4 4.8L8.3 10.7L5.4 9.2Z" fill="white" />
          </svg>
        ) : indeterminate ? (
          <svg className="ui-checkbox-icon" width="20" height="20" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="0.5" y="0.5" width="17" height="17" rx="5.5" fill="#009B65" />
            <rect x="0.5" y="0.5" width="17" height="17" rx="5.5" stroke="#009B65" />
            <rect x="4" y="8" width="10" height="2" rx="1" fill="white" />
          </svg>
        ) : null}
      </span>
      {children != null && <span className="ui-checkbox-text">{children}</span>}
    </label>
  )
}
