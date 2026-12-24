import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getCart, saveCart, imgUrl, Layout, money, TrustRow, type CartItem } from './lib'

export default function Cart() {
  const [items, setItems] = useState<CartItem[]>(getCart())
  const update = (next: CartItem[]) => { saveCart(next); setItems(next) }
  const setQty = (i: number, q: number) => update(items.map((it, idx) => (idx === i ? { ...it, qty: Math.min(10, Math.max(1, q)) } : it)))
  const remove = (i: number) => update(items.filter((_, idx) => idx !== i))
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">YOUR BAG</h2></section>
      <section className="section narrow2">
        {items.length === 0 ? (
          <div className="center">
            <p className="sub">Your bag is empty.</p>
            <Link className="btn outline" to="/shop">CONTINUE SHOPPING</Link>
          </div>
        ) : (
          <>
            <div className="lines">
              {items.map((it, i) => (
                <div className="line" key={`${it.slug}-${it.size}-${it.color ?? ''}`}>
                  <Link to={`/product/${it.slug}`} className="lthumb">
                    {it.image ? <img src={imgUrl(it.image)} alt={it.name} /> : <span className="noimg">R&amp;SH</span>}
                  </Link>
                  <div className="linfo">
                    <Link to={`/product/${it.slug}`}><strong>{it.name}</strong></Link>
                    {it.color && <span>Color: {it.color}</span>}
                    <span>Size: {it.size}</span>
                    <span>{money(it.price)}</span>
                    <button className="linkbtn" onClick={() => remove(i)}>Remove</button>
                  </div>
                  <div className="qty">
                    <button onClick={() => setQty(i, it.qty - 1)}>−</button><span>{it.qty}</span><button onClick={() => setQty(i, it.qty + 1)}>+</button>
                  </div>
                  <div className="ltotal">{money(it.price * it.qty)}</div>
                </div>
              ))}
            </div>
            <div className="summary">
              <div className="row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              <p className="small">Shipping calculated at checkout.</p>
              <Link className="btn gold full" to="/checkout">CHECKOUT</Link>
              <TrustRow compact />
              <div className="center"><Link className="linkbtn" to="/shop">Continue shopping</Link></div>
            </div>
          </>
        )}
      </section>
    </Layout>
  )
}
