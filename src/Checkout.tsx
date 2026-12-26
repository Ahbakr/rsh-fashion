import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { clearCart, getCart, Layout, money, supabase, TrustRow } from './lib'

type Rate = { id: string; name: string; price: number }
type Pay = { code: string; name: string; description: string | null; is_enabled: boolean }
type Applied = { code: string; discount: number; type: string }
type Loy = { enabled: boolean; value: number; min: number; balance: number }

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
  if (m.includes('COUPON_MIN_SUBTOTAL')) return `This coupon needs a minimum order of $${m.split('COUPON_MIN_SUBTOTAL:')[1] ?? ''}.`
  if (m.includes('COUPON_EXHAUSTED')) return 'This coupon has reached its usage limit.'
  if (m.includes('COUPON_ALREADY_USED')) return 'You have already used this coupon.'
  if (m.includes('COUPON_FIRST_ORDER_ONLY')) return 'This coupon is only valid on a first order.'
  if (m.includes('COUPON_NOT_APPLICABLE')) return 'This coupon does not apply to the items in your bag.'
  if (m.includes('COUPON_INVALID')) return 'This coupon code is not valid.'
  if (m.includes('LOGIN_REQUIRED')) return 'Please sign in to use your reward points.'
  if (m.includes('POINTS_MIN')) return `The minimum to redeem is ${m.split('POINTS_MIN:')[1] ?? ''} points.`
  if (m.includes('POINTS_INSUFFICIENT')) return 'You do not have enough reward points.'
  if (m.includes('POINTS_TOO_MANY')) return 'You are redeeming more points than the order value.'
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
  const [couponInput, setCouponInput] = useState('')
  const [applied, setApplied] = useState<Applied | null>(null)
  const [couponMsg, setCouponMsg] = useState('')
  const [loy, setLoy] = useState<Loy | null>(null)
  const [pts, setPts] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(async ({ data }) => {
      const u = data.user
      if (!u) return
      setF((prev) => ({ ...prev, email: prev.email || (u.email ?? ''), name: prev.name || ((u.user_metadata?.full_name as string) ?? '') }))
      const [s, t] = await Promise.all([
        supabase!.from('loyalty_settings').select('enabled,redemption_value,min_redeem_points').eq('id', 1).maybeSingle(),
        supabase!.from('loyalty_transactions').select('points'),
      ])
      const balance = ((t.data ?? []) as { points: number }[]).reduce((a, b) => a + b.points, 0)
      const st = s.data as { enabled: boolean; redemption_value: number; min_redeem_points: number } | null
      if (st) setLoy({ enabled: st.enabled, value: Number(st.redemption_value), min: st.min_redeem_points, balance })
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
  const shipping = rate ? Number(rate.price) : 0
  const cdisc = applied ? (applied.type === 'free_shipping' ? shipping : applied.discount) : 0
  const pn = Math.max(0, parseInt(pts || '0', 10) || 0)
  const pdisc = loy && pn > 0 ? Math.round(pn * loy.value * 100) / 100 : 0
  const total = Math.max(0, subtotal + shipping - cdisc - pdisc)

  const [gift, setGift] = useState('')

  const applyCoupon = async () => {
    if (!supabase || !couponInput.trim()) return
    if (!f.email.trim()) { setCouponMsg('Enter your email above first.'); return }
    const { data, error } = await supabase.rpc('validate_coupon', {
      p_code: couponInput, p_email: f.email,
      p_items: items.map((i) => ({ slug: i.slug, size: i.size, qty: i.qty })),
      p_shipping_rate_id: rateId || null,
    })
    if (error) { setApplied(null); setCouponMsg(friendly(error.message)); return }
    const d = data as { code: string; discount: number; type: string }
    setApplied({ code: d.code, discount: Number(d.discount), type: d.type })
    setCouponMsg('Coupon applied ✔')
  }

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
      p_coupon_code: applied ? applied.code : null,
      p_redeem_points: pn,
    })
    if (error) { setBusy(false); setErr(friendly(error.message)); return }
    let giftFailed = false
    if (gift.trim()) {
      const r = await supabase.rpc('save_gift_message', { p_order_number: (data as { order_number: string }).order_number, p_email: f.email, p_message: gift })
      giftFailed = !!r.error || r.data !== true
    }
    setBusy(false)
    sessionStorage.setItem('rsh_last_order', JSON.stringify({
      ...(data as object), giftFailed, email: f.email, name: f.name,
      payment_name: method?.name ?? '', payment_desc: method?.description ?? '',
    }))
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
        <form className="coform" data-clarity-mask="True" data-hj-suppress="" onSubmit={submit}>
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
              <input type="radio" name="rate" required checked={rateId === r.id} onChange={() => { setRateId(r.id); setApplied(null); setCouponMsg('') }} />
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
          <label className="giftfield">Gift message (optional)
            <textarea rows={3} maxLength={250} value={gift} onChange={(e) => setGift(e.target.value)} placeholder="We will include your message with the order" />
            <span className="small">{gift.length}/250</span>
          </label>
          <p className="small"><strong>All sales are final</strong> except for damaged, defective or incorrect items. By placing your order you agree to our <Link to="/page/terms-conditions" target="_blank">Terms &amp; Conditions</Link> and <Link to="/page/returns-policy" target="_blank">Returns Policy</Link>.</p>
          <button className="btn gold full" disabled={busy || rates.length === 0 || !pay}>{busy ? 'PLACING ORDER…' : 'PLACE ORDER'}</button>
        </form>
        <aside className="summary">
          <h3>Order summary</h3>
          {items.map((i) => (
            <div className="row sm" key={`${i.slug}-${i.size}-${i.color ?? ''}`}>
              <span>{i.name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty}</span><span>{money(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="promo-in">
            <div className="adm-inline">
              <input className="acct-in" placeholder="Coupon code" value={couponInput} onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setApplied(null); setCouponMsg('') }} />
              <button type="button" className="btn outline smallbtn" onClick={applyCoupon}>APPLY</button>
            </div>
            {couponMsg && <p className="small">{couponMsg}</p>}
            {loy?.enabled && loy.balance > 0 && (
              <div style={{ marginTop: 10 }}>
                <p className="small">You have <strong>{loy.balance}</strong> reward points (worth {money(loy.balance * loy.value)}). Minimum to redeem: {loy.min}.</p>
                <input className="acct-in" type="number" min="0" max={loy.balance} placeholder="Points to use" value={pts} onChange={(e) => setPts(e.target.value)} />
              </div>
            )}
          </div>
          <div className="row"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          {cdisc > 0 && <div className="row"><span>Coupon {applied?.code}</span><span>−{money(cdisc)}</span></div>}
          {pdisc > 0 && <div className="row"><span>Reward points</span><span>−{money(pdisc)}</span></div>}
          <div className="row"><span>Shipping</span><span>{rate ? money(rate.price) : '—'}</span></div>
          <div className="row total"><span>Total</span><strong>{money(total)}</strong></div>
          <p className="small">Final prices and discounts are confirmed by the store when the order is placed.</p>
          <TrustRow compact />
        </aside>
      </section>
    </Layout>
  )
}
