import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './lib'

type Review = { id: string; author_name: string; rating: number; title: string | null; body: string; is_verified: boolean; created_at: string }
type HomeReview = Review & { products: { name: string; slug: string } | null }

export const Stars = ({ n }: { n: number }) => (
  <span className="stars" aria-label={`${n} out of 5`}>{'★'.repeat(n)}<span className="off">{'★'.repeat(5 - n)}</span></span>
)

const friendly = (m: string) => {
  if (m.includes('ALREADY_REVIEWED')) return 'You have already reviewed this product.'
  if (m.includes('INVALID_EMAIL')) return 'Please enter a valid email address.'
  if (m.includes('INVALID_TEXT')) return 'Please enter your name and a short review.'
  if (m.includes('INVALID_RATING')) return 'Please choose a rating.'
  return 'Could not send your review. Please try again.'
}

export function ProductReviews({ productId, slug }: { productId: string; slug: string }) {
  const [list, setList] = useState<Review[]>([])
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [f, setF] = useState({ name: '', email: '', rating: 5, title: '', body: '' })

  useEffect(() => {
    if (!supabase) return
    supabase.from('reviews').select('id,author_name,rating,title,body,is_verified,created_at')
      .eq('product_id', productId).eq('status', 'approved').order('created_at', { ascending: false })
      .then(({ data }) => setList((data ?? []) as Review[]))
  }, [productId])

  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || busy) return
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('submit_review', {
      p_slug: slug, p_rating: f.rating, p_title: f.title, p_body: f.body, p_name: f.name, p_email: f.email,
    })
    setBusy(false)
    if (error) { setErr(friendly(error.message)); return }
    setDone(true)
  }

  return (
    <section className="section narrow2 reviews">
      <h2 className="title small">CUSTOMER REVIEWS</h2>
      {list.length > 0 ? (
        <p className="center sub"><Stars n={Math.round(avg)} /> {avg.toFixed(1)} · {list.length} review{list.length === 1 ? '' : 's'}</p>
      ) : (
        <p className="center sub">No reviews yet. Be the first to share your experience.</p>
      )}
      {list.map((r) => (
        <div className="review" key={r.id}>
          <div className="rhead"><Stars n={r.rating} /> {r.is_verified && <span className="badge2 on">Verified purchase</span>}</div>
          {r.title && <strong>{r.title}</strong>}
          <p className="prewrap">{r.body}</p>
          <p className="small">{r.author_name} · {new Date(r.created_at).toLocaleDateString()}</p>
        </div>
      ))}
      <div className="center">
        {done ? (
          <p className="note">Thank you! Your review will appear after it has been approved.</p>
        ) : !open ? (
          <button className="btn outline" onClick={() => setOpen(true)}>WRITE A REVIEW</button>
        ) : (
          <form className="authbox revform" onSubmit={submit}>
            <div className="rate">
              {[1, 2, 3, 4, 5].map((n) => (
                <button type="button" key={n} aria-label={`${n} stars`} className={n <= f.rating ? 'on' : ''} onClick={() => setF({ ...f, rating: n })}>★</button>
              ))}
            </div>
            <input required placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <input required type="email" placeholder="Email (not shown; used to verify your purchase)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <input placeholder="Title (optional)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <textarea required rows={4} placeholder="Your review" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
            {err && <p className="error">{err}</p>}
            <button className="btn gold full" disabled={busy}>{busy ? 'SENDING…' : 'SUBMIT REVIEW'}</button>
          </form>
        )}
      </div>
    </section>
  )
}

export function ReviewsStrip({ title, limit, featuredOnly }: { title: string; limit: number; featuredOnly: boolean }) {
  const [list, setList] = useState<HomeReview[]>([])
  useEffect(() => {
    if (!supabase) return
    let q = supabase.from('reviews').select('id,author_name,rating,title,body,is_verified,created_at,products(name,slug)').eq('status', 'approved')
    if (featuredOnly) q = q.eq('is_featured', true)
    q.order('created_at', { ascending: false }).limit(limit > 0 ? limit : 12)
      .then(({ data }) => setList((data ?? []) as unknown as HomeReview[]))
  }, [limit, featuredOnly])
  if (list.length === 0) return null
  return (
    <section className="section">
      {title && <h2 className="title">{title}</h2>}
      <div className="track revtrack">
        {list.map((r) => (
          <div className="review revcard" key={r.id}>
            <Stars n={r.rating} />
            {r.title && <strong>{r.title}</strong>}
            <p className="prewrap">{r.body}</p>
            <p className="small">
              {r.author_name}{r.is_verified ? ' · Verified purchase' : ''}
              {r.products && <> · <Link to={`/product/${r.products.slug}`}>{r.products.name}</Link></>}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
