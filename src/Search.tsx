import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Layout, ProductCard, PRODUCT_SELECT, searchProducts, supabase, type Product } from './lib'

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [text, setText] = useState(q)
  const [all, setAll] = useState<Product[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => { setText(q) }, [q])
  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).order('sort_order')
      .then(({ data }) => { setAll((data ?? []) as unknown as Product[]); setReady(true) })
  }, [])

  const results = q.trim() ? searchProducts(all, q) : []
  return (
    <Layout>
      <section className="pagehead">
        <h2 className="title">SEARCH</h2>
        <form className="searchpage" onSubmit={(e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}) }}>
          <input placeholder="Search products, categories, colors…" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn gold">SEARCH</button>
        </form>
      </section>
      <section className="section">
        {!ready && <p className="msg">Loading…</p>}
        {ready && q && <p className="sub">{results.length} result{results.length === 1 ? '' : 's'} for “{q}”</p>}
        {ready && q && results.length === 0 && <p className="msg">No products found. Try a different word.</p>}
        <div className="pgrid">{results.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>
    </Layout>
  )
}
