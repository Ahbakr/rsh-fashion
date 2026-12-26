import GiftNote from './GiftNote'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { money, supabase } from './lib'
import './adminlists.css'

const ORDER_STATUS = ['new', 'processing', 'shipped', 'delivered', 'cancelled']
const PAY_STATUS = ['pending', 'paid', 'refunded']
const PAGE = 25

type OItem = { id: string; product_name: string; size: string | null; color: string | null; qty: number; unit_price: number; line_total: number }
type Order = {
  id: string; order_number: string; created_at: string; email: string; customer_name: string; phone: string | null
  shipping_address: Record<string, string>; subtotal: number; shipping_cost: number; total: number
  payment_method: string; payment_status: string; status: string; order_items: OItem[]
}

export function OrdersPanel() {
  const [orders, setOrders] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [q, setQ] = useState('')
  const [qd, setQd] = useState('')
  const [status, setStatus] = useState('all')
  const [pay, setPay] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [open, setOpen] = useState('')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [msg, setMsg] = useState('Loading…')
  const req = useRef(0)

  useEffect(() => { const t = window.setTimeout(() => { setQd(q.trim()); setPage(0) }, 350); return () => window.clearTimeout(t) }, [q])
  useEffect(() => { setPage(0) }, [status, pay, from, to])

  const loadCounts = () => {
    if (!supabase) return
    Promise.all(ORDER_STATUS.map((s) => supabase!.from('orders').select('id', { count: 'exact', head: true }).eq('status', s)))
      .then((rs) => {
        const m: Record<string, number> = {}
        rs.forEach((r, i) => { m[ORDER_STATUS[i]] = r.count ?? 0 })
        setCounts(m)
      })
  }
  useEffect(loadCounts, [])

  const load = async () => {
    if (!supabase) return
    const my = ++req.current
    let query = supabase.from('orders').select('*, order_items(*)', { count: 'exact' }).order('created_at', { ascending: false })
    if (status !== 'all') query = query.eq('status', status)
    if (pay !== 'all') query = query.eq('payment_status', pay)
    if (from) query = query.gte('created_at', new Date(from + 'T00:00:00').toISOString())
    if (to) query = query.lte('created_at', new Date(to + 'T23:59:59').toISOString())
    const s = qd.replace(/[%,()*]/g, ' ').trim()
    if (s) query = query.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,email.ilike.%${s}%`)
    const { data, error, count } = await query.range(page * PAGE, page * PAGE + PAGE - 1)
    if (my !== req.current) return
    if (error) { setMsg('Could not load orders.'); return }
    setOrders((data ?? []) as unknown as Order[])
    setTotal(count ?? 0)
    setMsg((data ?? []).length ? '' : 'No orders match.')
  }
  useEffect(() => { load() }, [qd, status, pay, from, to, page])

  const update = async (id: string, patch: Partial<Order>) => {
    if (!supabase) return
    const { error } = await supabase.from('orders').update(patch).eq('id', id)
    if (error) { alert('Could not save this change.'); return }
    setOrders(orders.map((o) => (o.id === id ? { ...o, ...patch } : o)))
    loadCounts()
  }

  const pages = Math.max(1, Math.ceil(total / PAGE))
  const filtersOn = status !== 'all' || pay !== 'all' || !!from || !!to || !!q
  const clear = () => { setStatus('all'); setPay('all'); setFrom(''); setTo(''); setQ('') }

  return (
    <div>
      <h2>Orders</h2>
      <div className="stchips">
        {ORDER_STATUS.map((s) => (
          <button key={s} className={status === s ? 'chip on' : 'chip'} onClick={() => setStatus(status === s ? 'all' : s)}>
            {s} <strong>{counts[s] ?? 0}</strong>
          </button>
        ))}
      </div>
      <div className="adm-inline rangebar">
        <input className="searchin" placeholder="Search order number, name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <label>Payment
          <select value={pay} onChange={(e) => setPay(e.target.value)}><option value="all">Any</option>{PAY_STATUS.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {filtersOn && <button className="linkbtn" onClick={clear}>Clear filters</button>}
      </div>
      <p className="small">{total} order{total === 1 ? '' : 's'}{msg && ` · ${msg}`}</p>

      {orders.map((o) => (
        <div className={`adm-card${o.status === 'new' ? ' neworder' : ''}`} key={o.id}>
          <div className="adm-row" onClick={() => setOpen(open === o.id ? '' : o.id)}>
            <strong>{o.order_number}</strong>
            <span>{new Date(o.created_at).toLocaleString()}</span>
            <span>{o.customer_name}</span>
            <strong>{money(o.total)}</strong>
          </div>
          <div className="adm-controls">
            <label>Status
              <select value={o.status} onChange={(e) => update(o.id, { status: e.target.value })}>
                {ORDER_STATUS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>Payment
              <select value={o.payment_status} onChange={(e) => update(o.id, { payment_status: e.target.value })}>
                {PAY_STATUS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <span className="small">{o.payment_method}</span>
            <Link className="btn gold smallbtn" target="_blank" to={`/admin-print/${o.id}?type=invoice`}>Invoice</Link>
            <Link className="btn outline smallbtn" target="_blank" to={`/admin-print/${o.id}?type=packing`}>Packing slip</Link>
          </div>
          {open === o.id && (
            <div className="adm-detail">
              <p><strong>Contact:</strong> {o.email} · {o.phone}</p>
              <GiftNote order={o.order_number} />
              <p><strong>Ship to:</strong> {o.shipping_address.line1}, {o.shipping_address.line2}, {o.shipping_address.city}, {o.shipping_address.state} {o.shipping_address.zip}, {o.shipping_address.country}</p>
              <table>
                <thead><tr><th>Item</th><th>Color</th><th>Size</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
                <tbody>
                  {o.order_items.map((i) => (
                    <tr key={i.id}><td>{i.product_name}</td><td>{i.color ?? '—'}</td><td>{i.size}</td><td>{i.qty}</td><td>{money(i.unit_price)}</td><td>{money(i.line_total)}</td></tr>
                  ))}
                </tbody>
              </table>
              <p>Subtotal {money(o.subtotal)} · Shipping {money(o.shipping_cost)} · <strong>Total {money(o.total)}</strong></p>
              <p className="small">Cancelling an order returns its items to stock automatically (run reports.sql once).</p>
            </div>
          )}
        </div>
      ))}

      {pages > 1 && (
        <div className="pager">
          <button className="btn outline smallbtn" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</button>
          <span className="small">Page {page + 1} of {pages}</span>
          <button className="btn outline smallbtn" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next →</button>
        </div>
      )}
    </div>
  )
}
