import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Scene from '../three/Scene'
import GiftWizard from '../components/GiftWizard'
import Reveal from '../components/Reveal'
import ShareModal from '../components/ShareModal'
import TreeEditor from '../components/TreeEditor'
import { Countdown, Sheet, Toast, useNow, splitTime } from '../components/ui'
import { IconEdit, IconGift, IconList, IconLock, IconMail, IconMenu, IconPlus, IconShare, IconTree } from '../components/Icons'
import { api, broadcastTree, getOwned, saveOwned, subscribeTree, isDemo } from '../lib/api'
import { decryptWith, encryptFor, ownerToken, verifyOwnerKey, hasCrypto } from '../lib/crypto'
import { normalizeConfig, normalizeLook } from '../lib/options'

const OPENED_KEY = 'pmag_opened'
const getOpened = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPENED_KEY)) || [])
  } catch {
    return new Set()
  }
}

const saveOpened = (set) => {
  try {
    localStorage.setItem(OPENED_KEY, JSON.stringify([...set]))
  } catch {
    /* ignore storage blocked */
  }
}

export default function TreePage() {
  const { id } = useParams()
  const location = useLocation()
  const nav = useNavigate()

  const [tree, setTree] = useState(null)
  const [status, setStatus] = useState('loading')
  const [gifts, setGifts] = useState([])
  const [offset, setOffset] = useState(0)
  const [ownerD, setOwnerD] = useState(null)
  const [contents, setContents] = useState(null)
  const [sheet, setSheet] = useState(location.state?.created ? 'share' : null)
  const [created] = useState(!!location.state?.created)
  const [preview, setPreview] = useState(null)
  const [reveal, setReveal] = useState(null)
  const [toast, setToast] = useState('')
  const [highlight, setHighlight] = useState(null)
  const [sentCount, setSentCount] = useState(0)
  const [opened, setOpened] = useState(getOpened)
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')
  const [listFilter, setListFilter] = useState('all')
  const [keyInput, setKeyInput] = useState('')
  const [keyError, setKeyError] = useState('')
  const [keyBusy, setKeyBusy] = useState(false)
  const hlTimer = useRef()
  const knownIds = useRef(new Set())

  const now = useNow(offset)
  const unlockAt = tree ? new Date(tree.unlock_at).getTime() : Infinity
  const unlocked = now >= unlockAt
  const isOwner = !!ownerD
  const ownerName = tree?.name || ''

  useEffect(() => {
    let alive = true
    setStatus('loading')
    api
      .getTree(id)
      .then((t) => {
        if (!alive) return
        if (!t) return setStatus('missing')
        t.config = normalizeConfig(t.config)
        setTree(t)
        setOffset(new Date(t.now).getTime() - Date.now())
        knownIds.current = new Set(t.gifts.map((g) => g.id))
        setGifts(
          t.gifts.map((g, i) => ({
            ...g,
            look: normalizeLook(g.kind, g.look),
            opened: !!g.opened,
            delay: g.opened ? -1 : i < 40 ? 0.7 + i * 0.12 : -1,
          }))
        )
        const serverOpened = t.gifts.filter((g) => g.opened).map((g) => g.id)
        if (serverOpened.length) {
          setOpened((prev) => {
            const next = new Set(prev)
            serverOpened.forEach((gid) => next.add(gid))
            saveOpened(next)
            return next
          })
        }
        setStatus('ready')
      })
      .catch((e) => {
        if (!alive) return
        setStatus(e.message?.includes('does not exist') ? 'missing' : 'error')
      })
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    if (!tree || !hasCrypto()) return
    let alive = true
    const fromHash = (location.hash.match(/k=([\w-]+)/) || [])[1]
    const stored = getOwned()[id]?.d
    const candidate = fromHash || stored
    if (!candidate) return
    verifyOwnerKey(candidate, tree.public_key).then((ok) => {
      if (!alive) return
      if (ok) {
        setOwnerD(candidate)
        saveOwned(id, candidate, tree.name)
      } else if (fromHash) {
        setToast('That owner link is not valid for this tree.')
      }
      if (fromHash) history.replaceState(null, '', window.location.pathname + window.location.search)
    })
    return () => {
      alive = false
    }
  }, [tree?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOwner || !unlocked || !tree || contents) return
    let alive = true
    ;(async () => {
      try {
        const token = await ownerToken(ownerD)
        const rows = await api.getGifts(id, token)
        const map = {}
        await Promise.all(
          rows.map(async (r) => {
            try {
              map[r.id] = await decryptWith(ownerD, tree.public_key, r.payload)
            } catch {
              map[r.id] = null
            }
          })
        )
        if (alive) setContents(map)
      } catch (e) {
        if (alive && e.message !== 'LOCKED') setToast(e.message)
      }
    })()
    return () => {
      alive = false
    }
  }, [isOwner, unlocked, tree, ownerD, contents, id])

  // ---- live realtime sync (broadcast + gentle fallback poll) ---------------
  useEffect(() => {
    if (status !== 'ready') return
    let alive = true
    let busy = false

    async function sync() {
      if (busy || !alive || document.visibilityState === 'hidden') return
      busy = true
      try {
        const t = await api.getTree(id)
        if (!alive || !t) return
        t.config = normalizeConfig(t.config)
        setTree((prev) => (prev ? { ...prev, name: t.name, config: t.config, unlock_at: t.unlock_at } : t))
        const added = t.gifts.filter((g) => !knownIds.current.has(g.id))
        if (added.length) {
          added.forEach((g) => knownIds.current.add(g.id))
          setGifts((prev) => [
            ...prev.map((p) => {
              const latest = t.gifts.find((x) => x.id === p.id)
              return latest ? { ...p, opened: p.opened || !!latest.opened } : p
            }),
            ...added.map((g, idx) => ({
              ...g,
              look: normalizeLook(g.kind, g.look),
              opened: !!g.opened,
              delay: 0.15 + idx * 0.25,
            })),
          ])
          const first = added[0]
          setToast(added.length > 1 ? `${added.length} new surprises arrived!` : first.kind === 'letter' ? 'A new letter arrived!' : 'A new gift arrived!')
          // trigger decryption refresh for owner if already unlocked
          setContents((cur) => (cur ? null : cur))
        } else {
          // sync opened states across devices
          const serverOpened = t.gifts.filter((g) => g.opened).map((g) => g.id)
          if (serverOpened.length) {
            setGifts((prev) => prev.map((p) => (serverOpened.includes(p.id) ? { ...p, opened: true } : p)))
            setOpened((prev) => {
              let changed = false
              const next = new Set(prev)
              serverOpened.forEach((gid) => {
                if (!next.has(gid)) {
                  next.add(gid)
                  changed = true
                }
              })
              if (changed) saveOpened(next)
              return changed ? next : prev
            })
          }
        }
      } catch {
        /* ignore transient network hiccup */
      } finally {
        busy = false
      }
    }

    const unsub = subscribeTree(id, sync)
    const timer = setInterval(sync, 8000)
    const onVis = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      unsub()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [id, status])

  const flash = useCallback((gid) => {
    setHighlight(gid)
    clearTimeout(hlTimer.current)
    hlTimer.current = setTimeout(() => setHighlight(null), 700)
  }, [])

  const onItemTap = useCallback(
    (g) => {
      flash(g.id)
      if (!isOwner) {
        if (unlocked) {
          setKeyInput('')
          setKeyError('')
          setSheet('ownerHelp')
          return
        }
        setToast(g.kind === 'letter' ? `Sealed. Only ${ownerName} can read this.` : `Locked. Only ${ownerName} can open this on Dec 25.`)
        return
      }
      if (!unlocked) {
        const t = splitTime(unlockAt - now)
        setToast(`Opens on Christmas Day · ${t.d}d ${t.h}h left`)
        return
      }
      if (!contents) {
        setToast('Unwrapping… one moment')
        return
      }
      setReveal(g)
    },
    [isOwner, unlocked, contents, ownerName, unlockAt, now, flash]
  )

  async function sendGift(kind, look, content) {
    const payload = await encryptFor(tree.public_key, content)
    const row = await api.sendGift(id, kind, look, payload)
    knownIds.current.add(row.id)
    setGifts((gs) => [...gs, { ...row, look: normalizeLook(kind, row.look || look), opened: false, delay: 0.15 }])
    broadcastTree(id)
    setSheet(null)
    setPreview(null)
    setSentCount((c) => c + 1)
    setTimeout(() => setSheet('sent'), kind === 'letter' ? 1700 : 1900)
  }

  function markOpened(gid) {
    setOpened((prev) => {
      const next = new Set(prev)
      next.add(gid)
      saveOpened(next)
      return next
    })
    setGifts((gs) => gs.map((g) => (g.id === gid ? { ...g, opened: true } : g)))
    if (ownerD) {
      ownerToken(ownerD)
        .then((token) => api.markOpened(id, token, gid))
        .then(() => broadcastTree(id))
        .catch(() => {})
    }
  }

  async function saveEdit(name, config) {
    setEditBusy(true)
    setEditError('')
    try {
      await api.updateTree(id, await ownerToken(ownerD), name, config)
      setTree((t) => ({ ...t, name, config: normalizeConfig(config) }))
      saveOwned(id, ownerD, name)
      setSheet(null)
      setToast('Tree updated')
    } catch (e) {
      setEditError(e.message)
    }
    setEditBusy(false)
  }

  const counts = useMemo(
    () => ({ gifts: gifts.filter((g) => g.kind === 'gift').length, letters: gifts.filter((g) => g.kind === 'letter').length }),
    [gifts]
  )

  const sceneGifts = useMemo(
    () => gifts.map((g) => ({ ...g, opened: g.opened || opened.has(g.id) })),
    [gifts, opened]
  )

  if (status === 'loading') {
    return (
      <div className="center-screen">
        <div className="spinner-ring" />
        <p className="muted">Loading tree…</p>
      </div>
    )
  }
  if (status === 'missing' || status === 'error') {
    return (
      <div className="center-screen">
        <h2>{status === 'missing' ? "This tree doesn't exist" : 'Could not load the tree'}</h2>
        <p className="muted">
          {status === 'missing'
            ? isDemo
              ? 'Demo mode only stores trees in the browser where they were created.'
              : 'Check the link and try again.'
            : 'Please check your connection and try again.'}
        </p>
        <Link className="btn primary" to="/create">
          <IconTree size={18} /> Create your own tree
        </Link>
      </div>
    )
  }

  if (sheet === 'edit') {
    return (
      <TreeEditor
        initialName={tree.name}
        initialConfig={tree.config}
        submitLabel="Save"
        busy={editBusy}
        error={editError}
        onSubmit={saveEdit}
        onCancel={() => setSheet(null)}
      />
    )
  }

  const wizardOpen = sheet === 'gift' || sheet === 'letter'
  const unopenedList = sceneGifts.filter((g) => !g.opened)
  const unopened = unopenedList.length
  const openedCount = sceneGifts.length - unopened
  const filteredList = sceneGifts.filter((g) => {
    if (listFilter === 'unopened') return !g.opened
    if (listFilter === 'gifts') return g.kind === 'gift'
    if (listFilter === 'letters') return g.kind === 'letter'
    return true
  })

  function openNextUnopened() {
    const next = sceneGifts.find((g) => !g.opened && g.id !== reveal?.id)
    if (next) setReveal(next)
    else setReveal(null)
  }

  async function unlockWithSecret() {
    const raw = keyInput.trim()
    if (!raw || !tree) return
    const extracted = (raw.match(/k=([\w-]+)/) || [])[1] || raw
    setKeyBusy(true)
    setKeyError('')
    try {
      const ok = await verifyOwnerKey(extracted, tree.public_key)
      if (ok) {
        setOwnerD(extracted)
        saveOwned(id, extracted, tree.name)
        setSheet(null)
        setToast('Unlocked! Tap any gift or letter to open.')
      } else {
        setKeyError('That secret link does not match this tree.')
      }
    } catch {
      setKeyError('Could not verify that link. Please try again.')
    }
    setKeyBusy(false)
  }

  return (
    <div className={'stage' + (wizardOpen ? ' has-sheet' : '')}>
      <div className="canvas-wrap">
        <Scene
          config={tree.config}
          gifts={sceneGifts}
          onItemTap={onItemTap}
          highlight={highlight}
          preview={wizardOpen && preview ? { kind: sheet, look: preview } : null}
        />
      </div>

      {!wizardOpen && (
        <div className="overlay">
          <header className="topbar">
            <div className="topbar-title">
              <h1>{ownerName}'s Tree</h1>
              <div className="counts">
                <span>
                  <IconGift size={14} /> {counts.gifts}
                </span>
                <span className="counts-sep" />
                <span>
                  <IconMail size={14} /> {counts.letters}
                </span>
              </div>
            </div>
            {isOwner && (
              <button className="icon-btn" onClick={() => setSheet('menu')} aria-label="Menu">
                <IconMenu size={18} />
              </button>
            )}
          </header>

          <div className="bottom">
            {!unlocked ? (
              <div className="glass countdown-card">
                <div className="cd-label">{isOwner ? 'Unlocks in' : 'Opens on Dec 25'}</div>
                <Countdown ms={unlockAt - now} />
              </div>
            ) : (
              <div className="glass xmas-card">
                <b>Merry Christmas!</b>{' '}
                {isOwner ? (unopened ? `Tap a gift or letter to open (${unopened} left)` : 'All gifts opened') : "It's Christmas Day"}
              </div>
            )}

            {isOwner ? (
              <div className="row">
                <button className="btn primary grow" onClick={() => setSheet('share')}>
                  <IconShare size={17} /> Share tree
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    setListFilter(unlocked && unopened > 0 ? 'unopened' : 'all')
                    setSheet('list')
                  }}
                >
                  <IconList size={17} /> List{unlocked && unopened > 0 ? ` (${unopened})` : ''}
                </button>
              </div>
            ) : (
              <>
                <div className="row">
                  <button className="btn primary grow" onClick={() => setSheet('gift')}>
                    <IconGift size={17} /> Send a gift
                  </button>
                  <button className="btn secondary grow" onClick={() => setSheet('letter')}>
                    <IconMail size={17} /> Write letter
                  </button>
                </div>
                <Link to="/create" className="link-cta">
                  Create your own tree →
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {wizardOpen && (
        <GiftWizard
          key={sheet + sentCount}
          kind={sheet}
          ownerName={ownerName}
          onPreview={setPreview}
          onSend={(look, content) => sendGift(sheet, look, content)}
          onClose={() => {
            setSheet(null)
            setPreview(null)
          }}
        />
      )}

      {sheet === 'share' && (
        <ShareModal
          id={id}
          d={ownerD || getOwned()[id]?.d}
          name={ownerName}
          giftCount={counts.gifts}
          letterCount={counts.letters}
          daysLeft={Math.max(0, Math.ceil((unlockAt - now) / 86400000))}
          created={created}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'sent' && (
        <div className="modal-back" onClick={() => setSheet(null)}>
          <div className="modal sent" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon">
              <IconGift size={22} />
            </div>
            <h2>Delivered</h2>
            <p className="muted">
              Your surprise is waiting under {ownerName}'s tree. They'll be able to open it on Christmas Day.
            </p>
            <button className="btn ghost" onClick={() => setSheet(null)}>
              Send another
            </button>
            <button className="btn primary big" onClick={() => nav('/create')}>
              <IconTree size={18} /> Create your own tree
            </button>
          </div>
        </div>
      )}

      {sheet === 'menu' && (
        <div className="modal-back" onClick={() => setSheet(null)}>
          <div className="sheet menu" onClick={(e) => e.stopPropagation()}>
            <button className="menu-item" onClick={() => setSheet('share')}>
              <IconShare size={18} /> Share link &amp; secret key
            </button>
            <button className="menu-item" onClick={() => setSheet('edit')}>
              <IconEdit size={18} /> Edit tree
            </button>
            <button
              className="menu-item"
              onClick={() => {
                setListFilter(unlocked && unopened > 0 ? 'unopened' : 'all')
                setSheet('list')
              }}
            >
              <IconList size={18} /> All gifts &amp; letters
            </button>
            <button className="menu-item" onClick={() => nav('/create')}>
              <IconPlus size={18} /> Create another tree
            </button>
            <button className="menu-item muted" onClick={() => setSheet(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {sheet === 'list' && (
        <div className="modal-back" onClick={() => setSheet(null)}>
          <div onClick={(e) => e.stopPropagation()} className="list-wrap">
            <Sheet
              title={`Gifts & letters (${sceneGifts.length})`}
              subtitle={unlocked ? `${openedCount} of ${sceneGifts.length} opened` : 'Locked until Dec 25'}
              onClose={() => setSheet(null)}
            >
              {unlocked && sceneGifts.length > 0 && (
                <div className="list-progress">
                  <div className="list-progress-bar">
                    <span style={{ width: `${Math.round((openedCount / sceneGifts.length) * 100)}%` }} />
                  </div>
                </div>
              )}

              <div className="list-filters">
                {[
                  { id: 'all', label: `All (${sceneGifts.length})` },
                  ...(unlocked ? [{ id: 'unopened', label: `Unopened (${unopened})` }] : []),
                  { id: 'gifts', label: `Gifts (${counts.gifts})` },
                  { id: 'letters', label: `Letters (${counts.letters})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={'chip' + (listFilter === f.id ? ' on' : '')}
                    onClick={() => setListFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredList.length === 0 ? (
                <p className="muted center list-empty">
                  {listFilter === 'unopened'
                    ? 'You have opened everything!'
                    : sceneGifts.length === 0
                    ? 'No gifts yet. Share your link to collect some.'
                    : 'Nothing in this filter.'}
                </p>
              ) : (
                <ul className="gift-list">
                  {filteredList.map((g) => {
                    const idx = sceneGifts.findIndex((x) => x.id === g.id)
                    const c = contents?.[g.id]
                    const fromName = c ? (c.anonymous || !c.name ? 'Secret Santa' : c.name) : null
                    return (
                      <li key={g.id}>
                        <button
                          onClick={() => {
                            setSheet(null)
                            onItemTap(g)
                          }}
                        >
                          <span
                            className="gl-icon"
                            style={{
                              background: g.kind === 'gift' ? g.look.color : '#f3ead7',
                              color: g.kind === 'gift' ? '#fff' : '#5b3a1e',
                            }}
                          >
                            {g.kind === 'gift' ? <IconGift size={18} /> : <IconMail size={18} />}
                          </span>
                          <span className="gl-text">
                            <b>{fromName || (g.kind === 'gift' ? `Gift #${idx + 1}` : `Letter #${idx + 1}`)}</b>
                            <small>{unlocked ? (g.opened ? 'Opened' : 'Tap to open') : 'Sealed until Dec 25'}</small>
                          </span>
                          {unlocked && !g.opened && <span className="gl-new">NEW</span>}
                          {unlocked && g.opened && <span className="gl-done">Opened</span>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Sheet>
          </div>
        </div>
      )}

      {sheet === 'ownerHelp' && (
        <div className="modal-back" onClick={() => setSheet(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon">
              <IconLock size={20} />
            </div>
            <h2>Only {ownerName} can open this</h2>
            <p className="muted">
              If this is your tree, open it using your private secret link (or open it in the same browser where you created it).
            </p>
            <label className="field">
              <span>Paste your secret link</span>
              <input
                value={keyInput}
                placeholder="https://myxmastree.github.io/t/..."
                onChange={(e) => {
                  setKeyInput(e.target.value)
                  setKeyError('')
                }}
              />
            </label>
            {keyError && <div className="error">{keyError}</div>}
            <div className="row">
              <button type="button" className="btn ghost grow" onClick={() => setSheet(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn primary grow"
                disabled={!keyInput.trim() || keyBusy}
                onClick={unlockWithSecret}
              >
                {keyBusy ? 'Checking…' : 'Unlock tree'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reveal && (
        <Reveal
          key={reveal.id}
          item={reveal}
          content={contents?.[reveal.id]}
          alreadyOpened={opened.has(reveal.id) || !!reveal.opened}
          remainingCount={sceneGifts.filter((g) => !g.opened && g.id !== reveal.id).length}
          onNext={openNextUnopened}
          onClose={() => setReveal(null)}
          onOpened={markOpened}
        />
      )}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  )
}
