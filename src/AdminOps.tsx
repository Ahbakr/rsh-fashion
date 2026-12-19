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
