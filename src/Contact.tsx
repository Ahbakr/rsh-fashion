import { useState } from 'react'
import { supabase } from './lib'

export function ContactForm({ title, subtitle, success }: { title: string; subtitle: string; success: string }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', subject: '', message: '', website: '' })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || busy) return
    if (f.website) { setDone(true); return } // hidden field filled by bots
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('submit_contact_message', {
      p_name: f.name, p_email: f.email, p_phone: f.phone, p_subject: f.subject, p_message: f.message,
    })
    setBusy(false)
    if (error) {
      setErr(error.message.includes('TOO_MANY') ? 'Too many messages. Please try again later.'
        : error.message.includes('INVALID') ? 'Please check your details and try again.'
        : 'Could not send your message. Please try again.')
      return
    }
    setDone(true)
  }

  return (
    <div className="contactbox">
      {title && <h2 className="title">{title}</h2>}
      {subtitle && <p className="sub">{subtitle}</p>}
      {done ? (
        <p className="note center">{success || 'Thank you. Your message has been sent.'}</p>
      ) : (
        <form onSubmit={submit}>
          <input required placeholder="Full name" value={f.name} onChange={set('name')} maxLength={100} />
          <input required type="email" placeholder="Email" value={f.email} onChange={set('email')} maxLength={200} />
          <input placeholder="Phone (optional)" value={f.phone} onChange={set('phone')} maxLength={40} />
          <input required placeholder="Subject" value={f.subject} onChange={set('subject')} maxLength={150} />
          <textarea required rows={6} placeholder="Your message" value={f.message} onChange={set('message')} maxLength={3000} />
          <input className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" placeholder="Leave this empty" value={f.website} onChange={set('website')} />
          {err && <p className="error">{err}</p>}
          <button className="btn gold full" disabled={busy}>{busy ? 'SENDING…' : 'SEND MESSAGE'}</button>
        </form>
      )}
    </div>
  )
}
