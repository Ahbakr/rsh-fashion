import { Icon } from './Icons'
import SizeGuideModal from './SizeGuideModal'
import { ProductMedia } from './Fits'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductReviews } from './Reviews'
import { SetLinks } from './Sets'
import { Loader, addToCart, imgUrl, Layout, money, ProductCard, PRODUCT_SELECT, SIZES, sortedImages, supabase, useRatings, usePageMeta, useWish, discountPct, Price, RecentlyViewed, TrustRow, trackRecent, type Product } from './lib'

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
        setColor(prod.product_variants.find((v) => v.color && v.stock > 0 && v.is_active !== false)?.color ?? '')
        if (prod.category_id) {
          const r = await supabase!.from('products').select(PRODUCT_SELECT).eq('is_active', true)
            .eq('category_id', prod.category_id).neq('id', prod.id).limit(4)
          setRelated((r.data ?? []) as unknown as Product[])
        } else setRelated([])
      })
  }, [slug])

  const [wished, toggle] = useWish(slug ?? '')
  const ratings = useRatings()
  const [zoom, setZoom] = useState(false)
  const [guide, setGuide] = useState(false)
  const [showBar, setShowBar] = useState(false)
  const buyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!zoom) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoom(false) }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [zoom])

  // the mobile "add to bag" bar appears once the real button has scrolled out of view
  useEffect(() => {
    const el = buyRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [state, p?.id])

  usePageMeta(p?.name ?? '', p?.description || (p ? `${p.name} by R&SH` : undefined))

  useEffect(() => { if (p) trackRecent(p.slug) }, [p?.slug])

  // product data for search engines
  useEffect(() => {
    if (!p) return
    const im = sortedImages(p)[0]
    const rating = ratings[p.id]
    const data = {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description || p.name,
      brand: { '@type': 'Brand', name: 'R&SH' }, sku: p.slug,
      image: im ? new URL(imgUrl(im.url), window.location.href).href : undefined,
      offers: {
        '@type': 'Offer', priceCurrency: 'USD', price: Number(p.base_price).toFixed(2),
        availability: p.product_variants.some((v) => v.stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
      ...(rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.avg.toFixed(1), reviewCount: rating.count } } : {}),
    }
    const el = document.createElement('script')
    el.type = 'application/ld+json'
    el.text = JSON.stringify(data)
    document.head.appendChild(el)
    return () => { el.remove() }
  }, [p, ratings])

  if (state === 'loading') return <Layout><Loader page /></Layout>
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
  const rt = ratings[p.id]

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
        <ProductMedia slug={p.slug}>
        <div className="gallery">
          <div className="bigimg" style={{ cursor: images[idx] ? 'zoom-in' : 'default' }} onClick={() => { if (images[idx]) setZoom(true) }}>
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
        </ProductMedia>
        <div className="info">
          <h1>{p.name}</h1>
          {rt && <p className="pstars"><span className="star">★</span> {rt.avg.toFixed(1)} <span className="cnt">({rt.count} review{rt.count === 1 ? '' : 's'})</span></p>}
          <p className="pprice"><Price p={p} />{discountPct(p) > 0 && <span className="savetag">Save {discountPct(p)}%</span>}</p>
          <p className={anyStock ? 'stock in' : 'stock out'}>{anyStock ? 'In stock' : 'Currently out of stock'}</p>
          {!!size && !optionOut && stockOf(size) <= 5 && <p className="stock low">Only {stockOf(size)} left in this size</p>}
          {p.description && <p className="desc">{p.description}</p>}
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
            <button type="button" className="guide" onClick={() => setGuide(true)}>Find my size · Size guide</button>
          </div>
          <div className="buy" ref={buyRef}>
            <div className="qty">
              <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{qty}</span><button onClick={() => setQty(Math.min(10, qty + 1))}>+</button>
            </div>
            <button className="btn gold wide" disabled={!anyStock || optionOut} onClick={add}>{!anyStock ? 'OUT OF STOCK' : optionOut ? 'SOLD OUT' : 'ADD TO BAG'}</button>
            <button className={wished ? 'heartbtn big on' : 'heartbtn big'} aria-label="Wishlist" onClick={toggle}><Icon name="heart" filled={wished} /></button>
          </div>
          {(optionOut || !anyStock) && <NotifyBox slug={p.slug} size={size} color={color} />}
          {msg && <p className="note">{msg}{msg === 'Added to your bag.' && <> <Link to="/cart">View bag →</Link></>}</p>}
          <TrustRow />
          <div className="accs">
            <details open><summary>Fabric &amp; composition</summary><p>{p.composition}</p></details>
            <details><summary>Shipping &amp; delivery</summary><p>Shipping is calculated at checkout, so you see the cost before you pay. <Link to="/page/shipping-delivery">Read more</Link>.</p></details>
            <details><summary>Returns (final sale)</summary><p><strong>Final sale.</strong> Returns are accepted only for damaged, defective or incorrect items. See our <Link to="/page/returns-policy">Returns Policy</Link>. To report a problem, go to <Link to="/returns">Report a Problem</Link>.</p></details>
          </div>
        </div>
      </section>
      {showBar && (
        <div className="stickybar">
          <div className="sb-info"><strong>{p.name}</strong><span>{money(p.base_price)}</span></div>
          <button className="btn gold" disabled={!anyStock || optionOut} onClick={() => {
            const incomplete = (hasColors && !color) || !size
            add()
            if (incomplete) buyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }}>{!anyStock ? 'OUT OF STOCK' : optionOut ? 'SOLD OUT' : 'ADD TO BAG'}</button>
        </div>
      )}
      {zoom && images[idx] && (
        <div className="lightbox" onClick={() => setZoom(false)}>
          <button className="lbclose" aria-label="Close" onClick={() => setZoom(false)}>✕</button>
          {images.length > 1 && <button className="lbnav prev" aria-label="Previous" onClick={(e) => { e.stopPropagation(); setIdx((idx - 1 + images.length) % images.length) }}>‹</button>}
          <img src={imgUrl(images[idx].url)} alt={p.name} onClick={(e) => e.stopPropagation()} />
          {images.length > 1 && <button className="lbnav next" aria-label="Next" onClick={(e) => { e.stopPropagation(); setIdx((idx + 1) % images.length) }}>›</button>}
        </div>
      )}
      <ProductReviews productId={p.id} slug={p.slug} />
      <SetLinks productId={p.id} />
      {related.length > 0 && (
        <section className="section">
          <h2 className="title small">YOU MAY ALSO LIKE</h2>
          <div className="pgrid pcenter">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
      <RecentlyViewed exclude={p.slug} hide={related.map((r) => r.slug)} />
      {guide && <SizeGuideModal onClose={() => setGuide(false)} />}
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
