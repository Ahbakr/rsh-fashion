import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductReviews } from './Reviews'
import { SetLinks } from './Sets'
import { addToCart, imgUrl, Layout, money, ProductCard, PRODUCT_SELECT, SIZES, sortedImages, supabase, useWish, type Product } from './lib'

type ColorRow = { name: string; hex: string }

export default function ProductPage() {
  const { slug } = useParams()
  const [p, setP] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [colors, setColors] = useState<ColorRow[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [idx, setIdx] = useState(0)
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [qty, setQty] = useState(1)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.from('colors').select('name,hex').eq('is_active', true).order('sort_order')
      .then(({ data }) => setColors((data ?? []) as ColorRow[]))
  }, [])

  useEffect(() => {
    if (!supabase || !slug) { setState('missing'); return }
    setState('loading'); setIdx(0); setSize(''); setColor(''); setQty(1); setMsg('')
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

  const allImages = sortedImages(p)
  // photos for the chosen color come first, followed by the photos that suit every color
  const pool = color
    ? [...allImages.filter((i) => i.color === color), ...allImages.filter((i) => !i.color)]
    : allImages.filter((i) => !i.color)
  const images = pool.length ? pool : allImages
  const variants = p.product_variants.filter((v) => v.is_active !== false)
  const sizes = SIZES.filter((s) => variants.some((v) => v.size === s))
  const names = Array.from(new Set(variants.map((v) => v.color).filter((c): c is string => !!c)))
    .sort((a, b) => colors.findIndex((c) => c.name === a) - colors.findIndex((c) => c.name === b))
  const hasColors = names.length > 0
  const hexOf = (n: string) => colors.find((c) => c.name === n)?.hex ?? '#cccccc'
  const colorInStock = (n: string) => variants.some((v) => v.color === n && v.stock > 0)
  const stockOf = (s: string) => variants.filter((v) => v.size === s && (!color || v.color === color)).reduce((t, v) => t + v.stock, 0)
  const anyStock = variants.some((v) => v.stock > 0)
  const optionOut = !!size && stockOf(size) <= 0

  const add = () => {
    if (hasColors && !color) { setMsg('Please select a color.'); return }
    if (!size) { setMsg('Please select a size.'); return }
    if (stockOf(size) <= 0) { setMsg('This option is out of stock.'); return }
    addToCart({ slug: p.slug, name: p.name, price: Number(p.base_price), size, color: color || null, qty, image: images[0]?.url ?? null })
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
          {hasColors && (
            <div className="colors">
              <span className="lbl">Color{color ? `: ${color}` : ''}</span>
              <div className="swatches">
                {names.map((n) => (
                  <button
                    key={n}
                    title={n}
                    aria-label={n}
                    className={`${color === n ? 'swatch on' : 'swatch'}${colorInStock(n) ? '' : ' soldout'}`}
                    style={{ background: hexOf(n) }}
                    onClick={() => { setColor(n); setSize(''); setMsg(''); setIdx(0) }}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="sizes">
            <span>Size</span>
            {sizes.map((s) => (
              <button key={s} className={`${size === s ? 'sz on' : 'sz'}${stockOf(s) <= 0 ? ' soldout' : ''}`} onClick={() => { setSize(s); setMsg('') }}>{s}</button>
            ))}
            <Link className="guide" to="/page/size-guide">Size guide</Link>
          </div>
          <div className="buy">
            <div className="qty">
              <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{qty}</span><button onClick={() => setQty(Math.min(10, qty + 1))}>+</button>
            </div>
            <button className="btn gold wide" disabled={!anyStock || optionOut} onClick={add}>{!anyStock ? 'OUT OF STOCK' : optionOut ? 'SOLD OUT' : 'ADD TO BAG'}</button>
            <button className={wished ? 'heartbtn big on' : 'heartbtn big'} aria-label="Wishlist" onClick={toggle}>{wished ? '♥' : '♡'}</button>
          </div>
          {(optionOut || !anyStock) && <NotifyBox slug={p.slug} size={size} color={color} />}
          {msg && <p className="note">{msg}{msg === 'Added to your bag.' && <> <Link to="/cart">View bag →</Link></>}</p>}
          <ul className="facts">
            <li>Shipping calculated at checkout.</li>
            <li>See our <Link to="/page/returns-policy">Returns Policy</Link> and <Link to="/page/exchange-policy">Exchange Policy</Link>.</li>
          </ul>
        </div>
      </section>
      <ProductReviews productId={p.id} slug={p.slug} />
      <SetLinks productId={p.id} />
      {related.length > 0 && (
        <section className="section">
          <h2 className="title small">YOU MAY ALSO LIKE</h2>
          <div className="pgrid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </Layout>
  )
}

function NotifyBox({ slug, size, color }: { slug: string; size: string; color: string }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setState('busy')
    const { error } = await supabase.rpc('request_stock_alert', { p_slug: slug, p_size: size, p_color: color, p_email: email })
    setState(error ? 'error' : 'done')
  }
  if (state === 'done') return <p className="note">Thank you. We will email you when this is back in stock.</p>
  return (
    <form className="notifybox" onSubmit={submit}>
      <strong>Sold out? Get an email when it is back.</strong>
      <div className="notifyrow">
        <input required type="email" placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn gold smallbtn" disabled={state === 'busy'}>{state === 'busy' ? '…' : 'NOTIFY ME'}</button>
      </div>
      {state === 'error' && <p className="error">Could not save your request. Please check the email and try again.</p>}
    </form>
  )
}
