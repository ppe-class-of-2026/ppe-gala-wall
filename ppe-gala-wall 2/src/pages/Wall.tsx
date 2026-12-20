import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { Photo, uploadUrl, usePhotos, useSettings } from '../lib/supabase'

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

  if (!cur) return <div className="h-full flex items-center justify-center font-display italic text-gold/70 text-3xl">Waiting for the first memory…</div>
  return (
    <div className="relative h-full overflow-hidden">
      <AnimatePresence>
        <motion.div key={cur.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }}>
          <img src={cur.image_url} alt="" className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-30 scale-110" />
          <img src={cur.image_url} alt="" className="absolute inset-0 w-full h-full object-contain p-10 pb-24" />
          {cur.guest_name && <p className="absolute bottom-8 inset-x-0 text-center font-display italic text-2xl text-gold">{cur.guest_name}</p>}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

function Cell({ photo }: { photo?: Photo }) {
  return (
    <div className="relative overflow-hidden bg-ivory/5 border border-gold/20 rounded-sm">
      <AnimatePresence>
        {photo && <motion.img key={photo.id} src={photo.image_url} alt="" className="absolute inset-0 w-full h-full object-cover"
          initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }} />}
      </AnimatePresence>
    </div>
  )
}

function Mosaic({ photos }: { photos: Photo[] }) {
  const N = 12
  const [tiles, setTiles] = useState<Photo[]>([])
  useEffect(() => setTiles(t => {
    const alive = t.filter(x => photos.some(p => p.id === x.id))
    const fresh = photos.filter(p => !alive.some(a => a.id === p.id))
    return [...fresh, ...alive].slice(0, N)
  }), [photos])
  useEffect(() => {
    const i = setInterval(() => setTiles(t => {
      const rest = photos.filter(p => !t.some(x => x.id === p.id))
      if (!rest.length || !t.length) return t
      const n = [...t]; n[Math.floor(Math.random() * n.length)] = rest[Math.floor(Math.random() * rest.length)]; return n
    }), 4000)
    return () => clearInterval(i)
  }, [photos])
  return (
    <div className="h-full grid grid-cols-4 grid-rows-3 gap-3 p-8 pt-16 pb-14">
      {Array.from({ length: N }, (_, i) => <Cell key={i} photo={tiles[i]} />)}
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
    <div onClick={fs} className="fixed inset-0 bg-ink overflow-hidden cursor-none select-none">
      {s.event_status === 'paused' ? (
        <div className="h-full flex flex-col items-center justify-center text-center gap-4">
          <p className="text-gold text-sm tracking-[.4em]">PPE MEET GALA 2026</p>
          <h1 className="font-display text-6xl text-ivory">We’ll be right back.</h1>
          <p className="font-display italic text-gold/80 text-2xl">One Journey Ends, Another Begins.</p>
        </div>
      ) : mode === 'slideshow' ? <Slideshow photos={photos} interval={s.slideshow_interval} /> : <Mosaic photos={photos} />}

      <div className="absolute top-5 left-8 text-gold/80 text-xs tracking-[.4em]">PPE MEET GALA 2026</div>
      <div className="absolute bottom-5 right-8 text-gold/60 text-xs tracking-[.4em]">BEYOND THE HORIZON</div>
      <div title={connected ? 'Live' : 'Reconnecting'} className={`absolute top-5 right-8 w-2 h-2 rounded-full ${connected ? 'bg-gold/70' : 'bg-wine animate-pulse'}`} />
      {s.show_qr && (
        <div className="absolute bottom-6 left-8 bg-ivory p-3 flex items-center gap-3">
          <QRCodeSVG value={uploadUrl()} size={110} bgColor="#F5F1E8" fgColor="#111111" />
          <p className="font-display text-ink text-sm w-24 leading-snug">Scan to share your photos</p>
        </div>
      )}
    </div>
  )
}
