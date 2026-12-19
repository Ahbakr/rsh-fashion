import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { addToCart, imgUrl, Layout, mainImage, money, PRODUCT_SELECT, SIZES, supabase, type Product } from './lib'
import './sets.css'

type SetItem = { sort_order: number; products: Product | null }
type SetRow = { id: string; name: string; slug: string; description: string | null; product_set_items: SetItem[] }

const piecesOf = (s: SetRow) =>
  [...s.product_set_items].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.products).filter((p): p is Product => !!p)

const LIST_SELECT = 'id,name,slug,description,product_set_items(sort_order,products(id,slug,name,base_price,product_images(url,kind,sort_order)))'

function useSets() {
  const [sets, setSets] = useState<SetRow[] | null>(null)
  useEffect(() => {
    if (!supabase) { setSets([]); return }
    supabase.from('product_sets').select(LIST_SELECT).eq('is_active', true).order('sort_order')
      .then(({ data }) => setSets((data ?? []) as unknown as SetRow[]))
  }, [])
  return sets
}

function SetCards({ sets }: { sets: SetRow[] }) {
  return (
    <div className="setsgrid">
      {sets.map((s) => {
        const ps = piecesOf(s)
        const total = ps.reduce((t, p) => t + Number(p.base_price), 0)
        return (
          <Link key={s.id} to={`/set/${s.slug}`} className="setcard">
            <div className="setimgs">
              {ps.slice(0, 3).map((p) => { const im = mainImage(p); return im ? <img key={p.id} src={imgUrl(im.url)} alt="" loading="lazy" /> : <span key={p.id} /> })}
            </div>
            <h3>{s.name}</h3>
            <p className="small">{ps.length} pieces · {money(total)}</p>
          </Link>
        )
      })}
    </div>
  )
}

/** Sets shown above the products on the Matching Sets category page. */
export function SetsGrid() {
  const sets = useSets()
  if (!sets || sets.length === 0) return null
  return <div className="setsblock"><SetCards sets={sets} /></div>
}

export function SetsPage() {
  const sets = useSets()
  return (
    <Layout>
      <section className="pagehead"><h2 className="title">MATCHING SETS</h2><p className="sub">Pieces designed to be worn together.</p></section>
      <section className="section">
        {sets === null && <p className="msg">Loading…</p>}
        {sets && sets.length === 0 && <div className="center"><p className="sub">New sets are coming soon.</p><Link className="btn outline" to="/shop">SHOP ALL</Link></div>}
        {sets && sets.length > 0 && <SetCards sets={sets} />}
      </section>
    </Layout>
  )
}

/** "Complete the set" block on a product page. */
export function SetLinks({ productId }: { productId: string }) {
  const [sets, setSets] = useState<SetRow[]>([])
  useEffect(() => {
    if (!supabase) return
    supabase.from('product_set_items').select('set_id').eq('product_id', productId).then(({ data }) => {
      const ids = (data ?? []).map((r: { set_id: string }) => r.set_id)
      if (ids.length === 0) { setSets([]); return }
      supabase!.from('product_sets').select(LIST_SELECT).in('id', ids).eq('is_active', true)
        .then((r) => setSets((r.data ?? []) as unknown as SetRow[]))
    })
  }, [productId])
  if (sets.length === 0) return null
  return (
    <section className="section">
      {sets.map((s) => (
        <div key={s.id} className="completeset">
          <h2 className="title small">COMPLETE THE SET — {s.name.toUpperCase()}</h2>
          <div className="setminis">
            {piecesOf(s).filter((p) => p.id !== productId).map((p) => {
              const im = mainImage(p)
              return (
                <Link key={p.id} to={`/product/${p.slug}`} className="setmini">
                  <span className="setthumb">{im ? <img src={imgUrl(im.url)} alt={p.name} loading="lazy" /> : null}</span>
                  <span>{p.name}</span><strong>{money(p.base_price)}</strong>
                </Link>
              )
            })}
          </div>
          <div className="center"><Link className="btn outline" to={`/set/${s.slug}`}>VIEW THE FULL SET</Link></div>
        </div>
      ))}
    </section>
  )
}

/** The set page: choose size/color for each piece and add everything to the bag. */
export default function SetPage() {
  const { slug } = useParams()
  const [set, setSet] = useState<SetRow | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [sel, setSel] = useState<Record<string, { size: string; color: string; include: boolean }>>({})
  const [msg, setMsg] = useState('')

  useEffect(() => {
    setState('loading'); setMsg('')
    if (!supabase || !slug) { setState('missing'); return }
    supabase.from('product_sets')
      .select(`id,name,slug,description,product_set_items(sort_order,products(${PRODUCT_SELECT}))`)
      .eq('slug', slug).eq('is_active', true).maybeSingle()
      .then(({ data }) => {
        if (!data) { setState('missing'); return }
        setSet(data as unknown as SetRow); setState('ready')
      })
  }, [slug])

  if (state === 'loading') return <Layout><p className="msg pad">Loading…</p></Layout>
  if (state === 'missing' || !set) {
    return <Layout><section className="section narrow"><h2 className="title">SET NOT FOUND</h2><div className="center"><Link className="btn outline" to="/sets">ALL SETS</Link></div></section></Layout>
  }

  const ps = piecesOf(set)
  const variantsOf = (p: Product) => p.product_variants.filter((v) => v.is_active !== false)
  const sizesOf = (p: Product) => SIZES.filter((s) => variantsOf(p).some((v) => v.size === s))
  const colorsOf = (p: Product) => Array.from(new Set(variantsOf(p).map((v) => v.color).filter((c): c is string => !!c)))
  const stockOf = (p: Product, size: string, color: string) =>
    variantsOf(p).filter((v) => v.size === size && (!color || v.color === color)).reduce((t, v) => t + v.stock, 0)
  const get = (p: Product) => sel[p.id] ?? { size: '', color: '', include: true }
  const upd = (p: Product, patch: Partial<{ size: string; color: string; include: boolean }>) => {
    setMsg(''); setSel({ ...sel, [p.id]: { ...get(p), ...patch } })
  }
  const included = ps.filter((p) => get(p).include)
  const ready = included.length > 0 && included.every((p) => {
    const g = get(p)
    return !!g.size && (colorsOf(p).length === 0 || !!g.color) && stockOf(p, g.size, g.color) > 0
  })
  const total = included.reduce((t, p) => t + Number(p.base_price), 0)

  const addAll = () => {
    included.forEach((p) => {
      const g = get(p)
      addToCart({ slug: p.slug, name: p.name, price: Number(p.base_price), size: g.size, color: g.color || null, qty: 1, image: mainImage(p)?.url ?? null })
    })
    setMsg('The set was added to your bag.')
  }

  return (
    <Layout>
      <section className="pagehead"><h2 className="title">{set.name.toUpperCase()}</h2>{set.description && <p className="sub">{set.description}</p>}</section>
      <section className="section narrow2">
        {ps.map((p) => {
          const g = get(p)
          const im = mainImage(p)
          const colors = colorsOf(p)
          return (
            <div className={g.include ? 'setrow' : 'setrow off'} key={p.id}>
              <Link to={`/product/${p.slug}`} className="setthumb big">{im ? <img src={imgUrl(im.url)} alt={p.name} /> : null}</Link>
              <div className="setinfo">
                <label className="setinc"><input type="checkbox" checked={g.include} onChange={(e) => upd(p, { include: e.target.checked })} /> <strong>{p.name}</strong></label>
                <p>{money(p.base_price)}</p>
                {g.include && colors.length > 0 && (
                  <div className="setopts"><span>Color</span>{colors.map((c) => <button key={c} className={g.color === c ? 'sz on' : 'sz'} onClick={() => upd(p, { color: c, size: '' })}>{c}</button>)}</div>
                )}
                {g.include && (
                  <div className="setopts"><span>Size</span>
                    {sizesOf(p).map((s) => <button key={s} className={`${g.size === s ? 'sz on' : 'sz'}${stockOf(p, s, g.color) <= 0 ? ' soldout' : ''}`} onClick={() => upd(p, { size: s })}>{s}</button>)}
                  </div>
                )}
                {g.include && g.size && stockOf(p, g.size, g.color) <= 0 && <p className="error small">This size is sold out. Pick another or leave this piece out.</p>}
              </div>
            </div>
          )
        })}
        <div className="summary">
          <div className="row total"><span>Set total ({included.length} pieces)</span><strong>{money(total)}</strong></div>
          <button className="btn gold full" disabled={!ready} onClick={addAll}>ADD THE SET TO BAG</button>
          {!ready && <p className="small">Choose a size (and color where offered) for every piece you keep.</p>}
          {msg && <p className="note">{msg} <Link to="/cart">View bag →</Link></p>}
        </div>
      </section>
    </Layout>
  )
}
