import { useState } from 'react'
import type { Cfg } from './Sections'
import './sizechart.css'

const text = (c: Cfg, k: string) => (typeof c[k] === 'string' ? (c[k] as string) : '')
const lines = (v: string) => v.split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean)
const toCm = (v: string) => {
  const n = v.match(/[0-9.]+/g)
  return n ? n.map((x) => String(Math.round(parseFloat(x) * 2.54))).join(' - ') : v
}

function BodyDiagram() {
  const line = '#C99A98'
  return (
    <svg viewBox="0 0 340 340" role="img" aria-label="Where to measure bust, waist and hip" className="sg-svg">
      <g fill="none" stroke={line} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M124 4 C124 22 122 30 118 36 M156 4 C156 22 158 30 162 36" />
        <path d="M118 36 C100 40 82 44 74 56 M162 36 C180 40 198 44 206 56" />
        <path d="M74 56 C66 90 62 140 58 190 C56 215 54 232 60 246 Q67 254 74 248 C74 240 75 230 76 215 C80 170 84 120 90 84" />
        <path d="M206 56 C214 90 218 140 222 190 C224 215 226 232 220 246 Q213 254 206 248 C206 240 205 230 204 215 C200 170 196 120 190 84" />
        <path d="M92 84 C100 100 100 116 96 134 C92 152 104 164 106 176 C108 190 96 204 88 220 C84 232 86 246 90 262" />
        <path d="M188 84 C180 100 180 116 184 134 C188 152 176 164 174 176 C172 190 184 204 192 220 C196 232 194 246 190 262" />
        <path d="M104 118 Q116 142 130 124 M176 118 Q164 142 150 124" />
        <path d="M90 262 C92 284 96 306 98 330 M136 240 C134 270 132 300 130 330" />
        <path d="M190 262 C188 284 184 306 182 330 M144 240 C146 270 148 300 150 330" />
        <path d="M136 240 Q140 232 144 240" />
      </g>
      <g fill="none" stroke="#B87878" strokeWidth="1.9">
        <ellipse cx="140" cy="128" rx="52" ry="7" />
        <ellipse cx="140" cy="176" rx="37" ry="6" />
        <ellipse cx="140" cy="226" rx="53" ry="8" />
      </g>
      <g stroke="#C99A98" strokeWidth="1.2" strokeDasharray="2 3">
        <path d="M194 128 L258 128" /><path d="M178 176 L258 176" /><path d="M195 226 L258 226" />
      </g>
      <g fill="#222" fontFamily="Inter, Arial, sans-serif" fontSize="15" letterSpacing="1">
        <text x="266" y="133">BUST</text><text x="266" y="181">WAIST</text><text x="266" y="231">HIP</text>
      </g>
    </svg>
  )
}

export function SizeChart({ c }: { c: Cfg }) {
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const rows = Array.isArray(c.rows) ? (c.rows as Cfg[]) : []
  const steps = lines(text(c, 'howto'))
  const tips = lines(text(c, 'tips'))
  const show = (v: string) => (unit === 'cm' ? toCm(v) : v)
  const u = unit === 'cm' ? 'cm' : 'in'
  return (
    <section className="sizeguide">
      <div className="sg-card">
        {text(c, 'show_logo') !== 'no' && <div className="sg-logo">R&amp;SH</div>}
        {text(c, 'title') && <h2 className="sg-title">{text(c, 'title')}</h2>}
        {text(c, 'subtitle') && <p className="sg-sub">{text(c, 'subtitle')}</p>}
        {text(c, 'intro') && <p className="sg-intro">{text(c, 'intro')}</p>}
        <div className="sg-units">
          <button className={unit === 'in' ? 'on' : ''} onClick={() => setUnit('in')}>Inches</button>
          <button className={unit === 'cm' ? 'on' : ''} onClick={() => setUnit('cm')}>Centimeters</button>
        </div>
        <div className="sg-table">
          <table>
            <thead><tr><th>SIZE (US)</th><th>BUST ({u})</th><th>WAIST ({u})</th><th>HIP ({u})</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{text(r, 'size')}{text(r, 'us') ? ` (${text(r, 'us')})` : ''}</td>
                  <td>{show(text(r, 'bust'))}</td><td>{show(text(r, 'waist'))}</td><td>{show(text(r, 'hips'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {text(c, 'diagram') !== 'no' && <div className="sg-fig"><BodyDiagram /></div>}
        {steps.length > 0 && (
          <div className="sg-how">
            <h3>HOW TO MEASURE</h3>
            {steps.map((x, i) => <p key={i}>{x}</p>)}
          </div>
        )}
        {tips.length > 0 && <ul className="sg-tips">{tips.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        {text(c, 'note') && <p className="sg-note">{text(c, 'note')}</p>}
      </div>
    </section>
  )
}
