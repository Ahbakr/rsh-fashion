import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { imgUrl, mainImage, money, supabase, type Product } from './lib'

const STAFF = ['owner', 'super_admin', 'store_manager', 'marketing_manager', 'content_editor']
const ORDER_STATUS = ['new', 'processing', 'shipped', 'delivered', 'cancelled']
const PAY_STATUS = ['pending', 'paid', 'refunded']

/* ---------------- Login ---------------- */
function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setErr('Wrong email or password.')
  }
  return (
    <div className="adm-login">
      <form onSubmit={submit}>
        <h1 className="logo">R&amp;SH</h1>
        <p className="small">Admin sign in</p>
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p className="error">{err}</p>}
        <button className="btn gold full" disabled={busy}>{busy ? 'SIGNING IN…' : 'SIGN IN'}</button>
      </form>
    </div>
  )
}

/* ---------------- Orders ---------------- */
type OItem = { id: string; product_name: string; size: string | null; color: string | null; qty: number; unit_price: number; line_total: number }
type Order = {
  id: string; order_number: string; created_at: string; email: string; customer_name: string; phone: string | null
  shipping_address: Record<string, string>; subtotal: number; shipping_cost: number; total: number
  payment_method: string; payment_status: string; status: string; order_items: OItem[]
}

function Orders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [open, setOpen] = useState('')
  const [msg, setMsg] = useState('Loading…')

  const load = () => {
    if (!supabase) return
    supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) { setMsg('Could not load orders.'); return }
        setOrders((data ?? []) as unknown as Order[])
        setMsg((data ?? []).length ? '' : 'No orders yet.')
      })
  }
  useEffect(load, [])

  const update = async (id: string, patch: Partial<Order>) => {
    if (!supabase) return
    const { error } = await supabase.from('orders').update(patch).eq('id', id)
    if (error) { alert('Could not save this change.'); return }
    setOrders(orders.map((o) => (o.id === id ? { ...o, ...patch } : o)))
  }

  return (
    <div>
      <h2>Orders</h2>
      {msg && <p className="small">{msg}</p>}
      {orders.map((o) => (
        <div className="adm-card" key={o.id}>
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
          </div>
          {open === o.id && (
            <div className="adm-detail">
              <p><strong>Contact:</strong> {o.email} · {o.phone}</p>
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
              <p className="small">Note: cancelling an order does not return items to stock automatically. Adjust stock in Products.</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/* ---------------- Products + stock ---------------- */
type AVariant = { id: string; size: string | null; color: string | null; stock: number; sku: string | null }
type AProduct = Product & { product_variants: AVariant[] }

function ProductEditor({ p, onSaved }: { p: AProduct; onSaved: () => void }) {
  const [name, setName] = useState(p.name)
  const [price, setPrice] = useState(String(p.base_price))
  const [desc, setDesc] = useState(p.description ?? '')
  const [active, setActive] = useState(p.is_active !== false)
  const [isNew, setIsNew] = useState(!!p.is_new_collection)
  const [featured, setFeatured] = useState(!!(p as unknown as { is_featured?: boolean }).is_featured)
  const [stock, setStock] = useState<Record<string, string>>(Object.fromEntries(p.product_variants.map((v) => [v.id, String(v.stock)])))
  const [state, setState] = useState('')
  const img = mainImage(p)

  const save = async () => {
    if (!supabase) return
    const n = Number(price)
    if (!name.trim() || isNaN(n) || n < 0) { setState('Check the name and price.'); return }
    setState('Saving…')
    const a = await supabase.from('products').update({
      name: name.trim(), base_price: n, description: desc || null,
      is_active: active, is_new_collection: isNew, is_featured: featured,
    }).eq('id', p.id)
    const results = await Promise.all(p.product_variants.map((v) => {
      const s = Math.max(0, parseInt(stock[v.id] ?? '0', 10) || 0)
      return supabase!.from('product_variants').update({ stock: s }).eq('id', v.id)
    }))
    if (a.error || results.some((r) => r.error)) { setState('Could not save.'); return }
    setState('Saved ✔'); onSaved()
  }

  return (
    <div className="adm-card">
      <div className="adm-prod">
        <div className="adm-thumb">{img ? <img src={imgUrl(img.url)} alt="" /> : <span className="noimg">R&amp;SH</span>}</div>
        <div className="adm-fields">
          <input value={name} onChange={(e) => setName(e.target.value)} />
          <div className="adm-inline">
            <label>Price $ <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible</label>
            <label><input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} /> New Collection</label>
            <label><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} /> Featured</label>
          </div>
          <textarea rows={2} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
      </div>
      <table className="adm-stock">
        <thead><tr><th>Color</th><th>Size</th><th>SKU</th><th>Stock</th></tr></thead>
        <tbody>
          {p.product_variants.map((v) => (
            <tr key={v.id}>
              <td>{v.color ?? '—'}</td><td>{v.size}</td><td className="small">{v.sku}</td>
              <td><input type="number" min="0" value={stock[v.id] ?? '0'} onChange={(e) => setStock({ ...stock, [v.id]: e.target.value })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="adm-save">
        <button className="btn gold" onClick={save}>SAVE</button>
        <span className="small">{state}</span>
      </div>
    </div>
  )
}

function Products() {
  const [list, setList] = useState<AProduct[]>([])
  const [msg, setMsg] = useState('Loading…')
  const load = () => {
    if (!supabase) return
    supabase.from('products').select('*, product_images(url,kind,sort_order), product_variants(id,size,color,stock,sku)').order('sort_order')
      .then(({ data, error }) => {
        if (error) { setMsg('Could not load products.'); return }
        setList((data ?? []) as unknown as AProduct[])
        setMsg('')
      })
  }
  useEffect(load, [])
  return (
    <div>
      <h2>Products &amp; stock</h2>
      {msg && <p className="small">{msg}</p>}
      {list.map((p) => <ProductEditor key={p.id} p={p} onSaved={() => undefined} />)}
    </div>
  )
}

/* ---------------- Shell ---------------- */
export default function Admin() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  const [tab, setTab] = useState<'orders' | 'products'>('orders')

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) { setRole(null); return }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setRole((data as { role?: string } | null)?.role ?? 'none'))
  }, [session])

  const signOut = () => supabase?.auth.signOut()

  if (!ready) return <p className="msg pad">Loading…</p>
  if (!session) return <Login />
  if (role === null) return <p className="msg pad">Loading…</p>
  if (!STAFF.includes(role)) {
    return (
      <div className="adm-login"><div>
        <h1 className="logo">R&amp;SH</h1>
        <p className="error">This account does not have admin access.</p>
        <button className="btn outline" onClick={signOut}>SIGN OUT</button>
      </div></div>
    )
  }

  return (
    <div>
      <div className="adm-bar">
        <span className="logo light small2">R&amp;SH Admin</span>
        <button className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Orders</button>
        <button className={tab === 'products' ? 'on' : ''} onClick={() => setTab('products')}>Products &amp; stock</button>
        <span className="sp" />
        <Link to="/">View site</Link>
        <button onClick={signOut}>Sign out</button>
      </div>
      <div className="adm-wrap">{tab === 'orders' ? <Orders /> : <Products />}</div>
    </div>
  )
}
