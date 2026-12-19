import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { ROLE_LABELS, formatDateTime } from '@/lib/format';
import { Badge, Card, EmptyState, ErrorBlock, LoadingBlock, PageHead, Tabs } from '@/components/ui';

export function TeamPage() {
  const staff = useAuth().staff!;
  const [tab, setTab] = useState('staff');
  const [auditSearch, setAuditSearch] = useState('');
  const staffState = useAsync(() => api.ops.staff(), [staff.id]);
  const auditState = useAsync(() => api.ops.auditLog(staff), [staff.id]);

  const members = staffState.data ?? [];
  const audit = auditState.data ?? [];

  const filteredAudit = useMemo(() => {
    const term = auditSearch.trim().toLowerCase();
    return [...audit]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .filter((entry) => !term || `${entry.actor} ${entry.action} ${entry.entity} ${entry.entityId} ${entry.detail}`.toLowerCase().includes(term));
  }, [audit, auditSearch]);

  return (
    <div>
      <PageHead
        eyebrow="Team"
        title="Staff & audit log"
        subtitle="Who works at Twin Cakery and every sensitive action recorded by the backend."
        actions={
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              staffState.reload();
              auditState.reload();
            }}
          >
            Refresh
          </button>
        }
      />

      <Tabs
        tabs={[
          { id: 'staff', label: 'Staff', count: members.length },
          { id: 'audit', label: 'Audit log', count: audit.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'staff' && (
        <div className="stack">
          {staffState.loading && !staffState.data && <LoadingBlock label="Loading team…" />}
          {staffState.error && <ErrorBlock message={staffState.error} onRetry={staffState.reload} />}
          {staffState.data && (
            <>
              <div className="grid grid-3">
                <div className="stat-card">
                  <div className="stat-label">Team members</div>
                  <div className="stat-value">{members.length}</div>
                  <div className="stat-hint">{members.filter((member) => member.active).length} active</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Roles in use</div>
                  <div className="stat-value">{new Set(members.map((member) => member.role)).size}</div>
                  <div className="stat-hint">Admin, kitchen, sales, care, rider</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Riders</div>
                  <div className="stat-value">{members.filter((member) => member.role === 'rider' && member.active).length}</div>
                  <div className="stat-hint">Available for delivery assignment</div>
                </div>
              </div>

              <Card>
                <div className="card-head">
                  <div>
                    <h2 className="card-title">Staff accounts</h2>
                    <p className="card-sub">Role capabilities are fixed per role in version 1. Staff sign in with their phone or access code.</p>
                  </div>
                </div>
                <div className="card-body flush">
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Phone</th>
                          <th>Role</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((member) => (
                          <tr key={member.id}>
                            <td>
                              <div className="strong">{member.name}</div>
                              <div className="small muted mono">{member.id}</div>
                            </td>
                            <td>{member.phone}</td>
                            <td>
                              <Badge tone={member.role === 'admin' ? 'gold' : member.role === 'rider' ? 'info' : 'neutral'}>
                                {ROLE_LABELS[member.role]}
                              </Badge>
                            </td>
                            <td>
                              <Badge tone={member.active ? 'success' : 'danger'}>{member.active ? 'Active' : 'Inactive'}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card>
              <div className="note-box">
                Editing staff accounts, role permissions and payroll is part of the phase 6 Supabase work (RLS-protected staff tables). The stub backend keeps the five seeded accounts fixed.
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="stack">
          {auditState.loading && !auditState.data && <LoadingBlock label="Loading audit log…" />}
          {auditState.error && <ErrorBlock message={auditState.error} onRetry={auditState.reload} />}
          {auditState.data && (
            <Card>
              <div className="toolbar">
                <div className="input-with-icon" style={{ flex: '1 1 240px', maxWidth: 360 }}>
                  <Search size={15} />
                  <input
                    className="input"
                    placeholder="Search actor, action, entity or detail"
                    value={auditSearch}
                    onChange={(event) => setAuditSearch(event.target.value)}
                    aria-label="Search audit log"
                  />
                </div>
              </div>
              <div className="card-body flush">
                {filteredAudit.length === 0 ? (
                  <EmptyState
                    title={audit.length === 0 ? 'No audit entries yet' : 'No entries match'}
                    body="Accepting orders, overriding fees, adjusting stock, quoting custom cakes, reward adjustments and gift-card changes are all recorded here."
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>When</th>
                          <th>Actor</th>
                          <th>Action</th>
                          <th>Entity</th>
                          <th>Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAudit.map((entry) => (
                          <tr key={entry.id}>
                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(entry.createdAt)}</td>
                            <td>{entry.actor}</td>
                            <td>
                              <span className="mono">{entry.action}</span>
                            </td>
                            <td>
                              <div>{entry.entity}</div>
                              <div className="small muted mono">{entry.entityId}</div>
                            </td>
                            <td>{entry.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
