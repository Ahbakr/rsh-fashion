import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from './lib'
import './extras.css'

type Consent = { analytics: boolean; marketing: boolean; ts: number }
type Ids = { ga4_id?: string; gtm_id?: string; meta_pixel_id?: string; clarity_id?: string }
type CartRow = { slug: string; name: string; price: number; size: string; color: string | null; qty: number }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyWin = Window & Record<string, any>

const KEY = 'rsh_consent'
const readConsent = (): Consent | null => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? (v as Consent) : null } catch { return null }
}
const readCart = (): CartRow[] => {
  try { return JSON.parse(localStorage.getItem('rsh_cart') || '[]') as CartRow[] } catch { return [] }
}
const win = () => window as unknown as AnyWin

const loaded = { analytics: false, marketing: false, gtm: false }

function addScript(src: string) {
  const s = document.createElement('script')
  s.async = true
  s.src = src
  document.head.appendChild(s)
}

function loadAnalytics(ids: Ids) {
  if (loaded.analytics) return
  loaded.analytics = true
  const w = win()
  if (ids.ga4_id || ids.gtm_id) w.dataLayer = w.dataLayer || []
  if (ids.ga4_id) {
    w.gtag = function () { w.dataLayer.push(arguments) }
    w.gtag('js', new Date())
    w.gtag('config', ids.ga4_id, { send_page_view: false })
    addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ids.ga4_id))
  }
  if (ids.gtm_id) {
    loaded.gtm = true
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    addScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(ids.gtm_id))
  }
  if (ids.clarity_id) {
    w.clarity = w.clarity || function () { (w.clarity.q = w.clarity.q || []).push(arguments) }
    addScript('https://www.clarity.ms/tag/' + encodeURIComponent(ids.clarity_id))
  }
}

function loadMarketing(ids: Ids) {
  if (loaded.marketing || !ids.meta_pixel_id) return
  loaded.marketing = true
  const w = win()
  if (w.fbq) return
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const n: any = function () { if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments) }
  w.fbq = n
  if (!w._fbq) w._fbq = n
  n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []
  addScript('https://connect.facebook.net/en_US/fbevents.js')
  w.fbq('init', ids.meta_pixel_id)
}

/** Sends an event to every tool the visitor has agreed to. Does nothing without consent. */
export function track(event: string, params: Record<string, unknown> = {}) {
  const c = readConsent()
  if (!c) return
  const w = win()
  if (c.analytics) {
    if (w.gtag) w.gtag('event', event, params)
    if (loaded.gtm && w.dataLayer) w.dataLayer.push({ event, ...params })
  }
  if (c.marketing && w.fbq) {
    const items = (params.items as { item_id?: string; quantity?: number }[] | undefined) ?? []
    const currency = (params.currency as string | undefined) ?? 'USD'
    const base = { content_ids: items.map((i) => i.item_id), content_type: 'product', value: params.value, currency }
    if (event === 'page_view') w.fbq('track', 'PageView')
    else if (event === 'view_item') w.fbq('track', 'ViewContent', base)
    else if (event === 'add_to_cart') w.fbq('track', 'AddToCart', base)
    else if (event === 'begin_checkout') w.fbq('track', 'InitiateCheckout', { ...base, num_items: items.reduce((s, i) => s + (i.quantity ?? 1), 0) })
    else if (event === 'purchase') w.fbq('track', 'Purchase', { value: params.value, currency })
    else if (event === 'search') w.fbq('track', 'Search', { search_string: params.search_term })
  }
}

export default function ConsentLayer() {
  const loc = useLocation()
  const [ids, setIds] = useState<Ids | null>(null)
  const [consent, setConsent] = useState<Consent | null>(readConsent())
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const [a, setA] = useState(consent?.analytics ?? false)
  const [m, setM] = useState(consent?.marketing ?? false)
  const [ver, setVer] = useState(0)
  const prevCart = useRef<CartRow[]>(readCart())

  useEffect(() => {
    if (!supabase) { setIds({}); return }
    supabase.from('public_settings').select('key,value').then(({ data, error }) => {
      const o: Ids = {}
      if (!error) (data ?? []).forEach((r: { key: string; value: string }) => { (o as Record<string, string>)[r.key] = r.value })
      setIds(o)
    })
  }, [])

  const hasIds = !!ids && [ids.ga4_id, ids.gtm_id, ids.meta_pixel_id, ids.clarity_id].some(Boolean)

  useEffect(() => {
    if (!ids || !consent) return
    if (consent.analytics) loadAnalytics(ids)
    if (consent.marketing) loadMarketing(ids)
    setVer((v) => v + 1)
  }, [ids, consent])

  // page views, product views, checkout, purchase, search
  useEffect(() => {
    if (!consent || ver === 0) return
    const path = loc.pathname + loc.search
    track('page_view', { page_path: path, page_title: document.title, page_location: window.location.href })
    if (loc.pathname.startsWith('/product/') && supabase) {
      const slug = loc.pathname.slice('/product/'.length)
      supabase.from('products').select('name,base_price').eq('slug', slug).maybeSingle().then(({ data }) => {
        const p = data as { name: string; base_price: number } | null
        if (p) track('view_item', { currency: 'USD', value: Number(p.base_price), items: [{ item_id: slug, item_name: p.name, price: Number(p.base_price), quantity: 1 }] })
      })
    }
    if (loc.pathname === '/checkout') {
      const cart = readCart()
      track('begin_checkout', {
        currency: 'USD', value: cart.reduce((s, i) => s + i.price * i.qty, 0),
        items: cart.map((i) => ({ item_id: i.slug, item_name: i.name, price: i.price, quantity: i.qty })),
      })
    }
    if (loc.pathname === '/order-confirmation') {
      try {
        const o = JSON.parse(sessionStorage.getItem('rsh_last_order') || 'null') as { order_number: string; total: number; shipping: number } | null
        if (o && sessionStorage.getItem('rsh_purchase_tracked') !== o.order_number) {
          sessionStorage.setItem('rsh_purchase_tracked', o.order_number)
          track('purchase', { transaction_id: o.order_number, currency: 'USD', value: Number(o.total), shipping: Number(o.shipping) })
        }
      } catch { /* ignore */ }
    }
    if (loc.pathname === '/search') {
      const q = new URLSearchParams(loc.search).get('q')
      if (q) track('search', { search_term: q })
    }
  }, [loc.pathname, loc.search, ver, consent])

  // add to cart: noticed from the cart change event
  useEffect(() => {
    const f = () => {
      const now = readCart()
      for (const it of now) {
        const old = prevCart.current.find((x) => x.slug === it.slug && x.size === it.size && (x.color ?? null) === (it.color ?? null))
        const diff = it.qty - (old?.qty ?? 0)
        if (diff > 0) {
          track('add_to_cart', {
            currency: 'USD', value: it.price * diff,
            items: [{ item_id: it.slug, item_name: it.name, price: it.price, quantity: diff, item_variant: `${it.color ?? ''} ${it.size}`.trim() }],
          })
        }
      }
      prevCart.current = now
    }
    window.addEventListener('rsh-cart', f)
    return () => window.removeEventListener('rsh-cart', f)
  }, [])

  const decide = (analytics: boolean, marketing: boolean) => {
    const prev = consent
    const next: Consent = { analytics, marketing, ts: Date.now() }
    localStorage.setItem(KEY, JSON.stringify(next))
    setConsent(next); setOpen(false); setCustom(false)
    if ((prev?.analytics && !analytics) || (prev?.marketing && !marketing)) window.location.reload()
  }

  if (!hasIds) return null
  const show = consent === null || open
  return (
    <>
      {show && (
        <div className="consent" role="dialog" aria-label="Cookie preferences">
          <p>We use cookies to understand how our store is used and to measure our marketing. Essential cookies are always on. See our <Link to="/page/privacy-policy">Privacy Policy</Link>.</p>
          {(custom || open) && (
            <div className="cprefs">
              <label><input type="checkbox" checked disabled /> Essential (required)</label>
              <label><input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} /> Analytics</label>
              <label><input type="checkbox" checked={m} onChange={(e) => setM(e.target.checked)} /> Marketing</label>
            </div>
          )}
          <div className="cbtns">
            <button className="btn outline" onClick={() => decide(false, false)}>REJECT NON-ESSENTIAL</button>
            {custom || open
              ? <button className="btn outline" onClick={() => decide(a, m)}>SAVE CHOICES</button>
              : <button className="btn outline" onClick={() => setCustom(true)}>CUSTOMIZE</button>}
            <button className="btn gold" onClick={() => decide(true, true)}>ACCEPT ALL</button>
          </div>
        </div>
      )}
      {!show && <button className="cookiefab" onClick={() => { setA(consent?.analytics ?? false); setM(consent?.marketing ?? false); setOpen(true) }}>Cookie settings</button>}
    </>
  )
}
