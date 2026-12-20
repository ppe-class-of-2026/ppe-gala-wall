import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export type Photo = { id: string; image_url: string; storage_path: string; guest_name: string | null; social: string | null; caption: string | null; uploaded_at: string; status: 'pending' | 'approved' | 'rejected'; file_size: number }
export type Settings = { event_status: 'active' | 'paused'; display_mode: 'slideshow' | 'mosaic' | 'auto'; slideshow_interval: number; approval_mode: 'auto' | 'manual'; upload_open: boolean; show_qr: boolean }
export const defaultSettings: Settings = { event_status: 'active', display_mode: 'auto', slideshow_interval: 7, approval_mode: 'auto', upload_open: true, show_qr: false }
export const uploadUrl = () => `${(import.meta.env.VITE_SITE_URL || location.origin + import.meta.env.BASE_URL).replace(/\/$/, '')}/upload`

export function useSettings() {
  const [s, setS] = useState<Settings>(defaultSettings)
  useEffect(() => {
    const load = () => supabase.from('settings').select('*').eq('id', 1).single().then(({ data }) => data && setS(data as Settings))
    load()
    const ch = supabase.channel('settings-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (e: any) => e.new && setS(e.new)).subscribe()
    const t = setInterval(load, 30000)
    return () => { clearInterval(t); supabase.removeChannel(ch) }
  }, [])
  return s
}

// all=false -> approved only (public wall). all=true -> everything (admin, requires login)
export function usePhotos(all: boolean, enabled = true) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const load = async () => {
      let q = supabase.from('photos').select('*').order('uploaded_at', { ascending: false }).limit(2000)
      if (!all) q = q.eq('status', 'approved')
      const { data } = await q
      if (data) setPhotos(data as Photo[])
    }
    load()
    const ch = supabase.channel('photos-' + Math.random())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'photos' }, (e: any) => {
        setPhotos(prev => {
          if (e.eventType === 'DELETE') return prev.filter(p => p.id !== e.old.id)
          const n = e.new as Photo
          const keep = all || n.status === 'approved'
          const rest = prev.filter(p => p.id !== n.id)
          return keep ? [n, ...rest].sort((a, b) => +new Date(b.uploaded_at) - +new Date(a.uploaded_at)) : rest
        })
      })
      .subscribe(st => setConnected(st === 'SUBSCRIBED'))
    const t = setInterval(load, 45000) // safety net if the socket drops
    return () => { clearInterval(t); supabase.removeChannel(ch) }
  }, [all, enabled])
  return { photos, connected }
}
