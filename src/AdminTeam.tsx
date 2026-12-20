import { useEffect, useState } from 'react'
import { supabase } from './lib'

const AREAS: { key: string; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'catalog', label: 'Products & sets' },
  { key: 'content', label: 'Pages' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'support', label: 'Support' },
  { key: 'reports', label: 'Reports' },
  { key: 'settings', label: 'Settings' },
  { key: 'team', label: 'Team' },
]
type Level = 'none' | 'read' | 'write'
type Role = { name: string; label: string; is_system: boolean }
type Member = { id: string; email: string | null; full_name: string | null; role: string }
type Audit = { id: string; at: string; user_email: string | null; action: string; details: Record<string, unknown> }

const friendly = (m: string) => {
  if (m.includes('USER_NOT_FOUND')) return 'No account found with this email. The person must first create an account on the website with it.'
  if (m.includes('OWNER_ONLY')) return 'Only the owner can give or remove the Owner and Super admin roles.'
  if (m.includes('LAST_OWNER')) return 'There must always be at least one owner.'
  if (m.includes('SELF')) return 'You cannot change your own role.'
  if (m.includes('NOT_ALLOWED')) return 'Your role cannot manage the team.'
  if (m.includes('INVALID_ROLE')) return 'This role does not exist.'
  return 'Could not save the change.'
}

export function TeamAdmin() {
  const [roles, setRoles] = useState<Role[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [matrix, setMatrix] = useState<Record<string, Level>>({})
  const [orig, setOrig] = useState<Record<string, Level>>({})
  const [audit, setAudit] = useState<Audit[]>([])
  const [isOwner, setIsOwner] = useState(false)
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState('store_manager')
  const [roleName, setRoleName] = useState('')
  const [roleLabel, setRoleLabel] = useState('')
  const [msg, setMsg] = useState('')

  const load = async () => {
    if (!supabase) return
    const u = await supabase.auth.getUser()
    if (u.data.user) {
      const me = await supabase.from('profiles').select('role').eq('id', u.data.user.id).maybeSingle()
      setIsOwner((me.data as { role?: string } | null)?.role === 'owner')
    }
    const [r, p, m, a] = await Promise.all([
      supabase.from('roles').select('name,label,is_system').order('is_system', { ascending: false }).order('name'),
      supabase.from('role_permissions').select('role,area,can_write'),
      supabase.from('profiles').select('id,email,full_name,role').neq('role', 'customer').order('email'),
      supabase.from('audit_log').select('id,at,user_email,action,details').order('at', { ascending: false }).limit(100),
    ])
    if (r.error) { setMsg('Could not load. Was the team SQL run?'); return }
    setRoles((r.data ?? []) as Role[])
    const mx: Record<string, Level> = {}
    ;(p.data ?? []).forEach((x: { role: string; area: string; can_write: boolean }) => { mx[`${x.role}|${x.area}`] = x.can_write ? 'write' : 'read' })
    setMatrix(mx); setOrig(mx)
    setMembers((m.data ?? []) as Member[])
    setAudit((a.data ?? []) as Audit[])
  }
  useEffect(() => { load() }, [])

  const assign = async (mail: string, role: string) => {
    if (!supabase) return
    const { error } = await supabase.rpc('set_user_role', { p_email: mail, p_role: role })
    if (error) { setMsg(friendly(error.message)); return }
    setMsg('Role updated ✔'); load()
  }

  const saveMatrix = async () => {
    if (!supabase) return
    for (const k of Object.keys({ ...orig, ...matrix })) {
      if ((orig[k] ?? 'none') === (matrix[k] ?? 'none')) continue
      const [role, area] = k.split('|')
      const lv = matrix[k] ?? 'none'
      const res = lv === 'none'
        ? await supabase.from('role_permissions').delete().eq('role', role).eq('area', area)
        : await supabase.from('role_permissions').upsert({ role, area, can_write: lv === 'write' })
      if (res.error) { setMsg('Could not save permissions (only the owner can).'); return }
    }
    setMsg('Permissions saved ✔'); load()
  }

  const createRole = async () => {
    if (!supabase) return
    const name = roleName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
    if (!name || !roleLabel.trim()) { setMsg('Enter a name and a label for the new role.'); return }
    const { error } = await supabase.from('roles').insert({ name, label: roleLabel.trim(), is_system: false })
    if (error) { setMsg('Could not create the role (is the name already used? only the owner can).'); return }
    setRoleName(''); setRoleLabel(''); setMsg('Role created ✔ Set its permissions below.'); load()
  }
  const deleteRole = async (r: Role) => {
    if (!supabase || !confirm(`Delete the role "${r.label}"?`)) return
    const { error } = await supabase.from('roles').delete().eq('name', r.name)
    if (error) { setMsg('Could not delete (people may still have this role).'); return }
    load()
  }

  const labelOf = (name: string) => roles.find((r) => r.name === name)?.label ?? name
  const assignable = roles.filter((r) => r.name !== 'customer')
  const matrixRoles = roles.filter((r) => r.name !== 'customer' && r.name !== 'owner')

  return (
    <div>
      <h2>Team &amp; roles</h2>
      {msg && <p className="note">{msg}</p>}

      <div className="adm-card">
        <strong>Team members</strong>
        <table className="adm-stock">
          <thead><tr><th>Email</th><th>Name</th><th>Role</th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.email}</td><td>{m.full_name ?? ''}</td>
                <td>
                  <select value={m.role} onChange={(e) => m.email && assign(m.email, e.target.value)}>
                    {assignable.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}
                    {!assignable.some((r) => r.name === m.role) && <option value={m.role}>{labelOf(m.role)}</option>}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small">To remove access, change the role back to Customer.</p>
      </div>

      <div className="adm-card">
        <strong>Add a team member</strong>
        <p className="small">The person first creates a normal account on the website (Account icon) with their email. Then enter that email here and choose a role.</p>
        <div className="adm-inline" style={{ marginTop: 8 }}>
          <input type="email" placeholder="Email of their account" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>{assignable.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select>
          <button className="btn gold smallbtn" onClick={() => { assign(email, newRole); setEmail('') }}>Give access</button>
        </div>
      </div>

      <div className="adm-card" style={{ overflowX: 'auto' }}>
        <strong>What each role can do</strong>
        <p className="small">{isOwner ? 'Choose None, View or Edit for each area. The Owner always has full access.' : 'Only the owner can change these settings.'}</p>
        <table className="adm-stock">
          <thead><tr><th>Role</th>{AREAS.map((a) => <th key={a.key}>{a.label}</th>)}<th /></tr></thead>
          <tbody>
            {matrixRoles.map((r) => (
              <tr key={r.name}>
                <td>{r.label}</td>
                {AREAS.map((a) => {
                  const k = `${r.name}|${a.key}`
                  return (
                    <td key={a.key}>
                      <select disabled={!isOwner} value={matrix[k] ?? 'none'} onChange={(e) => setMatrix({ ...matrix, [k]: e.target.value as Level })}>
                        <option value="none">None</option><option value="read">View</option><option value="write">Edit</option>
                      </select>
                    </td>
                  )
                })}
                <td>{isOwner && !r.is_system && <button className="linkbtn" onClick={() => deleteRole(r)}>Delete</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {isOwner && <div className="adm-save"><button className="btn gold smallbtn" onClick={saveMatrix}>SAVE PERMISSIONS</button></div>}
        {isOwner && (
          <div className="adm-inline" style={{ marginTop: 14 }}>
            <input placeholder="New role name (e.g. photographer)" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
            <input placeholder="Label shown in the list" value={roleLabel} onChange={(e) => setRoleLabel(e.target.value)} />
            <button className="btn outline smallbtn" onClick={createRole}>Create role</button>
          </div>
        )}
      </div>

      <div className="adm-card" style={{ overflowX: 'auto' }}>
        <strong>Activity log (last 100)</strong>
        <table className="adm-stock">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {audit.map((x) => (
              <tr key={x.id}>
                <td className="small">{new Date(x.at).toLocaleString()}</td><td>{x.user_email ?? 'system'}</td><td>{x.action}</td>
                <td className="small">{Object.entries(x.details).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {audit.length === 0 && <p className="small">Nothing recorded yet.</p>}
      </div>
    </div>
  )
}
