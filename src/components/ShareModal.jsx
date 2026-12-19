import { useState } from 'react'
import { Modal, copyText } from './ui'
import { IconCheck, IconCopy, IconLock, IconShare } from './Icons'
import { shareUrl, ownerUrl } from '../lib/api'

export default function ShareModal({ id, d, name, created, onClose }) {
  const [copied, setCopied] = useState('')
  const link = shareUrl(id)
  const secret = d ? ownerUrl(id, d) : null
  const text = `🎄 I decorated my Christmas tree! Present me a gift 🎁 or leave me a letter under it:\n${link}`

  async function copy(what, value) {
    if (await copyText(value)) {
      setCopied(what)
      setTimeout(() => setCopied(''), 1800)
    }
  }
  async function nativeShare() {
    try {
      await navigator.share({ title: `${name}'s Christmas Tree`, text, url: link })
    } catch {
      /* cancelled */
    }
  }

  return (
    <Modal onClose={onClose} className="share">
      <div className="modal-icon">
        <IconShare size={22} />
      </div>
      <h2>{created ? 'Your tree is ready' : 'Share your tree'}</h2>
      <p className="muted">Send this link to friends and family so they can leave gifts and letters under your tree.</p>

      <div className="link-box">
        <span>{link.replace(/^https?:\/\//, '')}</span>
        <button type="button" className="btn small" onClick={() => copy('share', link)}>
          {copied === 'share' ? <><IconCheck size={14} /> Copied</> : <><IconCopy size={14} /> Copy</>}
        </button>
      </div>

      <div className="share-row">
        <a className="btn whatsapp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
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
        {typeof navigator !== 'undefined' && navigator.share && (
          <button type="button" className="btn ghost" onClick={nativeShare}>
            More
          </button>
        )}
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
