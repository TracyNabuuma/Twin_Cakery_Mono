import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { errorMessage, useAsync } from '@/lib/hooks';
import { ErrorBlock, LoadingBlock, PageBanner } from '@/components/SiteShell';
import cakes from '@/assets/cake-collection.jpg';

export function ContactPage() {
  const [searchParams] = useSearchParams();
  const subject = searchParams.get('subject')?.trim() ?? '';
  const { data: site, loading, error, reload } = useAsync(() => api.public.siteContent(), []);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState(subject ? `I'd like to know more about: ${subject}` : '');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) {
      setFormError('Please add your name, phone number and a message.');
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError('Please enter a valid email address, or leave it blank.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const result = await api.public.submitEnquiry({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        message: message.trim(),
        source: 'website',
      });
      setSentId(result.id);
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageBanner
        tag="Contact us"
        title="Let's talk something sweet."
        description="Questions, ideas, or a celebration in mind? Send a message and our team will get back to you."
      />
      <section className="section contact-layout">
        <aside className="contact-aside">
          <img src={cakes} alt="A selection of Twin Cakery cakes" width={1536} height={768} />
          <span className="sticker">Say hello</span>
          <h2>
            A little conversation.
            <br />
            A sweet beginning.
          </h2>
          <p>
            Send your message and the Twin Cakery team will reply using the phone number or email you provide. For cake orders, include your
            occasion, preferred date, number of guests and any dietary needs.
          </p>
          {loading && !site && <LoadingBlock label="Loading contact details…" />}
          {error && !site && <ErrorBlock message={error} onRetry={reload} />}
          {site && (
            <div className="info-card" style={{ marginTop: 16 }}>
              <h3>Reach us directly</h3>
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
          )}
        </aside>

        <div className="form-card">
          {sentId ? (
            <div className="success-panel" role="status">
              <CheckCircle2 size={44} className="success-icon" />
              <h2>Message sent!</h2>
              <p>Thanks for reaching out — we&apos;ve got your message and the team will be in touch soon.</p>
              <p className="small muted">Reference: {sentId}</p>
              <div className="inline-actions" style={{ justifyContent: 'center', marginTop: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setSentId(null)}>
                  Send another message
                </button>
                <Link to="/cakes" className="btn btn-primary">
                  Browse our cakes <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="site-form">
              <span className="eyebrow">Send a message</span>
              <h2>How can we help?</h2>
              <label className="field">
                <span className="field-label">Your name</span>
                <input className="input" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Full name" />
              </label>
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Phone number</span>
                  <input className="input" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" placeholder="+256 7…" />
                </label>
                <label className="field">
                  <span className="field-label">Email address (optional)</span>
                  <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
                </label>
              </div>
              <label className="field">
                <span className="field-label">Message</span>
                <textarea className="input" rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell us about your celebration, question or idea…" />
              </label>
              {formError && (
                <div className="form-error" role="alert">
                  {formError}
                </div>
              )}
              <div className="inline-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Sending…' : 'Send message'} <ArrowUpRight size={15} />
                </button>
                <Link to="/order" className="btn btn-outline">
                  Request a custom cake
                </Link>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
