import { useEffect, useState } from 'react'
import { money, supabase } from './lib'

type Coupon = {
  id: string; code: string; type: string; value: number; min_subtotal: number; max_uses: number | null; uses_count: number
  one_per_customer: boolean; first_order_only: boolean; customer_email: string | null; applies_to: string
  expires_at: string | null; is_active: boolean
}
type Settings = { enabled: boolean; points_per_dollar: number; redemption_value: number; min_redeem_points: number }

function Coupons() {
  const [list, setList] = useState<Coupon[]>([])
  const [cats, setCats] = useState<{ id: string; name: string }[]>([])
  const [prods, setProds] = useState<{ id: string; name: string }[]>([])
  const [msg, setMsg] = useState('')
  const [f, setF] = useState({
    code: '', type: 'percent', value: '10', min_subtotal: '0', max_uses: '', expires: '', one_per_customer: true,
    first_order_only: false, customer_email: '', applies_to: 'all', target: '',
  })

  const load = () => {
    if (!supabase) return
    supabase.from('coupons').select('*').order('created_at', { ascending: false })
      .then(({ data, error }) => { if (error) setMsg('Could not load coupons. Was the Step 17 SQL run?'); else setList((data ?? []) as Coupon[]) })
  }
  useEffect(() => {
    load()
    if (!supabase) return
    supabase.from('categories').select('id,name').order('sort_order').then(({ data }) => setCats((data ?? []) as { id: string; name: string }[]))
    supabase.from('products').select('id,name').order('sort_order').then(({ data }) => setProds((data ?? []) as { id: string; name: string }[]))
  }, [])

  const create = async () => {
    if (!supabase) return
    const code = f.code.trim().toUpperCase()
    const value = Number(f.value)
    if (!code || (f.type !== 'free_shipping' && (isNaN(value) || value <= 0)) || (f.type === 'percent' && value > 100)) { setMsg('Check the code and the value (percent must be 1–100).'); return }
    if (f.applies_to !== 'all' && !f.target) { setMsg('Choose the category or product this coupon applies to.'); return }
    const { error } = await supabase.from('coupons').insert({
      code, type: f.type, value: f.type === 'free_shipping' ? 0 : value, min_subtotal: Number(f.min_subtotal) || 0,
      max_uses: f.max_uses ? parseInt(f.max_uses, 10) : null,
      expires_at: f.expires ? new Date(f.expires + 'T23:59:59').toISOString() : null,
      one_per_customer: f.one_per_customer, first_order_only: f.first_order_only,
      customer_email: f.customer_email.trim().toLowerCase() || null, applies_to: f.applies_to,
      category_id: f.applies_to === 'category' ? f.target : null, product_id: f.applies_to === 'product' ? f.target : null,
    })
    setMsg(error ? 'Could not create the coupon (is the code already used?).' : 'Coupon created ✔')
    if (!error) { setF({ ...f, code: '' }); load() }
  }
  const toggle = async (c: Coupon) => {
    if (!supabase) return
    await supabase.from('coupons').update({ is_active: !c.is_active }).eq('id', c.id)
    load()
  }
  const del = async (c: Coupon) => {
    if (!supabase || !confirm(`Delete coupon ${c.code}?`)) return
    await supabase.from('coupons').delete().eq('id', c.id)
    load()
  }
  const label = (c: Coupon) => (c.type === 'percent' ? `${c.value}% off` : c.type === 'fixed' ? `${money(c.value)} off` : 'Free shipping')

  return (
    <div>
      <h3>Coupons</h3>
      {msg && <p className="note">{msg}</p>}
      {list.map((c) => (
        <div className="adm-card" key={c.id}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <strong>{c.code}</strong><span>{label(c)}</span>
            <span className="small">Used {c.uses_count}{c.max_uses ? ` / ${c.max_uses}` : ''}</span>
            <span className={c.is_active ? 'badge2 on' : 'badge2'}>{c.is_active ? 'Active' : 'Disabled'}</span>
          </div>
          <p className="small">
            {c.min_subtotal > 0 ? `Min order ${money(c.min_subtotal)} · ` : ''}{c.applies_to !== 'all' ? `Only ${c.applies_to} · ` : ''}
            {c.first_order_only ? 'First order only · ' : ''}{c.one_per_customer ? 'One use per customer · ' : ''}
            {c.customer_email ? `For ${c.customer_email} · ` : ''}{c.expires_at ? `Expires ${new Date(c.expires_at).toLocaleDateString()}` : 'No expiry'}
          </p>
          <div className="adm-save">
            <button className="btn outline smallbtn" onClick={() => toggle(c)}>{c.is_active ? 'Disable' : 'Enable'}</button>
            <button className="linkbtn" onClick={() => del(c)}>Delete</button>
          </div>
        </div>
      ))}
      <div className="adm-card">
        <strong>New coupon</strong>
        <div className="adm-fields" style={{ marginTop: 8 }}>
          <label className="pf">Code<input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
          <div className="adm-inline">
            <label>Type <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              <option value="percent">Percent off</option><option value="fixed">Fixed amount off</option><option value="free_shipping">Free shipping</option>
            </select></label>
            {f.type !== 'free_shipping' && <label>{f.type === 'percent' ? 'Percent' : 'Amount $'} <input type="number" min="0" step="0.01" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>}
            <label>Min order $ <input type="number" min="0" value={f.min_subtotal} onChange={(e) => setF({ ...f, min_subtotal: e.target.value })} /></label>
            <label>Max uses <input type="number" min="1" placeholder="∞" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} /></label>
            <label>Expires <input type="date" value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></label>
          </div>
          <div className="adm-inline">
            <label>Applies to <select value={f.applies_to} onChange={(e) => setF({ ...f, applies_to: e.target.value, target: '' })}>
              <option value="all">Everything</option><option value="category">One category</option><option value="product">One product</option>
            </select></label>
            {f.applies_to === 'category' && <select value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}><option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
            {f.applies_to === 'product' && <select value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}><option value="">Choose…</option>{prods.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          </div>
          <div className="adm-inline">
            <label><input type="checkbox" checked={f.one_per_customer} onChange={(e) => setF({ ...f, one_per_customer: e.target.checked })} /> One use per customer</label>
            <label><input type="checkbox" checked={f.first_order_only} onChange={(e) => setF({ ...f, first_order_only: e.target.checked })} /> First order only</label>
          </div>
          <label className="pf">Only for this customer email (optional)<input value={f.customer_email} onChange={(e) => setF({ ...f, customer_email: e.target.value })} /></label>
          <div><button className="btn gold smallbtn" onClick={create}>Create coupon</button></div>
        </div>
      </div>
    </div>
  )
}

function Rewards() {
  const [s, setS] = useState<Settings | null>(null)
  const [msg, setMsg] = useState('')
  const [email, setEmail] = useState('')
  const [points, setPoints] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.from('loyalty_settings').select('enabled,points_per_dollar,redemption_value,min_redeem_points').eq('id', 1).maybeSingle()
      .then(({ data }) => setS(data as Settings | null))
  }, [])

  const save = async () => {
    if (!supabase || !s) return
    const { error } = await supabase.from('loyalty_settings').update({
      enabled: s.enabled, points_per_dollar: Number(s.points_per_dollar), redemption_value: Number(s.redemption_value), min_redeem_points: Number(s.min_redeem_points),
    }).eq('id', 1)
    setMsg(error ? 'Could not save.' : 'Rewards settings saved ✔')
  }
  const adjust = async () => {
    if (!supabase) return
    const n = parseInt(points, 10)
    if (!email.trim() || !n) { setMsg('Enter the customer email and a number of points (negative to remove).'); return }
    const { data } = await supabase.from('profiles').select('id').eq('email', email.trim()).maybeSingle()
    if (!data) { setMsg('No customer account with this email.'); return }
    const { error } = await supabase.from('loyalty_transactions').insert({ user_id: (data as { id: string }).id, points: n, type: 'adjust', note: note || 'Manual adjustment' })
    setMsg(error ? 'Could not adjust points.' : 'Points adjusted ✔')
    if (!error) { setPoints(''); setNote('') }
  }

  if (!s) return <p className="small">Loading rewards settings…</p>
  return (
    <div>
      <h3 style={{ marginTop: 24 }}>R&amp;SH Rewards</h3>
      {msg && <p className="note">{msg}</p>}
      <div className="adm-card">
        <strong>Program settings</strong>
        <div className="adm-fields" style={{ marginTop: 8 }}>
          <label className="adm-inline"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Program enabled</label>
          <label className="pf">Points earned per $1 spent<input type="number" step="0.01" min="0" value={s.points_per_dollar} onChange={(e) => setS({ ...s, points_per_dollar: Number(e.target.value) })} /></label>
          <label className="pf">Value of 1 point in $ (0.01 = 100 points = $1)<input type="number" step="0.0001" min="0" value={s.redemption_value} onChange={(e) => setS({ ...s, redemption_value: Number(e.target.value) })} /></label>
          <label className="pf">Minimum points to redeem<input type="number" min="0" value={s.min_redeem_points} onChange={(e) => setS({ ...s, min_redeem_points: Number(e.target.value) })} /></label>
          <div><button className="btn gold smallbtn" onClick={save}>Save settings</button></div>
          <p className="small">Points are earned when an order is marked Delivered (only for signed-in customers) and are taken back if the order is cancelled or refunded.</p>
        </div>
      </div>
      <div className="adm-card">
        <strong>Adjust a customer&apos;s points</strong>
        <div className="adm-inline" style={{ marginTop: 8 }}>
          <input placeholder="Customer email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="number" placeholder="Points (+/−)" value={points} onChange={(e) => setPoints(e.target.value)} />
          <input placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn gold smallbtn" onClick={adjust}>Apply</button>
        </div>
      </div>
    </div>
  )
}

export default function AdminCoupons() {
  return (
    <div>
      <h2>Coupons &amp; rewards</h2>
      <Coupons />
      <Rewards />
    </div>
  )
}
