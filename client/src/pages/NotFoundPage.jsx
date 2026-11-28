import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../lib/hooks.js';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <main id="main" className="not-found">
      <p className="eyebrow">404</p>
      <h1 className="page-title">This page is lost in the haze</h1>
      <p>The link may be old or mistyped.</p>
      <Link className="btn btn--primary" to="/">
        Go to Home
      </Link>
    </main>
  );
}
