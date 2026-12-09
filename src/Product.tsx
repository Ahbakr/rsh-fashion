import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { addToCart, imgUrl, Layout, money, ProductCard, PRODUCT_SELECT, SIZES, sortedImages, supabase, useWish, type Product } from './lib'

export default function ProductPage() {
  const { slug } = useParams()
  const [p, setP] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [idx, setIdx] = useState(0)
  const [size, setSize] = useState('')
  const [qty, setQty] = useState(1)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!supabase || !slug) { setState('missing'); return }
    setState('loading'); setIdx(0); setSize(''); setQty(1); setMsg('')
    supabase.from('products').select(PRODUCT_SELECT).eq('slug', slug).eq('is_active', true).maybeSingle()
      .then(async ({ data }) => {
        if (!data) { setState('missing'); return }
        const prod = data as unknown as Product
        setP(prod); setState('ready'); window.scrollTo(0, 0)
        if (prod.category_id) {
          const r = await supabase!.from('products').select(PRODUCT_SELECT).eq('is_active', true)
            .eq('category_id', prod.category_id).neq('id', prod.id).limit(4)
          setRelated((r.data ?? []) as unknown as Product[])
        } else setRelated([])
      })
  }, [slug])

  const [wished, toggle] = useWish(slug ?? '')

  if (state === 'loading') return <Layout><p className="msg pad">Loading…</p></Layout>
  if (state === 'missing' || !p) {
    return <Layout><section className="section narrow"><h2 className="title">PRODUCT NOT FOUND</h2><div className="center"><Link className="btn outline" to="/shop">SHOP ALL</Link></div></section></Layout>
  }

  const images = sortedImages(p)
  const variants = p.product_variants.filter((v) => v.is_active !== false)
  const sizes = SIZES.filter((s) => variants.some((v) => v.size === s))
  const stockOf = (s: string) => variants.filter((v) => v.size === s).reduce((t, v) => t + v.stock, 0)
  const anyStock = variants.some((v) => v.stock > 0)

  const add = () => {
    if (!size) { setMsg('Please select a size.'); return }
    if (stockOf(size) <= 0) { setMsg('This size is out of stock.'); return }
    addToCart({ slug: p.slug, name: p.name, price: Number(p.base_price), size, qty, image: images[0]?.url ?? null })
    setMsg('Added to your bag.')
  }

  return (
    <Layout>
      <div className="crumbs">
        <Link to="/">Home</Link> / <Link to="/shop">Shop</Link>
        {p.categories && <> / <Link to={`/category/${p.categories.slug}`}>{p.categories.name}</Link></>} / {p.name}
      </div>
      <section className="pdp">
        <div className="gallery">
          <div className="bigimg">
            {images[idx] ? <img src={imgUrl(images[idx].url)} alt={p.name} /> : <span className="noimg">R&amp;SH</span>}
          </div>
          {images.length > 1 && (
            <div className="thumbs">
              {images.map((im, i) => (
                <button key={im.url} className={i === idx ? 'on' : ''} onClick={() => setIdx(i)}><img src={imgUrl(im.url)} alt="" /></button>
              ))}
            </div>
          )}
        </div>
        <div className="info">
          <h1>{p.name}</h1>
          <p className="pprice">{money(p.base_price)}</p>
          <p className={anyStock ? 'stock in' : 'stock out'}>{anyStock ? 'In stock' : 'Currently out of stock'}</p>
          {p.description && <p className="desc">{p.description}</p>}
          <p className="comp"><strong>Fabric:</strong> {p.composition}</p>
          <div className="sizes">
            <span>Size</span>
            {sizes.map((s) => (
              <button key={s} disabled={stockOf(s) <= 0} className={size === s ? 'sz on' : 'sz'} onClick={() => { setSize(s); setMsg('') }}>{s}</button>
            ))}
            <Link className="guide" to="/page/size-guide">Size guide</Link>
          </div>
          <div className="buy">
            <div className="qty">
              <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{qty}</span><button onClick={() => setQty(Math.min(10, qty + 1))}>+</button>
            </div>
            <button className="btn gold wide" disabled={!anyStock} onClick={add}>{anyStock ? 'ADD TO BAG' : 'OUT OF STOCK'}</button>
            <button className={wished ? 'heartbtn big on' : 'heartbtn big'} aria-label="Wishlist" onClick={toggle}>{wished ? '♥' : '♡'}</button>
          </div>
          {msg && <p className="note">{msg}{msg === 'Added to your bag.' && <> <Link to="/cart">View bag →</Link></>}</p>}
          <ul className="facts">
            <li>Shipping calculated at checkout.</li>
            <li>See our <Link to="/page/returns-policy">Returns Policy</Link> and <Link to="/page/exchange-policy">Exchange Policy</Link>.</li>
          </ul>
        </div>
      </section>
      {related.length > 0 && (
        <section className="section">
          <h2 className="title small">YOU MAY ALSO LIKE</h2>
          <div className="pgrid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </Layout>
  )
}
