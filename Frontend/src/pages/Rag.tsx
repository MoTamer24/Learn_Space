import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import {
  ApiError,
  get,
  post,
  put,
  query,
  type CourseChatMessage,
  type CourseChatResponse,
  type DraftQuestion,
  type DraftQuestionStatus,
  type Dto,
  type IndexingStatus,
  type LectureIndexing,
} from '../api';
import { Empty, ErrorBox, Field, Loading, Notice, PageHeader, StatusTag } from '../components';
import { useAction, useAsync } from '../hooks';
import { asArray, errorMessage, formatDateTime, plural } from '../utils';

/** Seconds -> "mm:ss" (or "h:mm:ss" past an hour), for citation chips. */
export function formatClock(seconds?: number | null): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

function indexingTag(status: IndexingStatus) {
  const cls =
    status === 'Ready' ? 'tag tag-success'
    : status === 'Failed' ? 'tag tag-danger'
    : status === 'Pending' || status === 'Indexing' ? 'tag tag-blue'
    : 'tag tag-gray';
  const label =
    status === 'None' ? 'Not indexed'
    : status === 'Pending' ? 'Indexing queued'
    : status === 'Indexing' ? 'Indexing…'
    : status;
  return <span className={cls}>{label}</span>;
}

// ---------------------------------------------------------------------------
// Student course chat: ask questions answered from this course's lectures,
// with citations that jump to the exact lecture moment.
// ---------------------------------------------------------------------------

const SUGGESTIONS = [
  'Summarize the main idea of the last lecture.',
  'What should I revise before the quiz?',
  'اشرح أهم نقطة في المحاضرة بمثال بسيط.',
];

export function CourseChatPage() {
  const { id: courseId } = useParams();
  const [course, setCourse] = useState<Dto | null>(null);
  const [messages, setMessages] = useState<CourseChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askNotice, setAskNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    const [courseResult, historyResult] = await Promise.allSettled([
      get<Dto>(`/courses/${courseId}`),
      get<CourseChatMessage[]>(`/courses/${courseId}/chat/history`),
    ]);
    if (courseResult.status === 'fulfilled') setCourse(courseResult.value);
    if (historyResult.status === 'fulfilled') {
      setMessages(Array.isArray(historyResult.value) ? historyResult.value : []);
    } else {
      const err = historyResult.reason;
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? 'Lecture chat is only available to students enrolled in this course (and its teacher). Enroll first, then come back and ask away.'
          : errorMessage(err),
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, loading]);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || sending) return;
    setSending(true);
    setAskError(null);
    setAskNotice(null);
    try {
      const result = await post<CourseChatResponse>(`/courses/${courseId}/chat`, { question: text });
      setMessages((prev) => [...prev, result.question, result.answer]);
      setQuestion('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAskNotice(
          'No lectures in this course are indexed yet, so there is nothing to answer from. Once your teacher adds a transcribed lecture and indexing finishes, ask again — your question is still in the box below.',
        );
      } else if (err instanceof ApiError && err.status === 403) {
        setAskError('You need to be enrolled in this course to use lecture chat.');
      } else {
        setAskError(errorMessage(err));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHeader
        backTo={`/courses/${courseId}`}
        backLabel="Back to course"
        eyebrow={course?.title ?? 'Course'}
        title="Ask about this course"
        description="Answers come from this course's lecture transcripts only. Every answer cites the lecture moment it came from — tap a citation to watch it."
      />
      <nav className="manage-tabs course-tabs" aria-label="Course sections">
        <NavLink end to={`/courses/${courseId}`} className={({ isActive }) => (isActive ? 'active' : '')}>Overview</NavLink>
        <NavLink to={`/courses/${courseId}/lectures`} className={({ isActive }) => (isActive ? 'active' : '')}>Lectures</NavLink>
        <NavLink to={`/courses/${courseId}/quizzes`} className={({ isActive }) => (isActive ? 'active' : '')}>Quizzes</NavLink>
        <NavLink to={`/courses/${courseId}/assignments`} className={({ isActive }) => (isActive ? 'active' : '')}>Assignments</NavLink>
        <NavLink to={`/courses/${courseId}/chat`} className={({ isActive }) => (isActive ? 'active' : '')}>Ask AI</NavLink>
      </nav>

      <Notice error={askError} notice={askNotice} />

      {loading ? (
        <Loading label="Loading your conversation…" />
      ) : loadError ? (
        <ErrorBox message={loadError} onRetry={() => void load()} />
      ) : (
        <section className="panel-card chat-panel rag-chat-panel" aria-label="Lecture chat">
          <div className="chat-messages rag-chat-messages" ref={listRef} aria-live="polite">
            {messages.length === 0 && !sending ? (
              <div className="inline-empty rag-chat-empty">
                <strong>No questions yet.</strong>
                <span>Ask anything about the lectures — in English or Arabic. Try one of these:</span>
                <span className="rag-suggestions">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" className="rag-suggestion" dir="auto" onClick={() => setQuestion(s)}>
                      {s}
                    </button>
                  ))}
                </span>
              </div>
            ) : (
              messages.map((message) => {
                const mine = message.role === 'Student';
                return (
                  <div key={message.id} className={`chat-row${mine ? ' chat-row-mine' : ''}`}>
                    <div className={`chat-bubble${mine ? ' chat-bubble-mine' : ' rag-bubble-assistant'}`}>
                      {!mine && <span className="rag-role-label">Lecture assistant</span>}
                      <p className="rag-message-text" dir="auto">{message.text}</p>
                      {!mine && message.citations.length > 0 && (
                        <span className="rag-citations" aria-label="Sources">
                          {message.citations.map((citation) => (
                            <Link
                              key={citation.chunkId}
                              className="rag-citation-chip"
                              to={`/courses/${courseId}/lectures/${citation.lectureId}?t=${Math.floor(citation.startSeconds)}`}
                              title={`Open “${citation.lectureTitle}” at ${formatClock(citation.startSeconds)}`}
                            >
                              ▶ {citation.lectureTitle} · {formatClock(citation.startSeconds)}
                            </Link>
                          ))}
                        </span>
                      )}
                      <small>{formatDateTime(message.createdAt)}</small>
                    </div>
                  </div>
                );
              })
            )}
            {sending && (
              <div className="chat-row" role="status" aria-label="Searching the lectures">
                <div className="chat-bubble rag-bubble-assistant rag-typing">
                  <span className="rag-role-label">Lecture assistant</span>
                  <p className="rag-message-text">Searching the lectures<span className="rag-typing-dots" aria-hidden="true">…</span></p>
                </div>
              </div>
            )}
          </div>
          <form className="chat-compose rag-chat-compose" onSubmit={(e) => void ask(e)}>
            <label className="sr-only" htmlFor="rag-question">Your question about this course</label>
            <textarea
              id="rag-question"
              rows={2}
              dir="auto"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Ask about a lecture… (Enter to send, Shift+Enter for a new line)"
              disabled={sending}
            />
            <button type="submit" className="btn" disabled={sending || !question.trim()}>
              {sending ? 'Asking…' : 'Ask'}
            </button>
          </form>
        </section>
      )}
      <p className="muted small section-gap">
        AI answers can be wrong or incomplete — always check the cited lecture moment before relying on an answer.
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// AI draft questions: shared card for the pool review page and for the
// just-generated drafts shown inline on the lecture manage page.
// ---------------------------------------------------------------------------

interface DraftEditState {
  prompt: string;
  explanation: string;
  points: number;
  topicId: string;
  suggestedTopic: string;
  options: { text: string; isCorrect: boolean }[];
}

export function DraftQuestionCard({
  question,
  courseId,
  lectureTitle,
  topics,
  busy,
  onApprove,
  onReject,
  onSave,
  onAcceptTopic,
}: {
  question: DraftQuestion;
  courseId: string;
  lectureTitle?: string;
  topics?: Dto[];
  busy?: boolean;
  onApprove?: (q: DraftQuestion) => void;
  onReject?: (q: DraftQuestion) => void;
  onSave?: (q: DraftQuestion, edit: DraftEditState) => Promise<boolean>;
  onAcceptTopic?: (q: DraftQuestion) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<DraftEditState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const options = [...question.options].sort((a, b) => a.sortOrder - b.sortOrder);

  const startEdit = () => {
    setEdit({
      prompt: question.prompt,
      explanation: question.explanation ?? '',
      points: question.points,
      topicId: question.topicId ?? '',
      suggestedTopic: question.suggestedTopic ?? '',
      options: options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
    });
    setEditError(null);
    setEditing(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit || !onSave) return;
    const cleaned = edit.options.filter((o) => o.text.trim());
    if (!edit.prompt.trim()) return setEditError('The question prompt cannot be empty.');
    if (cleaned.length < 2) return setEditError('Keep at least two non-empty options.');
    if (cleaned.filter((o) => o.isCorrect).length !== 1) return setEditError('Mark exactly one option as correct.');
    if (!(edit.points > 0)) return setEditError('Points must be greater than zero.');
    setEditError(null);
    const ok = await onSave(question, {
      ...edit,
      prompt: edit.prompt.trim(),
      explanation: edit.explanation.trim(),
      options: cleaned.map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect })),
    });
    if (ok) setEditing(false);
  };

  return (
    <article className="question-card rag-draft-card">
      <p className="tag-row">
        <StatusTag status={question.status} />
        <span className="tag">AI generated</span>
        <span className="muted small">{plural(question.points, 'point')} · {formatDateTime(question.createdAt)}</span>
      </p>

      {editing && edit ? (
        <form className="form-stack" onSubmit={(e) => void save(e)}>
          <Notice error={editError} />
          <Field label="Question prompt">
            <textarea rows={3} required dir="auto" value={edit.prompt} onChange={(e) => setEdit({ ...edit, prompt: e.target.value })} />
          </Field>
          <div className="stack">
            <span className="field-label">Options — select the correct one</span>
            {edit.options.map((option, oi) => (
              <div key={oi} className="option-editor-row">
                <label className="check">
                  <input
                    type="radio"
                    name={`pool-correct-${question.id}`}
                    checked={option.isCorrect}
                    onChange={() => setEdit({ ...edit, options: edit.options.map((o, j) => ({ ...o, isCorrect: j === oi })) })}
                    aria-label={`Mark option ${oi + 1} correct`}
                  />
                  Correct
                </label>
                <input
                  dir="auto"
                  value={option.text}
                  onChange={(e) => setEdit({ ...edit, options: edit.options.map((o, j) => (j === oi ? { ...o, text: e.target.value } : o)) })}
                  placeholder={`Option ${oi + 1}`}
                  aria-label={`Option ${oi + 1} text`}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-small"
                  disabled={edit.options.length <= 2}
                  onClick={() => setEdit({ ...edit, options: edit.options.filter((_, j) => j !== oi) })}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-outline btn-small"
              onClick={() => setEdit({ ...edit, options: [...edit.options, { text: '', isCorrect: false }] })}
            >
              Add option
            </button>
          </div>
          <Field label="Explanation (shown to students after answering)">
            <textarea rows={2} dir="auto" value={edit.explanation} onChange={(e) => setEdit({ ...edit, explanation: e.target.value })} />
          </Field>
          <div className="form-grid">
            <Field label="Points">
              <input type="number" min={0.5} step="0.5" value={edit.points} onChange={(e) => setEdit({ ...edit, points: Number(e.target.value) })} />
            </Field>
            <Field label="Suggested topic (AI)" hint="Accept it from the card, or edit the name here.">
              <input dir="auto" value={edit.suggestedTopic} disabled={Boolean(edit.topicId)}
                onChange={(e) => setEdit({ ...edit, suggestedTopic: e.target.value })}
                placeholder="No suggestion" />
            </Field>
            {topics && topics.length > 0 && (
              <Field label="Topic">
                <select value={edit.topicId} onChange={(e) => setEdit({ ...edit, topicId: e.target.value })}>
                  <option value="">No topic</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-small" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
            <button type="button" className="btn btn-outline btn-small" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <h3 className="rag-message-text" dir="auto">{question.prompt}</h3>
          {question.suggestedTopic && !question.topicId && (
            <p className="rag-suggested-topic">
              <span className="tag tag-blue">AI topic: <span dir="auto">{question.suggestedTopic}</span></span>
              {onAcceptTopic && (
                <button type="button" className="btn btn-outline btn-small" disabled={busy}
                  onClick={() => onAcceptTopic(question)}>
                  Accept topic
                </button>
              )}
              <span className="muted small">or edit it via Edit.</span>
            </p>
          )}
          <ul className="answer-options">
            {options.map((option) => (
              <li key={option.id} className={option.isCorrect ? 'is-correct' : ''}>
                <span className="rag-message-text" dir="auto">{option.text}</span>
                {option.isCorrect && <span className="tag tag-success">Correct</span>}
              </li>
            ))}
          </ul>
          {question.explanation && (
            <p className="muted rag-message-text" dir="auto"><strong>Explanation:</strong> {question.explanation}</p>
          )}
          {question.lectureId && question.sourceStartSeconds !== null && (
            <p className="muted small">
              Source:{' '}
              <Link to={`/courses/${courseId}/lectures/${question.lectureId}?t=${Math.floor(question.sourceStartSeconds)}`}>
                {lectureTitle ?? 'Lecture'} · {formatClock(question.sourceStartSeconds)}
                {question.sourceEndSeconds !== null && question.sourceEndSeconds > question.sourceStartSeconds
                  ? `–${formatClock(question.sourceEndSeconds)}`
                  : ''}
              </Link>
            </p>
          )}
          {(onApprove || onReject || onSave) && (
            <div className="form-actions">
              {onApprove && question.status !== 'Approved' && (
                <button type="button" className="btn btn-small" disabled={busy} onClick={() => onApprove(question)}>
                  {busy ? 'Working…' : 'Approve'}
                </button>
              )}
              {onSave && (
                <button type="button" className="btn btn-outline btn-small" disabled={busy} onClick={startEdit}>
                  Edit
                </button>
              )}
              {onReject && question.status !== 'Rejected' && (
                <button type="button" className="btn btn-outline btn-small btn-danger-outline" disabled={busy} onClick={() => onReject(question)}>
                  Reject
                </button>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Teacher question pool review: /teacher/courses/:id/question-pool
// ---------------------------------------------------------------------------

const POOL_FILTERS: { value: '' | DraftQuestionStatus; label: string }[] = [
  { value: 'Draft', label: 'Drafts to review' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: '', label: 'All' },
];

export function QuestionPoolPage() {
  const { id: courseId } = useParams();
  const [status, setStatus] = useState<'' | DraftQuestionStatus>('Draft');
  const [busyId, setBusyId] = useState<string | null>(null);
  const action = useAction();

  const state = useAsync(async () => {
    const [course, questions, lectures, topics] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      get<DraftQuestion[]>(`/courses/${courseId}/question-pool${query({ status: status || undefined })}`),
      get<Dto[]>(`/courses/${courseId}/lectures`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseId}/topics`).then(asArray).catch(() => []),
    ]);
    return { course, questions: Array.isArray(questions) ? questions : [], lectures, topics };
  }, [courseId, status]);

  const lectureTitle = (lectureId: string | null) =>
    state.data?.lectures.find((l) => String(l.id) === String(lectureId))?.title as string | undefined;

  const mutate = (q: DraftQuestion, run: () => Promise<unknown>, notice: string) => {
    setBusyId(q.id);
    void action
      .run(async () => {
        await run();
        state.reload();
      }, notice)
      .finally(() => setBusyId(null));
  };

  const saveEdit = async (q: DraftQuestion, edit: DraftEditState): Promise<boolean> => {
    setBusyId(q.id);
    const ok = await action.run(async () => {
      await put<DraftQuestion>(`/courses/${courseId}/question-pool/${q.id}`, {
        prompt: edit.prompt,
        explanation: edit.explanation,
        points: edit.points,
        topicId: edit.topicId || null,
        suggestedTopic: edit.suggestedTopic.trim() || null,
        options: edit.options,
      });
      state.reload();
    }, 'Question updated.');
    setBusyId(null);
    return ok;
  };

  return (
    <>
      <PageHeader
        backTo={`/teacher/courses/${courseId}/manage`}
        backLabel="Back to course"
        eyebrow={state.data?.course?.title ?? 'Course'}
        title="AI question pool"
        description="Questions the AI drafted from your lectures. Approve the good ones, edit the fixable ones, reject the rest — only approved questions can be used for students."
      />
      <div className="segmented" role="group" aria-label="Filter questions by status">
        {POOL_FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            className={status === filter.value ? 'active' : ''}
            aria-pressed={status === filter.value}
            onClick={() => setStatus(filter.value)}
          >
            {filter.label}
          </button>
        ))}
      </div>
      <Notice error={action.error} notice={action.notice} />
      {state.data && <AssembleQuizPanel courseId={courseId!} lectures={state.data.lectures} />}
      {state.loading ? (
        <Loading label="Loading question pool…" />
      ) : state.error ? (
        <ErrorBox message={state.error} onRetry={state.reload} />
      ) : state.data && state.data.questions.length ? (
        <div className="stack">
          {state.data.questions.map((question) => (
            <DraftQuestionCard
              key={question.id}
              question={question}
              courseId={courseId!}
              lectureTitle={lectureTitle(question.lectureId)}
              topics={state.data?.topics}
              busy={busyId === question.id}
              onApprove={(q) => mutate(q, () => post(`/courses/${courseId}/question-pool/${q.id}/approve`, {}), 'Question approved.')}
              onReject={(q) => mutate(q, () => post(`/courses/${courseId}/question-pool/${q.id}/reject`, {}), 'Question rejected.')}
              onSave={saveEdit}
              onAcceptTopic={(q) => mutate(q, () => post(`/courses/${courseId}/question-pool/${q.id}/accept-topic`, {}), 'Topic accepted and linked.')}
            />
          ))}
        </div>
      ) : (
        <Empty title={status === 'Draft' ? 'No drafts waiting for review' : 'No questions here yet'} icon="?">
          <p className="muted">
            Open a transcribed, indexed lecture and use “Generate quiz with AI” — drafts land here for your approval.
          </p>
          <Link className="btn" to={`/teacher/courses/${courseId}/manage`}>Back to course lectures</Link>
        </Empty>
      )}
    </>
  );
}


// One-click quiz assembly from approved pool questions.
function AssembleQuizPanel({ courseId, lectures }: { courseId: string; lectures: Dto[] }) {
  const action = useAction();
  const [title, setTitle] = useState('');
  const [count, setCount] = useState(10);
  const [topic, setTopic] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [created, setCreated] = useState<{ quizId: string; questionCount: number } | null>(null);
  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  return (
    <section className="card card-body section-gap" aria-labelledby="assemble-heading">
      <h2 id="assemble-heading">Create quiz with AI</h2>
      <p className="muted">
        Pick lectures (and optionally a topic) and the system assembles a draft quiz from
        <strong> approved </strong> pool questions in one click. You can edit it afterwards.
        If there are not enough approved questions, it tells you instead of using drafts.
      </p>
      <Notice error={action.error} notice={action.notice} />
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          setCreated(null);
          void action.run(async () => {
            const result = await post<{ quizId: string; questionCount: number }>(
              `/courses/${courseId}/assemble-quiz`,
              {
                title: title.trim(),
                lectureIds: picked,
                count: Math.max(1, Math.min(50, Math.floor(count) || 1)),
                ...(topic.trim() ? { topic: topic.trim() } : {}),
              },
            );
            setCreated(result);
          }, 'Quiz assembled as a draft — open it to review and publish.');
        }}
      >
        <div className="form-grid">
          <Field label="Quiz title">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Week 3 check" />
          </Field>
          <Field label="Questions" hint="Approved questions needed.">
            <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </Field>
          <Field label="Topic (optional)" hint="Matches accepted or AI-suggested topics.">
            <input dir="auto" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Newton's second law" />
          </Field>
        </div>
        <div className="stack">
          <span className="field-label">Lectures</span>
          <div className="rag-assemble-lectures">
            {lectures.length ? lectures.map((lecture) => (
              <label key={lecture.id} className="check">
                <input type="checkbox" checked={picked.includes(String(lecture.id))}
                  onChange={() => toggle(String(lecture.id))} />
                <span dir="auto">{lecture.title}</span>
              </label>
            )) : <span className="muted small">No lectures in this course yet.</span>}
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn" disabled={action.busy || !title.trim() || picked.length === 0}>
            {action.busy ? 'Assembling…' : 'Create quiz with AI'}
          </button>
          {created && (
            <Link className="btn btn-outline" to={`/teacher/quizzes/${created.quizId}/edit`}>
              Open assembled quiz ({created.questionCount} questions)
            </Link>
          )}
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Teacher lecture manage: indexing status + reindex + AI quiz generation.
// ---------------------------------------------------------------------------

export function LectureAiPanel({
  courseId,
  lectureId,
  initialStatus,
  initialError,
}: {
  courseId: string;
  lectureId: string;
  initialStatus?: string | null;
  initialError?: string | null;
}) {
  const action = useAction();
  const [indexing, setIndexing] = useState<LectureIndexing | null>(
    initialStatus
      ? {
          lectureId,
          status: initialStatus as IndexingStatus,
          error: initialError ?? null,
          chunkCount: 0,
          readyChunkCount: 0,
          autoPoolStatus: 'None',
          autoPoolError: null,
          poolQuestionCount: 0,
        }
      : null,
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const [count, setCount] = useState(5);
  const [topic, setTopic] = useState('');
  const [generated, setGenerated] = useState<DraftQuestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const refresh = async () => {
    try {
      const data = await get<LectureIndexing>(`/courses/${courseId}/lectures/${lectureId}/indexing`);
      setIndexing(data);
      setLoadFailed(false);
      return data;
    } catch {
      setLoadFailed(true);
      return null;
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lectureId]);

  // Poll while indexing is in flight (initial load or after a manual
  // reindex). Each refresh replaces the state object, which re-arms this.
  useEffect(() => {
    if (!generating) return;
    setElapsed(0);
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [generating]);

  useEffect(() => {
    if (!indexing || (indexing.status !== 'Pending' && indexing.status !== 'Indexing'
        && indexing.autoPoolStatus !== 'Generating')) return;
    const timer = window.setTimeout(() => void refresh(), 4000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexing]);

  const status = indexing?.status;
  const ready = status === 'Ready';

  return (
    <section className="card card-body section-gap" aria-labelledby="lecture-ai-heading">
      <div className="section-heading">
        <div>
          <h2 id="lecture-ai-heading">AI indexing &amp; quiz generation</h2>
          <p className="muted">
            Indexing makes this lecture searchable for student lecture chat and AI quiz drafts.
          </p>
        </div>
        <Link className="btn btn-outline btn-small" to={`/teacher/courses/${courseId}/question-pool`}>
          Review question pool
        </Link>
      </div>
      <Notice error={action.error} notice={action.notice} />
      <p className="rag-indexing-line">
        <span>Search index:</span>
        {indexing ? indexingTag(indexing.status) : <span className="muted">checking…</span>}
        {indexing && indexing.chunkCount > 0 && (
          <span className="muted small">
            {indexing.readyChunkCount} of {plural(indexing.chunkCount, 'chunk')} ready
          </span>
        )}
        {(status === 'Pending' || status === 'Indexing') && (
          <span className="muted small">processing automatically, this updates itself.</span>
        )}
        {(status === 'Failed' || status === 'Ready') && (
          <button
            type="button"
            className="btn btn-outline btn-small"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                const data = await post<LectureIndexing>(`/courses/${courseId}/lectures/${lectureId}/reindex`, {});
                setIndexing(data);
              }, 'Reindexing queued.')
            }
          >
            {status === 'Failed' ? 'Retry indexing' : 'Reindex'}
          </button>
        )}
      </p>
      {status === 'Failed' && indexing?.error && (
        <p className="alert alert-error" role="alert">Indexing failed: {indexing.error}</p>
      )}
      {loadFailed && !indexing && (
        <p className="muted small">
          Could not load the indexing status.{' '}
          <button type="button" className="link-button" onClick={() => void refresh()}>Try again</button>
        </p>
      )}
      {status === 'None' && (
        <p className="muted small">Indexing starts automatically once the lecture has a transcript.</p>
      )}
      {ready && indexing && (
        <p className="muted small" role="status">
          {indexing.autoPoolStatus === 'Generating'
            ? 'AI is drafting questions for the pool automatically…'
            : indexing.autoPoolStatus === 'Ready'
              ? `Question pool: ${plural(indexing.poolQuestionCount, 'AI question')} drafted automatically — review and approve them in the pool.`
              : indexing.autoPoolStatus === 'Failed'
                ? `Automatic question drafting failed${indexing.autoPoolError ? `: ${indexing.autoPoolError}` : '.'} You can generate manually below.`
                : 'Questions will be drafted automatically once indexing finishes.'}
        </p>
      )}

      <form
        className="inline-form rag-generate-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (generating) return;
          setGenerating(true);
          void action.run(async () => {
            const drafts = await post<DraftQuestion[]>(`/courses/${courseId}/lectures/${lectureId}/generate-quiz`, {
              count: Math.max(1, Math.min(20, Math.floor(count) || 1)),
              ...(topic.trim() ? { topic: topic.trim() } : {}),
            });
            setGenerated(Array.isArray(drafts) ? drafts : []);
            void refresh();
          }, 'Draft questions generated — review them below or in the question pool.')
            .finally(() => setGenerating(false));
        }}
      >
        <Field label="Questions" hint="1–20 draft questions.">
          <input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </Field>
        <Field label="Topic focus (optional)" hint="Leave empty to cover the whole lecture.">
          <input dir="auto" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Newton's second law" />
        </Field>
        <button type="submit" className="btn" disabled={generating || action.busy || !ready}>
          {generating ? `Generating… ${elapsed}s` : 'Generate more with AI'}
        </button>
      </form>
      {generating && (
        <div className="rag-progress" role="status" aria-label="Generating questions">
          <div className="rag-progress-track"><div className="rag-progress-bar" /></div>
          <p className="muted small">
            {elapsed < 10 ? 'Reading the lecture chunks…'
              : elapsed < 30 ? 'Writing questions and options…'
              : 'Still working — free-tier models can be slow, and retries add waiting time.'}
            {' '}Elapsed {elapsed}s; this usually takes about 20–60 seconds.
          </p>
        </div>
      )}
      {!ready && status && (
        <p className="muted small">Quiz generation unlocks once indexing is Ready.</p>
      )}

      {generated.length > 0 && (
        <div className="stack section-gap">
          <div className="section-heading">
            <h3>Just generated ({generated.length})</h3>
            <Link className="view-all" to={`/teacher/courses/${courseId}/question-pool`}>
              Approve or edit in the pool →
            </Link>
          </div>
          {generated.map((question) => (
            <DraftQuestionCard key={question.id} question={question} courseId={courseId} />
          ))}
        </div>
      )}
    </section>
  );
}
