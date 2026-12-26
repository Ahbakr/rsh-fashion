import { useEffect, useState } from 'react'
import { supabase } from './lib'
import SizeFinder from './SizeFinder'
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
  const rows = (list ?? [])
    .map((x) => (x as unknown as { config?: { rows?: unknown } }).config?.rows)
    .find((r): r is Record<string, unknown>[] => Array.isArray(r) && r.length > 0)
  return (
    <div className="sgm" onClick={onClose}>
      <div className="sgm-box" role="dialog" aria-modal="true" aria-label="Size guide" onClick={(e) => e.stopPropagation()}>
        <button className="sgm-x" aria-label="Close" autoFocus onClick={onClose}>✕</button>
        {list === null && <p className="sub">Loading…</p>}
        {list?.length === 0 && <p className="sub">The size guide is coming soon.</p>}
        {rows && <SizeFinder rows={rows} />}
        {list && <Sections sections={list} cat={{ products: [], cats: [], prints: [], ready: true }} />}
      </div>
    </div>
  )
}
