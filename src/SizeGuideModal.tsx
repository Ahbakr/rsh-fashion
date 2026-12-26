import { useEffect, useState } from 'react'
import { supabase } from './lib'
import { Sections, type Section } from './Sections'

export default function SizeGuideModal({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<Section[] | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  useEffect(() => {
    if (!supabase) { setList([]); return }
    supabase.from('pages').select('sections').eq('slug', 'size-guide').eq('is_published', true).maybeSingle()
      .then(({ data }) => setList(((data as { sections?: Section[] } | null)?.sections) ?? []))
  }, [])
  return (
    <div className="sgm" onClick={onClose}>
      <div className="sgm-box" role="dialog" aria-modal="true" aria-label="Size guide" onClick={(e) => e.stopPropagation()}>
        <button className="sgm-x" aria-label="Close" autoFocus onClick={onClose}>✕</button>
        {list === null && <p className="sub">Loading…</p>}
        {list?.length === 0 && <p className="sub">The size guide is coming soon.</p>}
        {list && <Sections sections={list} cat={{ products: [], cats: [], prints: [], ready: true }} />}
      </div>
    </div>
  )
}
