import { useEffect, useState } from 'react'
import { supabase } from './lib'

export default function GiftNote({ order }: { order: string }) {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!supabase) return
    supabase.from('order_gifts').select('message').eq('order_number', order).maybeSingle()
      .then(({ data }) => setMsg((data as { message?: string } | null)?.message ?? ''))
  }, [order])
  if (!msg) return null
  return <div className="giftnote"><strong>Gift message:</strong><p>{msg}</p></div>
}
