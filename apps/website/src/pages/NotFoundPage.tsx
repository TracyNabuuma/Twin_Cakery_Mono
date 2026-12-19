import { Link } from 'react-router-dom';
import { ArrowUpRight, CakeSlice } from 'lucide-react';

export function NotFoundPage() {
  return (
    <section className="section">
      <div className="empty-state not-found">
        <CakeSlice size={34} />
        <span className="eyebrow">Page not found</span>
        <h1>This slice has already been eaten.</h1>
        <p>The page you&apos;re looking for doesn&apos;t exist or has moved. Let&apos;s get you back to something sweet.</p>
        <Link to="/" className="btn btn-primary">
          Back to home <ArrowUpRight size={15} />
        </Link>
      </div>
    </section>
  );
}
