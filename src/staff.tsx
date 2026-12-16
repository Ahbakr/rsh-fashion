import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib'

const STAFF = ['owner', 'super_admin', 'store_manager', 'marketing_manager', 'content_editor']

/** Tells a page whether the signed-in person is allowed to see admin data. */
export function useStaff() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [role, setRole] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) { setRole(null); return }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setRole((data as { role?: string } | null)?.role ?? 'none'))
  }, [session])

  return { ready: ready && (!session || role !== null), ok: !!session && STAFF.includes(role ?? ''), session }
}
