import { useEffect, useRef, useState } from 'react'
import { imgUrl, supabase } from './lib'
import { SECTION_TYPES, Sections, useCatalog, type Cfg, type Field, type Section } from './Sections'

type PageRow = {
  id: string; slug: string; title: string; is_published: boolean; show_in_nav: boolean; show_in_footer: boolean
  nav_label: string | null; seo_title: string | null; seo_description: string | null; sections: Section[]
}

const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
const slugOk = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function shrink(file: File, max = 1800): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('resize failed'))), 'image/jpeg', 0.86))
}

async function uploadSiteImage(file: File): Promise<string> {
  if (!supabase) throw new Error('no client')
  const blob = await shrink(file)
  const path = `site/${Date.now()}.jpg`
  const up = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' })
  if (up.error) throw up.error
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
}

/* ---------------- generic field editor ---------------- */
function FieldInput({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const [busy, setBusy] = useState(false)
  const s = typeof value === 'string' ? value : value == null ? '' : String(value)

  if (field.kind === 'list') {
    const items = Array.isArray(value) ? (value as Cfg[]) : []
    const sub = field.fields ?? []
    const empty: Cfg = Object.fromEntries(sub.map((f) => [f.key, '']))
    return (
      <div className="pf">
        <strong>{field.label}</strong>
        {items.map((it, k) => (
          <div className="listitem" key={k}>
            {sub.map((f) => (
              <FieldInput key={f.key} field={f} value={it[f.key]} onChange={(v) => onChange(items.map((x, j) => (j === k ? { ...x, [f.key]: v } : x)))} />
            ))}
            <button className="linkbtn" onClick={() => onChange(items.filter((_, j) => j !== k))}>Remove this item</button>
          </div>
        ))}
        {items.length < (field.max ?? 20) && <button className="btn outline smallbtn" onClick={() => onChange([...items, empty])}>+ Add item</button>}
      </div>
    )
  }
  if (field.kind === 'textarea') {
    return <label className="pf">{field.label}<textarea rows={4} value={s} onChange={(e) => onChange(e.target.value)} /></label>
  }
  if (field.kind === 'select') {
    return (
      <label className="pf">{field.label}
        <select value={s} onChange={(e) => onChange(e.target.value)}>{(field.options ?? []).map((o) => <option key={o}>{o}</option>)}</select>
      </label>
    )
  }
  if (field.kind === 'number') {
    return <label className="pf">{field.label}<input type="number" min="0" value={s} onChange={(e) => onChange(Number(e.target.value) || 0)} /></label>
  }
  if (field.kind === 'image') {
    const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (!file) return
      setBusy(true)
      try { onChange(await uploadSiteImage(file)) } catch { alert('Upload failed. Make sure you are signed in and the Step 11 storage SQL was run.') }
      setBusy(false)
    }
    return (
      <div className="pf">
        <span>{field.label}</span>
        <div className="adm-inline">
          <input value={s} placeholder="Image URL or upload" onChange={(e) => onChange(e.target.value)} />
          <label className="btn gold smallbtn">{busy ? '…' : 'Upload'}<input type="file" accept="image/*" hidden onChange={upload} /></label>
        </div>
        {s && <img className="pfprev" src={imgUrl(s)} alt="" />}
      </div>
    )
  }
  return <label className="pf">{field.label}<input value={s} onChange={(e) => onChange(e.target.value)} /></label>
}

/* ---------------- page editor ---------------- */
type Hist = { stack: Section[][]; i: number }
type Version = { id: string; created_at: string }

function PageEditor({ page, onBack }: { page: PageRow; onBack: () => void }) {
  const [h, setH] = useState<Hist>({ stack: [[]], i: 0 })
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState('')
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [addType, setAddType] = useState('rich_text')
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState<'off' | 'desktop' | 'tablet' | 'mobile'>('off')
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [meta, setMeta] = useState({
    title: page.title, slug: page.slug, nav_label: page.nav_label ?? '', show_in_nav: page.show_in_nav,
    show_in_footer: page.show_in_footer, seo_title: page.seo_title ?? '', seo_description: page.seo_description ?? '',
  })
  const [published, setPublished] = useState(page.is_published)
  const saved = useRef('')

  const sections = h.stack[h.i]
  const set = (next: Section[]) => setH(({ stack, i }) => {
    const ns = [...stack.slice(0, i + 1), next].slice(-50)
    return { stack: ns, i: ns.length - 1 }
  })
  const dirty = loaded && JSON.stringify(sections) !== saved.current

  useEffect(() => {
    if (!supabase) return
    supabase.from('page_drafts').select('sections').eq('page_id', page.id).maybeSingle().then(({ data }) => {
      const start = ((data as { sections?: Section[] } | null)?.sections ?? page.sections ?? []) as Section[]
      saved.current = JSON.stringify(start)
      setH({ stack: [start], i: 0 })
      setLoaded(true)
    })
  }, [page.id, page.sections])

  useEffect(() => { localStorage.setItem('rsh_preview', JSON.stringify(sections)) }, [sections])

  const move = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return
    const next = [...sections]
    const [it] = next.splice(from, 1)
    next.splice(to, 0, it)
    set(next)
  }
  const patch = (i: number, p: Partial<Section>) => set(sections.map((s, k) => (k === i ? { ...s, ...p } : s)))
  const setField = (i: number, key: string, v: unknown) => patch(i, { config: { ...sections[i].config, [key]: v } })
  const remove = (i: number) => { if (confirm('Remove this section?')) set(sections.filter((_, k) => k !== i)) }
  const duplicate = (i: number) => {
    const copy: Section = { ...sections[i], id: uid(), config: JSON.parse(JSON.stringify(sections[i].config)) as Cfg }
    set([...sections.slice(0, i + 1), copy, ...sections.slice(i + 1)])
  }
  const add = () => {
    const def = SECTION_TYPES[addType]
    const sec: Section = { id: uid(), type: addType, visible: true, config: JSON.parse(JSON.stringify(def.defaults)) as Cfg }
    set([...sections, sec]); setOpen(sec.id)
  }

  const saveDraft = async (): Promise<boolean> => {
    if (!supabase) return false
    const { error } = await supabase.from('page_drafts').upsert({ page_id: page.id, sections, updated_at: new Date().toISOString() })
    if (error) { setStatus('Could not save the draft.'); return false }
    saved.current = JSON.stringify(sections)
    setStatus('Draft saved ✔')
    return true
  }
  const publish = async () => {
    if (!supabase || !confirm('Publish this page to the live website?')) return
    if (!(await saveDraft())) return
    const { error } = await supabase.rpc('publish_page', { p_page_id: page.id })
    if (error) { setStatus('Could not publish.'); return }
    setPublished(true); setStatus('Published ✔ — the live page is updated.')
  }
  const unpublish = async () => {
    if (!supabase || !confirm('Hide this page from the live website?')) return
    const { error } = await supabase.from('pages').update({ is_published: false }).eq('id', page.id)
    if (error) { setStatus('Could not unpublish.'); return }
    setPublished(false); setStatus('Page is now hidden from visitors.')
  }
  const saveMeta = async () => {
    if (!supabase) return
    if (!meta.title.trim() || !slugOk(meta.slug)) { setStatus('Title is required; the slug may use only lowercase letters, numbers and hyphens.'); return }
    const { error } = await supabase.from('pages').update({
      title: meta.title.trim(), slug: page.slug === 'home' ? 'home' : meta.slug, nav_label: meta.nav_label || null,
      show_in_nav: meta.show_in_nav, show_in_footer: meta.show_in_footer, seo_title: meta.seo_title || null, seo_description: meta.seo_description || null,
      updated_at: new Date().toISOString(),
    }).eq('id', page.id)
    setStatus(error ? 'Could not save settings (is the slug already used?).' : 'Settings saved ✔ (menu changes show after a reload)')
  }
  const loadVersions = async () => {
    if (!supabase) return
    const { data } = await supabase.from('page_versions').select('id,created_at').eq('page_id', page.id).order('created_at', { ascending: false }).limit(20)
    setVersions((data ?? []) as Version[])
  }
  const restore = async (id: string) => {
    if (!supabase || !confirm('Load this version into your draft?')) return
    const { data } = await supabase.from('page_versions').select('sections').eq('id', id).maybeSingle()
    if (data) { set((data as { sections: Section[] }).sections); setStatus('Version loaded into the draft. Publish to make it live.') }
  }
  const back = () => { if (!dirty || confirm('You have unsaved changes. Leave without saving?')) onBack() }
  const summary = (s: Section) => {
    const c = s.config
    return String(c.headline || c.title || c.label || c.btn1_label || '')
  }
  const frameW = preview === 'mobile' ? 390 : preview === 'tablet' ? 768 : 0

  if (!loaded) return <p className="small">Loading…</p>
  return (
    <div>
      <div className="adm-save" style={{ flexWrap: 'wrap' }}>
        <button className="btn outline smallbtn" onClick={back}>← All pages</button>
        <h2 style={{ margin: 0 }}>{meta.title}</h2>
        <span className={published ? 'badge2 on' : 'badge2'}>{published ? 'Published' : 'Not published'}</span>
        {dirty && <span className="badge2 warn">Unsaved changes</span>}
      </div>
      <div className="adm-save" style={{ flexWrap: 'wrap' }}>
        <button className="btn outline smallbtn" disabled={h.i === 0} onClick={() => setH({ ...h, i: h.i - 1 })}>↶ Undo</button>
        <button className="btn outline smallbtn" disabled={h.i >= h.stack.length - 1} onClick={() => setH({ ...h, i: h.i + 1 })}>↷ Redo</button>
        <button className="btn gold smallbtn" onClick={saveDraft}>Save draft</button>
        <button className="btn gold smallbtn" onClick={publish}>Publish</button>
        {published && page.slug !== 'home' && <button className="btn outline smallbtn" onClick={unpublish}>Unpublish</button>}
        <select value={preview} onChange={(e) => setPreview(e.target.value as typeof preview)}>
          <option value="off">Preview: off</option><option value="desktop">Preview: desktop</option>
          <option value="tablet">Preview: tablet</option><option value="mobile">Preview: mobile</option>
        </select>
        <button className="btn outline smallbtn" onClick={() => { setVersions(versions ? null : []); if (!versions) loadVersions() }}>Version history</button>
      </div>
      {status && <p className="note">{status}</p>}

      {versions && (
        <div className="adm-card">
          <strong>Published versions</strong>
          {versions.length === 0 && <p className="small">No published versions yet.</p>}
          {versions.map((v) => (
            <div className="adm-row" key={v.id} style={{ cursor: 'default', marginTop: 6 }}>
              <span>{new Date(v.created_at).toLocaleString()}</span>
              <button className="linkbtn" onClick={() => restore(v.id)}>Restore into draft</button>
            </div>
          ))}
        </div>
      )}

      {preview !== 'off' && (
        <div className="prevwrap">
          <iframe title="Preview" className="previframe" style={{ width: frameW ? frameW : '100%' }} src={`${window.location.pathname}#/__preview`} />
          <p className="small">Preview shows your draft exactly as visitors would see it at this width.</p>
        </div>
      )}

      <div className="adm-card">
        <strong>Sections ({sections.length})</strong>
        {sections.length === 0 && <p className="small">This page has no sections yet. Add one below.</p>}
        {sections.map((s, i) => {
          const def = SECTION_TYPES[s.type]
          return (
            <div
              key={s.id}
              className={`sec-card${over === i && dragIdx !== null ? ' over' : ''}${s.visible === false ? ' hid' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(i) }}
              onDrop={() => { if (dragIdx !== null) move(dragIdx, i); setDragIdx(null); setOver(null) }}
            >
              <div className="sec-head">
                <span className="grip" title="Drag to reorder" draggable onDragStart={() => setDragIdx(i)} onDragEnd={() => { setDragIdx(null); setOver(null) }}>⠿</span>
                <strong>{def?.label ?? s.type}</strong>
                <span className="small sec-sum">{summary(s)}</span>
                <span className="sp" />
                <button title="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}>▲</button>
                <button title="Move down" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)}>▼</button>
                <button title={s.visible === false ? 'Show' : 'Hide'} onClick={() => patch(i, { visible: s.visible === false })}>{s.visible === false ? 'Show' : 'Hide'}</button>
                <button title="Duplicate" onClick={() => duplicate(i)}>Copy</button>
                <button title="Delete" onClick={() => remove(i)}>Delete</button>
                <button onClick={() => setOpen(open === s.id ? '' : s.id)}>{open === s.id ? 'Close' : 'Edit'}</button>
              </div>
              {open === s.id && def && (
                <div className="sec-body">
                  {def.fields.map((f) => <FieldInput key={f.key} field={f} value={s.config[f.key]} onChange={(v) => setField(i, f.key, v)} />)}
                </div>
              )}
            </div>
          )
        })}
        <div className="adm-inline" style={{ marginTop: 12 }}>
          <select value={addType} onChange={(e) => setAddType(e.target.value)}>
            {Object.entries(SECTION_TYPES).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
          </select>
          <button className="btn gold smallbtn" onClick={add}>+ Add section</button>
        </div>
      </div>

      <div className="adm-card">
        <strong>Page settings</strong>
        <div className="adm-fields" style={{ marginTop: 8 }}>
          <label className="pf">Title<input value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></label>
          {page.slug !== 'home' && <label className="pf">Address (slug) — page link is #/page/{meta.slug}<input value={meta.slug} onChange={(e) => setMeta({ ...meta, slug: slugOf(e.target.value) })} /></label>}
          <label className="pf">Menu label (optional)<input value={meta.nav_label} onChange={(e) => setMeta({ ...meta, nav_label: e.target.value })} /></label>
          <div className="adm-inline">
            <label><input type="checkbox" checked={meta.show_in_nav} onChange={(e) => setMeta({ ...meta, show_in_nav: e.target.checked })} /> Show in top menu</label>
            <label><input type="checkbox" checked={meta.show_in_footer} onChange={(e) => setMeta({ ...meta, show_in_footer: e.target.checked })} /> Show in footer (Company)</label>
          </div>
          <label className="pf">SEO title<input value={meta.seo_title} onChange={(e) => setMeta({ ...meta, seo_title: e.target.value })} /></label>
          <label className="pf">SEO description<textarea rows={2} value={meta.seo_description} onChange={(e) => setMeta({ ...meta, seo_description: e.target.value })} /></label>
          <div><button className="btn gold smallbtn" onClick={saveMeta}>Save settings</button></div>
        </div>
      </div>
    </div>
  )
}

/* ---------------- page list ---------------- */
export default function AdminPages() {
  const [pages, setPages] = useState<PageRow[]>([])
  const [edit, setEdit] = useState<PageRow | null>(null)
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [msg, setMsg] = useState('Loading…')
  useCatalog() // warms the catalog so the editor feels instant

  const load = () => {
    if (!supabase) return
    supabase.from('pages').select('id,slug,title,is_published,show_in_nav,show_in_footer,nav_label,seo_title,seo_description,sections').order('sort_order').order('title')
      .then(({ data, error }) => {
        if (error) { setMsg('Could not load pages. Was the Step 15 SQL run?'); return }
        setPages((data ?? []) as unknown as PageRow[])
        setMsg('')
      })
  }
  useEffect(load, [])

  const create = async () => {
    if (!supabase) return
    const sl = slug || slugOf(title)
    if (!title.trim() || !slugOk(sl)) { setMsg('Enter a title. The slug may use only lowercase letters, numbers and hyphens.'); return }
    const { error } = await supabase.from('pages').insert({ slug: sl, title: title.trim(), is_published: false, sections: [], sort_order: 100 })
    if (error) { setMsg('Could not create the page (is the slug already used?).'); return }
    setTitle(''); setSlug(''); setMsg('Page created ✔ Open it, add sections and publish.')
    load()
  }
  const del = async (p: PageRow) => {
    if (!supabase || p.slug === 'home' || !confirm(`Delete the page "${p.title}" for good?`)) return
    const { error } = await supabase.from('pages').delete().eq('id', p.id)
    setMsg(error ? 'Could not delete this page.' : 'Page deleted.')
    load()
  }

  if (edit) return <PageEditor page={edit} onBack={() => { setEdit(null); load() }} />
  return (
    <div>
      <h2>Pages &amp; sections</h2>
      {msg && <p className="small">{msg}</p>}
      {pages.map((p) => (
        <div className="adm-card" key={p.id}>
          <div className="adm-row" style={{ cursor: 'default' }}>
            <strong>{p.title}</strong>
            <span className="small">{p.slug === 'home' ? '/' : `#/page/${p.slug}`}</span>
            <span className={p.is_published ? 'badge2 on' : 'badge2'}>{p.is_published ? 'Published' : 'Not published'}</span>
          </div>
          <div className="adm-save">
            <button className="btn gold smallbtn" onClick={() => setEdit(p)}>Edit sections</button>
            {p.slug !== 'home' && <button className="linkbtn" onClick={() => del(p)}>Delete page</button>}
          </div>
        </div>
      ))}
      <div className="adm-card">
        <strong>New page</strong>
        <div className="adm-inline" style={{ marginTop: 8 }}>
          <input placeholder="Page title" value={title} onChange={(e) => { setTitle(e.target.value); setSlug(slugOf(e.target.value)) }} />
          <input placeholder="slug" value={slug} onChange={(e) => setSlug(slugOf(e.target.value))} />
          <button className="btn gold smallbtn" onClick={create}>Create</button>
        </div>
      </div>
    </div>
  )
}
