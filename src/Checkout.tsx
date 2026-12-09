import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { clearCart, getCart, Layout, money, supabase } from './lib'

type Rate = { id: string; name: string; price: number }

const friendly = (m: string) => {
  if (m.includes('OUT_OF_STOCK')) return `Sorry, "${m.split('OUT_OF_STOCK:')[1] ?? 'an item'}" is not available in the selected size and quantity.`
  if (m.includes('SHIPPING_UNAVAILABLE')) return 'Please choose a shipping method.'
  if (m.includes('INVALID_EMAIL')) return 'Please enter a valid email address.'
  if (m.includes('PRODUCT_UNAVAILABLE')) return 'One of the items is no longer available.'
  if (m.includes('PAYMENT_METHOD_UNAVAILABLE')) return 'This payment method is not available yet.'
  return 'Something went wrong while placing your order. Please try again.'
}

export default function Checkout() {
  const nav = useNavigate()
  const items = getCart()
  const [rates, setRates] = useState<Rate[]>([])
  const [rateId, setRateId] = useState('')
  const [f, setF] = useState({ email: '', name: '', phone: '', line1: '', line2: '', city: '', state: '', zip: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.from('shipping_rates').select('id,name,price').eq('is_active', true).order('sort_order')
      .then(({ data }) => {
        const r = (data ?? []) as Rate[]
        setRates(r)
        if (r[0]) setRateId(r[0].id)
      })
  }, [])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const rate = rates.find((r) => r.id === rateId)
  const total = subtotal + (rate ? Number(rate.price) : 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || busy) return
    setErr(''); setBusy(true)
    const { data, error } = await supabase.rpc('create_order', {
      p_email: f.email, p_name: f.name, p_phone: f.phone,
      p_address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, zip: f.zip, country: 'US' },
      p_items: items.map((i) => ({ slug: i.slug, size: i.size, qty: i.qty })),
      p_shipping_rate_id: rateId || null,
      p_payment_method: 'cod',
    })
    setBusy(false)
    if (error) { setErr(friendly(error.message)); return }
    sessionStorage.setItem('rsh_last_order', JSON.stringify({ ...(data as object), email: f.email, name: f.name }))
    clearCart()
    nav('/order-confirmation')
  }

  if (items.length === 0) {
    return (
      <Layout>
        <section className="section narrow"><div className="center">
          <p className="sub">Your bag is empty.</p>
          <Link className="btn outline" to="/shop">SHOP ALL</Link>
        </div></section>
      </Layout>
    )
  }

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">CHECKOUT</h2></section>
      <section className="section co">
        <form className="coform" onSubmit={submit}>
          <h3>Contact</h3>
          <input required type="email" placeholder="Email" value={f.email} onChange={set('email')} />
          <input required placeholder="Full name" value={f.name} onChange={set('name')} />
          <input placeholder="Phone (optional)" value={f.phone} onChange={set('phone')} />
          <h3>Shipping address (United States)</h3>
          <input required placeholder="Address" value={f.line1} onChange={set('line1')} />
          <input placeholder="Apartment, suite, etc. (optional)" value={f.line2} onChange={set('line2')} />
          <div className="two">
            <input required placeholder="City" value={f.city} onChange={set('city')} />
            <input required placeholder="State" value={f.state} onChange={set('state')} />
            <input required placeholder="ZIP code" value={f.zip} onChange={set('zip')} />
          </div>
          <h3>Shipping method</h3>
          {rates.length === 0 && <p className="small">Shipping rates are not configured yet.</p>}
          {rates.map((r) => (
            <label className="opt" key={r.id}>
              <input type="radio" name="rate" checked={rateId === r.id} onChange={() => setRateId(r.id)} />
              <span>{r.name}</span><strong>{money(r.price)}</strong>
            </label>
          ))}
          <h3>Payment</h3>
          <label className="opt"><input type="radio" checked readOnly /><span>Cash on Delivery</span></label>
          <p className="small">Card, Apple Pay, Google Pay and PayPal will be added once the payment provider is connected.</p>
          {err && <p className="error">{err}</p>}
          <button className="btn gold full" disabled={busy || rates.length === 0}>{busy ? 'PLACING ORDER…' : 'PLACE ORDER'}</button>
        </form>
        <aside className="summary">
          <h3>Order summary</h3>
          {items.map((i) => (
            <div className="row sm" key={`${i.slug}-${i.size}`}><span>{i.name} · {i.size} × {i.qty}</span><span>{money(i.price * i.qty)}</span></div>
          ))}
          <div className="row"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          <div className="row"><span>Shipping</span><span>{rate ? money(rate.price) : '—'}</span></div>
          <div className="row total"><span>Total</span><strong>{money(total)}</strong></div>
          <p className="small">Final prices are confirmed by the store when the order is placed.</p>
        </aside>
      </section>
    </Layout>
  )
}
