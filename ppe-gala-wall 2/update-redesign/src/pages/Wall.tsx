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

// Mosaic: every photo keeps its real proportions; position, size and tilt are random (no fixed pattern).
type Tile = { photo: Photo; cell: number; jx: number; jy: number; s: number; rot: number }
const COLS = 4, ROWS = 3, MAX = 10
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const mk = (photo: Photo, cell: number): Tile => ({ photo, cell, jx: rnd(-3, 3), jy: rnd(-4, 4), s: rnd(0.68, 1), rot: rnd(-4, 4) })

function Mosaic({ photos }: { photos: Photo[] }) {
  const [tiles, setTiles] = useState<Tile[]>([])
  useEffect(() => setTiles(t => {
    let next = t.filter(x => photos.some(p => p.id === x.photo.id))
    for (const p of photos.filter(p => !next.some(x => x.photo.id === p.id)).slice(0, MAX)) {
      const free = Array.from({ length: COLS * ROWS }, (_, i) => i).filter(i => !next.some(x => x.cell === i))
      if (next.length < MAX && free.length) next = [...next, mk(p, free[Math.floor(Math.random() * free.length)])]
      else if (next.length) { const k = Math.floor(Math.random() * next.length); next = next.map((x, i) => (i === k ? mk(p, x.cell) : x)) }
    }
    return next
  }), [photos])
  useEffect(() => {
    const i = setInterval(() => setTiles(t => {
      const shown = new Set(t.map(x => x.photo.id))
      const rest = photos.filter(p => !shown.has(p.id))
      if (!rest.length || !t.length) return t
      const k = Math.floor(Math.random() * t.length)
      return t.map((x, j) => (j === k ? mk(rest[Math.floor(Math.random() * rest.length)], x.cell) : x))
    }), 4500)
    return () => clearInterval(i)
  }, [photos])
  return (
    <div className="absolute inset-0">
      {tiles.map(t => {
        const col = t.cell % COLS, row = Math.floor(t.cell / COLS)
        return (
          <div key={t.cell} className="absolute" style={{ left: `${((col + 0.5) * 100) / COLS + t.jx}%`, top: `${12 + ((row + 0.5) * 88) / ROWS + t.jy}%`, transform: `translate(-50%,-50%) rotate(${t.rot}deg)` }}>
            <AnimatePresence mode="wait">
              <motion.img key={t.photo.id} src={t.photo.image_url} alt="" style={{ maxHeight: `${26 * t.s}vh`, maxWidth: `${23 * t.s}vw` }}
                className="block rounded-2xl border border-white/25 shadow-2xl"
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} />
            </AnimatePresence>
          </div>
        )
      })}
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
        <div className="absolute bottom-[2vw] left-[2.5vw] bg-white p-3 rounded-2xl flex items-center gap-3">
          <QRCodeSVG value={uploadUrl()} size={110} bgColor="#FFFFFF" fgColor="#120403" />
          <p className="font-sans text-ink text-sm w-24 leading-snug">Scan to share your photos</p>
        </div>
      )}
    </div>
  )
}
