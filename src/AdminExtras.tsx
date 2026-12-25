import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { Loader, supabase } from './lib'

const STAFF = ['owner', 'super_admin', 'store_manager', 'marketing_manager', 'content_editor']

type Msg = { id: string; name: string; email: string; phone: string | null; subject: string; message: string; status: string; created_at: string }

export function Messages() {
  const [list, setList] = useState<Msg[]>([])
  const [note, setNote] = useState('Loading…')
  const load = () => {
    if (!supabase) return
    supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(200).then(({ data, error }) => {
      if (error) { setNote('Could not load messages. Was the SQL run?'); return }
      setList((data ?? []) as Msg[]); setNote((data ?? []).length ? '' : 'No messages yet.')
    })
  }
  useEffect(load, [])
  const setStatus = async (m: Msg, status: string) => {
    if (!supabase) return
    const { error } = await supabase.from('contact_messages').update({ status }).eq('id', m.id)
    if (!error) setList(list.map((x) => (x.id === m.id ? { ...x, status } : x)))
  }
  const del = async (m: Msg) => {
    if (!supabase || !confirm('Delete this message for good?')) return
    const { error } = await supabase.from('contact_messages').delete().eq('id', m.id)
    if (!error) setList(list.filter((x) => x.id !== m.id))
  }
  const unread = list.filter((m) => m.status === 'new').length
  return (
    <div>
      <h2>Messages {unread > 0 && <span className="badge2 warn">{unread} new</span>}</h2>
      {note && <p className="small">{note}</p>}
      {list.map((m) => (
        <div className="adm-card" key={m.id}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <strong>{m.subject}</strong><span>{m.name}</span><span className="small">{new Date(m.created_at).toLocaleString()}</span>
          </div>
          <p className="small">{m.email}{m.phone ? ` · ${m.phone}` : ''}</p>
          <p className="prewrap" style={{ margin: '8px 0' }}>{m.message}</p>
          <div className="adm-controls">
            <a className="btn gold smallbtn" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + m.subject)}`}>Reply by email</a>
            <label>Status
              <select value={m.status} onChange={(e) => setStatus(m, e.target.value)}>
                {['new', 'read', 'archived'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <button className="linkbtn" onClick={() => del(m)}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  )
}

const FIELDS: { key: string; label: string; hint: string; ok: (v: string) => boolean }[] = [
  { key: 'ga4_id', label: 'Google Analytics 4 – Measurement ID', hint: 'Looks like G-XXXXXXXXXX', ok: (v) => /^G-[A-Z0-9]+$/.test(v) },
  { key: 'gtm_id', label: 'Google Tag Manager – Container ID', hint: 'Looks like GTM-XXXXXXX', ok: (v) => /^GTM-[A-Z0-9]+$/.test(v) },
  { key: 'meta_pixel_id', label: 'Meta Pixel – Pixel ID', hint: 'Numbers only', ok: (v) => /^[0-9]{5,20}$/.test(v) },
  { key: 'clarity_id', label: 'Microsoft Clarity – Project ID', hint: 'Letters and numbers', ok: (v) => /^[a-z0-9]{6,20}$/i.test(v) },
]

const SOCIAL = [
  { key: 'social_instagram', label: 'Instagram', hint: 'https://instagram.com/yourpage' },
  { key: 'social_facebook', label: 'Facebook', hint: 'https://facebook.com/yourpage' },
  { key: 'social_pinterest', label: 'Pinterest', hint: 'https://pinterest.com/yourpage' },
  { key: 'social_tiktok', label: 'TikTok', hint: 'https://tiktok.com/@yourpage' },
]

function SocialLinks() {
  const [vals, setVals] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!supabase) return
    supabase.from('public_settings').select('key,value').in('key', SOCIAL.map((f) => f.key)).then(({ data }) => {
      const o: Record<string, string> = {}
      ;(data ?? []).forEach((r: { key: string; value: string }) => { o[r.key] = r.value })
      setVals(o)
    })
  }, [])
  const save = async () => {
    if (!supabase) return
    for (const f of SOCIAL) {
      const v = (vals[f.key] ?? '').trim()
      if (v && !/^https:\/\/\S+$/i.test(v)) { setMsg(`${f.label}: the link must start with https://`); return }
    }
    for (const f of SOCIAL) {
      const v = (vals[f.key] ?? '').trim()
      const r = v
        ? await supabase.from('public_settings').upsert({ key: f.key, value: v, updated_at: new Date().toISOString() })
        : await supabase.from('public_settings').delete().eq('key', f.key)
      if (r.error) { setMsg(`Could not save: ${r.error.message}`); return }
    }
    setMsg('Saved ✔ Reload the store to see the links at the bottom of the page.')
  }
  return (
    <div>
      <h2>Social media links</h2>
      <p className="small">Paste the full link of each page. An empty field hides that name from the store footer.</p>
      <div className="adm-card">
        {SOCIAL.map((f) => (
          <label className="pf" key={f.key}>{f.label}
            <input type="url" placeholder={f.hint} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
          </label>
        ))}
        <button className="btn gold" onClick={save}>SAVE LINKS</button>
        {msg && <p className="note">{msg}</p>}
      </div>
    </div>
  )
}

export function Tracking() {
  const [vals, setVals] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!supabase) return
    supabase.from('public_settings').select('key,value').then(({ data }) => {
      const o: Record<string, string> = {}
      ;(data ?? []).forEach((r: { key: string; value: string }) => { o[r.key] = r.value })
      setVals(o)
    })
  }, [])
  const save = async () => {
    if (!supabase) return
    for (const f of FIELDS) {
      const v = (vals[f.key] ?? '').trim()
      if (v && !f.ok(v)) { setMsg(`Check the format of: ${f.label}`); return }
    }
    for (const f of FIELDS) {
      const v = (vals[f.key] ?? '').trim()
      const r = v
        ? await supabase.from('public_settings').upsert({ key: f.key, value: v, updated_at: new Date().toISOString() })
        : await supabase.from('public_settings').delete().eq('key', f.key)
      if (r.error) { setMsg('Could not save. Was the SQL run?'); return }
    }
    setMsg('Saved ✔ These IDs are loaded only after a visitor accepts cookies. Check each tool’s own dashboard to confirm data arrives.')
  }
  return (
    <div>
      <SocialLinks />
      <h2>Tracking &amp; analytics</h2>
      <p className="small">Leave a field empty to turn that tool off. If every field is empty, the cookie banner is not shown. Only paste public IDs here, never passwords or secret keys.</p>
      <div className="adm-card">
        {FIELDS.map((f) => (
          <label className="pf" key={f.key}>{f.label} <span className="small">({f.hint})</span>
            <input value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            <span className="small">{vals[f.key] ? 'ID saved' : 'Not set'}</span>
          </label>
        ))}
        <button className="btn gold" onClick={save}>SAVE</button>
        {msg && <p className="note">{msg}</p>}
      </div>
    </div>
  )
}

export default function AdminExtras() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  const [tab, setTab] = useState<'messages' | 'tracking'>('messages')
  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!supabase || !session) { setRole(null); return }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle().then(({ data }) => setRole((data as { role?: string } | null)?.role ?? 'none'))
  }, [session])

  if (!ready || (session && role === null)) return <Loader page />
  if (!session || !STAFF.includes(role ?? '')) {
    return <div className="adm-login"><div><h1 className="logo">R&amp;SH</h1><p className="error">Please sign in with an admin account at the Admin page first.</p><Link className="btn outline" to="/admin">GO TO ADMIN</Link></div></div>
  }
  return (
    <div>
      <div className="adm-bar">
        <span className="logo light small2">R&amp;SH Admin</span>
        <button className={tab === 'messages' ? 'on' : ''} onClick={() => setTab('messages')}>Messages</button>
        <button className={tab === 'tracking' ? 'on' : ''} onClick={() => setTab('tracking')}>Tracking &amp; analytics</button>
        <span className="sp" />
        <Link to="/admin">Main admin</Link>
      </div>
      <div className="adm-wrap">{tab === 'messages' ? <Messages /> : <Tracking />}</div>
    </div>
  )
}
