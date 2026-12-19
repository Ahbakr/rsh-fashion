import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { Layout, money, supabase } from './lib'

type OItem = { id: string; product_name: string; size: string | null; color: string | null; qty: number; line_total: number }
type Order = { id: string; order_number: string; created_at: string; status: string; payment_status: string; total: number; order_items: OItem[] }

function AuthForms() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setErr(''); setMsg('')
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setErr('Wrong email or password.')
    } else if (mode === 'up') {
      if (password.length < 8) { setErr('Password must be at least 8 characters.'); setBusy(false); return }
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } })
      if (error) setErr(error.message)
      else if (!data.session) setMsg('Please check your email to confirm your account, then sign in.')
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname })
      if (error) setErr('Could not send the reset email. Please try again later.')
      else setMsg('If an account exists for this email, a reset link has been sent.')
    }
    setBusy(false)
  }

  return (
    <div className="authbox">
      <div className="authtabs">
        <button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Sign in</button>
        <button className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>Create account</button>
      </div>
      <form onSubmit={submit}>
        {mode === 'up' && <input required placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />}
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'forgot' && <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        {err && <p className="error">{err}</p>}
        {msg && <p className="note">{msg}</p>}
        <button className="btn gold full" disabled={busy}>
          {busy ? 'PLEASE WAIT…' : mode === 'in' ? 'SIGN IN' : mode === 'up' ? 'CREATE ACCOUNT' : 'SEND RESET LINK'}
        </button>
        {mode === 'in' && <button type="button" className="linkbtn" onClick={() => setMode('forgot')}>Forgot your password?</button>}
        {mode === 'forgot' && <button type="button" className="linkbtn" onClick={() => setMode('in')}>Back to sign in</button>}
      </form>
    </div>
  )
}

function Recovery({ done }: { done: () => void }) {
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    if (password.length < 8) { setErr('Password must be at least 8 characters.'); return }
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setErr('Could not update the password.'); return }
    sessionStorage.removeItem('rsh_recovery')
    setOk(true)
    setTimeout(done, 1200)
  }
  return (
    <div className="authbox">
      <h3>Choose a new password</h3>
      <form onSubmit={submit}>
        <input required type="password" placeholder="New password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p className="error">{err}</p>}
        {ok && <p className="note">Password updated ✔</p>}
        <button className="btn gold full">SAVE PASSWORD</button>
      </form>
    </div>
  )
}

function Dashboard({ session }: { session: Session }) {
  const [name, setName] = useState('')
  const [saved, setSaved] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [loaded, setLoaded] = useState(false)
  const [tx, setTx] = useState<{ id: string; points: number; type: string; note: string | null; created_at: string }[]>([])
  const [pointValue, setPointValue] = useState(0.01)
  const [rets, setRets] = useState<{ id: string; order_number: string; type: string; status: string; created_at: string }[]>([])

  useEffect(() => {
    if (!supabase) return
    supabase.from('loyalty_transactions').select('id,points,type,note,created_at').order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setTx((data ?? []) as typeof tx))
    supabase.from('loyalty_settings').select('redemption_value').eq('id', 1).maybeSingle()
      .then(({ data }) => { if (data) setPointValue(Number((data as { redemption_value: number }).redemption_value)) })
    supabase.from('return_requests').select('id,order_number,type,status,created_at').order('created_at', { ascending: false })
      .then(({ data }) => setRets((data ?? []) as typeof rets))
    supabase.from('profiles').select('full_name').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setName((data as { full_name?: string | null } | null)?.full_name ?? ''))
    supabase.from('orders')
      .select('id,order_number,created_at,status,payment_status,total,order_items(id,product_name,size,color,qty,line_total)')
      .order('created_at', { ascending: false })
      .then(({ data }) => { setOrders((data ?? []) as unknown as Order[]); setLoaded(true) })
  }, [session.user.id])

  const saveName = async () => {
    if (!supabase) return
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() || null }).eq('id', session.user.id)
    setSaved(error ? 'Could not save.' : 'Saved ✔')
  }

  return (
    <div className="acct">
      <div className="acct-head">
        <div><strong>{name || 'Welcome'}</strong><br /><span className="small">{session.user.email}</span></div>
        <button className="btn outline" onClick={() => supabase?.auth.signOut()}>SIGN OUT</button>
      </div>
      <div className="adm-card">
        <h3>Profile</h3>
        <div className="adm-inline">
          <input className="acct-in" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn gold" onClick={saveName}>SAVE</button>
          <span className="small">{saved}</span>
        </div>
      </div>
      <div className="adm-card">
        <h3>R&amp;SH Rewards</h3>
        <p><strong>{tx.reduce((s, t) => s + t.points, 0)}</strong> points <span className="small">(worth {money(tx.reduce((s, t) => s + t.points, 0) * pointValue)})</span></p>
        {tx.length === 0 && <p className="small">You earn points on delivered orders when you are signed in.</p>}
        <ul className="facts">
          {tx.slice(0, 10).map((t) => <li key={t.id}>{new Date(t.created_at).toLocaleDateString()} · {t.points > 0 ? '+' : ''}{t.points} · {t.note ?? t.type}</li>)}
        </ul>
      </div>
      <h3 className="acct-h">My orders</h3>
      {!loaded && <p className="small">Loading…</p>}
      {loaded && orders.length === 0 && <p className="small">You have no orders yet. <Link to="/shop">Start shopping</Link></p>}
      {orders.map((o) => (
        <div className="adm-card" key={o.id}>
          <div className="adm-row"><strong>{o.order_number}</strong><span>{new Date(o.created_at).toLocaleDateString()}</span><strong>{money(o.total)}</strong></div>
          <p className="small">Status: <strong>{o.status}</strong> · Payment: {o.payment_status}</p>
          <ul className="facts">
            {o.order_items.map((i) => <li key={i.id}>{i.product_name} · {i.color ? `${i.color} · ` : ''}{i.size} × {i.qty}</li>)}
          </ul>
          {(o.status === 'shipped' || o.status === 'delivered') && <p className="small"><Link to={`/returns?order=${o.order_number}`}>Request a return or exchange</Link></p>}
        </div>
      ))}
      {rets.length > 0 && (
        <>
          <h3 className="acct-h">My returns</h3>
          {rets.map((r) => (
            <div className="adm-card" key={r.id}>
              <div className="adm-row"><strong>{r.order_number}</strong><span>{r.type}</span><span>{new Date(r.created_at).toLocaleDateString()}</span><strong>{r.status}</strong></div>
            </div>
          ))}
        </>
      )}
      <p className="small"><Link to="/track-order">Track an order with its number</Link></p>
    </div>
  )
}

export default function Account() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [recovery, setRecovery] = useState(sessionStorage.getItem('rsh_recovery') === '1')

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">MY ACCOUNT</h2></section>
      <section className="section narrow">
        {!ready ? <p className="msg">Loading…</p>
          : recovery && session ? <Recovery done={() => setRecovery(false)} />
          : session ? <Dashboard session={session} />
          : <AuthForms />}
      </section>
    </Layout>
  )
}
