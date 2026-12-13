import { useEffect, useState } from 'react'
import { supabase } from './lib'
import { Stars } from './Reviews'

type Row = {
  id: string; author_name: string; rating: number; title: string | null; body: string; is_verified: boolean
  status: string; is_featured: boolean; created_at: string; products: { name: string } | null
}

export default function AdminReviews() {
  const [rows, setRows] = useState<Row[]>([])
  const [filter, setFilter] = useState('pending')
  const [msg, setMsg] = useState('Loading…')

  const load = () => {
    if (!supabase) return
    supabase.from('reviews').select('id,author_name,rating,title,body,is_verified,status,is_featured,created_at,products(name)')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) { setMsg('Could not load reviews. Was the Step 18 SQL run?'); return }
        setRows((data ?? []) as unknown as Row[]); setMsg('')
      })
  }
  useEffect(load, [])

  const patch = async (id: string, p: Partial<Row>) => {
    if (!supabase) return
    const { error } = await supabase.from('reviews').update(p).eq('id', id)
    if (error) { alert('Could not save this change.'); return }
    setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  }
  const del = async (id: string) => {
    if (!supabase || !confirm('Delete this review for good?')) return
    const { error } = await supabase.from('reviews').delete().eq('id', id)
    if (error) { alert('Could not delete.'); return }
    setRows(rows.filter((r) => r.id !== id))
  }

  const count = (s: string) => rows.filter((r) => r.status === s).length
  const shown = rows.filter((r) => filter === 'all' || r.status === filter)

  return (
    <div>
      <h2>Reviews</h2>
      <div className="adm-inline" style={{ marginBottom: 12 }}>
        {['pending', 'approved', 'rejected', 'hidden', 'all'].map((s) => (
          <button key={s} className={filter === s ? 'btn gold smallbtn' : 'btn outline smallbtn'} onClick={() => setFilter(s)}>
            {s}{s !== 'all' ? ` (${count(s)})` : ''}
          </button>
        ))}
      </div>
      {msg && <p className="small">{msg}</p>}
      {!msg && shown.length === 0 && <p className="small">No reviews in this list.</p>}
      {shown.map((r) => (
        <div className="adm-card" key={r.id}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <span><Stars n={r.rating} /> <strong>{r.author_name}</strong></span>
            <span className="small">{r.products?.name ?? '—'}</span>
            <span className="small">{new Date(r.created_at).toLocaleDateString()}</span>
          </div>
          <div className="adm-inline" style={{ margin: '6px 0' }}>
            {r.is_verified ? <span className="badge2 on">Verified purchase</span> : <span className="badge2">Not verified</span>}
            <span className="badge2">{r.status}</span>
            {r.is_featured && <span className="badge2 warn">Featured</span>}
          </div>
          {r.title && <strong>{r.title}</strong>}
          <p className="prewrap">{r.body}</p>
          <div className="adm-save">
            {r.status !== 'approved' && <button className="btn gold smallbtn" onClick={() => patch(r.id, { status: 'approved' })}>Approve</button>}
            {r.status !== 'rejected' && <button className="btn outline smallbtn" onClick={() => patch(r.id, { status: 'rejected', is_featured: false })}>Reject</button>}
            {r.status === 'approved' && <button className="btn outline smallbtn" onClick={() => patch(r.id, { status: 'hidden', is_featured: false })}>Hide</button>}
            {r.status === 'approved' && <button className="btn outline smallbtn" onClick={() => patch(r.id, { is_featured: !r.is_featured })}>{r.is_featured ? 'Unfeature' : 'Feature on homepage'}</button>}
            <button className="linkbtn" onClick={() => del(r.id)}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  )
}
