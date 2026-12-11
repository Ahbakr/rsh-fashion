import { useState } from 'react'
import { Layout, money, supabase } from './lib'

type Tracked = {
  order_number: string; status: string; payment_status: string; payment_method: string; created_at: string
  subtotal: number; shipping: number; total: number
  items: { name: string; size: string | null; color: string | null; qty: number; total: number }[]
}

export default function TrackOrder() {
  const [num, setNum] = useState('')
  const [email, setEmail] = useState('')
  const [res, setRes] = useState<Tracked | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setMsg(''); setRes(null)
    const { data, error } = await supabase.rpc('track_order', { p_order_number: num, p_email: email })
    setBusy(false)
    if (error) { setMsg('Something went wrong. Please try again.'); return }
    if (!data) { setMsg('We could not find an order with these details.'); return }
    setRes(data as Tracked)
  }

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">TRACK YOUR ORDER</h2><p className="sub">Enter your order number and the email used at checkout.</p></section>
      <section className="section narrow">
        <form className="authbox" onSubmit={submit}>
          <input required placeholder="Order number (e.g. RSH-1001)" value={num} onChange={(e) => setNum(e.target.value)} />
          <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {msg && <p className="error">{msg}</p>}
          <button className="btn gold full" disabled={busy}>{busy ? 'SEARCHING…' : 'TRACK ORDER'}</button>
        </form>
        {res && (
          <div className="summary">
            <div className="row"><span>Order</span><strong>{res.order_number}</strong></div>
            <div className="row"><span>Placed on</span><span>{new Date(res.created_at).toLocaleDateString()}</span></div>
            <div className="row"><span>Status</span><strong>{res.status}</strong></div>
            <div className="row"><span>Payment</span><span>{res.payment_status}</span></div>
            <ul className="facts">
              {res.items.map((i, k) => <li key={k}>{i.name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty} — {money(i.total)}</li>)}
            </ul>
            <div className="row total"><span>Total</span><strong>{money(res.total)}</strong></div>
          </div>
        )}
      </section>
    </Layout>
  )
}
