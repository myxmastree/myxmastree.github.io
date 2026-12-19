import { useEffect, useRef, useState } from 'react'
import { IconClose } from './Icons'

export function Chips({ options, value, onChange }) {
  return (
    <div className="chips">
      {Object.entries(options).map(([k, o]) => (
        <button key={k} type="button" className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="segmented">
      {Object.entries(options).map(([k, o]) => (
        <button key={k} type="button" className={'seg-btn' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Swatches({ colors, value, onChange }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          className={'swatch' + (value === c ? ' on' : '')}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}

/** Visual palette cards (tree colours, lights, baubles, scenes) */
export function PaletteGrid({ options, value, onChange, kind = 'dots' }) {
  return (
    <div className="palette-grid">
      {Object.entries(options).map(([k, o]) => {
        const list = o.colors || o.tiers || []
        const isScene = kind === 'scene'
        return (
          <button key={k} type="button" className={'pcard' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>
            {isScene ? (
              <span
                className="pcard-scene"
                style={{ background: `linear-gradient(180deg, ${o.top}, ${o.bottom})` }}
              />
            ) : list.length === 0 ? (
              <span className="pcard-off" />
            ) : (
              <span className="pcard-dots">
                {list.slice(0, 4).map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
            )}
            <span className="pcard-label">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({ label, value, onChange }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <i />
    </label>
  )
}

export function Toast({ message, onDone }) {
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => doneRef.current?.(), 2600)
    return () => clearTimeout(t)
  }, [message])
  if (!message) return null
  return (
    <div className="toast" key={message} onClick={() => doneRef.current?.()}>
      {message}
    </div>
  )
}

export function useNow(offsetMs = 0, every = 1000) {
  const [now, setNow] = useState(() => Date.now() + offsetMs)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offsetMs), every)
    setNow(Date.now() + offsetMs)
    return () => clearInterval(t)
  }, [offsetMs, every])
  return now
}

export function splitTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
}

export function Countdown({ ms }) {
  const t = splitTime(ms)
  const cell = (v, l) => (
    <div className="cd-cell">
      <b>{String(v).padStart(2, '0')}</b>
      <span>{l}</span>
    </div>
  )
  return (
    <div className="countdown">
      {cell(t.d, 'Days')}
      <span className="cd-sep">:</span>
      {cell(t.h, 'Hrs')}
      <span className="cd-sep">:</span>
      {cell(t.m, 'Min')}
      <span className="cd-sep">:</span>
      {cell(t.s, 'Sec')}
    </div>
  )
}

export function Sheet({ title, subtitle, onClose, children, footer, className = '' }) {
  return (
    <div className={'sheet ' + className}>
      <div className="sheet-head">
        <div className="sheet-grip" />
        <div className="sheet-titles">
          <h3>{title}</h3>
          {subtitle && <span className="sheet-sub">{subtitle}</span>}
        </div>
        {onClose && (
          <button className="icon-btn subtle" onClick={onClose} aria-label="Close">
            <IconClose size={18} />
          </button>
        )}
      </div>
      <div className="sheet-body">{children}</div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </div>
  )
}

export function Modal({ children, onClose, className = '' }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={'modal ' + className} onClick={(e) => e.stopPropagation()}>
        {onClose && (
          <button className="icon-btn subtle modal-x" onClick={onClose} aria-label="Close">
            <IconClose size={18} />
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
