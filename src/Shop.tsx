import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SetsGrid } from './Sets'
import { Loader, Layout, ProductCard, PRODUCT_SELECT, SIZES, supabase, usePageMeta, type Product } from './lib'

type Cat = { name: string; slug: string; description: string | null }

const PRICES: { key: string; label: string; min: number; max: number }[] = [
  { key: 'u25', label: 'Under $25', min: 0, max: 25 },
  { key: '25-50', label: '$25 – $50', min: 25, max: 50 },
  { key: '50-100', label: '$50 – $100', min: 50, max: 100 },
  { key: 'o100', label: 'Over $100', min: 100, max: 1e9 },
]

export default function Shop({ mode }: { mode?: 'new' }) {
  const { slug } = useParams()
  const [cats, setCats] = useState<Cat[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [sales, setSales] = useState<Record<string, number> | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [sort, setSort] = useState('featured')
  const [size, setSize] = useState('all')
  const [color, setColor] = useState('all')
  const [price, setPrice] = useState('all')
  const [inStock, setInStock] = useState(false)

  useEffect(() => {
    if (!supabase) { setState('error'); return }
    supabase.from('categories').select('name,slug,description').eq('is_active', true).order('sort_order')
      .then(({ data }) => setCats((data ?? []) as Cat[]))
    supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).order('sort_order')
      .then(({ data, error }) => {
        if (error) { setState('error'); return }
        setProducts((data ?? []) as unknown as Product[])
        setState('ready')
      })
    supabase.rpc('product_sales').then(({ data, error }) => {
      if (error || !Array.isArray(data)) return
      const m: Record<string, number> = {}
      ;(data as { product_id: string; units: number }[]).forEach((r) => { m[r.product_id] = Number(r.units) })
      setSales(m)
    })
  }, [])

  const cat = cats.find((c) => c.slug === slug)
  const colorNames = Array.from(new Set(products.flatMap((p) => p.product_variants.map((v) => v.color).filter((c): c is string => !!c))))
  const range = PRICES.find((x) => x.key === price)
  const variantOk = (v: { size: string | null; color?: string | null; stock: number }) =>
    (size === 'all' || v.size === size) && (color === 'all' || v.color === color) && (!inStock || v.stock > 0)
  const filtersOn = size !== 'all' || color !== 'all' || price !== 'all' || inStock

  let list = products.filter((p) =>
    (!slug || p.categories?.slug === slug) &&
    (mode !== 'new' || p.is_new_collection) &&
    (!range || (Number(p.base_price) >= range.min && Number(p.base_price) < range.max)) &&
    (p.product_variants.length === 0 ? !(size !== 'all' || color !== 'all' || inStock) : p.product_variants.some(variantOk)))
  if (sort === 'newest') list = [...list].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  if (sort === 'low') list = [...list].sort((a, b) => a.base_price - b.base_price)
  if (sort === 'high') list = [...list].sort((a, b) => b.base_price - a.base_price)
  if (sort === 'best' && sales) list = [...list].sort((a, b) => (sales[b.id] ?? 0) - (sales[a.id] ?? 0))

  const clear = () => { setSize('all'); setColor('all'); setPrice('all'); setInStock(false) }
  const title = mode === 'new' ? 'NEW COLLECTION' : slug ? (cat?.name ?? slug).toUpperCase() : 'SHOP ALL'
  const sub = mode === 'new' ? 'Discover the latest additions to the R&SH collection.' : cat?.description ?? 'Premium women’s essentials, Everyday Essentials, Elevated.'

  usePageMeta(mode === 'new' ? 'New Collection' : slug ? (cat?.name ?? '') : 'Shop All', sub)

  return (
    <Layout>
      <section className="pagehead">
        <h2 className="title">{title}</h2>
        <p className="sub">{sub}</p>
      </section>
      <section className="section shop">
        <div className="pills">
          <Link className={!slug && !mode ? 'pill on' : 'pill'} to="/shop">All</Link>
          {cats.map((c) => (
            <Link key={c.slug} className={slug === c.slug ? 'pill on' : 'pill'} to={`/category/${c.slug}`}>{c.name}</Link>
          ))}
          <Link className={mode === 'new' ? 'pill on' : 'pill'} to="/new-collection">New Collection</Link>
        </div>
        <div className="toolbar">
          <label>Size
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="all">All</option>
              {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          {colorNames.length > 0 && (
            <label>Color
              <select value={color} onChange={(e) => setColor(e.target.value)}>
                <option value="all">All</option>
                {colorNames.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <label>Price
            <select value={price} onChange={(e) => setPrice(e.target.value)}>
              <option value="all">Any</option>
              {PRICES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> In stock only</label>
          <label>Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              {sales && <option value="best">Best selling</option>}
              <option value="low">Price: Low to High</option>
              <option value="high">Price: High to Low</option>
            </select>
          </label>
        </div>
        {state === 'ready' && (
          <p className="resultbar">{list.length} product{list.length === 1 ? '' : 's'}{filtersOn && <> · <button className="linkbtn" onClick={clear}>Clear filters</button></>}</p>
        )}
        {slug === 'matching-sets' && <SetsGrid />}
        {state === 'loading' && <Loader />}
        {state === 'error' && <p className="msg">Could not load products.</p>}
        {state === 'ready' && list.length === 0 && <p className="msg">No products match these filters. <button className="linkbtn" onClick={clear}>Clear filters</button></p>}
        <div className="pgrid">
          {list.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>
    </Layout>
  )
}
