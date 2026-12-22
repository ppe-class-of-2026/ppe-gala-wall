import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { Photo, uploadUrl, usePhotos, useSettings } from '../lib/supabase'
import { Backdrop, Crest, TitleScreen } from '../lib/ui'

function Slideshow({ photos, interval }: { photos: Photo[]; interval: number }) {
  const seen = useRef(new Set<string>())
  const [cur, setCur] = useState<Photo | null>(null)
  const pick = () => {
    if (!photos.length) return setCur(null)
    let c = photos.filter(p => !seen.current.has(p.id)) // newest unseen first
    if (!c.length) { seen.current.clear(); c = photos.length > 1 ? photos.filter(p => p.id !== cur?.id) : photos }
    seen.current.add(c[0].id); setCur(c[0])
  }
  const ref = useRef(pick); ref.current = pick
  useEffect(() => { ref.current(); const t = setInterval(() => ref.current(), interval * 1000); return () => clearInterval(t) }, [interval, photos.length === 0])
  if (!cur) return null
  const hasText = !!(cur.guest_name || cur.social || cur.caption)
  return (
    <AnimatePresence>
      <motion.div key={cur.id} className={`absolute inset-0 flex items-center px-[7vw] pt-[9vh] pb-[5vh] ${hasText ? 'gap-[5vw]' : 'justify-center'}`}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1 }}>
        <img src={cur.image_url} alt="" className={`flex-none rounded-3xl object-contain shadow-2xl ${hasText ? 'max-w-[46vw] max-h-[78vh]' : 'max-w-[80vw] max-h-[80vh]'}`} />
        {hasText && (
          <div className="flex-1 min-w-0 text-white" style={{ textShadow: '0 2px 28px rgba(0,0,0,.6)' }}>
            {cur.guest_name && <p className="font-sans font-bold text-[4.2vw] leading-tight break-words">{cur.guest_name}</p>}
            {cur.social && <p className="font-sans font-bold text-[3.4vw] leading-tight mt-[1vw] break-words">{cur.social}</p>}
            {cur.caption && <p className="font-sans font-light text-[2.6vw] leading-snug mt-[3vw] text-white/90 line-clamp-5 break-words">{cur.caption}</p>}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}

// Mosaic: photos keep their real proportions, show name/IG/caption, drift slowly across the screen,
// and get smaller as more photos arrive (1 photo = very large, many photos = small tiles).
type Tile = { id: string; photo: Photo }
type P = { x: number; y: number; vx: number; rot: number; ph: number; sp: number }
const CAP = 20
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const mkPos = (x: number, y: number): P => ({ x, y, vx: rnd(22, 38), rot: rnd(-3, 3), ph: rnd(0, 6.28), sp: rnd(0.4, 0.8) })

function Mosaic({ photos }: { photos: Photo[] }) {
  const [vp, setVp] = useState({ w: innerWidth, h: innerHeight })
  const [tiles, setTiles] = useState<Tile[]>([])
  const pos = useRef(new Map<string, P>())
  const els = useRef(new Map<string, HTMLDivElement>())
  const known = useRef(new Set<string>())
  const queue = useRef<Photo[]>([])
  const cursor = useRef(0)
  const nextId = useRef(0)
  const photosRef = useRef(photos); photosRef.current = photos
  const tilesRef = useRef(tiles); tilesRef.current = tiles
  const vpRef = useRef(vp); vpRef.current = vp

  useEffect(() => { const r = () => setVp({ w: innerWidth, h: innerHeight }); addEventListener('resize', r); return () => removeEventListener('resize', r) }, [])

  const pickNext = (exclude: Set<string>): Photo | null => {
    while (queue.current.length) {
      const q = queue.current.shift()!
      if (photosRef.current.some(p => p.id === q.id) && !exclude.has(q.id)) return q
    }
    const list = photosRef.current
    for (let i = 0; i < list.length; i++) {
      const p = list[(cursor.current + i) % list.length]
      if (!exclude.has(p.id)) { cursor.current = (cursor.current + i + 1) % list.length; return p }
    }
    return null
  }

  const place = (ids: string[], grid: boolean) => {
    const { w: W, h: H } = vpRef.current, top = H * 0.1, Hs = H * 0.88
    if (grid) {
      const n = ids.length, cols = Math.max(1, Math.ceil(Math.sqrt((n * W) / Hs))), rows = Math.ceil(n / cols)
      const cw = W / cols, ch = Hs / rows
      ids.slice().sort(() => Math.random() - 0.5).forEach((id, i) =>
        pos.current.set(id, mkPos((i % cols) * cw + rnd(-0.1, 0.3) * cw, top + Math.floor(i / cols) * ch + rnd(0, 0.3) * ch)))
    } else ids.forEach(id => pos.current.set(id, mkPos(W + 40, top + rnd(0, Hs * 0.6))))
  }

  // keep tiles in sync with the photo list (new uploads join, deleted ones leave)
  useEffect(() => {
    const ids = new Set(photos.map(p => p.id))
    const prev = tilesRef.current
    const shown = new Set(prev.filter(t => ids.has(t.photo.id)).map(t => t.photo.id))
    let next = prev.flatMap(t => {
      if (ids.has(t.photo.id)) return [t]
      const np = pickNext(shown); if (!np) return []
      shown.add(np.id); return [{ ...t, photo: np }]
    })
    const first = known.current.size === 0
    const created: string[] = []
    for (const p of photos.filter(p => !known.current.has(p.id))) {
      known.current.add(p.id)
      if (next.length < CAP && !shown.has(p.id)) {
        const id = 't' + nextId.current++
        created.push(id); shown.add(p.id); next = [...next, { id, photo: p }]
      } else if (!first) queue.current.push(p)
    }
    if (created.length) place(created, prev.length === 0)
    setTiles(next)
  }, [photos])

  // animation loop: slow drift to the left; with 1-2 photos they stay centred and just float
  useEffect(() => {
    let raf = 0, last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const { w: W, h: H } = vpRef.current, top = H * 0.1, Hs = H * 0.88
      const list = tilesRef.current, n = list.length, wrapped: string[] = []
      list.forEach((t, i) => {
        const p = pos.current.get(t.id), el = els.current.get(t.id)
        if (!p || !el) return
        const w = el.offsetWidth, h = el.offsetHeight
        if (n < 3) {
          const [sx, sy] = n === 1 ? [0.5, 0.55] : i === 0 ? [0.3, 0.55] : [0.7, 0.58]
          const k = Math.min(1, dt * 2.5)
          p.x += (sx * W - w / 2 - p.x) * k; p.y += (sy * H - h / 2 - p.y) * k
        } else {
          p.x -= p.vx * (W / 1920) * dt
          if (p.x + w < -30) { p.x = W + 30 + rnd(0, 80); p.y = top + rnd(0, Math.max(0, Hs - h)); wrapped.push(t.id) }
        }
        p.ph += dt * p.sp
        el.style.transform = `translate3d(${p.x}px,${p.y + Math.sin(p.ph) * 8}px,0) rotate(${p.rot}deg)`
      })
      if (wrapped.length) {
        const shown = new Set(tilesRef.current.map(t => t.photo.id))
        const repl = new Map<string, Photo>()
        wrapped.forEach(id => { const np = pickNext(shown); if (np) { shown.add(np.id); repl.set(id, np) } })
        if (repl.size) setTiles(prev => prev.map(t => (repl.has(t.id) ? { ...t, photo: repl.get(t.id)! } : t)))
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // tile size shrinks as the number of tiles grows
  const N = Math.max(1, tiles.length)
  const A = (0.5 * vp.w * vp.h * 0.88) / N
  const bw = Math.min(Math.sqrt(A * 1.25), vp.w * 0.55)
  const bh = Math.min(Math.sqrt(A * 0.95), vp.h * 0.55)
  const fs = Math.max(10, Math.min(34, bw * 0.055))
  const showText = bw > 140
  const tr = (id: string) => { const p = pos.current.get(id); return p ? `translate3d(${p.x}px,${p.y}px,0) rotate(${p.rot}deg)` : undefined }

  return (
    <div className="absolute inset-0 overflow-hidden">
      {tiles.map(t => (
        <div key={t.id} ref={el => { if (el) els.current.set(t.id, el); else els.current.delete(t.id) }}
          className="absolute left-0 top-0 will-change-transform" style={{ transform: tr(t.id), fontSize: fs, transition: 'font-size .9s ease' }}>
          <img key={t.photo.id} src={t.photo.image_url} alt="" className="block rounded-2xl border border-white/25 shadow-2xl tile-in"
            style={{ maxWidth: bw, maxHeight: bh, transition: 'max-width .9s ease, max-height .9s ease' }} />
          {showText && (t.photo.guest_name || t.photo.social || t.photo.caption) && (
            <div key={'c' + t.photo.id} className="tile-in mt-[.5em] text-white" style={{ width: 0, minWidth: '100%', textShadow: '0 1px 14px rgba(0,0,0,.75)' }}>
              {t.photo.guest_name && <p className="font-sans font-bold leading-tight truncate" style={{ fontSize: '1.5em' }}>{t.photo.guest_name}</p>}
              {t.photo.social && <p className="font-sans font-bold leading-tight truncate" style={{ fontSize: '1.15em' }}>{t.photo.social}</p>}
              {t.photo.caption && <p className="font-sans font-light leading-snug line-clamp-2 text-white/90" style={{ fontSize: '1em' }}>{t.photo.caption}</p>}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default function Wall() {
  const s = useSettings()
  const { photos, connected } = usePhotos(false)
  const [phase, setPhase] = useState<'slideshow' | 'mosaic'>('slideshow')
  useEffect(() => {
    if (s.display_mode !== 'auto') return
    const t = setTimeout(() => setPhase(p => (p === 'slideshow' ? 'mosaic' : 'slideshow')), phase === 'slideshow' ? 60000 : 30000)
    return () => clearTimeout(t)
  }, [s.display_mode, phase])
  const mode = s.display_mode === 'auto' ? phase : s.display_mode
  const fs = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.() }
  useEffect(() => { const k = (e: KeyboardEvent) => e.key.toLowerCase() === 'f' && fs(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])

  return (
    <div onClick={fs} className="fixed inset-0 overflow-hidden cursor-none select-none text-white">
      <Backdrop video />
      {s.event_status === 'paused' ? <TitleScreen note="WE’LL BE RIGHT BACK" />
        : !photos.length ? <TitleScreen note="SHARE YOUR FIRST MEMORY" />
        : mode === 'slideshow' ? <Slideshow photos={photos} interval={s.slideshow_interval} /> : <Mosaic photos={photos} />}
      <Crest className="absolute top-[2vw] inset-x-0 text-center text-[1.5vw]" />
      <div title={connected ? 'Live' : 'Reconnecting'} className={`absolute top-[2vw] right-[2.5vw] w-2 h-2 rounded-full ${connected ? 'bg-white/60' : 'bg-flame animate-pulse'}`} />
      {s.show_qr && (
        <div className="absolute bottom-[2.2vw] right-[2.5vw] bg-white rounded-[1.2vw] p-[.9vw] flex flex-col items-center gap-[.5vw] shadow-2xl">
          <QRCodeSVG value={uploadUrl()} size={256} bgColor="#FFFFFF" fgColor="#120403" style={{ width: '9vw', height: '9vw' }} />
          <p className="font-sans font-medium text-ink text-[.95vw] tracking-[.18em]">SCAN TO SHARE</p>
        </div>
      )}
    </div>
  )
}
