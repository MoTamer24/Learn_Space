import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get, post, type Dto } from '../api';
import { useAuth } from '../auth';
import { Empty, ErrorBox, Loading, Notice, PageHeader } from '../components';
import { useAction, useAsync } from '../hooks';
import { asArray, formatDateTime, initials, plural } from '../utils';

export function conversationPartner(conversation: Dto, role?: string): string {
  return role === 'Teacher'
    ? conversation.studentName ?? 'Student'
    : conversation.teacherName ?? 'Teacher';
}

export function ConversationList({ conversations }: { conversations: Dto[] }) {
  const { user } = useAuth();
  if (!conversations.length) {
    return (
      <Empty title="No conversations yet">
        <p className="muted">
          {user?.role === 'Teacher'
            ? 'Student help notes will start a conversation here.'
            : 'Use “Ask your teacher” on a quiz or assignment to start one.'}
        </p>
      </Empty>
    );
  }
  return (
    <div className="inbox-list card">
      {conversations.map((conversation) => {
        const partner = conversationPartner(conversation, user?.role);
        const unread = Number(conversation.unreadCount) || 0;
        return (
          <article key={conversation.id} className={`inbox-item${unread ? ' inbox-unread' : ''}`}>
            <Link className="inbox-main" to={`/messages/${conversation.id}`}>
              <span className="mini-avatar" aria-hidden="true">{initials(partner)}</span>
              <span className="inbox-text">
                <span className="work-title-row">
                  <strong>{partner}</strong>
                  {unread > 0 && <span className="tag tag-blue">{plural(unread, 'unread message')}</span>}
                  <span className="tag tag-gray">Chat</span>
                </span>
                <small>
                  {conversation.courseTitle ?? 'Conversation'}
                  {conversation.lastMessageAt ? ` · ${formatDateTime(conversation.lastMessageAt)}` : ''}
                </small>
                {conversation.lastMessage && <span className="inbox-message">{conversation.lastMessage}</span>}
              </span>
              <span className="task-arrow" aria-hidden="true">→</span>
            </Link>
          </article>
        );
      })}
    </div>
  );
}

export function ChatListPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'Teacher';
  const state = useAsync(() => get<Dto[]>('/conversations').then(asArray), []);
  const conversations = state.data ?? [];
  const unread = conversations.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
  if (state.loading) return <Loading label="Loading chat…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  return (
    <>
      <PageHeader
        eyebrow="Messages"
        title="Chat"
        description={unread
          ? `${plural(unread, 'unread message')} waiting for you.`
          : isTeacher
            ? 'One chat per student — help questions from quizzes and assignments land here with context.'
            : 'One chat per teacher — quiz and assignment questions all live here.'}
      />
      <ConversationList conversations={conversations} />
    </>
  );
}

export function ChatPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const action = useAction();
  const [message, setMessage] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const state = useAsync(() => get<Dto>(`/conversations/${id}`), [id]);
  const conversation = state.data?.conversation ?? {};
  const messages = asArray(state.data?.messages);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  if (state.loading) return <Loading label="Loading conversation…" />;
  if (state.error || !state.data) return <ErrorBox message={state.error ?? 'Conversation not found.'} onRetry={state.reload} />;

  const partner = conversationPartner(conversation, user?.role);
  const messageContextHref = (item: Dto): string | undefined => {
    const courseId = item.courseId ?? conversation.courseId;
    if (user?.role === 'Teacher') {
      if (item.quizId) return `/teacher/quizzes/${item.quizId}`;
      if (item.assignmentId) return `/teacher/assignments/${item.assignmentId}`;
      return courseId ? `/teacher/courses/${courseId}/manage` : undefined;
    }
    if (item.quizId) return `/quizzes/${item.quizId}`;
    if (item.assignmentId && courseId) return `/courses/${courseId}/assignments/${item.assignmentId}`;
    return courseId ? `/courses/${courseId}` : undefined;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = message.trim();
    if (!body) return;
    void action.run(async () => {
      await post(`/conversations/${id}/messages`, { message: body });
      setMessage('');
      state.reload();
    });
  };

  return (
    <section className="page-narrow chat-page">
      <PageHeader
        backTo={user?.role === 'Teacher' ? '/teacher/chat' : '/chat'}
        backLabel="Back to chat"
        eyebrow={conversation.courseTitle ?? 'Conversation'}
        title={partner}
        description="One chat per person — context chips show which quiz or assignment each message is about."
              />
      <Notice error={action.error} notice={action.notice} />
      <section className="panel-card chat-panel" aria-label={`Conversation with ${partner}`}>
        <div className="chat-messages" aria-live="polite">
          {messages.length ? messages.map((item) => (
            <article key={item.id} className={`chat-row${item.isMine ? ' chat-row-mine' : ''}`}>
              {!item.isMine && <span className="mini-avatar" aria-hidden="true">{initials(item.senderName ?? partner)}</span>}
              <div className={`chat-bubble${item.isMine ? ' chat-bubble-mine' : ''}`}>
                {item.contextTitle && (() => {
                  const href = messageContextHref(item);
                  const label = `About: ${item.contextTitle}`;
                  return href
                    ? <Link className="chat-context-chip" to={href}>{label}</Link>
                    : <span className="chat-context-chip">{label}</span>;
                })()}
                <p>{item.body}</p>
                <small>{item.isMine ? 'You' : item.senderName ?? partner}{item.createdAt ? ` · ${formatDateTime(item.createdAt)}` : ''}</small>
              </div>
            </article>
          )) : <p className="muted">No messages yet. Say hello below.</p>}
          <div ref={bottomRef} />
        </div>
        <form className="chat-compose" onSubmit={submit}>
          <label className="sr-only" htmlFor="chat-message">Reply</label>
          <textarea
            id="chat-message"
            rows={2}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`Reply to ${partner}…`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button type="submit" className="btn" disabled={action.busy || !message.trim()}>
            {action.busy ? 'Sending…' : 'Send'}
          </button>
        </form>
      </section>
    </section>
  );
}
