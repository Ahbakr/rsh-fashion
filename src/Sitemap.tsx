import { Link } from 'react-router-dom'
import { Layout, pathFor } from './lib'

const GROUPS: { title: string; items: string[] }[] = [
  { title: 'Shop', items: ['Shop All', 'New Collection', 'Signature Prints', 'Matching Sets'] },
  { title: 'Categories', items: ['Underwear', 'Bras', 'Tops', 'Robes', 'Sleepwear', 'Loungewear'] },
  { title: 'Customer care', items: ['Contact Us', 'FAQ', 'Shipping & Delivery', 'Size Guide', 'Order Tracking', 'Start a Return'] },
  { title: 'About', items: ['About R&SH', 'Our Fabric', 'Our Story'] },
  { title: 'Policies', items: ['Returns Policy', 'Exchange Policy', 'Privacy Policy', 'Terms & Conditions'] },
]

export default function Sitemap() {
  return (
    <Layout>
      <section className="pagehead"><h2 className="title">Sitemap</h2></section>
      <section className="section smap">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <ul>{g.items.map((i) => <li key={i}><Link to={pathFor(i)}>{i === 'Start a Return' ? 'Report a Problem' : i}</Link></li>)}</ul>
          </div>
        ))}
      </section>
    </Layout>
  )
}
