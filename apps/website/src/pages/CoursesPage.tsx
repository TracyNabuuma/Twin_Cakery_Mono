import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, CheckCircle2, Clock3, GraduationCap, LoaderCircle, Users } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { Course, CourseSession, Enrolment, PaymentIntent } from '@twin-cakery/domain';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDate, formatTime, formatUGX } from '@/lib/format';
import { ErrorBlock, LoadingBlock, Modal, PageBanner } from '@/components/SiteShell';
import baking from '@/assets/baking-class.jpg';

function EnrolModal({
  session,
  course,
  onClose,
  onConfirmed,
}: {
  session: CourseSession;
  course: Course;
  onClose: () => void;
  onConfirmed: () => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'form' | 'paying' | 'paid'>('form');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [payment, setPayment] = useState<PaymentIntent | null>(null);

  useEffect(() => {
    if (step !== 'paying' || !payment) return;
    let alive = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const result = await api.public.pollEnrolmentPayment(payment.id);
        if (!alive) return;
        if (result.status === 'paid') {
          setPayment(result);
          setStep('paid');
          onConfirmed();
        } else if (result.status === 'failed' || result.status === 'cancelled') {
          setError(result.failureReason ?? 'Payment could not be completed. Please try again.');
          setStep('form');
        } else {
          timer = window.setTimeout(() => void poll(), 450);
        }
      } catch (err) {
        if (!alive) return;
        setError(errorMessage(err));
        setStep('form');
      }
    };
    void poll();
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [step, payment, onConfirmed]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setError('Add your name and phone number so we can reserve your seat.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Add a valid email address so we can send your confirmation.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.public.createEnrolment({
        sessionId: session.id,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });
      setEnrolment(result.enrolment);
      setPayment(result.payment);
      setStep('paying');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={step === 'paid' ? "You're booked!" : `Enrol · ${course.title}`}
      description={`${formatDate(session.startsAt, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })} at ${formatTime(session.startsAt)} · ${formatUGX(session.fee)} per seat`}
      footer={
        step === 'form' ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>
              {busy ? 'Holding seat…' : `Pay ${formatUGX(session.fee)} & book seat`}
            </button>
          </>
        ) : step === 'paying' ? (
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Close
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        )
      }
    >
      {step === 'form' && (
        <form className="modal-form" onSubmit={submit}>
          <div className="note-box">
            A seat is held for you while payment is pending. It is confirmed as soon as payment settles — seats are limited to{' '}
            {session.seatsTotal}.
          </div>
          <label className="field">
            <span className="field-label">Full name</span>
            <input className="input" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Your name" autoFocus />
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field-label">Phone number</span>
              <input className="input" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" placeholder="+256 7…" />
            </label>
            <label className="field">
              <span className="field-label">Email address</span>
              <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
            </label>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <p className="small muted" style={{ margin: 0 }}>
            Paying online holds your seat immediately. This demo uses the stub payment provider, which settles test payments automatically.
          </p>
        </form>
      )}

      {step === 'paying' && payment && (
        <div className="success-panel" role="status">
          <LoaderCircle size={40} className="spin" />
          <h2>Holding your seat…</h2>
          <p>
            {enrolment?.name}, we&apos;re confirming your payment of <strong>{formatUGX(payment.amount)}</strong> for {course.title}.
          </p>
          <p className="small muted">Reference: {payment.providerReference}</p>
          <p className="small muted">This usually takes a moment. Keep this window open until confirmation appears.</p>
        </div>
      )}

      {step === 'paid' && payment && (
        <div className="success-panel" role="status">
          <CheckCircle2 size={44} className="success-icon" />
          <h2>Seat confirmed!</h2>
          <p>
            Thank you{enrolment?.name ? `, ${enrolment.name}` : ''}. Your place at <strong>{course.title}</strong> on{' '}
            {formatDate(session.startsAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} is booked and paid.
          </p>
          <p className="small muted">Payment reference: {payment.providerReference}</p>
          <p className="small muted">We&apos;ll send the class details to {enrolment?.email || 'your email'} and {enrolment?.phone || 'your phone'}.</p>
        </div>
      )}
    </Modal>
  );
}

export function CoursesPage() {
  const { data, loading, error, reload } = useAsync(() => api.public.courses(), []);
  const [selected, setSelected] = useState<{ session: CourseSession; course: Course } | null>(null);
  const courses = data ?? [];

  return (
    <>
      <PageBanner
        tag="Courses & workshops"
        title="Bake. Learn. Love it."
        description="Hands-on classes in our Kampala kitchen — buttercream, decorating and celebration cakes. Pick a date, book online and take home something you made."
      />
      <section className="section">
        {loading && !data && <LoadingBlock label="Loading courses and dates…" />}
        {error && !data && <ErrorBlock message={error} onRetry={reload} />}

        {data && courses.length === 0 && (
          <div className="empty-state">
            <GraduationCap size={30} />
            <strong>New class dates are coming soon</strong>
            <p>Tell us what you&apos;d like to learn and we&apos;ll let you know as soon as the next session is announced.</p>
            <Link to="/contact?subject=Courses" className="btn btn-primary">
              Ask about courses <ArrowUpRight size={15} />
            </Link>
          </div>
        )}

        {data && courses.length > 0 && (
          <div className="stack-lg">
            {courses.map(({ course, sessions }) => (
              <article key={course.id} className="course-card">
                <div className="course-media">
                  <img src={course.image || baking} alt={course.title} width={1024} height={768} loading="lazy" />
                </div>
                <div className="course-body">
                  <span className="eyebrow">Hands-on class</span>
                  <h2>{course.title}</h2>
                  <p className="course-summary">{course.summary}</p>
                  <p className="course-desc">{course.description}</p>

                  <div className="session-list">
                    {sessions.length === 0 && (
                      <p className="empty-note" style={{ margin: 0 }}>
                        No upcoming dates yet. <Link to={`/contact?subject=${encodeURIComponent(`Course: ${course.title}`)}`}>Ask us about the next class</Link>.
                      </p>
                    )}
                    {sessions.map((session) => {
                      const seatsLeft = Math.max(0, session.seatsTotal - session.seatsTaken - session.seatsHeld);
                      const soldOut = seatsLeft <= 0;
                      return (
                        <div key={session.id} className="session-row">
                          <div className="session-when">
                            <div className="session-date">
                              <CalendarDays size={16} />{' '}
                              {formatDate(session.startsAt, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                            <div className="small muted">
                              <Clock3 size={13} /> {formatTime(session.startsAt)} · {formatUGX(session.fee)} per seat
                            </div>
                          </div>
                          <div className="session-spots">
                            <span className={`badge ${soldOut ? 'badge-danger' : seatsLeft <= 2 ? 'badge-warning' : 'badge-success'}`}>
                              <Users size={12} /> {soldOut ? 'Fully booked' : `${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} left`}
                            </span>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={soldOut}
                              onClick={() => setSelected({ session, course })}
                            >
                              {soldOut ? 'Fully booked' : 'Enrol & pay online'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="value-grid" style={{ marginTop: 28 }}>
          <div className="value-card">
            <span className="step-number">1</span>
            <h3>Pick your date</h3>
            <p>Choose the class and session that suits you. Small groups keep every session hands-on.</p>
          </div>
          <div className="value-card">
            <span className="step-number">2</span>
            <h3>Book &amp; pay online</h3>
            <p>Your seat is held while payment is pending and confirmed the moment it settles. No cash needed on the day.</p>
          </div>
          <div className="value-card">
            <span className="step-number">3</span>
            <h3>Come and bake</h3>
            <p>All tools and ingredients are provided. Bring your curiosity — you&apos;ll take home what you make.</p>
          </div>
        </div>

        <div className="contact-row">
          <GraduationCap size={16} />
          <span>
            Planning a private class or a group booking? <Link to="/contact?subject=Private%20class">Talk to us</Link> and we&apos;ll arrange
            something sweet.
          </span>
        </div>
      </section>

      {selected && (
        <EnrolModal
          key={selected.session.id}
          session={selected.session}
          course={selected.course}
          onClose={() => setSelected(null)}
          onConfirmed={reload}
        />
      )}
    </>
  );
}
