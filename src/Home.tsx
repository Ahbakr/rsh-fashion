import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BASE, Layout, ProductCard, PRODUCT_SELECT, supabase, type Product } from './lib'

const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

function NewCollection() {
  const [products, setProducts] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!supabase) { setState('error'); return }
    supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).eq('is_new_collection', true).order('sort_order')
      .then(({ data, error }) => {
        if (error) { setState('error'); return }
        setProducts((data ?? []) as unknown as Product[])
        setState('ready')
      })
  }, [])
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * 300, behavior: 'smooth' })
  return (
    <section className="section" id="new-collection">
      <h2 className="title">NEW COLLECTION</h2>
      <p className="sub">Discover the latest additions to the R&amp;SH collection.</p>
      {state === 'loading' && <p className="msg">Loading…</p>}
      {state === 'error' && <p className="msg">Could not load products.</p>}
      <div className="carousel">
        <button className="arrow" aria-label="Previous" onClick={() => scroll(-1)}>‹</button>
        <div className="track" ref={track}>
          {products.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
        <button className="arrow" aria-label="Next" onClick={() => scroll(1)}>›</button>
      </div>
      <div className="center">
        <Link className="btn outline" to="/new-collection">EXPLORE NEW COLLECTION</Link>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <Layout>
      <section className="hero" style={{ backgroundImage: `url(${BASE}hero.jpg)` }}>
        <div className="hero-text">
          <h1>Everyday Essentials, Elevated.</h1>
          <p>Discover premium women&apos;s essentials crafted with Egyptian cotton and thoughtful design.</p>
          <div className="btns">
            <button className="btn gold" onClick={() => go('new-collection')}>SHOP THE COLLECTION</button>
            <button className="btn light" onClick={() => go('promos')}>DISCOVER R&amp;SH</button>
          </div>
        </div>
      </section>
      <NewCollection />
      <section className="promos" id="promos">
        <div className="promo a">
          <img src={`${BASE}cotton.jpg`} alt="Egyptian cotton" loading="lazy" />
          <div><h3>The Luxury of Egyptian Cotton</h3><p>Naturally Superior</p><Link to="/page/our-fabric">Learn More →</Link></div>
        </div>
        <div className="promo b" style={{ backgroundImage: `linear-gradient(90deg, rgba(6,75,60,0) 40%, rgba(6,75,60,.94) 72%), url(${BASE}banner2.jpg)` }}>
          <div><h3>Feel the Difference</h3><p>Experience Unmatched Comfort</p><Link to="/shop">Shop Now →</Link></div>
        </div>
      </section>
    </Layout>
  )
}
