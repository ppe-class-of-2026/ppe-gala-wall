import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import JSZip from 'jszip'
import { Photo, Settings, supabase, uploadUrl, usePhotos, useSettings } from '../lib/supabase'

function Seg<T extends string | number | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="text-xs tracking-[.2em] text-gold mb-2">{label}</p>
      <div className="flex">
        {options.map(([v, t]) => (
          <button key={String(v)} onClick={() => onChange(v)} aria-pressed={v === value}
            className={`flex-1 py-2 px-3 text-sm border border-gold/40 -ml-px first:ml-0 ${v === value ? 'bg-gold text-ink' : 'text-ivory/80'}`}>{t}</button>
        ))}
      </div>
    </div>
  )
}

function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState('')
  const go = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setErr('Email or password is incorrect.')
  }
  const cls = 'w-full bg-transparent border-b border-gold/40 py-3 outline-none focus:border-gold'
  return (
    <form onSubmit={go} className="max-w-sm mx-auto min-h-full flex flex-col justify-center gap-6 px-6">
      <h1 className="font-display text-3xl text-center">Admin sign in</h1>
      <input className={cls} type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
      <input className={cls} type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} required />
      {err && <p role="alert" className="text-sm text-[#e8a0ab]">{err}</p>}
      <button className="btn-gold py-3 text-sm">SIGN IN</button>
    </form>
  )
}

function Dashboard() {
  const s = useSettings()
  const { photos } = usePhotos(true)
  const [filter, setFilter] = useState<'all' | Photo['status']>('all')
  const [zipMsg, setZipMsg] = useState('')
  const qr = useRef<HTMLCanvasElement>(null)

  const set = (patch: Partial<Settings>) => supabase.from('settings').update(patch).eq('id', 1)
  const setStatus = (id: string, status: Photo['status']) => supabase.from('photos').update({ status }).eq('id', id)
  const remove = async (p: Photo) => {
    if (!confirm('Delete this photo permanently?')) return
    await supabase.storage.from('photos').remove([p.storage_path])
    await supabase.from('photos').delete().eq('id', p.id)
  }
  const downloadQR = () => { const a = document.createElement('a'); a.href = qr.current!.toDataURL('image/png'); a.download = 'ppe-gala-qr.png'; a.click() }
  const downloadAll = async () => {
    const zip = new JSZip(); let n = 0
    for (const p of photos.filter(x => x.status !== 'rejected')) {
      try { zip.file(p.storage_path.replace('/', '_'), await (await fetch(p.image_url)).blob()) } catch {}
      setZipMsg(`Packing ${++n}…`)
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(await zip.generateAsync({ type: 'blob' })); a.download = 'ppe-gala-photos.zip'; a.click(); setZipMsg('')
  }

  const now = Date.now()
  const last = (ms: number) => photos.filter(p => now - +new Date(p.uploaded_at) < ms).length
  const shown = photos.filter(p => filter === 'all' || p.status === filter)
  const stats: [string, number][] = [['Total photos', photos.length], ['Approved', photos.filter(p => p.status === 'approved').length], ['Pending', photos.filter(p => p.status === 'pending').length], ['Last 10 min', last(600000)], ['Last hour', last(3600000)]]

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <header className="flex justify-between items-end mb-10">
        <div><p className="text-gold text-xs tracking-[.3em]">PPE MEET GALA 2026</p><h1 className="font-display text-3xl">Control room</h1></div>
        <div className="flex gap-3 text-sm">
          <a href={`${import.meta.env.BASE_URL}wall`} target="_blank" className="btn-line px-4 py-2">OPEN WALL</a>
          <button onClick={() => supabase.auth.signOut()} className="btn-line px-4 py-2">SIGN OUT</button>
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-gold/20 border border-gold/20 mb-10">
        {stats.map(([l, v]) => <div key={l} className="bg-ink p-5"><p className="font-display text-4xl text-gold">{v}</p><p className="text-xs text-ivory/60 mt-1">{l}</p></div>)}
      </div>

      <div className="grid lg:grid-cols-[1fr_260px] gap-10 mb-12">
        <section className="grid sm:grid-cols-2 gap-6 content-start">
          <Seg label="EVENT STATUS" value={s.event_status} onChange={v => set({ event_status: v })} options={[['active', 'Active'], ['paused', 'Paused']]} />
          <Seg label="UPLOAD STATUS" value={s.upload_open} onChange={v => set({ upload_open: v })} options={[[true, 'Open'], [false, 'Closed']]} />
          <Seg label="DISPLAY MODE" value={s.display_mode} onChange={v => set({ display_mode: v })} options={[['slideshow', 'Slideshow'], ['mosaic', 'Mosaic'], ['auto', 'Auto']]} />
          <Seg label="SLIDESHOW INTERVAL" value={s.slideshow_interval} onChange={v => set({ slideshow_interval: v })} options={[[5, '5 s'], [7, '7 s'], [10, '10 s']]} />
          <Seg label="PHOTO APPROVAL" value={s.approval_mode} onChange={v => set({ approval_mode: v })} options={[['auto', 'Automatic'], ['manual', 'Manual']]} />
          <Seg label="QR ON WALL" value={s.show_qr} onChange={v => set({ show_qr: v })} options={[[true, 'Show'], [false, 'Hide']]} />
          <p className="sm:col-span-2 text-xs text-ivory/50">Changes reach the projector within a second. Auto mode shows 60 s of slideshow, then 30 s of mosaic.</p>
        </section>
        <aside className="bg-ivory p-5 text-ink text-center h-fit">
          <QRCodeCanvas ref={qr} value={uploadUrl()} size={512} style={{ width: '100%', height: 'auto' }} bgColor="#F5F1E8" fgColor="#111111" includeMargin />
          <p className="text-xs break-all my-3">{uploadUrl()}</p>
          <button onClick={downloadQR} className="w-full bg-ink text-gold py-2 text-sm tracking-widest">DOWNLOAD PNG</button>
          <button onClick={() => window.print()} className="w-full mt-2 border border-ink py-2 text-sm tracking-widest">PRINT</button>
        </aside>
      </div>

      <section>
        <div className="flex flex-wrap justify-between gap-4 mb-5">
          <div className="flex text-sm">
            {(['all', 'approved', 'pending', 'rejected'] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2 border border-gold/40 -ml-px first:ml-0 capitalize ${filter === f ? 'bg-gold text-ink' : ''}`}>{f}</button>
            ))}
          </div>
          <button onClick={downloadAll} disabled={!photos.length || !!zipMsg} className="btn-gold px-5 py-2 text-sm">{zipMsg || 'DOWNLOAD ALL (ZIP)'}</button>
        </div>
        {!shown.length && <p className="text-ivory/50 py-10 text-center">No photos here yet.</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
          {shown.map(p => (
            <figure key={p.id} className="border border-gold/20">
              <img src={p.image_url} loading="lazy" alt="" className="aspect-square w-full object-cover" />
              <figcaption className="p-2 text-xs">
                <p className="truncate text-ivory/70">{p.guest_name || 'Anonymous'} · {new Date(p.uploaded_at).toLocaleTimeString()}</p>
                <p className={p.status === 'approved' ? 'text-gold' : p.status === 'pending' ? 'text-ivory/50' : 'text-[#e8a0ab]'}>{p.status}</p>
                <div className="flex gap-1 mt-2">
                  {p.status !== 'approved' && <button onClick={() => setStatus(p.id, 'approved')} className="flex-1 border border-gold/50 py-1">Approve</button>}
                  {p.status !== 'rejected' && <button onClick={() => setStatus(p.id, 'rejected')} className="flex-1 border border-ivory/30 py-1">Hide</button>}
                  <button onClick={() => remove(p)} className="flex-1 bg-wine py-1">Delete</button>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  )
}

export default function Admin() {
  const [session, setSession] = useState<any>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return null
  return session ? <Dashboard /> : <Login />
}
