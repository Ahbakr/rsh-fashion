import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Layout, supabase } from './lib'

export default function Unsubscribe() {
  const { token } = useParams()
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  const confirm = async () => {
    if (!supabase || !token) { setState('error'); return }
    setState('busy')
    const { data, error } = await supabase.rpc('unsubscribe_newsletter', { p_token: token })
    setState(error || !data ? 'error' : 'done')
  }

  return (
    <Layout>
      <section className="section narrow">
        <div className="center">
          <h2 className="title">UNSUBSCRIBE</h2>
          {state === 'done' ? (
            <p className="sub">You have been unsubscribed. You will no longer receive marketing emails from R&amp;SH.</p>
          ) : (
            <>
              <p className="sub">Do you want to stop receiving marketing emails from R&amp;SH?</p>
              <button className="btn outline" disabled={state === 'busy'} onClick={confirm}>{state === 'busy' ? 'PLEASE WAIT…' : 'CONFIRM UNSUBSCRIBE'}</button>
              {state === 'error' && <p className="error">This link is not valid.</p>}
            </>
          )}
          <p style={{ marginTop: 24 }}><Link className="linkbtn" to="/">Back to the store</Link></p>
        </div>
      </section>
    </Layout>
  )
}
