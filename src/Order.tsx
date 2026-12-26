import { Link } from 'react-router-dom'
import { Layout, money } from './lib'

type Last = { order_number: string; subtotal: number; shipping: number; total: number; discount?: number; points_discount?: number; email: string; name: string; payment_name?: string; payment_desc?: string; giftFailed?: boolean }

export default function Order() {
  let o: Last | null = null
  try { o = JSON.parse(sessionStorage.getItem('rsh_last_order') || 'null') } catch { o = null }
  return (
    <Layout>
      <section className="section narrow">
        {o ? (
          <div className="center">
            <h2 className="title">THANK YOU{o.name ? `, ${o.name.split(' ')[0].toUpperCase()}` : ''}</h2>
            <p className="sub">Your order has been placed.</p>
            <div className="summary left">
              <div className="row"><span>Order number</span><strong>{o.order_number}</strong></div>
              {o.giftFailed && <p className="small">Your order was placed, but the gift message was not saved. Please send it to us through the Contact Us page with your order number.</p>}
              <div className="row"><span>Subtotal</span><span>{money(o.subtotal)}</span></div>
              {!!o.discount && o.discount > 0 && <div className="row"><span>Coupon discount</span><span>−{money(o.discount)}</span></div>}
              {!!o.points_discount && o.points_discount > 0 && <div className="row"><span>Reward points</span><span>−{money(o.points_discount)}</span></div>}
              <div className="row"><span>Shipping</span><span>{money(o.shipping)}</span></div>
              <div className="row total"><span>Total</span><strong>{money(o.total)}</strong></div>
              {o.payment_name && <p className="small">Payment: {o.payment_name}. {o.payment_desc}</p>}
              <p className="small">Please keep your order number for reference.</p>
            </div>
            <Link className="btn outline" to="/shop">CONTINUE SHOPPING</Link>
          </div>
        ) : (
          <div className="center">
            <p className="sub">No recent order found.</p>
            <Link className="btn outline" to="/shop">SHOP ALL</Link>
          </div>
        )}
      </section>
    </Layout>
  )
}
