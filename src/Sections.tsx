import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ReviewsStrip } from './Reviews'
import { Carousel, ComingSoon, imgUrl, Layout, mainImage, Newsletter, PRODUCT_SELECT, supabase, type Product } from './lib'
import { ContactForm } from './Contact'
import { SizeChart } from './SizeChart'

export type Cfg = Record<string, unknown>
export type Section = { id: string; type: string; visible: boolean; config: Cfg }
export type Field = { key: string; label: string; kind: 'text' | 'textarea' | 'image' | 'select' | 'number' | 'list'; options?: string[]; fields?: Field[]; max?: number }
export type SectionDef = { label: string; fields: Field[]; defaults: Cfg }

const T = (key: string, label: string): Field => ({ key, label, kind: 'text' })
const TA = (key: string, label: string): Field => ({ key, label, kind: 'textarea' })
const IMG = (key: string, label: string): Field => ({ key, label, kind: 'image' })
const SEL = (key: string, label: string, options: string[]): Field => ({ key, label, kind: 'select', options })
const NUM = (key: string, label: string): Field => ({ key, label, kind: 'number' })
const ANCHOR = T('anchor', 'Anchor id (optional, so a button can scroll here with #id)')
const LK = ' (e.g. /shop, /category/bras, #anchor, https://…)'

export const SECTION_TYPES: Record<string, SectionDef> = {
  hero: {
    label: 'Hero banner',
    fields: [IMG('image', 'Background image'), T('headline', 'Headline'), TA('text', 'Text'), T('btn1_label', 'Button 1 label'), T('btn1_link', 'Button 1 link' + LK), T('btn2_label', 'Button 2 label'), T('btn2_link', 'Button 2 link' + LK), SEL('align', 'Text alignment', ['left', 'center', 'right']), ANCHOR],
    defaults: { image: '', headline: 'Your headline', text: '', btn1_label: 'SHOP NOW', btn1_link: '/shop', btn2_label: '', btn2_link: '', align: 'left' },
  },
  product_carousel: {
    label: 'Product carousel',
    fields: [T('title', 'Title'), T('subtitle', 'Subtitle'), SEL('style', 'Style', ['centered', 'slider']), SEL('source', 'Products shown', ['new_collection', 'featured', 'category', 'all']), T('category_slug', 'Category slug (only if source = category, e.g. bras)'), NUM('limit', 'Max products (0 = all)'), T('cta_label', 'Button label'), T('cta_link', 'Button link' + LK), ANCHOR],
    defaults: { title: 'Products', subtitle: '', style: 'centered', source: 'all', category_slug: '', limit: 0, cta_label: '', cta_link: '/shop' },
  },
  category_grid: { label: 'Category cards', fields: [T('title', 'Title'), ANCHOR], defaults: { title: 'SHOP BY CATEGORY' } },
  print_cards: {
    label: 'Signature prints cards',
    fields: [T('title', 'Title'), T('subtitle', 'Subtitle'), T('cta_label', 'Button label'), T('cta_link', 'Button link' + LK), ANCHOR],
    defaults: { title: 'SIGNATURE PRINTS', subtitle: '', cta_label: 'EXPLORE SIGNATURE PRINTS', cta_link: '/page/signature-prints' },
  },
  promo_banners: {
    label: 'Promo banners',
    fields: [{ key: 'items', label: 'Banners', kind: 'list', max: 4, fields: [T('title', 'Title'), T('text', 'Text'), T('link_label', 'Link label'), T('link', 'Link' + LK), IMG('image', 'Image')] }, ANCHOR],
    defaults: { items: [{ title: 'Banner title', text: '', link_label: 'Shop Now →', link: '/shop', image: '' }] },
  },
  image_text: {
    label: 'Image + text',
    fields: [IMG('image', 'Image'), T('title', 'Title'), TA('text', 'Text'), T('btn_label', 'Button label'), T('btn_link', 'Button link' + LK), SEL('side', 'Image side', ['left', 'right']), SEL('tone', 'Background', ['emerald', 'ivory']), ANCHOR],
    defaults: { image: '', title: 'Title', text: '', btn_label: '', btn_link: '/shop', side: 'left', tone: 'emerald' },
  },
  rich_text: { label: 'Text block', fields: [T('title', 'Title'), TA('text', 'Text (blank line = new paragraph)'), ANCHOR], defaults: { title: 'Title', text: '' } },
  image: { label: 'Image', fields: [IMG('image', 'Image'), T('alt', 'Alt text'), T('link', 'Link (optional)' + LK), ANCHOR], defaults: { image: '', alt: '', link: '' } },
  faq: {
    label: 'FAQ',
    fields: [T('title', 'Title'), { key: 'items', label: 'Questions', kind: 'list', max: 40, fields: [T('q', 'Question'), TA('a', 'Answer')] }, ANCHOR],
    defaults: { title: 'FAQ', items: [{ q: 'Question?', a: 'Answer.' }] },
  },
  reviews: {
    label: 'Customer reviews',
    fields: [T('title', 'Title'), NUM('limit', 'Max reviews (0 = 12)'), SEL('only_featured', 'Show', ['all approved', 'featured only']), ANCHOR],
    defaults: { title: 'WHAT OUR CUSTOMERS SAY', limit: 12, only_featured: 'all approved' },
  },
  contact_form: {
    label: 'Contact form',
    fields: [T('title', 'Title'), T('subtitle', 'Text above the form'), T('success', 'Message after sending'), ANCHOR],
    defaults: { title: 'Contact Us', subtitle: 'We would love to hear from you.', success: 'Thank you. Your message has been sent.' },
  },
  size_chart: {
    label: 'Size chart',
    fields: [
      SEL('show_logo', 'Show the R&SH mark at the top', ['yes', 'no']),
      T('title', 'Title'), T('subtitle', 'Subtitle'), TA('intro', 'Intro text (optional)'),
      { key: 'rows', label: 'Sizes (measurements in inches)', kind: 'list', max: 12, fields: [T('size', 'Size (e.g. M)'), T('us', 'US size (e.g. 8-10)'), T('bust', 'Bust'), T('waist', 'Waist'), T('hips', 'Hips')] },
      SEL('diagram', 'Show the body diagram', ['yes', 'no']),
      TA('howto', 'How to measure (one line each, e.g. BUST: ...)'),
      TA('tips', 'Fit tips (optional)'), TA('note', 'Note under the page (optional)'), ANCHOR,
    ],
    defaults: { show_logo: 'yes', title: 'SIZE GUIDE', subtitle: 'UNDERWEAR & LINGERIE', intro: '', diagram: 'yes', howto: '', rows: [{ size: 'S', us: '4-6', bust: '33.5 - 34.5', waist: '26 - 27', hips: '36 - 37' }], tips: '', note: '' },
  },
  newsletter: { label: 'Newsletter signup', fields: [ANCHOR], defaults: {} },
  button: { label: 'Button', fields: [T('label', 'Label'), T('link', 'Link' + LK), SEL('align', 'Alignment', ['center', 'left', 'right']), ANCHOR], defaults: { label: 'SHOP NOW', link: '/shop', align: 'center' } },
  divider: { label: 'Divider line', fields: [ANCHOR], defaults: {} },
}

const str = (c: Cfg, k: string) => (typeof c[k] === 'string' ? (c[k] as string) : '')
const num = (c: Cfg, k: string) => (typeof c[k] === 'number' ? (c[k] as number) : 0)

/* ---------- catalog data used by sections ---------- */
type Cat = { id: string; name: string; slug: string }
type Print = { name: string; slug: string }
export type Catalog = { products: Product[]; cats: Cat[]; prints: Print[]; ready: boolean }

export function useCatalog(): Catalog {
  const [d, setD] = useState<Catalog>({ products: [], cats: [], prints: [], ready: false })
  useEffect(() => {
    if (!supabase) return
    Promise.all([
      supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).order('sort_order'),
      supabase.from('categories').select('id,name,slug').eq('is_active', true).order('sort_order'),
      supabase.from('prints').select('name,slug').eq('is_active', true).order('sort_order'),
    ]).then(([p, c, pr]) => setD({
      products: (p.data ?? []) as unknown as Product[], cats: (c.data ?? []) as Cat[], prints: (pr.data ?? []) as Print[], ready: true,
    }))
  }, [])
  return d
}

function Btn({ label, link, className }: { label: string; link: string; className: string }) {
  if (!label) return null
  if (link.startsWith('#')) return <button className={className} onClick={() => document.getElementById(link.slice(1))?.scrollIntoView({ behavior: 'smooth' })}>{label}</button>
  if (link.startsWith('http')) return <a className={className} href={link} target="_blank" rel="noopener noreferrer">{label}</a>
  return <Link className={className} to={link || '/'}>{label}</Link>
}

const PRINT_STYLE: Record<string, { bg: string; fg: string }> = {
  'emerald-garden': { bg: '#064B3C', fg: '#F5EFE3' },
  'ivory-botanica': { bg: '#F5EFE3', fg: '#064B3C' },
  'rose-atelier': { bg: '#D8A6A0', fg: '#292B28' },
  'midnight-garden': { bg: '#183B30', fg: '#F5EFE3' },
}

/* ---------- section renderers ---------- */
function renderSection(s: Section, cat: Catalog) {
  const c = s.config
  switch (s.type) {
    case 'hero':
      return (
        <section className={`hero ${str(c, 'align')}`} style={{ backgroundImage: str(c, 'image') ? `url(${imgUrl(str(c, 'image'))})` : undefined }}>
          <div className="hero-text">
            <h1>{str(c, 'headline')}</h1>
            {str(c, 'text') && <p>{str(c, 'text')}</p>}
            <div className="btns">
              <Btn className="btn gold" label={str(c, 'btn1_label')} link={str(c, 'btn1_link')} />
              <Btn className="btn light" label={str(c, 'btn2_label')} link={str(c, 'btn2_link')} />
            </div>
          </div>
        </section>
      )
    case 'product_carousel': {
      const source = str(c, 'source')
      const limit = num(c, 'limit')
      let list = cat.products
      if (source === 'new_collection') list = list.filter((p) => p.is_new_collection)
      else if (source === 'featured') list = list.filter((p) => p.is_featured)
      else if (source === 'category') list = list.filter((p) => p.categories?.slug === str(c, 'category_slug'))
      if (limit > 0) list = list.slice(0, limit)
      if (source === 'category' && cat.ready && list.length === 0) return null
      const slider = str(c, 'style') === 'slider'
      return (
        <section className={slider ? 'section catslider' : 'section'}>
          {slider ? (
            <div className="sliderhead"><h3>{str(c, 'title')}</h3><Btn className="" label={str(c, 'cta_label')} link={str(c, 'cta_link')} /></div>
          ) : (
            <>
              <h2 className="title">{str(c, 'title')}</h2>
              {str(c, 'subtitle') && <p className="sub">{str(c, 'subtitle')}</p>}
            </>
          )}
          {!cat.ready && <p className="msg">Loading…</p>}
          <Carousel products={list} />
          {!slider && str(c, 'cta_label') && <div className="center"><Btn className="btn outline" label={str(c, 'cta_label')} link={str(c, 'cta_link')} /></div>}
        </section>
      )
    }
    case 'category_grid': {
      const imgOf = (slug: string) => {
        const p = cat.products.find((x) => x.categories?.slug === slug && mainImage(x))
        const im = p ? mainImage(p) : undefined
        return im ? imgUrl(im.url) : null
      }
      return (
        <section className="section">
          <h2 className="title">{str(c, 'title')}</h2>
          <div className="catgrid">
            {cat.cats.map((k) => (
              <Link key={k.id} to={`/category/${k.slug}`} className="catcard">
                <div className="cattile">{imgOf(k.slug) ? <img src={imgOf(k.slug)!} alt={k.name} loading="lazy" /> : <span className="noimg">R&amp;SH</span>}</div>
                <h3>{k.name}</h3>
              </Link>
            ))}
          </div>
        </section>
      )
    }
    case 'print_cards':
      if (cat.ready && cat.prints.length === 0) return null
      return (
        <section className="section">
          <h2 className="title">{str(c, 'title')}</h2>
          {str(c, 'subtitle') && <p className="sub">{str(c, 'subtitle')}</p>}
          <div className="printgrid">
            {cat.prints.map((p) => {
              const st = PRINT_STYLE[p.slug] ?? { bg: '#064B3C', fg: '#F5EFE3' }
              return (
                <Link key={p.slug} to={str(c, 'cta_link') || '/shop'} className="printcard" style={{ background: st.bg, color: st.fg }}>
                  <span className="pname">{p.name}</span><span className="pgo">Explore →</span>
                </Link>
              )
            })}
          </div>
          {str(c, 'cta_label') && <div className="center"><Btn className="btn outline" label={str(c, 'cta_label')} link={str(c, 'cta_link')} /></div>}
        </section>
      )
    case 'promo_banners': {
      const items = Array.isArray(c.items) ? (c.items as Cfg[]) : []
      return (
        <section className="promos">
          {items.map((it, i) => (
            i % 2 === 0 ? (
              <div className="promo a" key={i}>
                {str(it, 'image') && <img src={imgUrl(str(it, 'image'))} alt="" loading="lazy" />}
                <div><h3>{str(it, 'title')}</h3><p>{str(it, 'text')}</p><Btn className="plink" label={str(it, 'link_label')} link={str(it, 'link')} /></div>
              </div>
            ) : (
              <div className="promo b" key={i} style={{ backgroundImage: str(it, 'image') ? `linear-gradient(90deg, rgba(6,75,60,0) 40%, rgba(6,75,60,.94) 72%), url(${imgUrl(str(it, 'image'))})` : undefined }}>
                <div><h3>{str(it, 'title')}</h3><p>{str(it, 'text')}</p><Btn className="plink" label={str(it, 'link_label')} link={str(it, 'link')} /></div>
              </div>
            )
          ))}
        </section>
      )
    }
    case 'image_text':
      return (
        <section className={`story ${str(c, 'tone') === 'ivory' ? 'ivory' : ''} ${str(c, 'side') === 'right' ? 'right' : ''}`}>
          {str(c, 'image') && <img src={imgUrl(str(c, 'image'))} alt="" loading="lazy" />}
          <div>
            {str(c, 'title') && <h2 className="title left">{str(c, 'title')}</h2>}
            <p className="prewrap">{str(c, 'text')}</p>
            <Btn className="btn outline" label={str(c, 'btn_label')} link={str(c, 'btn_link')} />
          </div>
        </section>
      )
    case 'rich_text':
      return (
        <section className="section narrow">
          {str(c, 'title') && <h2 className="title">{str(c, 'title')}</h2>}
          <p className="prewrap richtext">{str(c, 'text')}</p>
        </section>
      )
    case 'image': {
      const link = str(c, 'link')
      const img = <img className="secimg" src={imgUrl(str(c, 'image'))} alt={str(c, 'alt')} loading="lazy" />
      return (
        <section className="section">
          {link.startsWith('http') ? <a href={link} target="_blank" rel="noopener noreferrer">{img}</a> : link.startsWith('/') ? <Link to={link}>{img}</Link> : img}
        </section>
      )
    }
    case 'faq': {
      const items = Array.isArray(c.items) ? (c.items as Cfg[]) : []
      return (
        <section className="section narrow">
          {str(c, 'title') && <h2 className="title">{str(c, 'title')}</h2>}
          {items.map((it, i) => (
            <details className="faqitem" key={i}><summary>{str(it, 'q')}</summary><p className="prewrap">{str(it, 'a')}</p></details>
          ))}
        </section>
      )
    }
    case 'reviews':
      return <ReviewsStrip title={str(c, 'title')} limit={num(c, 'limit')} featuredOnly={str(c, 'only_featured') === 'featured only'} />
    case 'contact_form':
      return <section className="section narrow"><ContactForm title={str(c, 'title')} subtitle={str(c, 'subtitle')} success={str(c, 'success')} /></section>
    case 'size_chart':
      return <SizeChart c={c} />
    case 'newsletter':
      return <section className="section"><div className="nlpage"><Newsletter /></div></section>
    case 'button':
      return <div className={`center sbtn ${str(c, 'align')}`}><Btn className="btn outline" label={str(c, 'label')} link={str(c, 'link')} /></div>
    case 'divider':
      return <hr className="sdiv" />
    default:
      return null
  }
}

export function Sections({ sections, cat }: { sections: Section[]; cat: Catalog }) {
  return (
    <>
      {sections.filter((s) => s.visible !== false).map((s) => (
        <div key={s.id} id={str(s.config, 'anchor') || undefined}>{renderSection(s, cat)}</div>
      ))}
    </>
  )
}

/* ---------- public CMS page ---------- */
type PageRow = { slug: string; title: string; seo_title: string | null; seo_description: string | null; sections: Section[] }

export function CmsPage({ slug, fallback }: { slug?: string; fallback?: React.ReactNode }) {
  const params = useParams()
  const s = slug ?? params.slug ?? ''
  const [state, setState] = useState<'loading' | 'found' | 'missing'>('loading')
  const [page, setPage] = useState<PageRow | null>(null)
  const cat = useCatalog()

  useEffect(() => {
    setState('loading')
    if (!supabase) { setState('missing'); return }
    supabase.from('pages').select('slug,title,seo_title,seo_description,sections').eq('slug', s).eq('is_published', true).maybeSingle()
      .then(({ data }) => {
        if (data) { setPage(data as unknown as PageRow); setState('found') } else setState('missing')
      })
  }, [s])

  useEffect(() => {
    if (!page) return
    document.title = `${page.seo_title || page.title} – R&SH`
    const meta = document.querySelector('meta[name="description"]')
    if (meta && page.seo_description) meta.setAttribute('content', page.seo_description)
  }, [page])

  if (state === 'loading') return <Layout><p className="msg pad">Loading…</p></Layout>
  if (state === 'missing' || !page) return fallback ? <>{fallback}</> : <ComingSoon />
  const list = Array.isArray(page.sections) ? page.sections : []
  return (
    <Layout>
      {list.length === 0 && <section className="section narrow"><h2 className="title">{page.title.toUpperCase()}</h2></section>}
      <Sections sections={list} cat={cat} />
    </Layout>
  )
}

/* ---------- live preview used by the admin editor (inside an iframe) ---------- */
export function PreviewFrame() {
  const read = (): Section[] => {
    try { return JSON.parse(localStorage.getItem('rsh_preview') || '[]') as Section[] } catch { return [] }
  }
  const [sections, setSections] = useState<Section[]>(read())
  const cat = useCatalog()
  useEffect(() => {
    const f = () => setSections(read())
    window.addEventListener('storage', f)
    return () => window.removeEventListener('storage', f)
  }, [])
  return <Layout><Sections sections={sections} cat={cat} /></Layout>
}
