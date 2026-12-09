import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom'
import './styles.css'
import Home from './Home'
import Shop from './Shop'
import ProductPage from './Product'
import { ComingSoon } from './lib'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/category/:slug" element={<Shop />} />
        <Route path="/new-collection" element={<Shop mode="new" />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/page/:slug" element={<ComingSoon />} />
        <Route path="*" element={<ComingSoon />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>
)
