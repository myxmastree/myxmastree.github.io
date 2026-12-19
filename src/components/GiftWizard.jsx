import { useEffect, useState } from 'react'
import { Chips, Swatches, Sheet } from './ui'
import { IconLock } from './Icons'
import {
  GIFT_SHAPES, WRAP_COLORS, WRAP_PATTERNS, RIBBON_STYLES, RIBBON_COLORS, GIFT_ITEMS, MAX_ITEMS,
  DEFAULT_GIFT, LETTER_PAPERS, LETTER_SEALS, DEFAULT_LETTER,
} from '../lib/options'

const NAME_KEY = 'pmag_sender_name'

function ShapeIcon({ shape }) {
  if (shape === 'tall') return <span className="shape-glyph tall" />
  if (shape === 'flat') return <span className="shape-glyph flat" />
  if (shape === 'round') return <span className="shape-glyph round" />
  if (shape === 'heart') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 21s-7-4.5-9.5-8.5C.5 9.2 2.4 5 6.2 5c2.2 0 3.8 1.2 4.8 2.6C12 6.2 13.6 5 15.8 5c3.8 0 5.7 4.2 3.7 7.5C19 16.5 12 21 12 21z" />
      </svg>
    )
  }
  return <span className="shape-glyph cube" />
}

/**
 * Step-by-step sheet to build a gift or write a letter.
 */
export default function GiftWizard({ kind, ownerName, onPreview, onSend, onClose }) {
  const isLetter = kind === 'letter'
  const steps = isLetter ? ['Paper', 'Write'] : ['Box', 'Ribbon', 'Inside', 'Note']
  const [step, setStep] = useState(0)
  const [look, setLook] = useState(() => (isLetter ? { ...DEFAULT_LETTER } : { ...DEFAULT_GIFT }))
  const [items, setItems] = useState([])
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) || ''
    } catch {
      return ''
    }
  })
  const [anonymous, setAnonymous] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => onPreview?.(look), [look]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (v) => setLook((l) => ({ ...l, [k]: v }))
  const toggleItem = (id) =>
    setItems((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_ITEMS ? cur : [...cur, id]))

  const maxLen = isLetter ? 1500 : 300
  const last = step === steps.length - 1
  const canNext =
    !last ||
    ((anonymous || name.trim().length > 0) && (isLetter ? message.trim().length > 0 : items.length > 0 || message.trim().length > 0))

  async function send() {
    setBusy(true)
    setError('')
    try {
      if (!anonymous && name.trim()) {
        try {
          localStorage.setItem(NAME_KEY, name.trim())
        } catch {
          /* ignore */
        }
      }
      await onSend(look, {
        name: anonymous ? '' : name.trim().slice(0, 40),
        anonymous,
        message: message.trim().slice(0, maxLen),
        items: isLetter ? [] : items,
        sentAt: new Date().toISOString(),
      })
    } catch (e) {
      setError(e.message || 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  const footer = (
    <div className="wizard-foot">
      <div className="step-bar">
        {steps.map((s, i) => (
          <span key={s} className={i <= step ? 'on' : ''} />
        ))}
      </div>
      <div className="row">
        {step > 0 && (
          <button type="button" className="btn ghost" onClick={() => setStep(step - 1)} disabled={busy}>
            Back
          </button>
        )}
        {!last ? (
          <button type="button" className="btn primary grow" onClick={() => setStep(step + 1)}>
            Continue to {steps[step + 1]}
          </button>
        ) : (
          <button type="button" className="btn primary grow" onClick={send} disabled={!canNext || busy}>
            {busy ? 'Wrapping…' : isLetter ? 'Hang on tree' : 'Place under tree'}
          </button>
        )}
      </div>
    </div>
  )

  return (
    <Sheet
      title={isLetter ? `Letter for ${ownerName}` : `Gift for ${ownerName}`}
      subtitle={`Step ${step + 1} of ${steps.length} · ${steps[step]}`}
      onClose={busy ? undefined : onClose}
      footer={footer}
      className="wizard"
    >
      {!isLetter && step === 0 && (
        <div className="section">
          <div className="sec-label">Box shape</div>
          <div className="shape-grid">
            {Object.entries(GIFT_SHAPES).map(([k, o]) => (
              <button key={k} type="button" className={'scard' + (look.shape === k ? ' on' : '')} onClick={() => set('shape')(k)}>
                <ShapeIcon shape={k} />
                <span>{o.label}</span>
              </button>
            ))}
          </div>
          <div className="sec-label">Wrapping colour</div>
          <Swatches colors={WRAP_COLORS} value={look.color} onChange={set('color')} />
          <div className="sec-label">Pattern</div>
          <Chips options={WRAP_PATTERNS} value={look.pattern} onChange={set('pattern')} />
        </div>
      )}

      {!isLetter && step === 1 && (
        <div className="section">
          <div className="sec-label">Ribbon style</div>
          <Chips options={RIBBON_STYLES} value={look.ribbon} onChange={set('ribbon')} />
          <div className="sec-label">Ribbon colour</div>
          <Swatches colors={RIBBON_COLORS} value={look.ribbonColor} onChange={set('ribbonColor')} />
        </div>
      )}

      {!isLetter && step === 2 && (
        <div className="section">
          <div className="sec-label">
            <span>What's inside</span>
            <span className="sec-count">{items.length}/{MAX_ITEMS}</span>
          </div>
          <div className="items-grid">
            {GIFT_ITEMS.map((it) => (
              <button
                key={it.id}
                type="button"
                className={'item' + (items.includes(it.id) ? ' on' : '')}
                onClick={() => toggleItem(it.id)}
              >
                <span>{it.e}</span>
                <small>{it.label}</small>
              </button>
            ))}
          </div>
          <p className="hint-row">
            <IconLock size={14} /> Only {ownerName} can see what's inside, from Dec 25.
          </p>
        </div>
      )}

      {isLetter && step === 0 && (
        <div className="section">
          <div className="sec-label">Paper</div>
          <div className="palette-grid">
            {Object.entries(LETTER_PAPERS).map(([k, p]) => (
              <button
                key={k}
                type="button"
                className={'pcard' + (look.paper === k ? ' on' : '')}
                onClick={() => set('paper')(k)}
              >
                <span className="pcard-scene" style={{ background: p.color }} />
                <span className="pcard-label">{p.label}</span>
              </button>
            ))}
          </div>
          <div className="sec-label">Wax seal</div>
          <Swatches colors={LETTER_SEALS} value={look.seal} onChange={set('seal')} />
        </div>
      )}

      {last && (
        <div className="section">
          <label className="field">
            <span>Your name</span>
            <input
              value={anonymous ? '' : name}
              disabled={anonymous}
              maxLength={40}
              placeholder={anonymous ? 'Secret Santa' : 'Enter your name'}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="check">
            <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            <span>Send anonymously</span>
          </label>
          <label className="field">
            <span>
              {isLetter ? 'Your letter' : 'Message'} <small>{message.length}/{maxLen}</small>
            </span>
            <textarea
              className={isLetter ? 'letter-input' : ''}
              value={message}
              maxLength={maxLen}
              rows={isLetter ? 7 : 4}
              placeholder={isLetter ? `Dear ${ownerName},\n\n…` : 'Merry Christmas! (සිංහලෙන් ලියන්නත් පුළුවන්)'}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <p className="hint-row">
            <IconLock size={14} /> End-to-end encrypted. Only {ownerName} can read this on Dec 25.
          </p>
          {error && <div className="error">{error}</div>}
        </div>
      )}
    </Sheet>
  )
}
