import { useState } from 'react'
import type { Cfg } from './Sections'
import './sizechart.css'

const text = (c: Cfg, k: string) => (typeof c[k] === 'string' ? (c[k] as string) : '')
const toCm = (v: string) => {
  const n = v.match(/[0-9.]+/g)
  return n ? n.map((x) => String(Math.round(parseFloat(x) * 2.54))).join('–') : v
}

function BodyDiagram() {
  return (
    <svg viewBox="0 0 340 380" role="img" aria-label="Where to measure bust, waist and hips" className="sg-svg">
      <g fill="none" stroke="#064B3C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" transform="translate(-10 0)">
        <circle cx="120" cy="38" r="22" />
        <path d="M112 60 L112 76 M128 60 L128 76" />
        <path d="M70 98 Q120 78 170 98" />
        <path d="M70 98 C60 122 62 152 76 174 C84 190 84 206 74 226 C62 252 62 282 70 340" />
        <path d="M170 98 C180 122 178 152 164 174 C156 190 156 206 166 226 C178 252 178 282 170 340" />
        <path d="M70 98 C50 132 42 192 38 250" />
        <path d="M170 98 C190 132 198 192 202 250" />
        <path d="M70 340 Q120 350 170 340" />
      </g>
      <g stroke="#C9B07A" strokeWidth="2" strokeDasharray="6 5" fill="none">
        <path d="M44 142 L176 142" />
        <path d="M66 196 L154 196" />
        <path d="M44 256 L176 256" />
      </g>
      <g fill="#C9B07A">
        <circle cx="44" cy="142" r="4" /><circle cx="176" cy="142" r="4" />
        <circle cx="66" cy="196" r="4" /><circle cx="154" cy="196" r="4" />
        <circle cx="44" cy="256" r="4" /><circle cx="176" cy="256" r="4" />
      </g>
      <g fill="#064B3C" fontFamily="Georgia, serif" fontSize="15">
        <text x="222" y="147"><tspan fontWeight="bold">A</tspan> Bust</text>
        <text x="222" y="201"><tspan fontWeight="bold">B</tspan> Waist</text>
        <text x="222" y="261"><tspan fontWeight="bold">C</tspan> Hips</text>
      </g>
      <g stroke="#C9B07A" strokeWidth="1" opacity=".7"><path d="M180 142 L216 142" /><path d="M158 196 L216 196" /><path d="M180 256 L216 256" /></g>
    </svg>
  )
}

export function SizeChart({ c }: { c: Cfg }) {
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const rows = Array.isArray(c.rows) ? (c.rows as Cfg[]) : []
  const steps = text(c, 'howto').split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean)
  const tips = text(c, 'tips').split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean)
  const show = (v: string) => (unit === 'cm' ? toCm(v) : v)
  return (
    <section className="section sizeguide">
      {text(c, 'title') && <h2 className="title">{text(c, 'title')}</h2>}
      {text(c, 'intro') && <p className="sub">{text(c, 'intro')}</p>}
      <div className="sg-top">
        {text(c, 'diagram') !== 'no' && <div className="sg-fig"><BodyDiagram /></div>}
        {steps.length > 0 && (
          <div className="sg-how">
            <h3>How to measure</h3>
            <ol>{steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </div>
        )}
      </div>
      <div className="sg-units">
        <button className={unit === 'in' ? 'on' : ''} onClick={() => setUnit('in')}>Inches</button>
        <button className={unit === 'cm' ? 'on' : ''} onClick={() => setUnit('cm')}>Centimeters</button>
      </div>
      <div className="sg-table">
        <table>
          <thead><tr><th>Size</th><th>US size</th><th>A · Bust</th><th>B · Waist</th><th>C · Hips</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td><strong>{text(r, 'size')}</strong></td><td>{text(r, 'us')}</td><td>{show(text(r, 'bust'))}</td><td>{show(text(r, 'waist'))}</td><td>{show(text(r, 'hips'))}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {text(c, 'note') && <p className="sg-note">{text(c, 'note')}</p>}
      {tips.length > 0 && <ul className="sg-tips">{tips.map((x, i) => <li key={i}>{x}</li>)}</ul>}
    </section>
  )
}
