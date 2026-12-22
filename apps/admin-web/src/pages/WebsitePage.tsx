import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { SiteContent } from '@twin-cakery/api-client';
import type { Course, CourseSession, Enrolment } from '@twin-cakery/domain';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDate, formatDateTime, formatUGX, toDateInput } from '@/lib/format';
import { ImageUploadField } from '@/components/ImageUpload';
import { Badge, Button, Card, CardHead, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead, Tabs } from '@/components/ui';
import { useToast } from '@/components/Toast';

function toLocalDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function CourseModal({
  initial,
  isNew,
  onClose,
  onSaved,
}: {
  initial: Course;
  isNew: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<Course>(initial);
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!draft.title.trim()) {
      notify('Give the course a title.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.saveCourse({
        ...draft,
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        description: draft.description.trim(),
        image: draft.image?.trim() || null,
      });
      notify(isNew ? `${draft.title.trim()} created.` : `${draft.title.trim()} saved.`);
      onSaved();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add course' : `Edit course · ${initial.title}`}
      description="Published courses with upcoming sessions appear on the public website for online enrolment."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save course
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save}>
        <Field label="Title" className="span-2">
          <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoFocus />
        </Field>
        <Field label="Summary" className="span-2" hint="One line shown on the course card.">
          <input className="input" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
        </Field>
        <Field label="Description" className="span-2">
          <textarea className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </Field>
        <ImageUploadField
          label="Course image"
          hint="Shown on the website courses page. Leave empty for the default photo."
          value={draft.image}
          onChange={(image) => setDraft((prev) => ({ ...prev, image }))}
          path={`courses/${draft.id}`}
          recommended="800×450 px (16:9)"
          aspect={16 / 9}
        />
        <label className="span-2 inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} />
          <span>Published on the website</span>
        </label>
      </form>
    </Modal>
  );
}

function SessionModal({
  initial,
  isNew,
  courses,
  onClose,
  onSaved,
}: {
  initial: CourseSession;
  isNew: boolean;
  courses: Course[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<CourseSession>(initial);
  const [startsInput, setStartsInput] = useState(toLocalDateTime(initial.startsAt));
  const [feeInput, setFeeInput] = useState(String(initial.fee));
  const [seatsInput, setSeatsInput] = useState(String(initial.seatsTotal));
  const [takenInput, setTakenInput] = useState(String(initial.seatsTaken));
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const course = courses.find((item) => item.id === draft.courseId);
    if (!course) {
      notify('Choose a course.', 'error');
      return;
    }
    const starts = new Date(startsInput);
    if (!startsInput || Number.isNaN(starts.getTime())) {
      notify('Pick the session date and time.', 'error');
      return;
    }
    const fee = Number(feeInput);
    const seats = Number(seatsInput);
    const taken = Number(takenInput);
    if (!Number.isFinite(fee) || fee < 0) {
      notify('Enter a valid fee.', 'error');
      return;
    }
    if (!Number.isInteger(seats) || seats < 1) {
      notify('Seats must be a whole number of at least 1.', 'error');
      return;
    }
    if (!Number.isInteger(taken) || taken < 0 || taken + draft.seatsHeld > seats) {
      notify('Seats taken plus held seats cannot exceed the total.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.saveSession({
        ...draft,
        courseId: course.id,
        courseTitle: course.title,
        startsAt: starts.toISOString(),
        fee,
        seatsTotal: seats,
        seatsTaken: taken,
      });
      notify(isNew ? 'Session added.' : 'Session saved.');
      onSaved();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add course session' : 'Edit course session'}
      description="A seat is held while payment is pending and confirmed when payment settles."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save session
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save}>
        <Field label="Course" className="span-2">
          <select className="input" value={draft.courseId} onChange={(e) => setDraft({ ...draft, courseId: e.target.value })}>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title} {course.published ? '' : '(unpublished)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Starts at">
          <input className="input" type="datetime-local" value={startsInput} onChange={(e) => setStartsInput(e.target.value)} />
        </Field>
        <Field label="Fee (UGX)">
          <input className="input" type="number" min={0} step={5000} value={feeInput} onChange={(e) => setFeeInput(e.target.value)} />
        </Field>
        <Field label="Seats total">
          <input className="input" type="number" min={1} step={1} value={seatsInput} onChange={(e) => setSeatsInput(e.target.value)} />
        </Field>
        <Field label="Seats taken" hint="Confirmed enrolments; part of the total.">
          <input className="input" type="number" min={0} step={1} value={takenInput} onChange={(e) => setTakenInput(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export function WebsitePage() {
  const { notify } = useToast();
  const [tab, setTab] = useState('content');
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [savingSite, setSavingSite] = useState(false);
  const [courseEdit, setCourseEdit] = useState<{ course: Course; isNew: boolean } | null>(null);
  const [sessionEdit, setSessionEdit] = useState<{ session: CourseSession; isNew: boolean } | null>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [site, courses, sessions, enrolments] = await Promise.all([
      api.admin.siteContent(),
      api.admin.courses(),
      api.admin.sessions(),
      api.admin.enrolments(),
    ]);
    return { site, courses, sessions, enrolments };
  }, []);

  useEffect(() => {
    if (data) setDraft(data.site);
  }, [data]);

  async function saveSite(event?: FormEvent, success = 'Website content saved.') {
    event?.preventDefault();
    if (!draft) return;
    if (!draft.hero.title.trim()) {
      notify('Add a hero title.', 'error');
      return;
    }
    setSavingSite(true);
    try {
      await api.admin.saveSiteContent({
        ...draft,
        hero: { ...draft.hero, title: draft.hero.title.trim(), subtitle: draft.hero.subtitle.trim(), image: draft.hero.image?.trim() || null },
        about: draft.about.trim(),
        contact: { phone: draft.contact.phone.trim(), email: draft.contact.email.trim(), address: draft.contact.address.trim() },
        events: draft.events.map((ev) => ({ ...ev, title: ev.title.trim(), description: ev.description.trim() })),
        offers: draft.offers.map((offer) => ({ ...offer, title: offer.title.trim(), description: offer.description.trim() })),
      });
      notify(success);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSavingSite(false);
    }
  }

  const courses = data?.courses ?? [];
  const sessions = [...(data?.sessions ?? [])].sort((a, b) => (a.startsAt > b.startsAt ? 1 : -1));
  const enrolments: Enrolment[] = data?.enrolments ?? [];

  function updateEvent(id: string, patch: Partial<SiteContent['events'][number]>) {
    setDraft((prev) => (prev ? { ...prev, events: prev.events.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev)) } : prev));
  }

  function updateOffer(id: string, patch: Partial<SiteContent['offers'][number]>) {
    setDraft((prev) => (prev ? { ...prev, offers: prev.offers.map((offer) => (offer.id === id ? { ...offer, ...patch } : offer)) } : prev));
  }

  return (
    <div>
      <PageHead
        eyebrow="Website"
        title="Website content & courses"
        subtitle="Hero, about and contact copy, events and offers, plus courses, sessions and enrolments for the public website."
        actions={
          <Button variant="outline" onClick={reload}>
            Refresh
          </Button>
        }
      />

      {loading && !data && <LoadingBlock label="Loading website content…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}

      {data && draft && (
        <>
          <Tabs
            tabs={[
              { id: 'content', label: 'Home, about & contact' },
              { id: 'events', label: 'Events & offers', count: draft.events.length + draft.offers.length },
              { id: 'courses', label: 'Courses & sessions', count: courses.length + sessions.length },
              { id: 'enrolments', label: 'Enrolments', count: enrolments.length },
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === 'content' && (
            <Card>
              <CardHead title="Home page & contact details" subtitle="Copy shown on the public website home, about and contact pages" />
              <div className="card-body">
                <form className="stack" onSubmit={(event) => void saveSite(event, 'Website content saved.')}>
                  <div className="form-grid">
                    <Field label="Hero title" className="span-2">
                      <input className="input" value={draft.hero.title} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, title: e.target.value } })} />
                    </Field>
                    <Field label="Hero subtitle" className="span-2">
                      <input className="input" value={draft.hero.subtitle} onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, subtitle: e.target.value } })} />
                    </Field>
                    <ImageUploadField
                      label="Hero image"
                      hint="Shown at the top of the website home page. Leave empty for the default photo."
                      value={draft.hero.image}
                      onChange={(image) => setDraft((prev) => (prev ? { ...prev, hero: { ...prev.hero, image } } : prev))}
                      path="website/hero"
                      recommended="1920×600 px (wide)"
                      aspect={1920 / 600}
                    />
                    <Field label="About text" className="span-2">
                      <textarea className="input" style={{ minHeight: 110 }} value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} />
                    </Field>
                    <Field label="Contact phone">
                      <input className="input" value={draft.contact.phone} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, phone: e.target.value } })} />
                    </Field>
                    <Field label="Contact email">
                      <input className="input" value={draft.contact.email} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, email: e.target.value } })} />
                    </Field>
                    <Field label="Address" className="span-2">
                      <input className="input" value={draft.contact.address} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, address: e.target.value } })} />
                    </Field>
                  </div>
                  <div className="inline-actions">
                    <Button type="submit" loading={savingSite}>
                      Save website content
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setDraft(data.site)}>
                      Reset changes
                    </Button>
                  </div>
                </form>
              </div>
            </Card>
          )}

          {tab === 'events' && (
            <div className="stack">
              <Card>
                <CardHead
                  title="Events"
                  subtitle="Published events appear on the website events page"
                  actions={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          events: [
                            ...draft.events,
                            { id: `ev-${Date.now().toString(36)}`, title: '', date: new Date().toISOString(), description: '', published: true },
                          ],
                        })
                      }
                    >
                      <Plus size={14} /> Add event
                    </Button>
                  }
                />
                <div className="card-body">
                  {draft.events.length === 0 ? (
                    <EmptyState title="No events yet" body="Add an open day, tasting or seasonal event for the website." />
                  ) : (
                    <div className="stack-sm">
                      {draft.events.map((ev) => (
                        <div key={ev.id} className="stat-card" style={{ padding: 12, boxShadow: 'none' }}>
                          <div className="form-grid">
                            <Field label="Title">
                              <input className="input" value={ev.title} onChange={(e) => updateEvent(ev.id, { title: e.target.value })} placeholder="Event title" />
                            </Field>
                            <Field label="Date">
                              <input
                                className="input"
                                type="date"
                                value={toDateInput(ev.date)}
                                onChange={(e) => updateEvent(ev.id, { date: e.target.value ? new Date(`${e.target.value}T12:00:00`).toISOString() : ev.date })}
                              />
                            </Field>
                            <Field label="Description" className="span-2">
                              <textarea className="input" style={{ minHeight: 60 }} value={ev.description} onChange={(e) => updateEvent(ev.id, { description: e.target.value })} />
                            </Field>
                          </div>
                          <div className="inline-actions" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                            <label className="inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
                              <input type="checkbox" checked={ev.published} onChange={(e) => updateEvent(ev.id, { published: e.target.checked })} />
                              <span className="small">Published</span>
                            </label>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDraft({ ...draft, events: draft.events.filter((item) => item.id !== ev.id) })}
                            >
                              <Trash2 size={14} /> Remove
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Offers"
                  subtitle="Published offers appear on the website offers page"
                  actions={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDraft({ ...draft, offers: [...draft.offers, { id: `of-${Date.now().toString(36)}`, title: '', description: '', published: true }] })}
                    >
                      <Plus size={14} /> Add offer
                    </Button>
                  }
                />
                <div className="card-body">
                  {draft.offers.length === 0 ? (
                    <EmptyState title="No offers yet" body="Add a seasonal offer or promo highlight for the website." />
                  ) : (
                    <div className="stack-sm">
                      {draft.offers.map((offer) => (
                        <div key={offer.id} className="stat-card" style={{ padding: 12, boxShadow: 'none' }}>
                          <div className="form-grid">
                            <Field label="Title" className="span-2">
                              <input className="input" value={offer.title} onChange={(e) => updateOffer(offer.id, { title: e.target.value })} placeholder="Offer title" />
                            </Field>
                            <Field label="Description" className="span-2">
                              <textarea className="input" style={{ minHeight: 60 }} value={offer.description} onChange={(e) => updateOffer(offer.id, { description: e.target.value })} />
                            </Field>
                          </div>
                          <div className="inline-actions" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                            <label className="inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
                              <input type="checkbox" checked={offer.published} onChange={(e) => updateOffer(offer.id, { published: e.target.checked })} />
                              <span className="small">Published</span>
                            </label>
                            <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, offers: draft.offers.filter((item) => item.id !== offer.id) })}>
                              <Trash2 size={14} /> Remove
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>

              <div className="inline-actions">
                <Button loading={savingSite} onClick={(event) => void saveSite(event, 'Events and offers saved.')}>
                  Save events & offers
                </Button>
                <Button variant="ghost" onClick={() => setDraft(data.site)}>
                  Reset changes
                </Button>
              </div>
            </div>
          )}

          {tab === 'courses' && (
            <div className="stack">
              <Card>
                <CardHead
                  title={`Courses (${courses.length})`}
                  subtitle="Courses with published = on and upcoming sessions show on the website for enrolment"
                  actions={
                    <Button
                      size="sm"
                      onClick={() =>
                        setCourseEdit({
                          course: { id: `course-${Date.now().toString(36)}`, title: '', summary: '', description: '', image: null, published: true },
                          isNew: true,
                        })
                      }
                    >
                      <Plus size={14} /> Add course
                    </Button>
                  }
                />
                <div className="card-body flush">
                  {courses.length === 0 ? (
                    <EmptyState title="No courses yet" body="Add a baking or decorating course, then schedule sessions." />
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Course</th>
                            <th>Summary</th>
                            <th>Sessions</th>
                            <th>Status</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {courses.map((course) => (
                            <tr key={course.id}>
                              <td>
                                <div className="strong">{course.title}</div>
                                <div className="small muted mono">{course.id}</div>
                              </td>
                              <td>{course.summary || <span className="muted">—</span>}</td>
                              <td>{sessions.filter((session) => session.courseId === course.id).length}</td>
                              <td>
                                <Badge tone={course.published ? 'success' : 'neutral'}>{course.published ? 'Published' : 'Draft'}</Badge>
                              </td>
                              <td>
                                <Button size="sm" variant="outline" onClick={() => setCourseEdit({ course, isNew: false })}>
                                  <Pencil size={14} /> Edit
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <CardHead
                  title={`Sessions (${sessions.length})`}
                  subtitle="Dates, fees and seats. Held seats are pending payments; taken seats are confirmed."
                  actions={
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={courses.length === 0}
                      onClick={() => {
                        const first = courses[0];
                        if (!first) return;
                        setSessionEdit({
                          session: {
                            id: `session-${Date.now().toString(36)}`,
                            courseId: first.id,
                            courseTitle: first.title,
                            startsAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
                            fee: 100000,
                            seatsTotal: 10,
                            seatsHeld: 0,
                            seatsTaken: 0,
                          },
                          isNew: true,
                        });
                      }}
                    >
                      <Plus size={14} /> Add session
                    </Button>
                  }
                />
                <div className="card-body flush">
                  {sessions.length === 0 ? (
                    <EmptyState title="No sessions scheduled" body="Add a session with a date, fee and seats so customers can enrol." />
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Course</th>
                            <th>Starts</th>
                            <th className="num">Fee</th>
                            <th className="num">Seats taken</th>
                            <th className="num">Held</th>
                            <th className="num">Total</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {sessions.map((session) => (
                            <tr key={session.id}>
                              <td className="strong">{session.courseTitle}</td>
                              <td>{formatDateTime(session.startsAt)}</td>
                              <td className="num money">{formatUGX(session.fee)}</td>
                              <td className="num">{session.seatsTaken}</td>
                              <td className="num">{session.seatsHeld}</td>
                              <td className="num">{session.seatsTotal}</td>
                              <td>
                                <Button size="sm" variant="outline" onClick={() => setSessionEdit({ session, isNew: false })}>
                                  <Pencil size={14} /> Edit
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </Card>
            </div>
          )}

          {tab === 'enrolments' && (
            <Card>
              <CardHead title={`Enrolments (${enrolments.length})`} subtitle="Course seat bookings from the website" />
              <div className="card-body flush">
                {enrolments.length === 0 ? (
                  <EmptyState title="No enrolments yet" body="When someone enrols and pays for a course seat on the website, they appear here." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Contact</th>
                          <th>Session</th>
                          <th>Status</th>
                          <th>Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrolments.map((enrolment) => {
                          const session = sessions.find((item) => item.id === enrolment.sessionId);
                          return (
                            <tr key={enrolment.id}>
                              <td className="strong">{enrolment.name}</td>
                              <td>
                                <div>{enrolment.phone}</div>
                                <div className="small muted">{enrolment.email}</div>
                              </td>
                              <td>
                                <div>{session?.courseTitle ?? enrolment.sessionId}</div>
                                <div className="small muted">{session ? formatDate(session.startsAt) : '—'}</div>
                              </td>
                              <td>
                                <Badge tone={enrolment.status === 'confirmed' ? 'success' : enrolment.status === 'pending_payment' ? 'warning' : 'danger'}>
                                  {enrolment.status.replace('_', ' ')}
                                </Badge>
                              </td>
                              <td>{formatDateTime(enrolment.createdAt)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>
          )}
        </>
      )}

      {courseEdit && (
        <CourseModal
          key={courseEdit.course.id}
          initial={courseEdit.course}
          isNew={courseEdit.isNew}
          onClose={() => setCourseEdit(null)}
          onSaved={() => {
            setCourseEdit(null);
            reload();
          }}
        />
      )}
      {sessionEdit && (
        <SessionModal
          key={sessionEdit.session.id}
          initial={sessionEdit.session}
          isNew={sessionEdit.isNew}
          courses={courses}
          onClose={() => setSessionEdit(null)}
          onSaved={() => {
            setSessionEdit(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
