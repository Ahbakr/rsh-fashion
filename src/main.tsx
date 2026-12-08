import React, { useEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import './styles.css'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const supabase = url && key ? createClient(url, key) : null
const BASE = import.meta.env.BASE_URL

type Product = {
  id: string
  name: string
  slug: string
  base_price: number
  product_images: { url: string; kind: string; sort_order: number }[]
}

const NAV: [string, string][] = [
  ['Shop All', 'shop'], ['Underwear', 'underwear'], ['Bras', 'bras'], ['Tops', 'tops'],
  ['Robes', 'robes'], ['Matching Sets', 'matching-sets'], ['Sleepwear', 'sleepwear'],
  ['Loungewear', 'loungewear'], ['New Collection', 'new-collection'],
  ['Signature Prints', 'signature-prints'], ['About R&SH', 'about'],
]

const FOOTER: { title: string; items: string[] }[] = [
  { title: 'SHOP', items: ['Shop All', 'Underwear', 'Bras', 'Tops', 'Robes', 'Matching Sets', 'Sleepwear', 'Loungewear', 'New Collection', 'Signature Prints'] },
  { title: 'CUSTOMER CARE', items: ['Contact Us', 'FAQ', 'Shipping & Delivery', 'Returns Policy', 'Exchange Policy', 'Size Guide', 'Order Tracking'] },
  { title: 'COMPANY', items: ['About R&SH', 'Our Fabric', 'Our Story', 'Privacy Policy', 'Terms & Conditions', 'Sitemap'] },
  { title: 'CONNECT WITH US', items: ['Instagram', 'Facebook', 'Pinterest', 'TikTok'] },
]

const slugify = (s: string) => s.toLowerCase().replace(/&/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

function Header() {
  const [open, setOpen] = useState(false)
  return (
    <header className="header">
      <a className="logo" href="#/">R&amp;SH</a>
      <nav className={open ? 'nav open' : 'nav'}>
        {NAV.map(([label, path]) => (
          <a key={path} href={`#/${path}`} onClick={() => setOpen(false)}>{label}</a>
        ))}
      </nav>
      <div className="icons">
        <button aria-label="Search">⌕</button>
        <button aria-label="Account">♙</button>
        <button aria-label="Wishlist">♡</button>
        <button aria-label="Bag">⛉</button>
        <button className="burger" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
      </div>
    </header>
  )
}

function NewCollection() {
  const [products, setProducts] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const track = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!supabase) { setState('error'); return }
    supabase
      .from('products')
      .select('id,name,slug,base_price,product_images(url,kind,sort_order)')
      .eq('is_new_collection', true)
      .order('sort_order')
      .then(({ data, error }) => {
        if (error) { setState('error'); return }
        setProducts((data ?? []) as Product[])
        setState('ready')
      })
  }, [])

  const imageOf = (p: Product) => {
    const img = p.product_images.find((i) => i.kind === 'primary') ?? p.product_images[0]
    return img ? `${BASE}${img.url}?v=2` : null
  }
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
          {products.map((p) => (
            <article className="card" key={p.id}>
              <div className="tile">
                {imageOf(p) ? <img src={imageOf(p)!} alt={p.name} loading="lazy" /> : <span className="noimg">R&amp;SH</span>}
              </div>
              <h3>{p.name}</h3>
              <p className="price">${Number(p.base_price).toFixed(2)}</p>
            </article>
          ))}
        </div>
        <button className="arrow" aria-label="Next" onClick={() => scroll(1)}>›</button>
      </div>
      <div className="center">
        <a className="btn outline" href="#/new-collection">EXPLORE NEW COLLECTION</a>
      </div>
    </section>
  )
}

function Home() {
  return (
    <>
      <div className="announce">Shipping calculated at checkout.</div>
      <Header />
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
          <div><h3>The Luxury of Egyptian Cotton</h3><p>Naturally Superior</p><a href="#/our-fabric">Learn More →</a></div>
        </div>
        <div className="promo b" style={{ backgroundImage: `linear-gradient(90deg, rgba(6,75,60,0) 40%, rgba(6,75,60,.94) 72%), url(${BASE}banner2.jpg)` }}>
          <div><h3>Feel the Difference</h3><p>Experience Unmatched Comfort</p><a href="#/shop">Shop Now →</a></div>
        </div>
      </section>
      <footer className="footer">
        <div className="fgrid">
          <div className="fbrand">
            <span className="logo light">R&amp;SH</span>
            <p className="ffash">R&amp;SH Fashion</p>
            <p>Everyday Essentials, Elevated.</p>
          </div>
          {FOOTER.map((c) => (
            <div key={c.title}>
              <h4>{c.title}</h4>
              <ul>
                {c.items.map((i) => (
                  <li key={i}>{c.title === 'CONNECT WITH US' ? i : <a href={`#/${slugify(i)}`}>{i}</a>}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="copy">© 2026 R&amp;SH for Supplies and Trading LLC. All rights reserved.</div>
      </footer>
    </>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <Routes>
        <Route path="*" element={<Home />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>
)
