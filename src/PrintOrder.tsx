import GiftNote from './GiftNote'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Loader, money, supabase } from './lib'
import { useStaff } from './staff'
import './reports.css'

type Item = { id: string; product_name: string; size: string | null; color: string | null; qty: number; unit_price: number; line_total: number }
type Full = {
  id: string; order_number: string; created_at: string; status: string; payment_status: string; payment_method: string
  customer_name: string; email: string; phone: string | null; shipping_address: Record<string, string>
  subtotal: number; shipping_cost: number; total: number; order_items: Item[]
}

export default function PrintOrder() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const type = sp.get('type') === 'packing' ? 'packing' : 'invoice'
  const staff = useStaff()
  const [o, setO] = useState<Full | null>(null)
  const [info, setInfo] = useState<Record<string, string>>({})
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!supabase || !staff.ok || !id) return
    supabase.from('orders').select('*, order_items(*)').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) setO(data as unknown as Full); else setMissing(true)
    })
    supabase.from('public_settings').select('key,value').in('key', ['company_address', 'company_email', 'company_phone']).then(({ data }) => {
      const m: Record<string, string> = {}
      ;(data ?? []).forEach((r: { key: string; value: string }) => { m[r.key] = r.value })
      setInfo(m)
    })
  }, [staff.ok, id])

  if (!staff.ready) return <Loader page />
  if (!staff.ok) return <div className="adm-login"><div><p className="error">Please sign in with an admin account first.</p><Link className="btn outline" to="/admin">GO TO ADMIN</Link></div></div>
  if (missing) return <p className="msg pad">Order not found.</p>
  if (!o) return <Loader page />
  const a = o.shipping_address ?? {}
  const invoice = type === 'invoice'

  return (
    <div className="invoice">
      <div className="noprint prbar">
        <button className="btn gold smallbtn" onClick={() => window.print()}>PRINT / SAVE AS PDF</button>
        <Link className="btn outline smallbtn" to={`/admin-print/${o.id}?type=${invoice ? 'packing' : 'invoice'}`}>Switch to {invoice ? 'packing slip' : 'invoice'}</Link>
      </div>
      <div className="invhead">
        <div>
          <h1 className="logo">R&amp;SH</h1>
          <p>R&amp;SH for Supplies and Trading LLC</p>
          {info.company_address && <p className="prewrap">{info.company_address}</p>}
          {info.company_email && <p>{info.company_email}</p>}
          {info.company_phone && <p>{info.company_phone}</p>}
        </div>
        <div className="invmeta">
          <h2>{invoice ? 'INVOICE' : 'PACKING SLIP'}</h2>
          <p>Order <strong>{o.order_number}</strong></p>
          <p>Date: {new Date(o.created_at).toLocaleDateString('en-US')}</p>
        </div>
      </div>
      <div className="invcols">
        <div><strong>Ship to</strong><p>{o.customer_name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.zip}<br />{a.country}</p></div>
        <div><strong>Contact</strong><p>{o.email}<br />{o.phone}</p><GiftNote order={o.order_number} /></div>
        {invoice && <div><strong>Payment</strong><p>{o.payment_method}<br />Status: {o.payment_status}</p></div>}
      </div>
      <table className="invtable">
        <thead><tr><th>Item</th><th>Color</th><th>Size</th><th>Qty</th>{invoice && <><th>Price</th><th>Total</th></>}</tr></thead>
        <tbody>
          {o.order_items.map((i) => (
            <tr key={i.id}><td>{i.product_name}</td><td>{i.color ?? '—'}</td><td>{i.size ?? '—'}</td><td>{i.qty}</td>{invoice && <><td>{money(i.unit_price)}</td><td>{money(i.line_total)}</td></>}</tr>
          ))}
        </tbody>
      </table>
      {invoice && (
        <div className="invtotals">
          <p>Subtotal: {money(o.subtotal)}</p>
          <p>Shipping: {money(o.shipping_cost)}</p>
          <p><strong>Total: {money(o.total)}</strong></p>
        </div>
      )}
      <p className="small">Thank you for shopping with R&amp;SH.</p>
    </div>
  )
}
