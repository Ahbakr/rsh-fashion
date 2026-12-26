import { useState } from 'react'

type Row = Record<string, unknown>
const FIELDS = [['bust', 'Bust'], ['waist', 'Waist'], ['hips', 'Hip']] as const
const nums = (v: unknown) => (String(v ?? '').match(/[0-9]+(\.[0-9]+)?/g) ?? []).map(Number)

export default function SizeFinder({ rows }: { rows: Row[] }) {
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const [vals, setVals] = useState<Record<string, string>>({})
  const [result, setResult] = useState('')

  const find = () => {
    let best = -1
    let above = false
    for (const [key] of FIELDS) {
      const raw = parseFloat(vals[key] ?? '')
      if (!(raw > 0)) continue
      const inches = unit === 'cm' ? raw / 2.54 : raw
      const usable = rows.map((r, i) => ({ i, max: Math.max(...nums(r[key])) })).filter((x) => Number.isFinite(x.max))
      if (!usable.length) continue
      const fit = usable.find((x) => inches <= x.max + 0.25)
      if (!fit) above = true
      else best = Math.max(best, fit.i)
    }
    if (above) setResult('Your measurements are above our current size range. Please contact us before ordering.')
    else if (best < 0) setResult('Please enter at least one measurement.')
    else setResult(`We suggest size ${String(rows[best].size)}.`)
  }

  return (
    <div className="sfind">
      <h3>FIND MY SIZE</h3>
      <div className="sfind-row">
        {FIELDS.map(([key, label]) => (
          <label key={key}>{label}
            <input type="number" min="0" inputMode="decimal" value={vals[key] ?? ''} onChange={(e) => { setVals({ ...vals, [key]: e.target.value }); setResult('') }} />
          </label>
        ))}
        <label>Unit
          <select value={unit} onChange={(e) => { setUnit(e.target.value as 'in' | 'cm'); setResult('') }}>
            <option value="in">in</option><option value="cm">cm</option>
          </select>
        </label>
        <button type="button" className="btn gold" onClick={find}>FIND</button>
      </div>
      <p className="sfind-result" role="status">{result}</p>
    </div>
  )
}
