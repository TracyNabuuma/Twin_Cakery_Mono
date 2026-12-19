import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, Mail } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAsync } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { ErrorBlock, LoadingBlock, PageBanner } from '@/components/SiteShell';

export function EventsPage() {
  const { data: site, loading, error, reload } = useAsync(() => api.public.siteContent(), []);
  const events = (site?.events ?? [])
    .filter((event) => event.published)
    .sort((a, b) => (a.date > b.date ? 1 : -1));

  return (
    <>
      <PageBanner
        tag="Upcoming events"
        title="Something sweet to look forward to."
        description="Cake tastings, baking experiences and Twin Cakery gatherings. Come share a table with us."
      />
      <section className="section">
        {loading && !site && <LoadingBlock label="Loading events…" />}
        {error && !site && <ErrorBlock message={error} onRetry={reload} />}
        {site && events.length === 0 && (
          <div className="empty-state">
            <CalendarDays size={28} />
            <strong>No events are announced right now</strong>
            <p>Leave us a message and we&apos;ll let you know as soon as new tastings, classes and gatherings are confirmed.</p>
            <Link to="/contact?subject=Events" className="btn btn-primary">
              Ask about upcoming events <ArrowUpRight size={15} />
            </Link>
          </div>
        )}
        {site && events.length > 0 && (
          <>
            <div className="events-grid">
              {events.map((event) => {
                const date = new Date(event.date);
                const valid = !Number.isNaN(date.getTime());
                return (
                  <article key={event.id} className="event-card">
                    <div className="date-badge" aria-hidden="true">
                      <span className="date-day">{valid ? date.getDate() : '—'}</span>
                      <span className="date-month">{valid ? date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase() : ''}</span>
                      <span className="date-year">{valid ? date.getFullYear() : ''}</span>
                    </div>
                    <div className="event-body">
                      <div className="small muted">{valid ? formatDate(event.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Date to be confirmed'}</div>
                      <h3>{event.title}</h3>
                      <p>{event.description}</p>
                      <Link to={`/contact?subject=${encodeURIComponent(`Event: ${event.title}`)}`} className="event-link">
                        Enquire about this event <ArrowUpRight size={15} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="contact-row">
              <Mail size={16} />
              <span>
                Want to bring a group or plan a private tasting? <Link to="/contact?subject=Private%20event">Send us a message</Link> and
                we&apos;ll get back to you.
              </span>
            </div>
          </>
        )}
      </section>
    </>
  );
}
