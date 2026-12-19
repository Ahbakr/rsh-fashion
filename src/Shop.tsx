import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SetsGrid } from './Sets'
import { Layout, ProductCard, PRODUCT_SELECT, SIZES, supabase, type Product } from './lib'

type Cat = { name: string; slug: string; description: string | null }

export default function Shop({ mode }: { mode?: 'new' }) {
  const { slug } = useParams()
  const [cats, setCats] = useState<Cat[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [sort, setSort] = useState('featured')
  const [size, setSize] = useState('all')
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
  }, [])

  const cat = cats.find((c) => c.slug === slug)
  let list = products.filter((p) =>
    (!slug || p.categories?.slug === slug) &&
    (mode !== 'new' || p.is_new_collection) &&
    (size === 'all' || p.product_variants.some((v) => v.size === size)) &&
    (!inStock || p.product_variants.some((v) => v.stock > 0)))
  if (sort === 'newest') list = [...list].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  if (sort === 'low') list = [...list].sort((a, b) => a.base_price - b.base_price)
  if (sort === 'high') list = [...list].sort((a, b) => b.base_price - a.base_price)

  const title = mode === 'new' ? 'NEW COLLECTION' : slug ? (cat?.name ?? slug).toUpperCase() : 'SHOP ALL'
  const sub = mode === 'new' ? 'Discover the latest additions to the R&SH collection.' : cat?.description ?? 'Premium women’s essentials, Everyday Essentials, Elevated.'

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
          <label className="check"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> In stock only</label>
          <label>Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="low">Price: Low to High</option>
              <option value="high">Price: High to Low</option>
            </select>
          </label>
        </div>
        {slug === 'matching-sets' && <SetsGrid />}
        {state === 'loading' && <p className="msg">Loading…</p>}
        {state === 'error' && <p className="msg">Could not load products.</p>}
        {state === 'ready' && list.length === 0 && <p className="msg">No products found in this selection yet.</p>}
        <div className="pgrid">
          {list.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>
    </Layout>
  )
}
