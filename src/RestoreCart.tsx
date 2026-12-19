import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getCart, Layout, saveCart, supabase, type CartItem } from './lib'

type Restored = { slug: string; name: string; size: string; color: string | null; qty: number; price: number; image: string | null }

export default function RestoreCart() {
  const { token } = useParams()
  const nav = useNavigate()
  const [msg, setMsg] = useState('Restoring your bag…')

  useEffect(() => {
    const run = async () => {
      if (!supabase || !token) { setMsg('This link is not valid.'); return }
      const { data, error } = await supabase.rpc('get_cart_snapshot', { p_token: token })
      const items = (data ?? []) as Restored[]
      if (error || items.length === 0) { setMsg('We could not restore this bag. Some items may no longer be available.'); return }
      const cur = getCart()
      const merged: CartItem[] = [...cur]
      items.forEach((i) => {
        const has = merged.some((x) => x.slug === i.slug && x.size === i.size && (x.color ?? null) === (i.color ?? null))
        if (!has) merged.push({ slug: i.slug, name: i.name, price: Number(i.price), size: i.size, color: i.color ?? null, qty: i.qty, image: i.image ?? null })
      })
      saveCart(merged)
      nav('/cart', { replace: true })
    }
    run()
  }, [token, nav])

  return (
    <Layout>
      <section className="section narrow"><div className="center">
        <p className="sub">{msg}</p>
        <Link className="btn outline" to="/shop">SHOP ALL</Link>
      </div></section>
    </Layout>
  )
}
