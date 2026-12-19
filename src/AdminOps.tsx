import { useEffect, useState } from 'react'
import { supabase } from './lib'

const rel = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

/* ---------------- stock alerts ---------------- */
type Alert = { id: string; product_id: string; size: string | null; color: string | null; email: string; created_at: string; notified_at: string | null; products: unknown }
type Group = { key: string; name: string; size: string; color: string; ids: string[]; emails: string[]; stock: number }

export function StockAlerts() {
  const [groups, setGroups] = useState<Group[]>([])
  const [done, setDone] = useState(0)
  const [note, setNote] = useState('Loading…')

  const load = async () => {
    if (!supabase) return
    const { data, error } = await supabase.from('stock_alerts').select('id,product_id,size,color,email,created_at,notified_at,products(name)').order('created_at', { ascending: false }).limit(2000)
    if (error) { setNote('Could not load. Was the SQL run?'); return }
    const alerts = (data ?? []) as Alert[]
    const pids = Array.from(new Set(alerts.map((a) => a.product_id)))
    const stockMap: Record<string, number> = {}
    if (pids.length) {
      const v = await supabase.from('product_variants').select('product_id,size,color,stock').in('product_id', pids)
      ;(v.data ?? []).forEach((r: { product_id: string; size: string | null; color: string | null; stock: number }) => {
        const k = `${r.product_id}|${r.size ?? ''}|${r.color ?? ''}`
        stockMap[k] = (stockMap[k] ?? 0) + Number(r.stock)
        const kAny = `${r.product_id}||`
        stockMap[kAny] = (stockMap[kAny] ?? 0) + Number(r.stock)
      })
    }
    const m = new Map<string, Group>()
    alerts.filter((a) => !a.notified_at).forEach((a) => {
      const k = `${a.product_id}|${a.size ?? ''}|${a.color ?? ''}`
      const g = m.get(k) ?? { key: k, name: rel(a.products as { name: string } | { name: string }[] | null)?.name ?? '', size: a.size ?? 'any', color: a.color ?? 'any', ids: [], emails: [], stock: stockMap[k] ?? 0 }
      g.ids.push(a.id); g.emails.push(a.email); m.set(k, g)
    })
    setGroups([...m.values()].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || b.emails.length - a.emails.length))
    setDone(alerts.filter((a) => a.notified_at).length)
    setNote(m.size ? '' : 'No waiting requests.')
  }
  useEffect(() => { load() }, [])

  const markDone = async (g: Group) => {
    if (!supabase) return
    const { error } = await supabase.from('stock_alerts').update({ notified_at: new Date().toISOString() }).in('id', g.ids)
    if (error) { alert('Could not save.'); return }
    load()
  }
  const copy = async (g: Group) => {
    try { await navigator.clipboard.writeText(g.emails.join(', ')); alert('Emails copied. Paste them into the BCC field of your email.') } catch { alert(g.emails.join(', ')) }
  }

  return (
    <div>
      <h2>Back-in-stock requests</h2>
      <p className="small">Customers who asked to be emailed when an item returns. Items that are back in stock are listed first. Copy the emails, send your message, then press "Mark as notified". ({done} already notified.)</p>
      {note && <p className="small">{note}</p>}
      {groups.map((g) => (
        <div className="adm-card" key={g.key}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <strong>{g.name}</strong><span>Color: {g.color}</span><span>Size: {g.size}</span>
            <span className={g.stock > 0 ? 'badge2 on' : 'badge2'}>{g.stock > 0 ? `Back in stock (${g.stock})` : 'Still out of stock'}</span>
          </div>
          <p className="small">{g.emails.length} waiting: {g.emails.slice(0, 5).join(', ')}{g.emails.length > 5 ? '…' : ''}</p>
          <div className="adm-controls">
            <button className="btn gold smallbtn" onClick={() => copy(g)}>Copy emails</button>
            <button className="btn outline smallbtn" onClick={() => markDone(g)}>Mark as notified</button>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------------- returns ---------------- */
type Ret = {
  id: string; order_number: string; email: string; type: string; reason: string; details: string | null
  items: { name: string; size: string; color: string; qty: number }[]; status: string; admin_note: string | null; created_at: string
}
const RSTATUS = ['new', 'approved', 'rejected', 'received', 'refunded', 'closed']

function RetCard({ r, onSaved }: { r: Ret; onSaved: (r: Ret) => void }) {
  const [status, setStatus] = useState(r.status)
  const [note, setNote] = useState(r.admin_note ?? '')
  const [msg, setMsg] = useState('')
  const save = async () => {
    if (!supabase) return
    const { error } = await supabase.from('return_requests').update({ status, admin_note: note || null, updated_at: new Date().toISOString() }).eq('id', r.id)
    if (error) { setMsg('Could not save.'); return }
    setMsg('Saved ✔'); onSaved({ ...r, status, admin_note: note || null })
  }
  return (
    <div className="adm-card">
      <div className="adm-row" style={{ cursor: 'default' }}>
        <strong>{r.order_number}</strong><span className="badge2">{r.type}</span><span>{r.email}</span><span className="small">{new Date(r.created_at).toLocaleString()}</span>
      </div>
      <p><strong>Reason:</strong> {r.reason}</p>
      <ul className="facts">{r.items.map((i, k) => <li key={k}>{i.name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty}</li>)}</ul>
      {r.details && <p className="prewrap small">{r.details}</p>}
      <div className="adm-controls">
        <label>Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>{RSTATUS.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <a className="btn outline smallbtn" href={`mailto:${r.email}?subject=${encodeURIComponent('Your R&SH ' + r.type + ' request ' + r.order_number)}`}>Email customer</a>
      </div>
      <label className="pf">Internal note (the customer does not see this)
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="adm-save"><button className="btn gold smallbtn" onClick={save}>SAVE</button><span className="small">{msg}</span></div>
    </div>
  )
}

export function ReturnsAdmin() {
  const [list, setList] = useState<Ret[]>([])
  const [filter, setFilter] = useState('open')
  const [note, setNote] = useState('Loading…')
  useEffect(() => {
    if (!supabase) return
    supabase.from('return_requests').select('*').order('created_at', { ascending: false }).limit(500).then(({ data, error }) => {
      if (error) { setNote('Could not load. Was the SQL run?'); return }
      setList((data ?? []) as Ret[]); setNote((data ?? []).length ? '' : 'No return requests yet.')
    })
  }, [])
  const shown = list.filter((r) => filter === 'all' || (filter === 'open' ? ['new', 'approved', 'received'].includes(r.status) : r.status === filter))
  return (
    <div>
      <h2>Returns &amp; exchanges</h2>
      <p className="small">Receiving a return does not put the item back in stock automatically (for hygiene reasons you decide). Adjust stock in Products if you resell it.</p>
      <label className="small">Show <select value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="open">Open requests</option><option value="all">All</option>{RSTATUS.map((s) => <option key={s}>{s}</option>)}
      </select></label>
      {note && <p className="small">{note}</p>}
      {shown.map((r) => <RetCard key={r.id} r={r} onSaved={(n) => setList(list.map((x) => (x.id === n.id ? n : x)))} />)}
    </div>
  )
}

/* ---------------- abandoned carts ---------------- */
type CartRow = {
  id: string; token: string; email: string | null; items: { name: string; size: string; color: string; qty: number; price: number }[]
  item_count: number; value: number; status: string; recovered_order_number: string | null; reminder_sent_at: string | null; last_activity: string
}
const money2 = (n: number) => '$' + Number(n).toFixed(2)

export function AbandonedCarts() {
  const [carts, setCarts] = useState<CartRow[]>([])
  const [hours, setHours] = useState(1)
  const [view, setView] = useState('abandoned')
  const [note, setNote] = useState('Loading…')

  const load = () => {
    if (!supabase) return
    supabase.from('abandoned_carts').select('id,token,email,items,item_count,value,status,recovered_order_number,reminder_sent_at,last_activity')
      .order('last_activity', { ascending: false }).limit(1000)
      .then(({ data, error }) => {
        if (error) { setNote('Could not load. Was the SQL run?'); return }
        setCarts((data ?? []) as CartRow[]); setNote('')
      })
  }
  useEffect(load, [])

  const now = Date.now()
  const isAband = (c: CartRow) => c.status === 'open' && c.item_count > 0 && now - new Date(c.last_activity).getTime() > hours * 3600000
  const aband = carts.filter(isAband)
  const withEmail = aband.filter((c) => c.email)
  const recovered = carts.filter((c) => c.status === 'recovered')
  const sum = (l: CartRow[]) => l.reduce((s, c) => s + Number(c.value), 0)
  const rate = aband.length + recovered.length ? Math.round((recovered.length / (aband.length + recovered.length)) * 100) : 0
  const shown = view === 'abandoned' ? aband : view === 'email' ? withEmail : view === 'recovered' ? recovered : carts

  const patch = async (c: CartRow, p: Partial<CartRow>) => {
    if (!supabase) return
    const { error } = await supabase.from('abandoned_carts').update(p).eq('id', c.id)
    if (error) { alert('Could not save.'); return }
    setCarts(carts.map((x) => (x.id === c.id ? { ...x, ...p } : x)))
  }
  const del = async (c: CartRow) => {
    if (!supabase || !confirm('Delete this record?')) return
    const { error } = await supabase.from('abandoned_carts').delete().eq('id', c.id)
    if (!error) setCarts(carts.filter((x) => x.id !== c.id))
  }
  const purge = async () => {
    if (!supabase || !confirm('Delete every cart record older than 90 days?')) return
    const cutoff = new Date(Date.now() - 90 * 86400000).toISOString()
    const { error } = await supabase.from('abandoned_carts').delete().lt('last_activity', cutoff)
    if (error) { alert('Could not delete.'); return }
    load()
  }
  const mailto = (c: CartRow) => {
    const nl = String.fromCharCode(10)
    const link = `${window.location.origin}${window.location.pathname}#/restore-cart/${c.token}`
    const body = `Hello,${nl}${nl}You left some items in your R&SH bag. You can pick up where you left off here:${nl}${link}${nl}${nl}R&SH`
    return `mailto:${c.email}?subject=${encodeURIComponent('Your R&SH bag is waiting')}&body=${encodeURIComponent(body)}`
  }

  return (
    <div>
      <h2>Abandoned carts</h2>
      <p className="small">Carts that were left without an order. An email is attached only when the customer is signed in or typed it at checkout. Reminders are sent by you from this page; make sure you follow the email laws that apply to your business.</p>
      <div className="kpis">
        <div className="kpi"><span>Abandoned</span><b>{aband.length}</b><small>{money2(sum(aband))}</small></div>
        <div className="kpi"><span>With an email</span><b>{withEmail.length}</b><small>{money2(sum(withEmail))}</small></div>
        <div className="kpi"><span>Recovered</span><b>{recovered.length}</b><small>{money2(sum(recovered))}</small></div>
        <div className="kpi"><span>Recovery rate</span><b>{rate}%</b></div>
      </div>
      <div className="adm-inline" style={{ margin: '10px 0' }}>
        <label>Show <select value={view} onChange={(e) => setView(e.target.value)}>
          <option value="abandoned">Abandoned</option><option value="email">Abandoned with email</option><option value="recovered">Recovered</option><option value="all">Everything</option>
        </select></label>
        <label>Count a cart as abandoned after <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          <option value={1}>1 hour</option><option value={3}>3 hours</option><option value={24}>24 hours</option>
        </select></label>
        <button className="linkbtn" onClick={purge}>Delete records older than 90 days</button>
      </div>
      {note && <p className="small">{note}</p>}
      {shown.map((c) => (
        <div className="adm-card" key={c.id}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <strong>{c.email ?? 'Anonymous visitor'}</strong><strong>{money2(c.value)}</strong>
            <span className="small">{new Date(c.last_activity).toLocaleString()}</span>
            <span className={c.status === 'recovered' ? 'badge2 on' : 'badge2'}>{c.status === 'recovered' ? `Recovered ${c.recovered_order_number ?? ''}` : c.status}</span>
          </div>
          <ul className="facts">{c.items.map((i, k) => <li key={k}>{i.name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty}</li>)}</ul>
          <div className="adm-controls">
            {c.email && c.status === 'open' && <a className="btn gold smallbtn" href={mailto(c)} onClick={() => patch(c, { reminder_sent_at: new Date().toISOString() })}>Email reminder</a>}
            {c.reminder_sent_at && <span className="small">Reminder opened {new Date(c.reminder_sent_at).toLocaleDateString()}</span>}
            {c.status === 'open' && <button className="btn outline smallbtn" onClick={() => patch(c, { status: 'dismissed' })}>Dismiss</button>}
            <button className="linkbtn" onClick={() => del(c)}>Delete</button>
          </div>
        </div>
      ))}
      {!note && shown.length === 0 && <p className="small">Nothing here yet.</p>}
    </div>
  )
}
