import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { money, supabase } from './lib'
import { useStaff } from './staff'
import './reports.css'

type OItem = { product_id: string | null; product_name: string; size: string | null; color: string | null; qty: number; line_total: number }
type Order = {
  id: string; order_number: string; created_at: string; status: string; payment_status: string; payment_method: string
  subtotal: number; shipping_cost: number; total: number; customer_name: string; email: string; order_items: OItem[]
}
type Row = Record<string, unknown>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll<T>(q: (a: number, b: number) => PromiseLike<{ data: any; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < 50; i++) {
    const { data, error } = await q(i * 1000, i * 1000 + 999)
    if (error) throw error
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

const rel = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('sv-SE') : '')
const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
const yn = (b: unknown) => (b ? 'Yes' : 'No')

async function download(name: string, sheets: { title: string; rows: Row[]; money?: string[] }[]) {
  // official SheetJS build, loaded only when you press a download button
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const XLSX: any = await import(/* @vite-ignore */ 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const wb = XLSX.utils.book_new()
  for (const s of sheets) {
    const rows = s.rows.length ? s.rows : [{ Note: 'No records' }]
    const ws = XLSX.utils.json_to_sheet(rows)
    const headers = Object.keys(rows[0])
    ws['!cols'] = headers.map((h) => ({ wch: Math.min(42, Math.max(h.length + 2, ...rows.slice(0, 200).map((r) => String(r[h] ?? '').length + 2))) }))
    ;(s.money ?? []).forEach((h) => {
      const c = headers.indexOf(h)
      if (c < 0) return
      for (let r = 1; r <= rows.length; r++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })]
        if (cell) { cell.t = 'n'; cell.z = '$#,##0.00' }
      }
    })
    XLSX.utils.book_append_sheet(wb, ws, s.title.slice(0, 31))
  }
  XLSX.writeFile(wb, name)
}

export function Reports({ embedded }: { embedded?: boolean }) {
  const [tab, setTab] = useState<'dashboard' | 'exports' | 'orders'>('dashboard')
  const [preset, setPreset] = useState('30')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [catOf, setCatOf] = useState<Record<string, string>>({})
  const [low, setLow] = useState<{ id: string; sku: string | null; size: string | null; color: string | null; stock: number; name: string }[]>([])
  const [threshold, setThreshold] = useState(5)
  const [msg, setMsg] = useState('')

  const range = useMemo(() => {
    const end = new Date(); end.setHours(23, 59, 59, 999)
    if (preset === 'all') return { from: null as Date | null, to: null as Date | null, days: 9999 }
    if (preset === 'custom') {
      const f = from ? new Date(from + 'T00:00:00') : null
      const t = to ? new Date(to + 'T23:59:59') : end
      return { from: f, to: t, days: f ? Math.ceil((+t - +f) / 86400000) : 9999 }
    }
    const f = new Date(); f.setHours(0, 0, 0, 0); f.setDate(f.getDate() - (Number(preset) - 1))
    return { from: f, to: end, days: Number(preset) }
  }, [preset, from, to])

  useEffect(() => {
    if (!supabase) return
    setBusy(true); setErr('')
    fetchAll<Order>((a, b) => {
      let q = supabase!.from('orders')
        .select('id,order_number,created_at,status,payment_status,payment_method,subtotal,shipping_cost,total,customer_name,email,order_items(product_id,product_name,size,color,qty,line_total)')
        .order('created_at', { ascending: false })
      if (range.from) q = q.gte('created_at', range.from.toISOString())
      if (range.to) q = q.lte('created_at', range.to.toISOString())
      return q.range(a, b)
    }).then(setOrders).catch(() => setErr('Could not load orders.')).finally(() => setBusy(false))
  }, [range])

  useEffect(() => {
    if (!supabase) return
    Promise.all([
      supabase.from('products').select('id,category_id'),
      supabase.from('categories').select('id,name'),
    ]).then(([p, c]) => {
      const names: Record<string, string> = {}
      ;(c.data ?? []).forEach((x: { id: string; name: string }) => { names[x.id] = x.name })
      const map: Record<string, string> = {}
      ;(p.data ?? []).forEach((x: { id: string; category_id: string | null }) => { map[x.id] = x.category_id ? names[x.category_id] ?? 'Other' : 'Uncategorized' })
      setCatOf(map)
    })
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.from('product_variants').select('id,sku,size,color,stock,products(name)').lte('stock', threshold).order('stock').limit(200)
      .then(({ data }) => setLow((data ?? []).map((v: { id: string; sku: string | null; size: string | null; color: string | null; stock: number; products: unknown }) => (
        { id: v.id, sku: v.sku, size: v.size, color: v.color, stock: v.stock, name: rel(v.products as { name: string } | { name: string }[] | null)?.name ?? '' }))))
  }, [threshold])

  const live = orders.filter((o) => o.status !== 'cancelled' && o.payment_status !== 'refunded')
  const revenue = live.reduce((s, o) => s + Number(o.total), 0)
  const paid = live.filter((o) => o.payment_status === 'paid').reduce((s, o) => s + Number(o.total), 0)
  const units = live.reduce((s, o) => s + o.order_items.reduce((t, i) => t + i.qty, 0), 0)
  const aov = live.length ? revenue / live.length : 0
  const statusCount: Record<string, number> = {}
  orders.forEach((o) => { statusCount[o.status] = (statusCount[o.status] ?? 0) + 1 })

  const byProduct = useMemo(() => {
    const m = new Map<string, { units: number; revenue: number }>()
    live.forEach((o) => o.order_items.forEach((i) => {
      const v = m.get(i.product_name) ?? { units: 0, revenue: 0 }
      v.units += i.qty; v.revenue += Number(i.line_total); m.set(i.product_name, v)
    }))
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue)
  }, [live])

  const byCategory = useMemo(() => {
    const m = new Map<string, { units: number; revenue: number }>()
    live.forEach((o) => o.order_items.forEach((i) => {
      const k = i.product_id ? catOf[i.product_id] ?? 'Other' : 'Other'
      const v = m.get(k) ?? { units: 0, revenue: 0 }
      v.units += i.qty; v.revenue += Number(i.line_total); m.set(k, v)
    }))
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue)
  }, [live, catOf])

  const series = useMemo(() => {
    const monthly = range.days > 31
    const m = new Map<string, number>()
    if (!monthly && range.from) {
      const d = new Date(range.from)
      while (d <= (range.to ?? new Date())) { m.set(d.toLocaleDateString('en-CA'), 0); d.setDate(d.getDate() + 1) }
    }
    live.forEach((o) => { const k = monthly ? day(o.created_at).slice(0, 7) : day(o.created_at); m.set(k, (m.get(k) ?? 0) + Number(o.total)) })
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [live, range])
  const maxV = Math.max(1, ...series.map((s) => s[1]))

  const byDayRows = (): Row[] => {
    const m = new Map<string, { orders: number; revenue: number }>()
    live.forEach((o) => { const k = day(o.created_at); const v = m.get(k) ?? { orders: 0, revenue: 0 }; v.orders += 1; v.revenue += Number(o.total); m.set(k, v) })
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([Date, v]) => ({ Date, Orders: v.orders, Revenue: v.revenue }))
  }

  const run = async (label: string, fn: () => Promise<number>) => {
    setMsg(`Preparing ${label}…`)
    try { const n = await fn(); setMsg(`${label} exported (${n} records).`) } catch { setMsg(`Could not export ${label}. If it keeps failing, check the browser console or tell the assistant.`) }
  }

  const exportOrders = () => run('Orders.xlsx', async () => {
    const rows = orders.map((o) => ({
      'Order number': o.order_number, Date: when(o.created_at), Status: o.status, 'Payment status': o.payment_status, 'Payment method': o.payment_method,
      Customer: o.customer_name, Email: o.email, Subtotal: Number(o.subtotal), Shipping: Number(o.shipping_cost), Total: Number(o.total),
    }))
    const items = orders.flatMap((o) => o.order_items.map((i) => ({ 'Order number': o.order_number, Product: i.product_name, Color: i.color ?? '', Size: i.size ?? '', Qty: i.qty, 'Line total': Number(i.line_total) })))
    await download('Orders.xlsx', [{ title: 'Orders', rows, money: ['Subtotal', 'Shipping', 'Total'] }, { title: 'Order items', rows: items, money: ['Line total'] }])
    return rows.length
  })

  const exportSales = () => run('Sales_Report.xlsx', async () => {
    await download('Sales_Report.xlsx', [
      { title: 'Summary', rows: [
        { Metric: 'Revenue (excluding cancelled and refunded)', Value: revenue }, { Metric: 'Paid revenue', Value: paid },
        { Metric: 'Orders', Value: live.length }, { Metric: 'Units sold', Value: units }, { Metric: 'Average order value', Value: aov },
      ], money: [] },
      { title: 'By day', rows: byDayRows(), money: ['Revenue'] },
      { title: 'By product', rows: byProduct.map((p) => ({ Product: p.name, Units: p.units, Revenue: p.revenue })), money: ['Revenue'] },
      { title: 'By category', rows: byCategory.map((p) => ({ Category: p.name, Units: p.units, Revenue: p.revenue })), money: ['Revenue'] },
    ])
    return live.length
  })

  const exportCustomers = () => run('Customers.xlsx', async () => {
    const profiles = await fetchAll<{ email: string | null; full_name: string | null; created_at: string; role: string }>((a, b) => supabase!.from('profiles').select('email,full_name,created_at,role').order('created_at').range(a, b))
    const all = await fetchAll<{ email: string; customer_name: string; total: number; status: string; created_at: string }>((a, b) => supabase!.from('orders').select('email,customer_name,total,status,created_at').order('created_at').range(a, b))
    const m = new Map<string, Row>()
    profiles.filter((p) => p.role === 'customer' && p.email).forEach((p) => m.set(String(p.email).toLowerCase(), { Email: p.email, Name: p.full_name ?? '', 'Has account': 'Yes', 'Account created': when(p.created_at), Orders: 0, 'Total spent': 0, 'First order': '', 'Last order': '' }))
    all.forEach((o) => {
      const k = o.email.toLowerCase()
      const r = m.get(k) ?? { Email: o.email, Name: o.customer_name, 'Has account': 'No', 'Account created': '', Orders: 0, 'Total spent': 0, 'First order': '', 'Last order': '' }
      if (o.status !== 'cancelled') { r.Orders = Number(r.Orders) + 1; r['Total spent'] = Number(r['Total spent']) + Number(o.total) }
      if (!r['First order']) r['First order'] = when(o.created_at)
      r['Last order'] = when(o.created_at)
      if (!r.Name) r.Name = o.customer_name
      m.set(k, r)
    })
    const rows = [...m.values()]
    await download('Customers.xlsx', [{ title: 'Customers', rows, money: ['Total spent'] }])
    return rows.length
  })

  const exportProducts = () => run('Products.xlsx', async () => {
    const data = await fetchAll<Row>((a, b) => supabase!.from('products').select('name,slug,base_price,is_active,is_featured,is_new_collection,created_at,categories(name)').order('sort_order').range(a, b))
    const rows = data.map((p) => ({ Name: p.name, Slug: p.slug, Category: rel(p.categories as { name: string } | { name: string }[] | null)?.name ?? '', Price: Number(p.base_price), Visible: yn(p.is_active), Featured: yn(p.is_featured), 'New collection': yn(p.is_new_collection), Created: when(p.created_at as string) }))
    await download('Products.xlsx', [{ title: 'Products', rows, money: ['Price'] }])
    return rows.length
  })

  const exportInventory = () => run('Inventory.xlsx', async () => {
    const data = await fetchAll<Row>((a, b) => supabase!.from('product_variants').select('sku,size,color,stock,is_active,products(name)').order('sku').range(a, b))
    const rows = data.map((v) => ({ Product: rel(v.products as { name: string } | { name: string }[] | null)?.name ?? '', SKU: v.sku ?? '', Color: v.color ?? '', Size: v.size ?? '', Stock: Number(v.stock), Active: yn(v.is_active) }))
    await download('Inventory.xlsx', [{ title: 'Inventory', rows }])
    return rows.length
  })

  const exportNewsletter = () => run('Newsletter_Subscribers.xlsx', async () => {
    const data = await fetchAll<Row>((a, b) => supabase!.from('newsletter_subscribers').select('email,status,consent_marketing,consent_personalized,consent_terms,consented_at,source,created_at').order('created_at').range(a, b))
    const rows = data.map((s) => ({ Email: s.email, Status: s.status, 'Promotional consent': yn(s.consent_marketing), 'Personalized consent': yn(s.consent_personalized), 'Terms accepted': yn(s.consent_terms), 'Consent date': when(s.consented_at as string), Source: s.source, Created: when(s.created_at as string) }))
    await download('Newsletter_Subscribers.xlsx', [{ title: 'Subscribers', rows }])
    return rows.length
  })

  const EXPORTS: { name: string; desc: string; fn: () => void; ranged?: boolean }[] = [
    { name: 'Orders.xlsx', desc: 'Orders and their items', fn: exportOrders, ranged: true },
    { name: 'Sales_Report.xlsx', desc: 'Summary, by day, by product, by category', fn: exportSales, ranged: true },
    { name: 'Customers.xlsx', desc: 'Everyone who ordered or has an account', fn: exportCustomers },
    { name: 'Products.xlsx', desc: 'All products with prices and visibility', fn: exportProducts },
    { name: 'Inventory.xlsx', desc: 'Stock per color and size', fn: exportInventory },
    { name: 'Newsletter_Subscribers.xlsx', desc: 'Subscribers with consent records', fn: exportNewsletter },
  ]

  return (
    <div>
      <div className={embedded ? 'adm-bar sub' : 'adm-bar'}>
        {!embedded && <span className="logo light small2">R&amp;SH Reports</span>}
        <button className={tab === 'dashboard' ? 'on' : ''} onClick={() => setTab('dashboard')}>Dashboard</button>
        <button className={tab === 'exports' ? 'on' : ''} onClick={() => setTab('exports')}>Excel exports</button>
        <button className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Print orders</button>
        <span className="sp" />
        {!embedded && <Link to="/admin">Main admin</Link>}
      </div>
      <div className={embedded ? '' : 'adm-wrap'}>
        <div className="adm-inline rangebar">
          <label>Period
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
              <option value="all">All time</option><option value="custom">Custom…</option>
            </select>
          </label>
          {preset === 'custom' && <>
            <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </>}
          {busy && <span className="small">Loading…</span>}
        </div>
        {err && <p className="error">{err}</p>}

        {tab === 'dashboard' && (
          <>
            <div className="kpis">
              <div className="kpi"><span>Revenue</span><b>{money(revenue)}</b><small>excl. cancelled/refunded</small></div>
              <div className="kpi"><span>Paid</span><b>{money(paid)}</b><small>{money(revenue - paid)} not yet paid</small></div>
              <div className="kpi"><span>Orders</span><b>{live.length}</b><small>{orders.length - live.length} cancelled/refunded</small></div>
              <div className="kpi"><span>Average order</span><b>{money(aov)}</b></div>
              <div className="kpi"><span>Units sold</span><b>{units}</b></div>
            </div>
            <div className="adm-card">
              <strong>Revenue {range.days > 31 ? 'by month' : 'by day'}</strong>
              <div className="bars">
                {series.map(([k, v]) => <div key={k} className="bar" title={`${k}: ${money(v)}`} style={{ height: `${(v / maxV) * 100}%` }} />)}
              </div>
              <div className="barlabels"><span>{series[0]?.[0] ?? ''}</span><span>{series[series.length - 1]?.[0] ?? ''}</span></div>
            </div>
            <div className="twocol">
              <div className="adm-card">
                <strong>Best sellers</strong>
                <table className="adm-stock"><thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead>
                  <tbody>{byProduct.slice(0, 10).map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.units}</td><td>{money(p.revenue)}</td></tr>)}</tbody></table>
                {byProduct.length === 0 && <p className="small">No sales in this period.</p>}
              </div>
              <div className="adm-card">
                <strong>Sales by category</strong>
                <table className="adm-stock"><thead><tr><th>Category</th><th>Units</th><th>Revenue</th></tr></thead>
                  <tbody>{byCategory.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.units}</td><td>{money(p.revenue)}</td></tr>)}</tbody></table>
                {byCategory.length === 0 && <p className="small">No sales in this period.</p>}
              </div>
            </div>
            <div className="adm-card">
              <strong>Orders by status</strong>
              <p className="small">{Object.entries(statusCount).map(([k, v]) => `${k}: ${v}`).join('  ·  ') || 'No orders in this period.'}</p>
            </div>
            <div className="adm-card">
              <strong>Low stock</strong> <label className="small">alert at or below <input type="number" min="0" style={{ width: 60 }} value={threshold} onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))} /></label>
              <table className="adm-stock"><thead><tr><th>Product</th><th>Color</th><th>Size</th><th>SKU</th><th>Stock</th></tr></thead>
                <tbody>{low.map((v) => <tr key={v.id}><td>{v.name}</td><td>{v.color ?? '—'}</td><td>{v.size}</td><td className="small">{v.sku}</td><td><strong>{v.stock}</strong></td></tr>)}</tbody></table>
              {low.length === 0 && <p className="small">Nothing is running low.</p>}
            </div>
          </>
        )}

        {tab === 'exports' && (
          <div>
            <p className="small">Orders and Sales exports use the period selected above. The others export everything.</p>
            {EXPORTS.map((e) => (
              <div className="adm-card" key={e.name}>
                <div className="adm-row" style={{ cursor: 'default' }}>
                  <div><strong>{e.name}</strong><br /><span className="small">{e.desc}{e.ranged ? ' (selected period)' : ''}</span></div>
                  <button className="btn gold smallbtn" onClick={e.fn}>DOWNLOAD</button>
                </div>
              </div>
            ))}
            {msg && <p className="note">{msg}</p>}
          </div>
        )}

        {tab === 'orders' && (
          <div>
            <p className="small">Open an invoice or packing slip, then press Print (or Save as PDF) in the page that opens.</p>
            {orders.slice(0, 100).map((o) => (
              <div className="adm-card" key={o.id}>
                <div className="adm-row" style={{ cursor: 'default' }}>
                  <strong>{o.order_number}</strong><span>{o.customer_name}</span><span className="small">{when(o.created_at)}</span><strong>{money(o.total)}</strong>
                </div>
                <div className="adm-controls">
                  <span className="badge2">{o.status}</span>
                  <Link className="btn gold smallbtn" target="_blank" to={`/admin-print/${o.id}?type=invoice`}>Invoice</Link>
                  <Link className="btn outline smallbtn" target="_blank" to={`/admin-print/${o.id}?type=packing`}>Packing slip</Link>
                </div>
              </div>
            ))}
            {orders.length === 0 && <p className="small">No orders in this period.</p>}
          </div>
        )}
      </div>
    </div>
  )
}

export default function AdminReports() {
  const staff = useStaff()
  if (!staff.ready) return <p className="msg pad">Loading…</p>
  if (!staff.ok) {
    return <div className="adm-login"><div><h1 className="logo">R&amp;SH</h1><p className="error">Please sign in with an admin account at the Admin page first.</p><Link className="btn outline" to="/admin">GO TO ADMIN</Link></div></div>
  }
  return <Reports />
}
