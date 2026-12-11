import { useEffect, useState } from 'react'
import { supabase } from './lib'

type Sub = {
  id: string; email: string; status: string; consent_marketing: boolean; consent_personalized: boolean
  consent_terms: boolean; consented_at: string | null; source: string; created_at: string
}

const yn = (b: boolean) => (b ? 'Yes' : 'No')

export default function Subscribers() {
  const [subs, setSubs] = useState<Sub[]>([])
  const [msg, setMsg] = useState('Loading…')

  useEffect(() => {
    if (!supabase) return
    supabase.from('newsletter_subscribers')
      .select('id,email,status,consent_marketing,consent_personalized,consent_terms,consented_at,source,created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) { setMsg('Could not load subscribers.'); return }
        setSubs((data ?? []) as Sub[])
        setMsg((data ?? []).length ? '' : 'No subscribers yet.')
      })
  }, [])

  const exportCsv = () => {
    const q = (v: string) => '"' + v.split('"').join('""') + '"'
    const head = ['Email', 'Status', 'Promotional consent', 'Personalized consent', 'Terms accepted', 'Consent date', 'Source', 'Created']
    const rows = subs.map((s) => [
      s.email, s.status, yn(s.consent_marketing), yn(s.consent_personalized), yn(s.consent_terms),
      s.consented_at ?? '', s.source, s.created_at,
    ].map(q).join(','))
    const csv = [head.map(q).join(','), ...rows].join(String.fromCharCode(10))
    const blob = new Blob([String.fromCharCode(0xfeff) + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'Newsletter_Subscribers.csv'
    a.click()
  }

  return (
    <div>
      <h2>Newsletter subscribers</h2>
      <div className="adm-save">
        <button className="btn gold" disabled={subs.length === 0} onClick={exportCsv}>EXPORT CSV</button>
        <span className="small">{subs.length} records</span>
      </div>
      {msg && <p className="small">{msg}</p>}
      <div className="adm-card" style={{ overflowX: 'auto' }}>
        <table className="adm-stock">
          <thead><tr><th>Email</th><th>Status</th><th>Promo</th><th>Personalized</th><th>Terms</th><th>Consent date</th><th>Source</th></tr></thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s.id}>
                <td>{s.email}</td><td>{s.status}</td><td>{yn(s.consent_marketing)}</td><td>{yn(s.consent_personalized)}</td>
                <td>{yn(s.consent_terms)}</td><td className="small">{s.consented_at ? new Date(s.consented_at).toLocaleString() : '—'}</td><td>{s.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
