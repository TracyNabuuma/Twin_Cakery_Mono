import { Link } from 'react-router-dom';
import { ArrowUpRight, HeartHandshake, MapPin, Mail, Phone, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAsync } from '@/lib/hooks';
import { ErrorBlock, LoadingBlock, PageBanner } from '@/components/SiteShell';
import baking from '@/assets/baking-class.jpg';

export function AboutPage() {
  const { data: site, loading, error, reload } = useAsync(() => api.public.siteContent(), []);
  const paragraphs = (site?.about || 'Twin Cakery is a family-run bakery in Kampala baking celebration cakes, pastries and sweet treats fresh every day.')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <>
      <PageBanner tag="Our story" title="A whole lot of heart." description="The love behind every layer." />
      <section className="section">
        {loading && !site && <LoadingBlock label="Loading our story…" />}
        {error && !site && <ErrorBlock message={error} onRetry={reload} />}
        {site && (
          <>
            <div className="story-grid">
              <img src={baking} alt="Carefully decorating a Twin Cakery cake" width={1024} height={768} />
              <div>
                <span className="sticker">Hello, we&apos;re Twin Cakery</span>
                <h2>
                  Sweet moments.
                  <br />
                  Thoughtfully made.
                </h2>
                {paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <div className="inline-actions">
                  <Link to="/contact" className="btn btn-primary">
                    Say hello <ArrowUpRight size={15} />
                  </Link>
                  <Link to="/cakes" className="btn btn-outline">
                    Browse our cakes
                  </Link>
                </div>
              </div>
            </div>

            <div className="value-grid">
              <div className="value-card">
                <HeartHandshake size={22} />
                <h3>Made just for you</h3>
                <p>Celebration cakes, custom designs and everyday bakes prepared with care in our Kampala kitchen.</p>
              </div>
              <div className="value-card">
                <ShieldCheck size={22} />
                <h3>Your way, on your time</h3>
                <p>Choose delivery by zone, pickup at the bakery, or bring-to-my-car with an “I&apos;m here” alert in the app.</p>
              </div>
              <div className="value-card">
                <Smartphone size={22} />
                <h3>Rewards in the app</h3>
                <p>Earn points on every order, send gift cards to loved ones and chat with our team when you need a hand.</p>
              </div>
            </div>

            <div className="info-grid">
              <div className="info-card">
                <h3>Visit or call us</h3>
                <div className="info-lines">
                  <span>
                    <Phone size={16} /> {site.contact.phone}
                  </span>
                  <span>
                    <Mail size={16} /> {site.contact.email}
                  </span>
                  <span>
                    <MapPin size={16} /> {site.contact.address}
                  </span>
                </div>
              </div>
              <div className="info-card">
                <h3>Planning a celebration?</h3>
                <p>
                  Share your occasion, guest count and ideas. We&apos;ll send a quote and you can accept it in the Twin Cakery app — a deposit
                  confirms your custom cake.
                </p>
                <div className="inline-actions">
                  <Link to="/order" className="btn btn-primary">
                    Request a custom cake <ArrowUpRight size={15} />
                  </Link>
                  <a className="btn btn-outline" href="twincakery://">
                    Open the app
                  </a>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
