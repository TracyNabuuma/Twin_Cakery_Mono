import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { errorMessage } from '@/lib/hooks';
import { toDateInput } from '@/lib/format';
import { PageBanner } from '@/components/SiteShell';
import cakes from '@/assets/cake-collection.jpg';

export function OrderPage() {
  const [searchParams] = useSearchParams();
  const cake = searchParams.get('cake')?.trim() ?? '';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occasion, setOccasion] = useState('');
  const [servings, setServings] = useState('12');
  const [tiers, setTiers] = useState('1');
  const [flavour, setFlavour] = useState('Vanilla');
  const [filling, setFilling] = useState('Buttercream');
  const [cakeMessage, setCakeMessage] = useState('');
  const [neededFor, setNeededFor] = useState('');
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState(cake ? `Interested in: ${cake}` : '');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setFormError('Please add your name and phone number so we can send your quote.');
      return;
    }
    if (!occasion.trim()) {
      setFormError('Tell us what you are celebrating.');
      return;
    }
    if (!neededFor) {
      setFormError('Choose the date you need the cake.');
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError('Please enter a valid email address, or leave it blank.');
      return;
    }
    const budgetNumber = Number(budget);
    if (budget.trim() && (!Number.isFinite(budgetNumber) || budgetNumber < 0)) {
      setFormError('Enter a valid budget, or leave it blank.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const request = await api.public.submitCustomRequest({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        occasion: occasion.trim(),
        servings: Number(servings) || 1,
        tiers: Number(tiers) || 1,
        flavour,
        filling,
        message: cakeMessage.trim(),
        neededFor: new Date(`${neededFor}T12:00:00`).toISOString(),
        budget: budget.trim() ? budgetNumber : 0,
        notes: notes.trim(),
      });
      setSentId(request.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageBanner
        tag="Custom cakes"
        title="Your moment. Your cake."
        description="Tell us what you're celebrating. We'll review your ideas and send a quote — accept it in the Twin Cakery app to confirm."
      />
      <section className="section contact-layout">
        <aside className="contact-aside">
          <span className="sticker">Made just for you</span>
          <h2>
            Let&apos;s bake
            <br />
            a happy memory.
          </h2>
          <p>
            From birthday wishes to wedding days, we&apos;d love to be part of your celebration. Share your ideas and we&apos;ll get back to
            you with availability and pricing.
          </p>
          <img src={cakes} alt="Custom cake inspiration" width={1536} height={768} />
          <p className="empty-note">
            Sending a request does not confirm an order or require payment yet. Our team will send you a quote; your custom cake is confirmed
            with a deposit in the app. Please include any allergies or dietary requirements.
          </p>
        </aside>

        <div className="form-card">
          {sentId ? (
            <div className="success-panel" role="status">
              <CheckCircle2 size={44} className="success-icon" />
              <h2>Request received!</h2>
              <p>
                Thank you — your cake request is with our team. We&apos;ll review your ideas and send a quote to your phone
                number. Accept it in the Twin Cakery app to confirm your order with a deposit.
              </p>
              <p className="small muted">Reference: {sentId}</p>
              <div className="inline-actions" style={{ justifyContent: 'center', marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setSentId(null);
                    setOccasion('');
                    setCakeMessage('');
                    setNeededFor('');
                    setBudget('');
                    setNotes(cake ? `Interested in: ${cake}` : '');
                  }}
                >
                  Send another request
                </button>
                <Link to="/cakes" className="btn btn-primary">
                  Browse our cakes <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="site-form">
              <span className="eyebrow">Request a quote</span>
              <h2>Let&apos;s make it special</h2>
              {cake && (
                <div className="note-box">
                  Enquiring about <strong>{cake}</strong>. Add any changes or ideas below.
                </div>
              )}
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Your name</span>
                  <input className="input" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Full name" />
                </label>
                <label className="field">
                  <span className="field-label">Phone number</span>
                  <input className="input" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" placeholder="+256 7…" />
                </label>
                <label className="field span-2">
                  <span className="field-label">Email address (optional)</span>
                  <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
                </label>
              </div>

              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Occasion</span>
                  <input className="input" value={occasion} onChange={(event) => setOccasion(event.target.value)} placeholder="Birthday, wedding, anniversary…" />
                </label>
                <label className="field">
                  <span className="field-label">Date needed</span>
                  <input className="input" type="date" min={toDateInput(new Date())} value={neededFor} onChange={(event) => setNeededFor(event.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Servings</span>
                  <input className="input" type="number" min={1} step={1} value={servings} onChange={(event) => setServings(event.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Tiers</span>
                  <input className="input" type="number" min={1} step={1} value={tiers} onChange={(event) => setTiers(event.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Flavour</span>
                  <select className="input" value={flavour} onChange={(event) => setFlavour(event.target.value)}>
                    <option>Vanilla</option>
                    <option>Chocolate</option>
                    <option>Red velvet</option>
                    <option>Marble</option>
                    <option>Lemon</option>
                    <option>Other (add in notes)</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Filling</span>
                  <select className="input" value={filling} onChange={(event) => setFilling(event.target.value)}>
                    <option>Buttercream</option>
                    <option>Cream cheese</option>
                    <option>Chocolate ganache</option>
                    <option>Fresh cream &amp; fruit</option>
                    <option>Other (add in notes)</option>
                  </select>
                </label>
                <label className="field span-2">
                  <span className="field-label">Message on the cake (optional)</span>
                  <input className="input" value={cakeMessage} onChange={(event) => setCakeMessage(event.target.value)} placeholder="Happy Birthday, Amina!" maxLength={120} />
                </label>
                <label className="field">
                  <span className="field-label">Budget in UGX (optional)</span>
                  <input className="input" type="number" min={0} step={5000} value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="e.g. 150000" />
                </label>
                <label className="field">
                  <span className="field-label">Design ideas, colours &amp; notes</span>
                  <textarea className="input" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Colours, theme, allergies, delivery or pickup…" />
                </label>
              </div>

              {formError && (
                <div className="form-error" role="alert">
                  {formError}
                </div>
              )}
              <div className="inline-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Sending request…' : 'Send my cake request'} <ArrowUpRight size={15} />
                </button>
                <Link to="/contact" className="btn btn-outline">
                  Just have a question?
                </Link>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                Your request lands in the same Twin Cakery requests inbox as custom cakes sent from the app.
              </p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
