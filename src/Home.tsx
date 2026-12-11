import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BASE, Carousel, imgUrl, Layout, mainImage, PRODUCT_SELECT, supabase, type Product } from './lib'

type Cat = { id: string; name: string; slug: string }
type Print = { name: string; slug: string }

const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

const PRINT_STYLE: Record<string, { bg: string; fg: string }> = {
  'emerald-garden': { bg: '#064B3C', fg: '#F5EFE3' },
  'ivory-botanica': { bg: '#F5EFE3', fg: '#064B3C' },
  'rose-atelier': { bg: '#D8A6A0', fg: '#292B28' },
  'midnight-garden': { bg: '#183B30', fg: '#F5EFE3' },
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [prints, setPrints] = useState<Print[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    if (!supabase) { setState('error'); return }
    Promise.all([
      supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).order('sort_order'),
      supabase.from('categories').select('id,name,slug').eq('is_active', true).order('sort_order'),
      supabase.from('prints').select('name,slug').eq('is_active', true).order('sort_order'),
    ]).then(([p, c, pr]) => {
      if (p.error) { setState('error'); return }
      setProducts((p.data ?? []) as unknown as Product[])
      setCats((c.data ?? []) as Cat[])
      setPrints((pr.data ?? []) as Print[])
      setState('ready')
    })
  }, [])

  const newCollection = products.filter((p) => p.is_new_collection)
  const essentials = products.filter((p) => p.is_featured)
  const catImage = (slug: string) => {
    const p = products.find((x) => x.categories?.slug === slug && mainImage(x))
    const im = p ? mainImage(p) : undefined
    return im ? imgUrl(im.url) : null
  }

  return (
    <Layout>
      <section className="hero" style={{ backgroundImage: `url(${BASE}hero.jpg)` }}>
        <div className="hero-text">
          <h1>Everyday Essentials, Elevated.</h1>
          <p>Discover premium women&apos;s essentials crafted with Egyptian cotton and thoughtful design.</p>
          <div className="btns">
            <button className="btn gold" onClick={() => go('new-collection')}>SHOP THE COLLECTION</button>
            <button className="btn light" onClick={() => go('story')}>DISCOVER R&amp;SH</button>
          </div>
        </div>
      </section>

      <section className="section" id="new-collection">
        <h2 className="title">NEW COLLECTION</h2>
        <p className="sub">Discover the latest additions to the R&amp;SH collection.</p>
        {state === 'loading' && <p className="msg">Loading…</p>}
        {state === 'error' && <p className="msg">Could not load products.</p>}
        <Carousel products={newCollection} />
        <div className="center"><Link className="btn outline" to="/new-collection">EXPLORE NEW COLLECTION</Link></div>
      </section>

      <section className="promos" id="promos">
        <div className="promo a">
          <img src={`${BASE}cotton.jpg`} alt="Egyptian cotton" loading="lazy" />
          <div><h3>The Luxury of Egyptian Cotton</h3><p>Naturally Superior</p><Link to="/page/our-fabric">Learn More →</Link></div>
        </div>
        <div className="promo b" style={{ backgroundImage: `linear-gradient(90deg, rgba(6,75,60,0) 40%, rgba(6,75,60,.94) 72%), url(${BASE}banner2.jpg)` }}>
          <div><h3>Feel the Difference</h3><p>Experience Unmatched Comfort</p><Link to="/shop">Shop Now →</Link></div>
        </div>
      </section>

      {prints.length > 0 && (
        <section className="section">
          <h2 className="title">SIGNATURE PRINTS</h2>
          <p className="sub">Four botanical families, designed by R&amp;SH.</p>
          <div className="printgrid">
            {prints.map((p) => {
              const s = PRINT_STYLE[p.slug] ?? { bg: '#064B3C', fg: '#F5EFE3' }
              return (
                <Link key={p.slug} to="/page/signature-prints" className="printcard" style={{ background: s.bg, color: s.fg }}>
                  <span className="pname">{p.name}</span><span className="pgo">Explore →</span>
                </Link>
              )
            })}
          </div>
          <div className="center"><Link className="btn outline" to="/page/signature-prints">EXPLORE SIGNATURE PRINTS</Link></div>
        </section>
      )}

      {cats.length > 0 && (
        <section className="section">
          <h2 className="title">SHOP BY CATEGORY</h2>
          <div className="catgrid">
            {cats.map((c) => (
              <Link key={c.id} to={`/category/${c.slug}`} className="catcard">
                <div className="cattile">{catImage(c.slug) ? <img src={catImage(c.slug)!} alt={c.name} loading="lazy" /> : <span className="noimg">R&amp;SH</span>}</div>
                <h3>{c.name}</h3>
              </Link>
            ))}
          </div>
        </section>
      )}

      {essentials.length > 0 && (
        <section className="section">
          <h2 className="title">SIGNATURE ESSENTIALS</h2>
          <p className="sub">Our everyday favorites.</p>
          <Carousel products={essentials} />
        </section>
      )}

      {cats.map((c) => {
        const list = products.filter((p) => p.categories?.slug === c.slug)
        if (list.length === 0) return null
        return (
          <section className="section catslider" key={c.id}>
            <div className="sliderhead">
              <h3>{c.name}</h3>
              <Link to={`/category/${c.slug}`}>View All →</Link>
            </div>
            <Carousel products={list} />
          </section>
        )
      })}

      <section className="story" id="story">
        <img src={`${BASE}cotton.jpg`} alt="Cotton" loading="lazy" />
        <div>
          <h2 className="title left">THE ART OF EVERYDAY COMFORT</h2>
          <p>R&amp;SH creates premium women&apos;s essentials with thoughtful design, soft fabrics and a refined botanical identity, made in Egypt for everyday confidence.</p>
          <Link className="btn outline" to="/page/our-story">DISCOVER OUR STORY</Link>
        </div>
      </section>
    </Layout>
  )
}
