import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { clearCart, getCart, Layout, money, supabase } from './lib'

type Rate = { id: string; name: string; price: number }
type Pay = { code: string; name: string; description: string | null; is_enabled: boolean }

const friendly = (m: string) => {
  if (m.includes('OUT_OF_STOCK')) return `Sorry, "${m.split('OUT_OF_STOCK:')[1] ?? 'an item'}" is not available in the selected option and quantity.`
  if (m.includes('SHIPPING_UNAVAILABLE')) return 'Please choose a shipping method.'
  if (m.includes('INVALID_EMAIL')) return 'Please enter a valid email address.'
  if (m.includes('INVALID_NAME')) return 'Please enter your full name.'
  if (m.includes('PHONE_REQUIRED')) return 'Please enter your phone number.'
  if (m.includes('ADDRESS_REQUIRED')) return 'Please complete every address field.'
  if (m.includes('COLOR_REQUIRED')) return 'Please choose a color for each item in your bag.'
  if (m.includes('PRODUCT_UNAVAILABLE')) return 'One of the items is no longer available.'
  if (m.includes('PAYMENT_METHOD_UNAVAILABLE')) return 'This payment method is not available yet.'
  return 'Something went wrong while placing your order. Please try again.'
}

export default function Checkout() {
  const nav = useNavigate()
  const items = getCart()
  const [rates, setRates] = useState<Rate[]>([])
  const [rateId, setRateId] = useState('')
  const [pays, setPays] = useState<Pay[]>([])
  const [pay, setPay] = useState('')
  const [f, setF] = useState({ email: '', name: '', phone: '', line1: '', line2: '', city: '', state: '', zip: '', country: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user
      if (u) setF((prev) => ({ ...prev, email: prev.email || (u.email ?? ''), name: prev.name || ((u.user_metadata?.full_name as string) ?? '') }))
    })
    supabase.from('shipping_rates').select('id,name,price').eq('is_active', true).order('sort_order')
      .then(({ data }) => {
        const r = (data ?? []) as Rate[]
        setRates(r)
        if (r[0]) setRateId(r[0].id)
      })
    supabase.from('payment_methods').select('code,name,description,is_enabled').eq('is_active', true).order('sort_order')
      .then(({ data }) => {
        const r = (data ?? []) as Pay[]
        setPays(r)
        const first = r.find((x) => x.is_enabled)
        if (first) setPay(first.code)
      })
  }, [])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const rate = rates.find((r) => r.id === rateId)
  const method = pays.find((x) => x.code === pay)
  const total = subtotal + (rate ? Number(rate.price) : 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || busy) return
    setErr(''); setBusy(true)
    const { data, error } = await supabase.rpc('create_order', {
      p_email: f.email, p_name: f.name, p_phone: f.phone,
      p_address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, zip: f.zip, country: f.country },
      p_items: items.map((i) => ({ slug: i.slug, size: i.size, color: i.color ?? '', qty: i.qty })),
      p_shipping_rate_id: rateId || null,
      p_payment_method: pay,
    })
    if (error) { setBusy(false); setErr(friendly(error.message)); return }
    const order = data as { order_number: string }
    sessionStorage.setItem('rsh_last_order', JSON.stringify({
      ...(data as object), email: f.email, name: f.name, pay_code: pay,
      payment_name: method?.name ?? '', payment_desc: method?.description ?? '',
    }))
    clearCart()
    if (pay === 'card' || pay === 'paypal') {
      const r = await supabase.functions.invoke('payments', {
        body: { action: pay === 'card' ? 'stripe_session' : 'paypal_create', order_number: order.order_number, email: f.email },
      })
      const link = (r.data as { url?: string } | null)?.url
      if (r.error || !link) {
        setBusy(false)
        sessionStorage.setItem('rsh_pay_return', JSON.stringify({ result: 'failed' }))
        nav('/payment-return')
        return
      }
      window.location.href = link
      return
    }
    setBusy(false)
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
          <input required type="tel" placeholder="Phone" value={f.phone} onChange={set('phone')} />
          <h3>Shipping address</h3>
          <input required placeholder="Country" value={f.country} onChange={set('country')} />
          <input required placeholder="Address" value={f.line1} onChange={set('line1')} />
          <input required placeholder="Apartment, suite, etc." value={f.line2} onChange={set('line2')} />
          <div className="two">
            <input required placeholder="City" value={f.city} onChange={set('city')} />
            <input required placeholder="State" value={f.state} onChange={set('state')} />
            <input required placeholder="ZIP / Postal code" value={f.zip} onChange={set('zip')} />
          </div>
          <h3>Shipping method</h3>
          {rates.length === 0 && <p className="small">Shipping rates are not configured yet.</p>}
          {rates.map((r) => (
            <label className="opt" key={r.id}>
              <input type="radio" name="rate" required checked={rateId === r.id} onChange={() => setRateId(r.id)} />
              <span>{r.name}</span><strong>{money(r.price)}</strong>
            </label>
          ))}
          <h3>Payment</h3>
          {pays.map((x) => (
            <label className={x.is_enabled ? 'opt' : 'opt off'} key={x.code}>
              <input type="radio" name="pay" required disabled={!x.is_enabled} checked={pay === x.code} onChange={() => setPay(x.code)} />
              <span>{x.name}</span>{!x.is_enabled && <em>Coming soon</em>}
            </label>
          ))}
          {method?.description && <p className="small">{method.description}</p>}
          {err && <p className="error">{err}</p>}
          <button className="btn gold full" disabled={busy || rates.length === 0 || !pay}>{busy ? 'PLACING ORDER…' : 'PLACE ORDER'}</button>
        </form>
        <aside className="summary">
          <h3>Order summary</h3>
          {items.map((i) => (
            <div className="row sm" key={`${i.slug}-${i.size}-${i.color ?? ''}`}>
              <span>{i.name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty}</span><span>{money(i.price * i.qty)}</span>
            </div>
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
