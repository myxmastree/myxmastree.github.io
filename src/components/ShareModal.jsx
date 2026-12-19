import { useEffect, useState } from 'react'
import { Modal, copyText } from './ui'
import { IconCheck, IconCopy, IconLock, IconShare } from './Icons'
import { shareUrl, ownerUrl } from '../lib/api'
import { generateShareCard } from '../lib/shareCard'

export default function ShareModal({ id, d, name, giftCount = 0, letterCount = 0, daysLeft = 0, created, onClose }) {
  const [copied, setCopied] = useState('')
  const [card, setCard] = useState(null)
  const [sharing, setSharing] = useState(false)

  const link = shareUrl(id)
  const secret = d ? ownerUrl(id, d) : null
  const caption = `Leave me a gift on my tree, I'll open it on Dec 25! ${link}`

  useEffect(() => {
    let alive = true
    let urlToRevoke = null
    // Small delay so the WebGL canvas has rendered the latest frame
    const t = setTimeout(() => {
      generateShareCard({ name, giftCount, letterCount, daysLeft, url: link })
        .then((res) => {
          if (!alive) {
            URL.revokeObjectURL(res.dataUrl)
            return
          }
          urlToRevoke = res.dataUrl
          setCard(res)
        })
        .catch(() => {})
    }, 120)
    return () => {
      alive = false
      clearTimeout(t)
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke)
    }
  }, [name, giftCount, letterCount, daysLeft, link])

  async function copy(what, value) {
    if (await copyText(value)) {
      setCopied(what)
      setTimeout(() => setCopied(''), 1800)
    }
  }

  async function shareCardWithLink() {
    if (!card) return
    setSharing(true)
    try {
      if (navigator.canShare && navigator.canShare({ files: [card.file] })) {
        await navigator.share({
          files: [card.file],
          title: `${name}'s Christmas Tree`,
          text: caption,
        })
      } else {
        downloadCard()
      }
    } catch {
      /* user cancelled */
    } finally {
      setSharing(false)
    }
  }

  function downloadCard() {
    if (!card) return
    const a = document.createElement('a')
    a.href = card.dataUrl
    a.download = card.file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const canNativeFileShare = typeof navigator !== 'undefined' && !!card && !!navigator.canShare?.({ files: [card.file] })

  return (
    <Modal onClose={onClose} className="share">
      <h2>{created ? 'Your tree is ready' : 'Share your tree'}</h2>
      <p className="muted">Share your tree card on WhatsApp Status, Instagram, or chats with your link.</p>

      <div className="share-card-wrap">
        {card ? (
          <img src={card.dataUrl} alt={`${name}'s tree share card`} className="share-card-img" />
        ) : (
          <div className="share-card-loading">
            <div className="spinner-ring" />
            <span>Preparing card…</span>
          </div>
        )}
      </div>

      <div className="row">
        <button type="button" className="btn primary grow" disabled={!card || sharing} onClick={shareCardWithLink}>
          <IconShare size={16} />
          {!card ? 'Preparing card…' : canNativeFileShare ? 'Share card + link' : 'Save story card'}
        </button>
        {canNativeFileShare && (
          <button type="button" className="btn ghost" onClick={downloadCard}>
            Save
          </button>
        )}
      </div>

      <div className="link-box">
        <span>{link.replace(/^https?:\/\//, '')}</span>
        <button type="button" className="btn small" onClick={() => copy('share', link)}>
          {copied === 'share' ? <><IconCheck size={14} /> Copied</> : <><IconCopy size={14} /> Copy</>}
        </button>
      </div>

      <div className="share-row">
        <a className="btn whatsapp" href={`https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a
          className="btn facebook"
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}
          target="_blank"
          rel="noreferrer"
        >
          Facebook
        </a>
      </div>

      {secret && (
        <div className={'secret-box' + (created ? ' pulse' : '')}>
          <h4>
            <IconLock size={14} /> Your private link (for Dec 25)
          </h4>
          <p>
            This is the <b>only</b> key that can open your gifts on Dec 25. Save it for yourself and <b>don't share it with friends</b>.
          </p>
          <div className="row">
            <a
              className="btn whatsapp grow"
              href={`https://wa.me/?text=${encodeURIComponent(`My Christmas Tree private link (open on Dec 25 to read my gifts - do not share):\n${secret}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Save to WhatsApp
            </a>
            <button type="button" className="btn subtle-fill grow" onClick={() => copy('secret', secret)}>
              {copied === 'secret' ? <><IconCheck size={15} /> Copied!</> : <><IconCopy size={15} /> Copy</>}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
