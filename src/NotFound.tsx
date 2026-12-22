import { Link } from 'react-router-dom'
import { Layout, usePageMeta } from './lib'

export default function NotFound() {
  usePageMeta('Page not found')
  return (
    <Layout>
      <section className="section narrow">
        <div className="center nf">
          <div className="nf-code">404</div>
          <h2 className="title">PAGE NOT FOUND</h2>
          <p className="sub">The page you are looking for does not exist or has moved.</p>
          <div className="btns">
            <Link className="btn gold" to="/">BACK TO HOME</Link>
            <Link className="btn outline" to="/shop">SHOP ALL</Link>
          </div>
        </div>
      </section>
    </Layout>
  )
}
