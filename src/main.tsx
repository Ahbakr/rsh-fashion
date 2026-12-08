import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import './styles.css'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const supabase = url && key ? createClient(url, key) : null

type Status = 'checking' | 'connected' | 'not-configured' | 'error'

function Home() {
  const [status, setStatus] = useState<Status>('checking')
  useEffect(() => {
    if (!supabase) { setStatus('not-configured'); return }
    supabase.auth.getSession()
      .then(({ error }) => setStatus(error ? 'error' : 'connected'))
      .catch(() => setStatus('error'))
  }, [])
  const label: Record<Status, string> = {
    checking: 'Checking connection…',
    connected: 'Supabase: Connected',
    'not-configured': 'Supabase: Not configured',
    error: 'Supabase: Error',
  }
  return (
    <main className="home">
      <h1 className="logo">R&amp;SH</h1>
      <p className="tag">Everyday Essentials, Elevated.</p>
      <span className={`status ${status}`}>{label[status]}</span>
    </main>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <Routes>
        <Route path="*" element={<Home />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>
)
