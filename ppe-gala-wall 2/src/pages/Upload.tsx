import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { supabase, useSettings } from '../lib/supabase'
import { Backdrop, Crest } from '../lib/ui'

const OK = ['image/jpeg', 'image/png', 'image/webp']
const MAX_MB = 25
type Item = { id: string; file: File; preview: string; state: 'ready' | 'uploading' | 'done' | 'error' }
type Meta = { name: string; social: string; caption: string }

async function shrink(file: File, max = 2400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as any)
    const r = Math.min(1, max / Math.max(bmp.width, bmp.height))
    if (r === 1 && file.size < 3e6) return file
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.86))
  } catch { return file }
}

async function send(blob: Blob, m: Meta) {
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`
  for (let i = 0; i < 3; i++) {
    try {
      const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: blob.type })
      if (error && !/exists/i.test(error.message)) throw error
      const url = supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
      const { error: e2 } = await supabase.from('photos').insert({ image_url: url, storage_path: path, guest_name: m.name || null, social: m.social || null, caption: m.caption || null, file_size: blob.size })
      if (e2) throw e2
      return
    } catch (e) {
      if (i === 2) throw e
      await new Promise(r => setTimeout(r, 1500 * (i + 1)))
    }
  }
}

const field = 'mt-2 w-full bg-black/25 border border-white/30 rounded-xl px-4 py-3 text-white placeholder:text-white/40 focus:border-white outline-none'

export default function Upload() {
  const settings = useSettings()
  const [items, setItems] = useState<Item[]>([])
  const [name, setName] = useState(localStorage.getItem('gala-name') || '')
  const [social, setSocial] = useState(localStorage.getItem('gala-social') || '')
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState(false)
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const pick = (files: FileList | null) => {
    if (!files) return
    const bad: string[] = []
    const good: Item[] = []
    Array.from(files).forEach(f => {
      if (!OK.includes(f.type)) bad.push(`${f.name}: use JPG, PNG or WebP`)
      else if (f.size > MAX_MB * 1048576) bad.push(`${f.name}: larger than ${MAX_MB} MB`)
      else good.push({ id: crypto.randomUUID(), file: f, preview: URL.createObjectURL(f), state: 'ready' })
    })
    setErr(bad.join(' • '))
    setItems(p => [...p, ...good])
    if (input.current) input.current.value = ''
  }

  const upload = async () => {
    setBusy(true); setErr('')
    localStorage.setItem('gala-name', name); localStorage.setItem('gala-social', social)
    const meta: Meta = { name: name.trim().slice(0, 40), social: social.trim().slice(0, 60), caption: caption.trim().slice(0, 140) }
    const mark = (id: string, state: Item['state']) => setItems(p => p.map(i => (i.id === id ? { ...i, state } : i)))
    let failedCount = 0
    for (const it of items.filter(i => i.state !== 'done')) {
      mark(it.id, 'uploading')
      try { await send(await shrink(it.file), meta); mark(it.id, 'done') }
      catch (e: any) { failedCount++; mark(it.id, 'error'); setErr('Upload failed: ' + (e?.message || JSON.stringify(e))) }
    }
    setBusy(false)
    if (failedCount === 0) setFinished(true)
  }

  const reset = () => { items.forEach(i => URL.revokeObjectURL(i.preview)); setItems([]); setCaption(''); setFinished(false); setErr('') }
  const done = items.filter(i => i.state === 'done').length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0
  const failed = items.some(i => i.state === 'error')

  return (
    <main className="min-h-full max-w-md mx-auto px-6 py-10 flex flex-col text-white">
      <Backdrop />
      <header className="text-center mb-9">
        <Crest className="text-sm mb-6" />
        <h1 className="font-display text-5xl leading-none tracking-wide">PPE MEET GALA 2026</h1>
        <p className="font-display text-xl mt-3 tracking-wide">BEYOND THE HORIZON</p>
        <div className="w-12 h-px bg-white/70 mx-auto my-5" />
        <p className="font-sans font-light tracking-[.18em] text-sm">CAPTURE THE MOMENT. SHARE THE MEMORY.</p>
      </header>

      {finished ? (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center flex-1 flex flex-col justify-center gap-6">
          <h2 className="font-display text-4xl leading-tight">YOUR MEMORY IS NOW PART OF THE GALA.</h2>
          <p className="text-white/80 font-light">Keep capturing. Keep sharing.</p>
          <button onClick={reset} className="btn-gold py-4 text-sm mt-4">UPLOAD MORE PHOTOS</button>
        </motion.section>
      ) : !settings.upload_open ? (
        <p className="text-center text-white/80 my-auto">Uploads are closed right now. Please check with the event team.</p>
      ) : (
        <section className="flex flex-col gap-5">
          <p className="text-center text-white/80 font-light text-sm leading-relaxed">Share your favorite moments from tonight and see them appear on the big screen!</p>
          <label className="block"><span className="text-sm font-medium">ชื่อเล่น (ฉายา)</span>
            <input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Shown on the big screen" className={field} /></label>
          <label className="block"><span className="text-sm font-medium">IG / TikTok / FB</span>
            <input value={social} maxLength={60} onChange={e => setSocial(e.target.value)} placeholder="IG: @yourname" className={field} /></label>
          <label className="block"><span className="text-sm font-medium">Caption <span className="text-white/50 font-light">({caption.length}/140)</span></span>
            <textarea value={caption} maxLength={140} rows={2} onChange={e => setCaption(e.target.value)} placeholder="Say something about this moment" className={field + ' resize-none'} /></label>

          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => pick(e.target.files)} />
          <button onClick={() => input.current?.click()} disabled={busy} className="btn-line py-4 text-sm">+ SELECT PHOTOS</button>

          {items.length > 0 && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {items.map(i => (
                  <div key={i.id} className="relative aspect-square overflow-hidden rounded-xl bg-white/10">
                    <img src={i.preview} className="w-full h-full object-cover" alt="" />
                    {i.state !== 'ready' && (
                      <div className={`absolute inset-0 flex items-center justify-center text-xs tracking-widest ${i.state === 'done' ? 'bg-black/50' : i.state === 'error' ? 'bg-wine/85' : 'bg-black/55 animate-pulse'}`}>
                        {i.state === 'done' ? 'DONE' : i.state === 'error' ? 'FAILED' : 'SENDING'}
                      </div>
                    )}
                    {i.state === 'ready' && !busy && (
                      <button aria-label="Remove" onClick={() => setItems(p => p.filter(x => x.id !== i.id))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-xs">✕</button>
                    )}
                  </div>
                ))}
              </div>
              {busy && (
                <div aria-live="polite">
                  <div className="h-1 bg-white/15 rounded"><div className="h-1 bg-white rounded transition-all" style={{ width: pct + '%' }} /></div>
                  <p className="text-xs text-white/70 mt-2 text-center">{done} of {items.length} uploaded</p>
                </div>
              )}
              <button onClick={upload} disabled={busy} className="btn-gold py-4 text-sm">
                {busy ? 'UPLOADING…' : failed ? 'RETRY' : `UPLOAD ${items.length} PHOTO${items.length > 1 ? 'S' : ''}`}
              </button>
            </>
          )}
          {err && <p role="alert" className="text-sm text-[#ffb4a8]">{err}</p>}
        </section>
      )}
      <footer className="text-center text-white/60 text-xs font-light tracking-[.3em] mt-10">22 DEC 2026 | SO/ BANGKOK</footer>
    </main>
  )
}
