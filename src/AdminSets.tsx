import { useEffect, useState } from 'react'
import { supabase } from './lib'

type SetRow = { id: string; name: string; slug: string; description: string | null; is_active: boolean; product_set_items: { product_id: string; sort_order: number }[] }
type P = { id: string; name: string }

const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function SetEditor({ set, products, onChanged }: { set: SetRow; products: P[]; onChanged: () => void }) {
  const [name, setName] = useState(set.name)
  const [desc, setDesc] = useState(set.description ?? '')
  const [active, setActive] = useState(set.is_active)
  const [ids, setIds] = useState<string[]>([...set.product_set_items].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.product_id))
  const [msg, setMsg] = useState('')
  const nameOf = (id: string) => products.find((p) => p.id === id)?.name ?? '(deleted product)'

  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= ids.length) return
    const n = [...ids]; [n[i], n[j]] = [n[j], n[i]]; setIds(n)
  }
  const save = async () => {
    if (!supabase) return
    if (!name.trim()) { setMsg('Enter a name.'); return }
    setMsg('Saving…')
    const a = await supabase.from('product_sets').update({ name: name.trim(), description: desc || null, is_active: active }).eq('id', set.id)
    const b = await supabase.from('product_set_items').delete().eq('set_id', set.id)
    const c = ids.length ? await supabase.from('product_set_items').insert(ids.map((product_id, k) => ({ set_id: set.id, product_id, sort_order: k }))) : { error: null }
    if (a.error || b.error || c.error) { setMsg('Could not save.'); return }
    setMsg('Saved ✔'); onChanged()
  }
  const del = async () => {
    if (!supabase || !confirm('Delete this set? The products stay in your store.')) return
    await supabase.from('product_sets').delete().eq('id', set.id)
    onChanged()
  }

  return (
    <div className="adm-card">
      <div className="adm-fields">
        <input value={name} onChange={(e) => setName(e.target.value)} />
        <textarea rows={2} placeholder="Short description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <label><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible on the website</label>
        <strong>Pieces in this set (in the order customers see them)</strong>
        {ids.length === 0 && <p className="small">No pieces yet. Tick products below.</p>}
        {ids.map((id, i) => (
          <div className="adm-inline" key={id}>
            <span>{i + 1}. {nameOf(id)}</span>
            <button className="linkbtn" onClick={() => move(i, -1)}>▲</button>
            <button className="linkbtn" onClick={() => move(i, 1)}>▼</button>
            <button className="linkbtn" onClick={() => setIds(ids.filter((x) => x !== id))}>Remove</button>
          </div>
        ))}
        <strong>Add products</strong>
        <div className="adm-inline">
          {products.filter((p) => !ids.includes(p.id)).map((p) => <label key={p.id}><input type="checkbox" checked={false} onChange={() => setIds([...ids, p.id])} /> {p.name}</label>)}
        </div>
      </div>
      <div className="adm-save">
        <button className="btn gold smallbtn" onClick={save}>SAVE</button>
        <button className="linkbtn" onClick={del}>Delete set</button>
        <span className="small">{msg}</span>
      </div>
    </div>
  )
}

export function SetsAdmin() {
  const [sets, setSets] = useState<SetRow[]>([])
  const [products, setProducts] = useState<P[]>([])
  const [name, setName] = useState('')
  const [note, setNote] = useState('Loading…')

  const load = () => {
    if (!supabase) return
    supabase.from('product_sets').select('id,name,slug,description,is_active,product_set_items(product_id,sort_order)').order('sort_order').order('name')
      .then(({ data, error }) => {
        if (error) { setNote('Could not load. Was the SQL run?'); return }
        setSets((data ?? []) as unknown as SetRow[]); setNote('')
      })
    supabase.from('products').select('id,name').order('name').then(({ data }) => setProducts((data ?? []) as P[]))
  }
  useEffect(load, [])

  const create = async () => {
    if (!supabase || !name.trim()) return
    let slug = slugOf(name)
    let r = await supabase.from('product_sets').insert({ name: name.trim(), slug, is_active: false })
    if (r.error) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`
      r = await supabase.from('product_sets').insert({ name: name.trim(), slug, is_active: false })
    }
    if (r.error) { setNote('Could not create the set.'); return }
    setName(''); load()
  }

  return (
    <div>
      <h2>Matching sets</h2>
      <p className="small">A set groups products that are worn together. Customers see it on the Matching Sets page and as "Complete the set" on each product. They choose a size for every piece and add the whole set at once. Prices stay the same as the single products.</p>
      {note && <p className="small">{note}</p>}
      {sets.map((s) => <SetEditor key={s.id} set={s} products={products} onChanged={load} />)}
      <div className="adm-card">
        <strong>New set</strong>
        <div className="adm-inline" style={{ marginTop: 8 }}>
          <input placeholder="Set name (e.g. Emerald Garden Set)" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn gold smallbtn" onClick={create}>Create</button>
        </div>
      </div>
    </div>
  )
}
