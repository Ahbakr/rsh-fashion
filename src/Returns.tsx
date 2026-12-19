import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Layout, supabase } from './lib'

type Tracked = { order_number: string; status: string; items: { name: string; size: string | null; color: string | null; qty: number }[] }
const REASONS = ['Does not fit', 'Changed my mind', 'Damaged or defective', 'Wrong item received', 'Other']

const friendly = (m: string) => {
  if (m.includes('NOT_ELIGIBLE')) return 'Returns can be requested once your order has shipped.'
  if (m.includes('ALREADY_OPEN')) return 'There is already an open request for this order. We will be in touch.'
  if (m.includes('TOO_MANY')) return 'Too many requests. Please try again tomorrow.'
  if (m.includes('ORDER_NOT_FOUND')) return 'We could not find an order with these details.'
  return 'Could not send your request. Please check the details and try again.'
}

export default function Returns() {
  const [sp] = useSearchParams()
  const [num, setNum] = useState(sp.get('order') ?? '')
  const [email, setEmail] = useState('')
  const [order, setOrder] = useState<Tracked | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [type, setType] = useState('return')
  const [reason, setReason] = useState(REASONS[0])
  const [details, setDetails] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => { const m = data.user?.email; if (m) setEmail((e) => e || m) })
  }, [])

  const find = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setMsg(''); setOrder(null)
    const { data, error } = await supabase.rpc('track_order', { p_order_number: num, p_email: email })
    setBusy(false)
    if (error || !data) { setMsg('We could not find an order with these details.'); return }
    const t = data as Tracked
    setOrder(t); setPicked(t.items.map((_, i) => i))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || !order) return
    if (picked.length === 0) { setMsg('Please choose at least one item.'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('request_return', {
      p_order_number: order.order_number, p_email: email, p_type: type, p_reason: reason, p_details: details,
      p_items: picked.map((i) => ({ name: order.items[i].name, size: order.items[i].size ?? '', color: order.items[i].color ?? '', qty: order.items[i].qty })),
    })
    setBusy(false)
    if (error) { setMsg(friendly(error.message)); return }
    setDone(true)
  }

  const toggle = (i: number) => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">RETURNS &amp; EXCHANGES</h2>
        <p className="sub">Please read our <Link to="/page/returns-policy">Returns Policy</Link> and <Link to="/page/exchange-policy">Exchange Policy</Link> first.</p>
      </section>
      <section className="section narrow">
        {done ? (
          <div className="center">
            <p className="note">Thank you. We received your request and will review it.</p>
            <Link className="btn outline" to="/shop">CONTINUE SHOPPING</Link>
          </div>
        ) : (
          <>
            <form className="authbox" onSubmit={find}>
              <input required placeholder="Order number (e.g. RSH-1001)" value={num} onChange={(e) => setNum(e.target.value)} />
              <input required type="email" placeholder="Email used at checkout" value={email} onChange={(e) => setEmail(e.target.value)} />
              {!order && msg && <p className="error">{msg}</p>}
              <button className="btn gold full" disabled={busy}>{busy && !order ? 'SEARCHING…' : 'FIND MY ORDER'}</button>
            </form>
            {order && (
              <form className="authbox" onSubmit={submit}>
                <h3>Order {order.order_number}</h3>
                <p className="small">Choose the items.</p>
                {order.items.map((it, i) => (
                  <label className="opt" key={i}>
                    <input type="checkbox" checked={picked.includes(i)} onChange={() => toggle(i)} />
                    <span>{it.name} · {it.color ? `${it.color} · ` : ''}{it.size} × {it.qty}</span>
                  </label>
                ))}
                <label className="pf">What would you like?
                  <select value={type} onChange={(e) => setType(e.target.value)}><option value="return">Return</option><option value="exchange">Exchange</option></select>
                </label>
                <label className="pf">Reason
                  <select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                </label>
                <label className="pf">Details (for an exchange, tell us the size or color you want)
                  <textarea rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
                </label>
                {msg && <p className="error">{msg}</p>}
                <button className="btn gold full" disabled={busy}>{busy ? 'SENDING…' : 'SEND REQUEST'}</button>
              </form>
            )}
          </>
        )}
      </section>
    </Layout>
  )
}
