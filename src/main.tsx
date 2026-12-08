import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import './styles.css'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const supabase = url && key ? createClient(url, key) : null

type Product = {
  id: string
  name: string
  slug: string
  base_price: number
  product_images: { url: string; kind: string; sort_order: number }[]
}

function Home() {
  const [products, setProducts] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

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
    return img ? `${import.meta.env.BASE_URL}${img.url}?v=2` : null
  }

  return (
    <>
      <header className="top">
        <h1 className="logo">R&amp;SH</h1>
        <p className="tag">Everyday Essentials, Elevated.</p>
      </header>
      <section className="section">
        <h2 className="title">NEW COLLECTION</h2>
        <p className="sub">Discover the latest additions to the R&amp;SH collection.</p>
        {state === 'loading' && <p className="msg">Loading…</p>}
        {state === 'error' && <p className="msg">Could not load products.</p>}
        <div className="grid">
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
      </section>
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
