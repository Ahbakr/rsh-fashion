import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Layout, supabase } from './lib'

type Last = { order_number?: string; email?: string; pay_code?: string; payment_name?: string; payment_desc?: string } & Record<string, unknown>
type Ret = { result?: string; provider?: string; order?: string; token?: string }

const read = <T,>(k: string): T | null => {
  try { return JSON.parse(sessionStorage.getItem(k) || 'null') as T | null } catch { return null }
}

export default function PaymentReturn() {
  const nav = useNavigate()
  const [state, setState] = useState<'working' | 'timeout' | 'cancelled' | 'failed' | 'missing'>('working')
  const [busy, setBusy] = useState(false)

  const last = read<Last>('rsh_last_order')
  const ret = read<Ret>('rsh_pay_return') ?? {}

  const finish = () => {
    if (last) {
      const name = last.pay_code === 'paypal' ? 'PayPal' : 'Credit / Debit Card'
      sessionStorage.setItem('rsh_last_order', JSON.stringify({ ...last, payment_name: `${name} (paid)`, payment_desc: '' }))
    }
    sessionStorage.removeItem('rsh_pay_return')
    nav('/order-confirmation', { replace: true })
  }

  useEffect(() => {
    if (!supabase || !last?.order_number || !last.email) { setState('missing'); return }
    if (ret.result === 'cancelled') { setState('cancelled'); return }
    if (ret.result === 'failed') { setState('failed'); return }

    if (ret.provider === 'paypal' && ret.token) {
      supabase.functions.invoke('payments', {
        body: { action: 'paypal_capture', order_number: last.order_number, email: last.email, paypal_order_id: ret.token },
      }).then(({ data, error }) => {
        if (!error && (data as { paid?: boolean } | null)?.paid) finish()
        else setState('failed')
      })
      return
    }

    // Stripe: the webhook marks the order as paid, so we check until it happens
    let tries = 0
    const timer = setInterval(async () => {
      tries += 1
      const { data } = await supabase!.rpc('track_order', { p_order_number: last.order_number, p_email: last.email })
      if ((data as { payment_status?: string } | null)?.payment_status === 'paid') { clearInterval(timer); finish() }
      else if (tries >= 16) { clearInterval(timer); setState('timeout') }
    }, 2500)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const retry = async () => {
    if (!supabase || !last?.order_number || !last.email) return
    setBusy(true)
    const r = await supabase.functions.invoke('payments', {
      body: { action: last.pay_code === 'paypal' ? 'paypal_create' : 'stripe_session', order_number: last.order_number, email: last.email },
    })
    const link = (r.data as { url?: string } | null)?.url
    setBusy(false)
    if (link) window.location.href = link
    else alert('We could not start the payment. Please try again in a moment.')
  }

  return (
    <Layout>
      <section className="section narrow">
        <div className="center">
          {state === 'working' && (<><h2 className="title">CONFIRMING YOUR PAYMENT</h2><p className="sub">Please wait a moment. Do not close this page.</p></>)}
          {state === 'timeout' && (
            <>
              <h2 className="title">PAYMENT PENDING</h2>
              <p className="sub">We have not received the confirmation yet. If you completed the payment it will appear on your order shortly. Your order number is <strong>{last?.order_number}</strong>.</p>
              <Link className="btn outline" to="/track-order">TRACK YOUR ORDER</Link>
            </>
          )}
          {(state === 'cancelled' || state === 'failed') && (
            <>
              <h2 className="title">{state === 'cancelled' ? 'PAYMENT CANCELLED' : 'PAYMENT NOT COMPLETED'}</h2>
              <p className="sub">Your order {last?.order_number ? <strong>{last.order_number}</strong> : ''} has been saved but is not paid yet.</p>
              {last?.order_number && <button className="btn gold" disabled={busy} onClick={retry}>{busy ? 'PLEASE WAIT…' : 'TRY PAYMENT AGAIN'}</button>}
              <p style={{ marginTop: 16 }}><Link className="linkbtn" to="/shop">Continue shopping</Link></p>
            </>
          )}
          {state === 'missing' && (
            <>
              <h2 className="title">PAYMENT</h2>
              <p className="sub">We could not find your recent order in this browser. You can check it with its number.</p>
              <Link className="btn outline" to="/track-order">TRACK YOUR ORDER</Link>
            </>
          )}
        </div>
      </section>
    </Layout>
  )
}
