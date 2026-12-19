import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Send } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { ChatThread } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDateTime } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

function pickThread(threads: ChatThread[], selectedId: string | null, orderParam: string | null): ChatThread | null {
  if (selectedId) {
    const chosen = threads.find((thread) => thread.id === selectedId);
    if (chosen) return chosen;
  }
  if (orderParam) {
    const byOrder = threads.find((thread) => thread.orderId === orderParam);
    if (byOrder) return byOrder;
  }
  return threads[0] ?? null;
}

export function ChatPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const orderParam = searchParams.get('order');
  const threadsState = useAsync(() => api.ops.staffChatThreads(staff), [staff.id]);
  const staffState = useAsync(() => api.ops.staff(), [staff.id]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const threads = threadsState.data ?? [];
  const members = (staffState.data ?? []).filter((member) => member.active && member.role !== 'rider');
  const selected = pickThread(threads, selectedId, orderParam);
  const activeId = selected?.id ?? null;

  useEffect(() => {
    if (orderParam && threads.length > 0) {
      const byOrder = threads.find((thread) => thread.orderId === orderParam);
      if (byOrder) setSelectedId(byOrder.id);
    }
  }, [orderParam, threads]);

  const messagesState = useAsync(async () => {
    if (!activeId) return [];
    return api.chat.messages(activeId);
  }, [activeId]);

  const messages = messagesState.data ?? [];

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!activeId || !body.trim()) return;
    setSending(true);
    try {
      await api.chat.send(activeId, 'staff', staff.name, body.trim());
      setBody('');
      messagesState.reload();
      threadsState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  }

  async function assign(staffId: string) {
    if (!selected) return;
    setAssigning(true);
    try {
      await api.ops.assignChatThread(selected.id, staffId || null, staff.name);
      notify(staffId ? 'Conversation assigned.' : 'Conversation unassigned.');
      threadsState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setAssigning(false);
    }
  }

  function openThread(thread: ChatThread) {
    setSelectedId(thread.id);
    setBody('');
  }

  function onThreadKey(event: KeyboardEvent<HTMLDivElement>, thread: ChatThread) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openThread(thread);
    }
  }

  return (
    <div>
      <PageHead
        eyebrow="Engagement"
        title="Customer chat"
        subtitle="Conversations from the customer app, linked to the order they are about. Replies are delivered to the customer's chat and notifications."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              threadsState.reload();
              messagesState.reload();
            }}
          >
            Refresh
          </Button>
        }
      />

      {threadsState.loading && !threadsState.data && <LoadingBlock label="Loading conversations…" />}
      {threadsState.error && <ErrorBlock message={threadsState.error} onRetry={threadsState.reload} />}

      {threadsState.data && threads.length === 0 && (
        <Card>
          <div className="card-body">
            <EmptyState title="No conversations yet" body="When a customer starts a chat from the app — from an order or the More tab — the thread appears here." />
          </div>
        </Card>
      )}

      {threads.length > 0 && (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <Card>
            <div className="card-head">
              <div>
                <h2 className="card-title">Inbox</h2>
                <p className="card-sub">{threads.length} conversation{threads.length === 1 ? '' : 's'} · newest first</p>
              </div>
            </div>
            <div className="card-body" style={{ paddingTop: 6, paddingBottom: 6 }}>
              {threads.map((thread) => {
                const assignee = members.find((member) => member.id === thread.assignedTo);
                const isActive = thread.id === activeId;
                return (
                  <div
                    key={thread.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openThread(thread)}
                    onKeyDown={(event) => onThreadKey(event, thread)}
                    className={`list-row ${isActive ? 'row-selected' : ''}`}
                    style={{ cursor: 'pointer', borderRadius: 10, padding: '10px 10px', margin: '0 -10px' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="strong">{thread.customerName}</div>
                      <div className="small muted">
                        {thread.orderId ? 'About an order' : 'General enquiry'} · {formatDateTime(thread.updatedAt)}
                      </div>
                      <div className="small muted">{assignee ? `Assigned to ${assignee.name}` : 'Unassigned'}</div>
                    </div>
                    {thread.unreadForStaff > 0 && <Badge tone="warning">{thread.unreadForStaff} new</Badge>}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            {selected ? (
              <>
                <div className="card-head">
                  <div>
                    <h2 className="card-title">{selected.customerName}</h2>
                    <p className="card-sub">
                      {selected.orderId ? (
                        <>
                          About order{' '}
                          <Link to={`/orders/${selected.orderId}`} onClick={(event) => event.stopPropagation()}>
                            open order
                          </Link>
                        </>
                      ) : (
                        'General conversation'
                      )}
                      {' · '}
                      {selected.unreadForStaff} unread for staff
                    </p>
                  </div>
                  <div className="card-actions">
                    <select
                      className="input input-sm"
                      aria-label="Assign conversation"
                      value={selected.assignedTo ?? ''}
                      disabled={assigning}
                      onChange={(event) => void assign(event.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="card-body">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}>
                    {messagesState.loading && messages.length === 0 && <LoadingBlock label="Loading messages…" />}
                    {messagesState.error && <ErrorBlock message={messagesState.error} onRetry={messagesState.reload} />}
                    {!messagesState.loading && messages.length === 0 && !messagesState.error && (
                      <p className="small muted" style={{ margin: 0 }}>
                        No messages in this conversation yet.
                      </p>
                    )}
                    {messages.map((message) => {
                      const mine = message.sender === 'staff';
                      return (
                        <div
                          key={message.id}
                          style={{
                            alignSelf: mine ? 'flex-end' : 'flex-start',
                            maxWidth: '82%',
                            padding: '8px 12px',
                            borderRadius: 14,
                            background: mine ? 'var(--tc-primary)' : 'var(--tc-header)',
                            color: mine ? 'var(--tc-on-primary)' : 'var(--tc-text)',
                          }}
                        >
                          <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.body}</div>
                          <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>
                            {message.senderName} · {formatDateTime(message.createdAt)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <input
                      className="input"
                      placeholder={`Reply as ${staff.name}…`}
                      value={body}
                      onChange={(event) => setBody(event.target.value)}
                      aria-label="Reply message"
                    />
                    <Button type="submit" loading={sending} disabled={!body.trim()}>
                      <Send size={15} /> Send
                    </Button>
                  </form>
                </div>
              </>
            ) : (
              <div className="card-body">
                <EmptyState title="Choose a conversation" body="Select a thread from the inbox to read and reply." />
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
