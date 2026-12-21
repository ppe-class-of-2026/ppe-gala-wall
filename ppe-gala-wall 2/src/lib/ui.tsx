import { useEffect, useRef } from 'react'

export function Backdrop({ video = false }: { video?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = true
    const play = () => { if (v.paused) v.play().catch(() => {}) }
    play()
    const t = setInterval(play, 2000) // resume if the browser paused it
    const ev = ['pointerdown', 'click', 'keydown', 'touchstart']
    ev.forEach(e => addEventListener(e, play))
    v.addEventListener('pause', play)
    return () => { clearInterval(t); ev.forEach(e => removeEventListener(e, play)); v.removeEventListener('pause', play) }
  }, [video])
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-ink" aria-hidden>
      <div className="smoke absolute inset-0" />
      {video && (
        <video ref={ref} className="absolute inset-0 w-full h-full object-cover" src={`${import.meta.env.BASE_URL}bg.mp4`}
          autoPlay muted loop playsInline disablePictureInPicture preload="auto"
          onError={e => ((e.currentTarget as HTMLVideoElement).style.display = 'none')} />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/60" />
    </div>
  )
}

export function Crest({ className = '' }: { className?: string }) {
  return (
    <p className={`font-sans font-light tracking-wide text-white ${className}`}>
      PPE11 <span className="font-script text-[1.7em] mx-[.2em] align-middle">&amp;</span> PPEi03
    </p>
  )
}

export function TitleScreen({ note }: { note?: string }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white">
      <h1 className="font-display text-[9vw] leading-none tracking-wide">PPE MEET GALA</h1>
      <p className="font-display text-[3.8vw] mt-[2vw] tracking-wide">BEYOND THE HORIZON</p>
      {note && <p className="mt-[3.5vw] font-sans font-light text-[1.5vw] tracking-[.35em] text-white/80">{note}</p>}
      <p className="absolute bottom-[4vw] font-sans font-light text-[1.5vw] tracking-[.5em] text-white/85">22 DEC 2026 | SO/ BANGKOK</p>
    </div>
  )
}
