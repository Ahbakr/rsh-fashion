import { useEffect, useState } from 'react'
import { addToCart, mainImage, type Product } from './lib'

const ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const rank = (s: string) => (ORDER.indexOf(s) + 1) || 99

export function QuickAdd({ p }: { p: Product }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState('')
  const [done, setDone] = useState('')
  const live = p.product_variants.filter((v) => v.is_active !== false)
  if (!live.some((v) => v.stock > 0)) return null
  const colors = [...new Set(live.map((v) => v.color).filter(Boolean))] as string[]
  const color = picked || live.find((v) => v.stock > 0)?.color || ''
  const sizes = live.filter((v) => !colors.length || v.color === color).sort((a, b) => rank(a.size) - rank(b.size))
  const add = (size: string) => {
    const img = p.product_images.find((i) => i.color === color) ?? mainImage(p)
    addToCart({ slug: p.slug, name: p.name, price: Number(p.base_price), size, color: color || null, qty: 1, image: img?.url ?? null })
    setDone(`Size ${size} added to your bag`)
    setOpen(false)
  }
  return (
    <div className="quick">
      <button type="button" className="quick-toggle" aria-expanded={open} onClick={() => { setOpen(!open); setDone('') }}>{open ? 'CLOSE' : 'QUICK ADD'}</button>
      {open && colors.length > 1 && (
        <div className="quick-row">{colors.map((c) => <button type="button" key={c} className={c === color ? 'on' : ''} onClick={() => setPicked(c)}>{c}</button>)}</div>
      )}
      {open && <div className="quick-row">{sizes.map((v) => <button type="button" key={v.id} disabled={v.stock <= 0} onClick={() => add(v.size)}>{v.size}</button>)}</div>}
      <p className="quick-done" role="status">{done}</p>
    </div>
  )
}

export function BackToTop() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const check = () => setShow(window.scrollY > 700)
    window.addEventListener('scroll', check, { passive: true })
    check()
    return () => window.removeEventListener('scroll', check)
  }, [])
  if (!show) return null
  return <button type="button" className="totop" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
}
