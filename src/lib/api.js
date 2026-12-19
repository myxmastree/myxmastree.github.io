// Data layer. Uses Supabase when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// are set, otherwise falls back to a localStorage "demo" backend so the app
// can be tried instantly (demo data only lives in the current browser).

import { createClient } from '@supabase/supabase-js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY_ = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isDemo = !URL_ || !KEY_
const supabase = isDemo ? null : createClient(URL_, KEY_, { auth: { persistSession: false } })

function cleanError(e) {
  const msg = e?.message || String(e)
  if (msg.includes('tree not found')) return new Error('This tree does not exist.')
  if (msg.includes('not the owner')) return new Error('Owner key does not match this tree.')
  if (msg.includes('locked until')) return new Error('LOCKED')
  if (msg.includes('this tree is full')) return new Error('This tree is full of gifts already! 🎁')
  return new Error(msg)
}

async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw cleanError(error)
  return data
}

// ---------------------------------------------------------------------------
// Demo backend (localStorage)
// ---------------------------------------------------------------------------
const DB_KEY = 'pmag_demo_db'
const loadDb = () => {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) || { trees: {}, gifts: [] }
  } catch {
    return { trees: {}, gifts: [] }
  }
}
const saveDb = (db) => localStorage.setItem(DB_KEY, JSON.stringify(db))
const shortId = () => {
  const c = 'abcdefghijkmnpqrstuvwxyz23456789'
  let s = ''
  for (let i = 0; i < 8; i++) s += c[Math.floor(Math.random() * c.length)]
  return s
}
async function sha256hex(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
function colomboChristmas(date = new Date()) {
  // Dec 25 00:00 in Asia/Colombo (UTC+5:30) of the year the tree was created
  const yr = new Date(date.getTime() + 5.5 * 3600e3).getUTCFullYear()
  return new Date(Date.UTC(yr, 11, 24, 18, 30, 0)).toISOString()
}
const demoUnlocked = () =>
  new URLSearchParams(location.search).has('unlock') || localStorage.getItem('pmag_unlock') === '1'

const demo = {
  async createTree(name, config, publicKey, hash) {
    const db = loadDb()
    const id = shortId()
    db.trees[id] = {
      id,
      name: name.trim(),
      config,
      public_key: { kty: 'EC', crv: 'P-256', ...publicKey },
      owner_hash: hash,
      created_at: new Date().toISOString(),
      unlock_at: colomboChristmas(),
    }
    saveDb(db)
    return id
  },
  async getTree(id) {
    const db = loadDb()
    const t = db.trees[id]
    if (!t) return null
    return {
      id: t.id,
      name: t.name,
      config: t.config,
      public_key: t.public_key,
      unlock_at: demoUnlocked() ? new Date(Date.now() - 1000).toISOString() : t.unlock_at,
      now: new Date().toISOString(),
      gifts: db.gifts
        .filter((g) => g.tree_id === id)
        .map(({ id, kind, look, created_at, opened }) => ({ id, kind, look, created_at, opened: !!opened })),
    }
  },
  async sendGift(treeId, kind, look, payload) {
    const db = loadDb()
    if (!db.trees[treeId]) throw new Error('This tree does not exist.')
    const g = {
      id: crypto.randomUUID?.() || shortId() + Date.now(),
      tree_id: treeId,
      kind,
      look,
      payload,
      created_at: new Date().toISOString(),
    }
    db.gifts.push(g)
    saveDb(db)
    return { id: g.id, kind, look, created_at: g.created_at }
  },
  async getGifts(treeId, token) {
    const db = loadDb()
    const t = db.trees[treeId]
    if (!t) throw new Error('This tree does not exist.')
    if ((await sha256hex(token)) !== t.owner_hash) throw new Error('Owner key does not match this tree.')
    if (!demoUnlocked() && Date.now() < new Date(t.unlock_at).getTime()) throw new Error('LOCKED')
    return db.gifts.filter((g) => g.tree_id === treeId).map(({ id, payload }) => ({ id, payload }))
  },
  async updateTree(treeId, token, name, config) {
    const db = loadDb()
    const t = db.trees[treeId]
    if (!t || (await sha256hex(token)) !== t.owner_hash) throw new Error('Owner key does not match this tree.')
    t.name = name.trim()
    t.config = config
    saveDb(db)
    return true
  },
  async markOpened(treeId, token, giftId) {
    const db = loadDb()
    const t = db.trees[treeId]
    if (!t || (await sha256hex(token)) !== t.owner_hash) throw new Error('Owner key does not match this tree.')
    const g = db.gifts.find((x) => x.id === giftId && x.tree_id === treeId)
    if (g) g.opened = true
    saveDb(db)
    return true
  },
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export const api = isDemo
  ? demo
  : {
      createTree: (name, config, publicKey, hash) =>
        rpc('create_tree', { p_name: name, p_config: config, p_public_key: publicKey, p_owner_hash: hash }),
      getTree: (id) => rpc('get_tree', { p_id: id }),
      sendGift: (treeId, kind, look, payload) =>
        rpc('send_gift', { p_tree_id: treeId, p_kind: kind, p_look: look, p_payload: payload }),
      getGifts: (treeId, token) => rpc('get_gifts', { p_tree_id: treeId, p_token: token }),
      updateTree: (treeId, token, name, config) =>
        rpc('update_tree', { p_tree_id: treeId, p_token: token, p_name: name, p_config: config }),
      markOpened: (treeId, token, giftId) =>
        rpc('mark_opened', { p_tree_id: treeId, p_token: token, p_gift_id: giftId }),
    }

// ---------------------------------------------------------------------------
// Local owner key storage (this device)
// ---------------------------------------------------------------------------
const OWN_KEY = 'pmag_owned'
export function getOwned() {
  try {
    return JSON.parse(localStorage.getItem(OWN_KEY)) || {}
  } catch {
    return {}
  }
}
export function saveOwned(id, d, name) {
  try {
    const all = getOwned()
    all[id] = { d, name, at: all[id]?.at || Date.now() }
    localStorage.setItem(OWN_KEY, JSON.stringify(all))
  } catch {
    /* ignore storage blocked */
  }
}
export function forgetOwned(id) {
  try {
    const all = getOwned()
    delete all[id]
    localStorage.setItem(OWN_KEY, JSON.stringify(all))
  } catch {
    /* ignore storage blocked */
  }
}

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

export function shareUrl(id) {
  return `${location.origin}${BASE}/t/${id}`
}
export function ownerUrl(id, d) {
  return `${location.origin}${BASE}/t/${id}#k=${d}`
}

// ---------------------------------------------------------------------------
// Realtime channel (Broadcast only: never touches table RLS or secret payloads)
// ---------------------------------------------------------------------------
const channels = new Map()

export function subscribeTree(treeId, onPing) {
  if (isDemo) {
    const fn = (e) => {
      if (e.key === DB_KEY) onPing()
    }
    window.addEventListener('storage', fn)
    return () => window.removeEventListener('storage', fn)
  }
  const ch = supabase
    .channel(`tree:${treeId}`, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'update' }, () => onPing())
    .subscribe()
  channels.set(treeId, ch)
  return () => {
    channels.delete(treeId)
    supabase.removeChannel(ch)
  }
}

export function broadcastTree(treeId) {
  if (isDemo) return
  const existing = channels.get(treeId)
  if (existing) {
    existing.send({ type: 'broadcast', event: 'update', payload: { ts: Date.now() } })
    return
  }
  const tmp = supabase.channel(`tree:${treeId}`)
  tmp.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      tmp.send({ type: 'broadcast', event: 'update', payload: { ts: Date.now() } }).finally(() => {
        supabase.removeChannel(tmp)
      })
    }
  })
}
