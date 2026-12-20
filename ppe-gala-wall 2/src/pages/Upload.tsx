import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { supabase, useSettings } from '../lib/supabase'

const OK = ['image/jpeg', 'image/png', 'image/webp']
const MAX_MB = 25
type Item = { id: string; file: File; preview: string; state: 'ready' | 'uploading' | 'done' | 'error' }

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

async function send(blob: Blob, name: string) {
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`
  for (let i = 0; i < 3; i++) {
    try {
      const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: blob.type })
      if (error && !/exists/i.test(error.message)) throw error
      const url = supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
      const { error: e2 } = await supabase.from('photos').insert({ image_url: url, storage_path: path, guest_name: name || null, file_size: blob.size })
      if (e2) throw e2
      return
    } catch (e) {
      if (i === 2) throw e
      await new Promise(r => setTimeout(r, 1500 * (i + 1)))
    }
  }
}

export default function Upload() {
  const settings = useSettings()
  const [items, setItems] = useState<Item[]>([])
  const [name, setName] = useState(localStorage.getItem('gala-name') || '')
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
    localStorage.setItem('gala-name', name)
    const mark = (id: string, state: Item['state']) => setItems(p => p.map(i => (i.id === id ? { ...i, state } : i)))
    let failedCount = 0
    for (const it of items.filter(i => i.state !== 'done')) {
      mark(it.id, 'uploading')
      try {
        await send(await shrink(it.file), name.trim().slice(0, 40))
        mark(it.id, 'done')
      } catch (e: any) {
        failedCount++
        mark(it.id, 'error')
        setErr('Upload failed: ' + (e?.message || JSON.stringify(e)))
      }
    }
    setBusy(false)
    if (failedCount === 0) setFinished(true)
  }

  const reset = () => { items.forEach(i => URL.revokeObjectURL(i.preview)); setItems([]); setFinished(false); setErr('') }
  const done = items.filter(i => i.state === 'done').length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0
  const failed = items.some(i => i.state === 'error')

  return (
    <main className="min-h-full max-w-md mx-auto px-6 py-12 flex flex-col">
      <header className="text-center mb-10">
        <p className="text-gold text-xs tracking-[.35em] mb-4">BEYOND THE HORIZON</p>
        <h1 className="font-display text-4xl leading-tight text-ivory">PPE MEET GALA 2026</h1>
        <div className="w-12 h-px bg-gold mx-auto my-5" />
        <p className="font-display italic text-gold text-lg">CAPTURE THE MOMENT. SHARE THE MEMORY.</p>
      </header>

      {finished ? (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center flex-1 flex flex-col justify-center gap-6">
          <h2 className="font-display text-3xl text-gold">YOUR MEMORY IS NOW PART OF THE GALA.</h2>
          <p className="text-ivory/70">Keep capturing. Keep sharing.</p>
          <button onClick={reset} className="btn-gold py-4 text-sm mt-4">UPLOAD MORE PHOTOS</button>
        </motion.section>
      ) : !settings.upload_open ? (
        <p className="text-center text-ivory/70 my-auto">Uploads are closed right now. Please check with the event team.</p>
      ) : (
        <section className="flex flex-col gap-6">
          <p className="text-center text-ivory/70 text-sm leading-relaxed">Share your favorite moments from tonight and see them appear on the big screen!</p>
          <label className="block">
            <span className="text-xs tracking-[.2em] text-gold">NICKNAME (OPTIONAL)</span>
            <input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Shown under your photo"
              className="mt-2 w-full bg-transparent border-b border-gold/40 py-3 text-ivory placeholder:text-ivory/30 focus:border-gold outline-none" />
          </label>

          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => pick(e.target.files)} />
          <button onClick={() => input.current?.click()} disabled={busy} className="btn-line py-5 text-sm">+ SELECT PHOTOS</button>

          {items.length > 0 && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {items.map(i => (
                  <div key={i.id} className="relative aspect-square overflow-hidden bg-ivory/5">
                    <img src={i.preview} className="w-full h-full object-cover" alt="" />
                    {i.state !== 'ready' && (
                      <div className={`absolute inset-0 flex items-center justify-center text-xs tracking-widest ${i.state === 'done' ? 'bg-ink/50 text-gold' : i.state === 'error' ? 'bg-wine/80' : 'bg-ink/60 animate-pulse'}`}>
                        {i.state === 'done' ? 'DONE' : i.state === 'error' ? 'FAILED' : 'SENDING'}
                      </div>
                    )}
                    {i.state === 'ready' && !busy && (
                      <button aria-label="Remove" onClick={() => setItems(p => p.filter(x => x.id !== i.id))} className="absolute top-1 right-1 w-6 h-6 bg-ink/70 text-ivory text-xs">✕</button>
                    )}
                  </div>
                ))}
              </div>
              {busy && (
                <div aria-live="polite">
                  <div className="h-1 bg-ivory/10"><div className="h-1 bg-gold transition-all" style={{ width: pct + '%' }} /></div>
                  <p className="text-xs text-ivory/60 mt-2 text-center">{done} of {items.length} uploaded</p>
                </div>
              )}
              <button onClick={upload} disabled={busy} className="btn-gold py-4 text-sm">
                {busy ? 'UPLOADING…' : failed ? 'RETRY' : `UPLOAD ${items.length} PHOTO${items.length > 1 ? 'S' : ''}`}
              </button>
            </>
          )}
          {err && <p role="alert" className="text-sm text-[#e8a0ab]">{err}</p>}
        </section>
      )}
      <footer className="text-center text-ivory/30 text-xs tracking-[.25em] mt-12">22 DECEMBER 2026</footer>
    </main>
  )
}
