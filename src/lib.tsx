import { QuickAdd, BackToTop } from './Quick'
import { Icon } from './Icons'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import './shopui.css'
import './polish.css'
import './trust.css'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export const BASE = import.meta.env.BASE_URL

export type Img = { url: string; kind: string; sort_order: number; color?: string | null }
export type Variant = { id?: string; size: string | null; color?: string | null; stock: number; is_active?: boolean; price_override?: number | null }
export type Product = {
  id: string
  name: string
  slug: string
  base_price: number
  description?: string | null
  composition?: string
  category_id?: string | null
  is_new_collection?: boolean
  is_featured?: boolean
  compare_at_price?: number | null
  sort_order?: number
  created_at?: string
  categories?: { name: string; slug: string } | null
  product_images: Img[]
  product_variants: Variant[]
}

export const SIZES = ['XS', 'S', 'M', 'L', 'XL']
export const money = (n: number) => `$${Number(n).toFixed(2)}`
export const imgUrl = (u: string) => (u.startsWith('http') ? u : `${BASE}${u}?v=2`)
export const sortedImages = (p: Product) => {
  const rank: Record<string, number> = { primary: 0, hover: 1, gallery: 2, mobile: 3 }
  return [...p.product_images].sort((a, b) => (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9) || a.sort_order - b.sort_order)
}
// cards and lists use the neutral photos (not tied to one color) first
export const mainImage = (p: Product) => {
  const s = sortedImages(p)
  return s.find((i) => i.kind === 'primary' && !i.color) ?? s.find((i) => i.kind === 'primary') ?? s[0]
}
export const hoverImage = (p: Product) => p.product_images.find((i) => i.kind === 'hover' && !i.color) ?? p.product_images.find((i) => i.kind === 'hover')

export const PRODUCT_SELECT =
  '*, categories(name,slug), product_images(url,kind,sort_order,color), product_variants(id,size,color,stock,is_active,price_override)'

/* ---------- cart + wishlist (browser storage for now) ---------- */
export type CartItem = { slug: string; name: string; price: number; size: string; color: string | null; qty: number; image: string | null }
const CART = 'rsh_cart'
const WISH = 'rsh_wish'
const read = <T,>(k: string): T[] => { try { return JSON.parse(localStorage.getItem(k) || '[]') } catch { return [] } }
export const getCart = () => read<CartItem>(CART)
export const saveCart = (items: CartItem[]) => {
  localStorage.setItem(CART, JSON.stringify(items))
  window.dispatchEvent(new Event('rsh-cart'))
}
export const clearCart = () => saveCart([])
export const cartCount = () => getCart().reduce((s, i) => s + i.qty, 0)
export const addToCart = (item: CartItem) => {
  const c = getCart()
  const f = c.find((x) => x.slug === item.slug && x.size === item.size && (x.color ?? null) === (item.color ?? null))
  if (f) f.qty += item.qty
  else c.push(item)
  localStorage.setItem(CART, JSON.stringify(c))
  window.dispatchEvent(new Event('rsh-cart'))
}
export const getWish = () => read<string>(WISH)

const RECENT = 'rsh_recent'
export const trackRecent = (slug: string) => {
  const r = read<string>(RECENT).filter((s) => s !== slug)
  r.unshift(slug)
  localStorage.setItem(RECENT, JSON.stringify(r.slice(0, 12)))
}
export const getRecent = () => read<string>(RECENT)

async function pushWish(slug: string, add: boolean) {
  if (!supabase) return
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) return
  if (add) await supabase.from('wishlist_items').upsert({ user_id: uid, product_slug: slug })
  else await supabase.from('wishlist_items').delete().eq('user_id', uid).eq('product_slug', slug)
}

/** Keeps the browser wishlist and the signed-in account wishlist in step. */
export async function syncWishlist(): Promise<string[]> {
  const local = getWish()
  if (!supabase) return local
  const { data: s } = await supabase.auth.getSession()
  const uid = s.session?.user.id
  if (!uid) return local
  const { data } = await supabase.from('wishlist_items').select('product_slug').eq('user_id', uid)
  const remote = (data ?? []).map((r: { product_slug: string }) => r.product_slug)
  const flag = `rsh_wish_synced_${uid}`
  let merged = remote
  if (!localStorage.getItem(flag)) {
    merged = Array.from(new Set([...local, ...remote]))
    const missing = merged.filter((x) => !remote.includes(x))
    if (missing.length) await supabase.from('wishlist_items').upsert(missing.map((slug) => ({ user_id: uid, product_slug: slug })))
    localStorage.setItem(flag, '1')
  }
  localStorage.setItem(WISH, JSON.stringify(merged))
  window.dispatchEvent(new Event('rsh-wish'))
  return merged
}

export function useWish(slug: string) {
  const [on, setOn] = useState(read<string>(WISH).includes(slug))
  useEffect(() => {
    const f = () => setOn(read<string>(WISH).includes(slug))
    window.addEventListener('rsh-wish', f)
    return () => window.removeEventListener('rsh-wish', f)
  }, [slug])
  const toggle = () => {
    const w = read<string>(WISH)
    const n = w.includes(slug) ? w.filter((s) => s !== slug) : [...w, slug]
    localStorage.setItem(WISH, JSON.stringify(n))
    setOn(n.includes(slug))
    window.dispatchEvent(new Event('rsh-wish'))
    pushWish(slug, n.includes(slug))
  }
  return [on, toggle] as const
}

/** Percentage saved when an original (compare-at) price is higher than the current price. */
export const discountPct = (p: { base_price: number; compare_at_price?: number | null }) =>
  p.compare_at_price && Number(p.compare_at_price) > Number(p.base_price)
    ? Math.round((1 - Number(p.base_price) / Number(p.compare_at_price)) * 100) : 0

export function Price({ p }: { p: Product }) {
  const off = discountPct(p)
  return <>{off > 0 && <s className="was">{money(p.compare_at_price as number)}</s>}<span className={off > 0 ? 'now' : ''}>{money(p.base_price)}</span></>
}

const Ico = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

/** Small reassurance list shown on the product page, bag and checkout. */
export function TrustRow({ compact }: { compact?: boolean }) {
  return (
    <ul className={compact ? 'trust compact' : 'trust'}>
      <li><Ico d="M6 11V8a6 6 0 0112 0v3M5 11h14v10H5z" /> Secure checkout</li>
      <li><Ico d="M2 6h12v10H2zM14 10h4l3 3v3h-7zM6 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" /> Shipping cost shown before you pay</li>
      <li><Ico d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /> <Link to="/page/returns-policy">Final sale · Returns policy</Link></li>
    </ul>
  )
}

/** "Recently viewed" row on product pages. */
export function RecentlyViewed({ exclude, hide = [] }: { exclude?: string; hide?: string[] }) {
  const [items, setItems] = useState<Product[]>([])
  useEffect(() => {
    const slugs = getRecent().filter((s) => s !== exclude).slice(0, 6)
    if (!supabase || slugs.length === 0) { setItems([]); return }
    supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).in('slug', slugs).then(({ data }) => {
      const list = (data ?? []) as unknown as Product[]
      setItems(slugs.map((s) => list.find((p) => p.slug === s)).filter((p): p is Product => !!p))
    })
  }, [exclude])
  const shown = items.filter((p) => !hide.includes(p.slug))
  if (shown.length === 0) return null
  return (
    <section className="section">
      <h2 className="title small">RECENTLY VIEWED</h2>
      <div className="pgrid pcenter">{shown.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </section>
  )
}

/** The R&SH logo, gently pulsing, shown while content loads. */
export function Loader({ page }: { page?: boolean }) {
  return <div className={page ? 'rsh-loader page' : 'rsh-loader'} role="status" aria-label="Loading"><span>R&amp;SH</span></div>
}

/** Sets the browser tab title and the page description for search engines and shares. */
export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    if (!title) return
    document.title = `${title} – R&SH`
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description)
  }, [title, description])
}

type Rating = { avg: number; count: number }
let ratingsPromise: Promise<Record<string, Rating>> | null = null
/** Average star rating and number of approved reviews per product (shared by every card). */
export function useRatings() {
  const [r, setR] = useState<Record<string, Rating>>({})
  useEffect(() => {
    if (!supabase) return
    if (!ratingsPromise) {
      ratingsPromise = Promise.resolve(supabase.from('reviews').select('product_id,rating').eq('status', 'approved').limit(5000))
        .then(({ data }) => {
          const sums: Record<string, { s: number; c: number }> = {}
          ;(data ?? []).forEach((x: { product_id: string; rating: number }) => {
            const e = sums[x.product_id] ?? { s: 0, c: 0 }
            e.s += x.rating; e.c += 1; sums[x.product_id] = e
          })
          const out: Record<string, Rating> = {}
          Object.keys(sums).forEach((k) => { out[k] = { avg: sums[k].s / sums[k].c, count: sums[k].c } })
          return out
        })
    }
    ratingsPromise.then(setR)
  }, [])
  return r
}

/* ---------- navigation ---------- */
const slugify = (s: string) => s.toLowerCase().replace(/&/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
const FIXED: Record<string, string> = {
  'Shop All': '/shop', Underwear: '/category/underwear', Bras: '/category/bras', Tops: '/category/tops',
  Robes: '/category/robes', 'Matching Sets': '/category/matching-sets', Sleepwear: '/category/sleepwear',
  Loungewear: '/category/loungewear', 'New Collection': '/new-collection', 'Order Tracking': '/track-order', 'Start a Return': '/returns',
}
export const pathFor = (label: string) => FIXED[label] ?? `/page/${slugify(label)}`

const NAV = ['Shop All', 'Underwear', 'Bras', 'Tops', 'Robes', 'Matching Sets', 'Sleepwear', 'Loungewear', 'New Collection', 'Signature Prints']
const FOOTER: { title: string; items: string[] }[] = [
  { title: 'SHOP', items: ['Shop All', 'Underwear', 'Bras', 'Tops', 'Robes', 'Matching Sets', 'Sleepwear', 'Loungewear', 'New Collection', 'Signature Prints'] },
  { title: 'CUSTOMER CARE', items: ['Contact Us', 'FAQ', 'Shipping & Delivery', 'Returns Policy', 'Exchange Policy', 'Size Guide', 'Order Tracking', 'Start a Return'] },
  { title: 'COMPANY', items: ['About R&SH', 'Our Fabric', 'Our Story', 'Privacy Policy', 'Terms & Conditions', 'Sitemap'] },
  { title: 'CONNECT WITH US', items: ['Instagram', 'Facebook', 'Pinterest', 'TikTok'] },
]

export function searchProducts(list: Product[], q: string) {
  const words = q.toLowerCase().split(' ').map((w) => w.trim()).filter(Boolean)
  return list.filter((p) => {
    const hay = [p.name, p.description ?? '', p.categories?.name ?? '', p.is_new_collection ? 'new collection' : '', ...p.product_variants.map((v) => v.color ?? '')].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

function HeaderSearch() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  const [all, setAll] = useState<Product[] | null>(null)
  const load = () => {
    setFocus(true)
    if (all || !supabase) return
    supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true)
      .then(({ data }) => setAll((data ?? []) as unknown as Product[]))
  }
  const typed = q.trim().length >= 2
  const found = typed && all ? searchProducts(all, q).slice(0, 6) : []
  const done = () => { setFocus(false); setQ(''); (document.activeElement as HTMLElement | null)?.blur() }
  return (
    <form className="hsearch" role="search"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false) }}
      onKeyDown={(e) => { if (e.key === 'Escape') done() }}
      onSubmit={(e) => { e.preventDefault(); if (q.trim()) { nav(`/search?q=${encodeURIComponent(q.trim())}`); done() } }}>
      <input aria-label="Search products" placeholder="Search products" value={q} onFocus={load} onChange={(e) => { setQ(e.target.value); setFocus(true) }} />
      <button aria-label="Search"><Icon name="search" /></button>
      {focus && typed && all && (
        <div className="hresults">
          {found.length === 0 && <p>No products found.</p>}
          {found.map((p) => {
            const im = mainImage(p)
            return (
              <Link key={p.id} to={`/product/${p.slug}`} onClick={done}>
                {im && <img src={imgUrl(im.url)} alt="" />}
                <span>{p.name}</span><strong>{money(p.base_price)}</strong>
              </Link>
            )
          })}
        </div>
      )}
    </form>
  )
}

export function Carousel({ products }: { products: Product[] }) {
  const track = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * 300, behavior: 'smooth' })
  const [fits, setFits] = useState(false)
  useEffect(() => {
    const el = track.current
    if (!el) return
    const check = () => setFits(el.scrollWidth <= el.clientWidth + 2)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [products.length])
  return (
    <div className={fits ? 'carousel fits' : 'carousel'}>
      <button className="arrow" aria-label="Previous" onClick={() => scroll(-1)}>‹</button>
      <div className="track" ref={track}>
        {products.map((p) => <ProductCard key={p.id} p={p} />)}
      </div>
      <button className="arrow" aria-label="Next" onClick={() => scroll(1)}>›</button>
    </div>
  )
}

type NavPage = { slug: string; title: string; nav_label: string | null; show_in_nav: boolean; show_in_footer: boolean }
let navPagesPromise: Promise<NavPage[]> | null = null
function useNavPages() {
  const [pages, setPages] = useState<NavPage[]>([])
  useEffect(() => {
    if (!supabase) return
    if (!navPagesPromise) {
      navPagesPromise = Promise.resolve(
        supabase.from('pages').select('slug,title,nav_label,show_in_nav,show_in_footer')
          .eq('is_published', true).or('show_in_nav.eq.true,show_in_footer.eq.true').order('sort_order'),
      ).then(({ data }) => (data ?? []) as NavPage[])
    }
    navPagesPromise.then(setPages)
  }, [])
  return pages
}

export function Header() {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(cartCount())
  const navPages = useNavPages()
  const [wcount, setWcount] = useState(getWish().length)
  useEffect(() => {
    const f = () => setWcount(getWish().length)
    window.addEventListener('rsh-wish', f)
    syncWishlist()
    const sub = supabase?.auth.onAuthStateChange(() => { syncWishlist() })
    return () => { window.removeEventListener('rsh-wish', f); sub?.data.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    const f = () => setCount(cartCount())
    window.addEventListener('rsh-cart', f)
    return () => window.removeEventListener('rsh-cart', f)
  }, [])
  return (
    <>
    <header className="header">
      <Link className="logo" to="/">R&amp;SH</Link>
      <HeaderSearch />
      <nav className={open ? 'nav open' : 'nav'}>
        {NAV.map((l) => (
          <Link key={l} to={pathFor(l)} onClick={() => setOpen(false)}>{l}</Link>
        ))}
        {navPages.filter((p) => p.show_in_nav).map((p) => (
          <Link key={p.slug} to={`/page/${p.slug}`} onClick={() => setOpen(false)}>{p.nav_label || p.title}</Link>
        ))}
      </nav>
      <div className="icons">
        <Link className="bagbtn" to="/account" aria-label="Account"><Icon name="user" /></Link>
        <Link className="bagbtn" to="/wishlist" aria-label="Wishlist"><Icon name="heart" />{wcount > 0 && <span className="badge">{wcount}</span>}</Link>
        <Link className="bagbtn" to="/cart" aria-label="Bag"><Icon name="bag" />{count > 0 && <span className="badge">{count}</span>}</Link>
        <button className="burger" aria-label="Menu" onClick={() => setOpen(!open)}><Icon name="menu" /></button>
      </div>
    </header>
    </>
  )
}

const CONSENT = [
  'I agree to receive promotional emails, offers, product launches, and marketing updates from R&SH.',
  'I agree to receive personalized marketing communications based on my preferences and interactions.',
]

export function Newsletter() {
  const [email, setEmail] = useState('')
  const [c1, setC1] = useState(false)
  const [c2, setC2] = useState(false)
  const [c3, setC3] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase || busy) return
    if (!c1 || !c3) { setMsg('Please tick the first and the last box to subscribe.'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('subscribe_newsletter', {
      p_email: email, p_marketing: c1, p_personalized: c2, p_terms: c3, p_source: 'footer',
    })
    setBusy(false)
    if (error) {
      setMsg(error.message.includes('INVALID_EMAIL') ? 'Please enter a valid email address.' : 'Could not subscribe. Please try again.')
      return
    }
    setOk(true); setEmail(''); setC1(false); setC2(false); setC3(false)
  }

  return (
    <div className="nlbox">
      <h4>JOIN THE R&amp;SH COMMUNITY</h4>
      <p>Be the first to discover new collections, exclusive offers, and refined essentials.</p>
      {ok ? (
        <p className="nlok">Thank you for subscribing.</p>
      ) : (
        <form onSubmit={submit}>
          <div className="nlrow">
            <input required type="email" placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn gold" disabled={busy}>{busy ? '…' : 'SUBSCRIBE'}</button>
          </div>
          <label><input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} /> {CONSENT[0]}</label>
          <label><input type="checkbox" checked={c2} onChange={(e) => setC2(e.target.checked)} /> {CONSENT[1]}</label>
          <label><input type="checkbox" checked={c3} onChange={(e) => setC3(e.target.checked)} /> I have read and agree to the <Link to="/page/privacy-policy">Privacy Policy</Link> and <Link to="/page/terms-conditions">Terms &amp; Conditions</Link>.</label>
          {msg && <p className="nlerr">{msg}</p>}
        </form>
      )}
    </div>
  )
}

function useSocialLinks() {
  const [links, setLinks] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!supabase) return
    supabase.from('public_settings').select('key,value').like('key', 'social_%').then(({ data }) => {
      const o: Record<string, string> = {}
      ;(data ?? []).forEach((r: { key: string; value: string }) => {
        if (/^https:\/\//i.test(r.value)) o[r.key.replace('social_', '')] = r.value
      })
      setLinks(o)
    })
  }, [])
  return links
}

export function Footer() {
  const extra = useNavPages().filter((p) => p.show_in_footer)
  const social = useSocialLinks()
  return (
    <footer className="footer">
      <Newsletter />
      <div className="fgrid">
        <div className="fbrand">
          <span className="logo light">R&amp;SH</span>
          <p className="ffash">R&amp;SH Fashion</p>
          <p>Everyday Essentials, Elevated.</p>
        </div>
        {FOOTER.filter((c) => c.title !== 'CONNECT WITH US' || Object.keys(social).length > 0).map((c) => (
          <div key={c.title}>
            <h4>{c.title}</h4>
            <ul>
              {c.items.filter((i) => c.title !== 'CONNECT WITH US' || social[i.toLowerCase()]).map((i) => (
                <li key={i}>{c.title === 'CONNECT WITH US' ? <a href={social[i.toLowerCase()]} target="_blank" rel="noopener noreferrer">{i}</a> : <Link to={pathFor(i)}>{i}</Link>}</li>
              ))}
              {c.title === 'COMPANY' && extra.map((p) => (
                <li key={p.slug}><Link to={`/page/${p.slug}`}>{p.nav_label || p.title}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="copy">© 2026 R&amp;SH for Supplies and Trading LLC. All rights reserved.</div>
    </footer>
  )
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="announce">Shipping calculated at checkout.</div>
      <Header />
      {children}
      <Footer />
      <BackToTop />
    </>
  )
}

export function ProductCard({ p }: { p: Product }) {
  const [wished, toggle] = useWish(p.slug)
  const ratings = useRatings()
  const live = p.product_variants.filter((v) => v.is_active !== false)
  const stock = live.reduce((t, v) => t + v.stock, 0)
  const off = discountPct(p)
  const tag = live.length === 0 ? '' : stock <= 0 ? 'Sold out' : off > 0 ? `-${off}%` : stock <= 5 ? 'Low stock' : p.is_new_collection ? 'New' : ''
  const rt = ratings[p.id]
  const main = mainImage(p)
  const alt = hoverImage(p)
  return (
    <article className="card">
      <div className="tilewrap">
        <Link to={`/product/${p.slug}`}>
          <div className="tile">
            {main ? <img className="main" src={imgUrl(main.url)} alt={p.name} loading="lazy" /> : <span className="noimg">R&amp;SH</span>}
            {alt && <img className="alt" src={imgUrl(alt.url)} alt="" loading="lazy" />}
          </div>
        </Link>
        {tag && <span className={tag === 'New' ? 'tag' : tag.startsWith('-') ? 'tag tag-sale' : 'tag tag-warn'}>{tag}</span>}
        <button className={wished ? 'heartbtn on' : 'heartbtn'} aria-label="Wishlist" onClick={toggle}><Icon name="heart" filled={wished} /></button>
      </div>
      <Link to={`/product/${p.slug}`}>
        <h3>{p.name}</h3>
        {rt && <p className="cardstars"><span className="star">★</span> {rt.avg.toFixed(1)} <span className="cnt">({rt.count})</span></p>}
        <p className="price"><Price p={p} /></p>
      </Link>
      <QuickAdd p={p} />
    </article>
  )
}

export function ComingSoon() {
  const { slug } = useParams()
  const title = (slug ?? 'This page').replace(/-/g, ' ').toUpperCase()
  return (
    <Layout>
      <section className="section narrow">
        <h2 className="title">{title}</h2>
        <p className="sub">This page is coming soon.</p>
        <div className="center"><Link className="btn outline" to="/shop">SHOP ALL</Link></div>
      </section>
    </Layout>
  )
}
