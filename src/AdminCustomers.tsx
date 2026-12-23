import { useEffect, useRef, useState } from 'react'
import { money, supabase } from './lib'
import './adminlists.css'

type Cust = {
  email: string; name: string | null; phone: string | null; orders: number; spent: number
  first_order: string; last_order: string; has_account: boolean; newsletter: string | null
}
type OrderLite = { id: string; order_number: string; created_at: string; status: string; payment_status: string; total: number; email: string }
type RetLite = { id: string; order_number: string; type: string; status: string; created_at: string; email: string }

const PAGE = 25
const SEGMENTS: [string, string][] = [
  ['all', 'All customers'], ['repeat', 'Repeat buyers (2+ orders)'], ['single', 'One order only'],
  ['inactive', 'Inactive for 90+ days'], ['subscribed', 'Newsletter subscribers'], ['account', 'Have an account'], ['guest', 'Guests (no account)'],
]

function Detail({ c }: { c: Cust }) {
  const [orders, setOrders] = useState<OrderLite[]>([])
  const [rets, setRets] = useState<RetLite[]>([])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!supabase) return
    const email = c.email.toLowerCase()
    Promise.all([
      supabase.from('orders').select('id,order_number,created_at,status,payment_status,total,email').ilike('email', c.email).order('created_at', { ascending: false }).limit(100),
      supabase.from('return_requests').select('id,order_number,type,status,created_at,email').ilike('email', c.email).order('created_at', { ascending: false }).limit(50),
    ]).then(([o, r]) => {
      setOrders(((o.data ?? []) as OrderLite[]).filter((x) => x.email.toLowerCase() === email))
      setRets(((r.data ?? []) as RetLite[]).filter((x) => x.email.toLowerCase() === email))
      setReady(true)
    })
  }, [c.email])
  return (
    <div className="adm-detail">
      <p><a className="btn gold smallbtn" href={`mailto:${c.email}`}>Email</a> {c.phone && <span className="small">Phone: {c.phone}</span>}</p>
      {!ready && <p className="small">Loading…</p>}
      {ready && (
        <>
          <strong>Orders</strong>
          <table>
            <thead><tr><th>Order</th><th>Date</th><th>Status</th><th>Payment</th><th>Total</th></tr></thead>
            <tbody>{orders.map((o) => <tr key={o.id}><td>{o.order_number}</td><td>{new Date(o.created_at).toLocaleDateString()}</td><td>{o.status}</td><td>{o.payment_status}</td><td>{money(o.total)}</td></tr>)}</tbody>
          </table>
          {rets.length > 0 && (
            <>
              <strong>Returns &amp; exchanges</strong>
              <table>
                <thead><tr><th>Order</th><th>Type</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>{rets.map((r) => <tr key={r.id}><td>{r.order_number}</td><td>{r.type}</td><td>{r.status}</td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  )
}

export function CustomersAdmin() {
  const [rows, setRows] = useState<Cust[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [q, setQ] = useState('')
  const [qd, setQd] = useState('')
  const [segment, setSegment] = useState('all')
  const [sort, setSort] = useState('recent')
  const [open, setOpen] = useState('')
  const [msg, setMsg] = useState('Loading…')
  const req = useRef(0)

  useEffect(() => { const t = window.setTimeout(() => { setQd(q.trim()); setPage(0) }, 350); return () => window.clearTimeout(t) }, [q])
  useEffect(() => { setPage(0) }, [segment, sort])

  useEffect(() => {
    if (!supabase) return
    const my = ++req.current
    supabase.rpc('admin_customers', { p_search: qd, p_segment: segment, p_sort: sort, p_limit: PAGE, p_offset: page * PAGE }).then(({ data, error }) => {
      if (my !== req.current) return
      if (error || !data) { setMsg('Could not load customers. Was the SQL run and do you have access to orders?'); return }
      const d = data as { total: number; rows: Cust[] }
      setRows(d.rows ?? []); setTotal(Number(d.total ?? 0))
      setMsg((d.rows ?? []).length ? '' : 'No customers match.')
    })
  }, [qd, segment, sort, page])

  const pages = Math.max(1, Math.ceil(total / PAGE))
  return (
    <div>
      <h2>Customers</h2>
      <p className="small">Everyone who placed an order, grouped by email. Cancelled orders are not counted in totals.</p>
      <div className="adm-inline rangebar">
        <input className="searchin" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <label>Group <select value={segment} onChange={(e) => setSegment(e.target.value)}>{SEGMENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Sort <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Most recent order</option><option value="spent">Highest spending</option><option value="orders">Most orders</option><option value="name">Name A–Z</option>
        </select></label>
      </div>
      <p className="small">{total} customer{total === 1 ? '' : 's'}{msg && ` · ${msg}`}</p>

      {rows.map((c) => (
        <div className="adm-card" key={c.email}>
          <div className="adm-row" onClick={() => setOpen(open === c.email ? '' : c.email)}>
            <strong>{c.name || c.email}</strong>
            <span className="small">{c.name ? c.email : ''}</span>
            <span>{c.orders} order{c.orders === 1 ? '' : 's'}</span>
            <strong>{money(c.spent)}</strong>
          </div>
          <div className="adm-controls">
            <span className="small">Last order {new Date(c.last_order).toLocaleDateString()}</span>
            <span className={c.has_account ? 'badge2 on' : 'badge2'}>{c.has_account ? 'Account' : 'Guest'}</span>
            {c.newsletter === 'subscribed' && <span className="badge2 on">Newsletter</span>}
          </div>
          {open === c.email && <Detail c={c} />}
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
