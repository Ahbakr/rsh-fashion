import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import './styles.css'
import Home from './Home'
import Shop from './Shop'
import ProductPage from './Product'
import { supabase } from './lib'
import NotFound from './NotFound'
import Account from './Account'
import TrackOrder from './TrackOrder'
import Search from './Search'
import { CmsPage, PreviewFrame } from './Sections'
import PaymentReturn from './PaymentReturn'
import ConsentLayer from './consent'
import AdminExtras from './AdminExtras'
import PrintOrder from './PrintOrder'
import Wishlist from './Wishlist'
import Returns from './Returns'
import Sitemap from './Sitemap'
import './ops.css'
import './pro.css'
import CartTracker from './cartTracker'
import RestoreCart from './RestoreCart'
import SetPage, { SetsPage } from './Sets'
// Payment providers send the customer back to the site root with ?payment=... in the URL
;(() => {
  const q = new URLSearchParams(window.location.search)
  const p = q.get('payment')
  if (!p) return
  sessionStorage.setItem('rsh_pay_return', JSON.stringify({
    result: p, provider: q.get('provider') ?? '', order: q.get('order') ?? '', token: q.get('token') ?? '',
  }))
  window.history.replaceState(null, '', window.location.pathname + '#/payment-return')
})()
import Cart from './Cart'
import Checkout from './Checkout'
import Order from './Order'
import Admin from './Admin'
import Unsubscribe from './Unsubscribe'

function AuthWatcher() {
  const nav = useNavigate()
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        sessionStorage.setItem('rsh_recovery', '1')
        nav('/account')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [nav])
  return null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <ScrollTop />
      <ConsentLayer />
      <CartTracker />
      <AuthWatcher />
      <Routes>
        <Route path="/" element={<CmsPage slug="home" fallback={<Home />} />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/category/:slug" element={<Shop />} />
        <Route path="/new-collection" element={<Shop mode="new" />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/unsubscribe/:token" element={<Unsubscribe />} />
        <Route path="/account" element={<Account />} />
        <Route path="/search" element={<Search />} />
        <Route path="/track-order" element={<TrackOrder />} />
        <Route path="/payment-return" element={<PaymentReturn />} />
        <Route path="/admin-extras" element={<AdminExtras />} />
        <Route path="/admin-print/:id" element={<PrintOrder />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/sets" element={<SetsPage />} />
        <Route path="/set/:slug" element={<SetPage />} />
        <Route path="/restore-cart/:token" element={<RestoreCart />} />
        <Route path="/returns" element={<Returns />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order-confirmation" element={<Order />} />
        <Route path="/page/sitemap" element={<Sitemap />} />
        <Route path="/page/:slug" element={<CmsPage />} />
        <Route path="/__preview" element={<PreviewFrame />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>
)
