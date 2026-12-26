import { useEffect, useState } from 'react'
import { supabase } from './lib'

type Fit = { id: string; product_slug: string; url: string; height: string; size: string }
const load = async (slug: string) =>
  ((await supabase?.from('product_fits').select('*').eq('product_slug', slug).order('created_at'))?.data ?? []) as Fit[]

export function ProductMedia({ slug, children }: { slug: string; children: React.ReactNode }) {
  const [items, setItems] = useState<Fit[]>([])
  const [model, setModel] = useState(false)
  const [i, setI] = useState(0)
  useEffect(() => {
    setItems([]); setModel(false); setI(0)
    load(slug).then(setItems)
  }, [slug])
  const f = items[i]
  return (
    <div className="media">
      {items.length > 0 && (
        <div className="mtabs" role="group" aria-label="Photo view">
          <button type="button" aria-pressed={!model} onClick={() => setModel(false)}>Product</button>
          <button type="button" aria-pressed={model} onClick={() => setModel(true)}>On model</button>
        </div>
      )}
      {model && f ? (
        <div className="mview">
          <figure>
            <img src={f.url} alt={`Model ${f.height} wearing size ${f.size}`} />
            <figcaption><span>{f.height}</span><strong>Wears size {f.size}</strong></figcaption>
          </figure>
          {items.length > 1 && (
            <div className="thumbs">
              {items.map((x, n) => (
                <button type="button" key={x.id} className={n === i ? 'on' : ''} aria-label={`Size ${x.size}`} onClick={() => setI(n)}><img src={x.url} alt="" /></button>
              ))}
            </div>
          )}
        </div>
      ) : children}
    </div>
  )
}

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1400 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.85))
}

export function FitAdmin() {
  const [products, setProducts] = useState<{ slug: string; name: string }[]>([])
  const [slug, setSlug] = useState('')
  const [items, setItems] = useState<Fit[]>([])
  const [height, setHeight] = useState('')
  const [size, setSize] = useState('S')
  const [ok, setOk] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase?.from('products').select('slug,name').order('name').then(({ data }) => setProducts(data ?? []))
  }, [])
  useEffect(() => { setItems([]); if (slug) load(slug).then(setItems) }, [slug])

  const add = async (file: File) => {
    if (!supabase) return
    setMsg('Uploading…')
    try {
      const path = `fits/${Date.now()}.jpg`
      const up = await supabase.storage.from('product-images').upload(path, await shrink(file), { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
      const row = await supabase.from('product_fits').insert({ product_slug: slug, url, height: height.trim(), size })
      if (row.error) throw row.error
      setItems(await load(slug)); setMsg('Photo added ✔')
    } catch (e) { setMsg(`Could not upload: ${(e as Error).message}`) }
  }
  const remove = async (f: Fit) => {
    if (!supabase || !confirm('Delete this photo?')) return
    const { error } = await supabase.from('product_fits').delete().eq('id', f.id)
    if (error) { setMsg('Could not delete the photo.'); return }
    const path = f.url.split('/product-images/')[1]
    if (path) await supabase.storage.from('product-images').remove([path])
    setItems(items.filter((x) => x.id !== f.id))
  }
  return (
    <div>
      <h2>Model photos</h2>
      <p className="small">Real photos of adult models, shown on the product page with height and size.</p>
      <div className="adm-card">
        <label className="pf">Product
          <select value={slug} onChange={(e) => setSlug(e.target.value)}>
            <option value="">Choose a product</option>
            {products.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </label>
        <label className="pf">Model height<input value={height} placeholder="170 cm / 5'7&quot;" onChange={(e) => setHeight(e.target.value)} /></label>
        <label className="pf">Size worn
          <select value={size} onChange={(e) => setSize(e.target.value)}>{['XS', 'S', 'M', 'L', 'XL'].map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="small"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> The model is an adult and gave written consent to publish this photo.</label>
        <label className="pf">Photo
          <input type="file" accept="image/*" disabled={!slug || !height.trim() || !ok}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) add(f); e.target.value = ''; setOk(false) }} />
        </label>
        {msg && <p className="note">{msg}</p>}
      </div>
      <div className="fits">
        {items.map((f) => (
          <figure key={f.id}><img src={f.url} alt="" /><figcaption>{f.height} · {f.size} <button onClick={() => remove(f)}>Delete</button></figcaption></figure>
        ))}
      </div>
    </div>
  )
}
