import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import Subscribers from './AdminNewsletter'
import AdminPages from './AdminPages'
import AdminCoupons from './AdminCoupons'
import AdminReviews from './AdminReviews'
import { Messages, Tracking } from './AdminExtras'
import { Reports } from './AdminReports'
import { StockAlerts, ReturnsAdmin, AbandonedCarts } from './AdminOps'
import { SetsAdmin } from './AdminSets'
import { TeamAdmin } from './AdminTeam'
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
            <Link className="btn gold smallbtn" target="_blank" to={`/admin-print/${o.id}?type=invoice`}>Invoice</Link>
            <Link className="btn outline smallbtn" target="_blank" to={`/admin-print/${o.id}?type=packing`}>Packing slip</Link>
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
              <p className="small">Cancelling an order returns its items to stock automatically (run reports.sql once).</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/* ---------------- Products + stock ---------------- */
type AVariant = { id: string; size: string | null; color: string | null; stock: number; sku: string | null }
type AImg = { id: string; url: string; kind: string; sort_order: number; color: string | null }
type AProduct = Product & { product_images: AImg[]; product_variants: AVariant[] }

const IMG_KINDS = ['primary', 'hover', 'gallery', 'mobile']
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function shrink(file: File, max = 1400): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('resize failed'))), 'image/jpeg', 0.85))
}

function ImagePanel({ p }: { p: AProduct }) {
  const [imgs, setImgs] = useState<AImg[]>([...p.product_images].sort((a, b) => a.sort_order - b.sort_order))
  const [kind, setKind] = useState('primary')
  const [color, setColor] = useState('')
  const colorOpts = Array.from(new Set(p.product_variants.map((v) => v.color).filter((c): c is string => !!c)))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !supabase) return
    setBusy(true); setMsg('')
    try {
      const blob = await shrink(file)
      const path = `${p.id}/${Date.now()}.jpg`
      const up = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
      const row = await supabase.from('product_images')
        .insert({ product_id: p.id, url, kind, color: color || null, alt: p.name, sort_order: imgs.length })
        .select('id,url,kind,sort_order,color').single()
      if (row.error) throw row.error
      setImgs([...imgs, row.data as AImg])
      setMsg('Uploaded ✔')
    } catch {
      setMsg('Upload failed. Make sure the Step 11 SQL was run and you are signed in.')
    }
    setBusy(false)
  }

  const changeKind = async (im: AImg, k: string) => {
    if (!supabase) return
    const { error } = await supabase.from('product_images').update({ kind: k }).eq('id', im.id)
    if (error) { setMsg('Could not change the image type.'); return }
    setImgs(imgs.map((x) => (x.id === im.id ? { ...x, kind: k } : x)))
  }

  const changeColor = async (im: AImg, c: string) => {
    if (!supabase) return
    const { error } = await supabase.from('product_images').update({ color: c || null }).eq('id', im.id)
    if (error) { setMsg('Could not change the image color. Was the SQL run?'); return }
    setImgs(imgs.map((x) => (x.id === im.id ? { ...x, color: c || null } : x)))
  }

  const remove = async (im: AImg) => {
    if (!supabase || !confirm('Delete this image?')) return
    const { error } = await supabase.from('product_images').delete().eq('id', im.id)
    if (error) { setMsg('Could not delete the image.'); return }
    const path = im.url.split('/product-images/')[1]
    if (path) await supabase.storage.from('product-images').remove([path])
    setImgs(imgs.filter((x) => x.id !== im.id))
  }

  return (
    <div className="adm-imgs">
      <strong>Images</strong>
      <div className="adm-imggrid">
        {imgs.map((im) => (
          <div className="adm-img" key={im.id}>
            <img src={imgUrl(im.url)} alt="" />
            <select value={im.kind} onChange={(e) => changeKind(im, e.target.value)}>
              {IMG_KINDS.map((k) => <option key={k}>{k}</option>)}
            </select>
            {colorOpts.length > 0 && (
              <select value={im.color ?? ''} onChange={(e) => changeColor(im, e.target.value)}>
                <option value="">All colors</option>
                {colorOpts.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <button className="linkbtn" onClick={() => remove(im)}>Delete</button>
          </div>
        ))}
      </div>
      <div className="adm-inline">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {IMG_KINDS.map((k) => <option key={k}>{k}</option>)}
        </select>
        {colorOpts.length > 0 && (
          <select value={color} onChange={(e) => setColor(e.target.value)}>
            <option value="">All colors</option>
            {colorOpts.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <input type="file" accept="image/*" disabled={busy} onChange={upload} />
        <span className="small">{busy ? 'Uploading…' : msg}</span>
      </div>
      <p className="small">primary = main photo. hover = model photo shown on hover. gallery = extra photos. Choose a color to show a photo only when that color is selected; "All colors" photos show for every color.</p>
    </div>
  )
}

function AddProduct({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [cat, setCat] = useState('')
  const [cats, setCats] = useState<{ id: string; name: string }[]>([])
  const [colors, setColors] = useState<{ name: string }[]>([])
  const [sizes, setSizes] = useState<string[]>(['XS', 'S', 'M', 'L', 'XL'])
  const [chosen, setChosen] = useState<string[]>([])
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!open || !supabase) return
    supabase.from('categories').select('id,name').order('sort_order').then(({ data }) => setCats((data ?? []) as { id: string; name: string }[]))
    supabase.from('colors').select('name').order('sort_order').then(({ data }) => setColors((data ?? []) as { name: string }[]))
  }, [open])

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const create = async () => {
    if (!supabase) return
    const n = Number(price)
    if (!name.trim() || isNaN(n) || n < 0 || sizes.length === 0) { setMsg('Enter a name, a price and at least one size.'); return }
    setMsg('Creating…')
    let slug = slugOf(name)
    let res = await supabase.from('products').insert({ name: name.trim(), slug, base_price: n, category_id: cat || null, is_active: false, sort_order: 100 }).select('id').single()
    if (res.error) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`
      res = await supabase.from('products').insert({ name: name.trim(), slug, base_price: n, category_id: cat || null, is_active: false, sort_order: 100 }).select('id').single()
    }
    if (res.error || !res.data) { setMsg('Could not create the product.'); return }
    const pid = (res.data as { id: string }).id
    const colorList: (string | null)[] = chosen.length ? chosen : [null]
    const rows = sizes.flatMap((s) => colorList.map((c) => ({
      product_id: pid, size: s, color: c, stock: 0,
      sku: `${slug.toUpperCase()}-${s}${c ? '-' + c.toUpperCase().replace(/\s+/g, '') : ''}`,
    })))
    const v = await supabase.from('product_variants').insert(rows)
    if (v.error) { setMsg('Product created, but sizes/colors failed. Add them in Table Editor.'); onCreated(); return }
    setName(''); setPrice(''); setCat(''); setChosen([]); setMsg('Created ✔ It is hidden until you tick Visible. Add images and stock below.')
    onCreated()
  }

  if (!open) return <button className="btn gold" style={{ marginBottom: 16 }} onClick={() => setOpen(true)}>+ ADD PRODUCT</button>
  return (
    <div className="adm-card">
      <h3>New product</h3>
      <div className="adm-fields">
        <input placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="adm-inline">
          <label>Price $ <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <label>Category <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">—</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        </div>
        <div className="adm-inline"><strong>Sizes:</strong>
          {['XS', 'S', 'M', 'L', 'XL'].map((s) => <label key={s}><input type="checkbox" checked={sizes.includes(s)} onChange={() => toggle(sizes, setSizes, s)} /> {s}</label>)}
        </div>
        {colors.length > 0 && (
          <div className="adm-inline"><strong>Colors:</strong>
            {colors.map((c) => <label key={c.name}><input type="checkbox" checked={chosen.includes(c.name)} onChange={() => toggle(chosen, setChosen, c.name)} /> {c.name}</label>)}
          </div>
        )}
      </div>
      <div className="adm-save">
        <button className="btn gold" onClick={create}>CREATE</button>
        <button className="btn outline" onClick={() => setOpen(false)}>CLOSE</button>
        <span className="small">{msg}</span>
      </div>
    </div>
  )
}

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
      <ImagePanel p={p} />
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
    supabase.from('products').select('*, product_images(id,url,kind,sort_order,color), product_variants(id,size,color,stock,sku)').order('sort_order')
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
      <AddProduct onCreated={load} />
      {msg && <p className="small">{msg}</p>}
      {list.map((p) => <ProductEditor key={p.id} p={p} onSaved={() => undefined} />)}
    </div>
  )
}

/* ---------------- Shell ---------------- */
type TabKey = 'orders' | 'products' | 'newsletter' | 'pages' | 'coupons' | 'reviews' | 'messages' | 'tracking' | 'reports' | 'alerts' | 'returns' | 'carts' | 'sets' | 'team'
const TABS: { key: TabKey; label: string; area: string }[] = [
  { key: 'orders', label: 'Orders', area: 'orders' },
  { key: 'products', label: 'Products & stock', area: 'catalog' },
  { key: 'sets', label: 'Matching sets', area: 'catalog' },
  { key: 'pages', label: 'Pages & sections', area: 'content' },
  { key: 'newsletter', label: 'Newsletter', area: 'marketing' },
  { key: 'coupons', label: 'Coupons & rewards', area: 'marketing' },
  { key: 'reviews', label: 'Reviews', area: 'marketing' },
  { key: 'carts', label: 'Abandoned carts', area: 'marketing' },
  { key: 'messages', label: 'Messages', area: 'support' },
  { key: 'returns', label: 'Returns', area: 'support' },
  { key: 'alerts', label: 'Stock alerts', area: 'support' },
  { key: 'reports', label: 'Reports', area: 'reports' },
  { key: 'tracking', label: 'Tracking', area: 'settings' },
  { key: 'team', label: 'Team & roles', area: 'team' },
]

export default function Admin() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  // area -> can write. 'legacy' = the permissions SQL has not been installed yet (old simple rule)
  const [perms, setPerms] = useState<Record<string, boolean> | 'legacy' | null>(null)
  const [tab, setTab] = useState<TabKey>('orders')

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) { setRole(null); setPerms(null); return }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setRole((data as { role?: string } | null)?.role ?? 'none'))
    supabase.rpc('my_permissions').then(({ data, error }) => {
      if (error || !Array.isArray(data)) { setPerms('legacy'); return }
      const m: Record<string, boolean> = {}
      ;(data as { area: string; can_write: boolean }[]).forEach((p) => { m[p.area] = p.can_write })
      setPerms(m)
    })
  }, [session])

  const signOut = () => supabase?.auth.signOut()

  if (!ready) return <p className="msg pad">Loading…</p>
  if (!session) return <Login />
  if (role === null || perms === null) return <p className="msg pad">Loading…</p>

  const can = (area: string) => (perms === 'legacy' ? STAFF.includes(role) && area !== 'team' : area in perms)
  const visible = TABS.filter((t) => can(t.area))
  if (visible.length === 0) {
    return (
      <div className="adm-login"><div>
        <h1 className="logo">R&amp;SH</h1>
        <p className="error">This account does not have admin access.</p>
        <button className="btn outline" onClick={signOut}>SIGN OUT</button>
      </div></div>
    )
  }
  const current: TabKey = visible.some((t) => t.key === tab) ? tab : visible[0].key
  const readOnly = (area: string) => perms !== 'legacy' && !perms[area]

  const panel = () => {
    switch (current) {
      case 'orders': return <Orders />
      case 'products': return <Products />
      case 'sets': return <SetsAdmin />
      case 'pages': return <AdminPages />
      case 'newsletter': return <Subscribers />
      case 'coupons': return <AdminCoupons />
      case 'reviews': return <AdminReviews />
      case 'carts': return <AbandonedCarts />
      case 'messages': return <Messages />
      case 'returns': return <ReturnsAdmin />
      case 'alerts': return <StockAlerts />
      case 'reports': return <Reports embedded />
      case 'tracking': return <Tracking />
      case 'team': return <TeamAdmin />
    }
  }
  const area = TABS.find((t) => t.key === current)!.area

  return (
    <div>
      <div className="adm-bar">
        <span className="logo light small2">R&amp;SH Admin</span>
        {visible.map((t) => <button key={t.key} className={current === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.label}</button>)}
        <span className="sp" />
        <Link to="/">View site</Link>
        <button onClick={signOut}>Sign out</button>
      </div>
      <div className="adm-wrap">
        {readOnly(area) && <p className="note">Your role can view this section but not change it. Changes will be refused.</p>}
        {panel()}
      </div>
    </div>
  )
}
