import { Link } from 'react-router-dom';
import useTitle from '../components/useTitle.js';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <section className="wrap section stack" style={{ gap: 16, alignItems: 'flex-start' }}>
      <div className="eyebrow">404</div>
      <h1 className="h1">We couldn&rsquo;t find that page.</h1>
      <p className="lead">It may have moved. Try the home page or our services.</p>
      <div className="row" style={{ gap: 12 }}>
        <Link to="/" className="btn btn-forest">Go to home page</Link>
        <Link to="/#services" className="btn btn-outline">Our services</Link>
      </div>
    </section>
  );
}
