import { useEffect } from 'react'
import { getCart, supabase } from './lib'

const SID = 'rsh_session_id'
const sessionId = () => {
  let s = localStorage.getItem(SID)
  if (!s) {
    s = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
    localStorage.setItem(SID, s)
  }
  return s
}
const validEmail = (v: string) => v.length < 200 && v.indexOf('@') > 0 && v.indexOf('.', v.indexOf('@')) > v.indexOf('@') + 1

/** Saves a snapshot of the bag so unfinished carts can be seen (and recovered) in the admin. */
export default function CartTracker() {
  useEffect(() => {
    if (!supabase) return
    let timer: number | undefined
    let last = ''
    let typedEmail = ''

    const push = async () => {
      const items = getCart()
      if (items.length === 0 && last === '') { last = 'empty'; return }
      const { data } = await supabase!.auth.getSession()
      const mail = data.session?.user.email ?? typedEmail
      const key = JSON.stringify([items.map((i) => [i.slug, i.size, i.color, i.qty]), mail])
      if (key === last) return
      last = key
      await supabase!.rpc('save_cart_snapshot', {
        p_session: sessionId(),
        p_email: mail,
        p_items: items.map((i) => ({ slug: i.slug, name: i.name, size: i.size, color: i.color ?? '', qty: i.qty, image: i.image ?? '' })),
      })
    }
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { push() }, 2000)
    }
    // the email typed in the checkout form is attached to the bag once the field loses focus
    const onFocusOut = (e: FocusEvent) => {
      const t = e.target as HTMLInputElement | null
      if (t && t.tagName === 'INPUT' && t.type === 'email' && t.closest('.coform') && validEmail(t.value.trim())) {
        typedEmail = t.value.trim().toLowerCase()
        schedule()
      }
    }
    window.addEventListener('rsh-cart', schedule)
    document.addEventListener('focusout', onFocusOut)
    schedule()
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('rsh-cart', schedule)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])
  return null
}
