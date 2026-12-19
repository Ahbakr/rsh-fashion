import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getWish, Layout, ProductCard, PRODUCT_SELECT, supabase, syncWishlist, type Product } from './lib'

export default function Wishlist() {
  const [products, setProducts] = useState<Product[]>([])
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)

  const load = async () => {
    const slugs = getWish()
    if (!supabase || slugs.length === 0) { setProducts([]); setReady(true); return }
    const { data } = await supabase.from('products').select(PRODUCT_SELECT).eq('is_active', true).in('slug', slugs)
    const list = (data ?? []) as unknown as Product[]
    setProducts(slugs.map((s) => list.find((p) => p.slug === s)).filter((p): p is Product => !!p))
    setReady(true)
  }

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => setSignedIn(!!data.session))
    syncWishlist().then(load)
    const f = () => { load() }
    window.addEventListener('rsh-wish', f)
    return () => window.removeEventListener('rsh-wish', f)
  }, [])

  return (
    <Layout>
      <section className="pagehead">
        <h2 className="title">MY WISHLIST</h2>
        {!signedIn && <p className="sub">Sign in to keep your wishlist on every device. <Link to="/account">Sign in</Link></p>}
      </section>
      <section className="section">
        {!ready && <p className="msg">Loading…</p>}
        {ready && products.length === 0 && (
          <div className="center">
            <p className="sub">Your wishlist is empty. Tap the heart on any product to save it here.</p>
            <Link className="btn outline" to="/shop">SHOP ALL</Link>
          </div>
        )}
        <div className="pgrid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>
    </Layout>
  )
}
