import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { downloadFile, fetchBlob, get, post, type Dto } from '../api';
import { Empty, ErrorBox, Field, KpiCard, Loading, Meter, Modal, Notice, PageHeader, StatusTag } from '../components';
import { useAction, useAsync } from '../hooks';
import { asArray, dueLabel, errorMessage, formatDateTime, initials, plural } from '../utils';
import { ConversationList } from './Messages';

function pct(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value)}%` : '—';
}
function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function scoreText(score: unknown, total: unknown): string {
  if (typeof score !== 'number') return '—';
  return typeof total === 'number' ? `${score} / ${total}` : String(score);
}

function FilterBar({
  search, onSearch, course, onCourse, courses, status, onStatus, placeholder,
}: {
  search: string; onSearch: (v: string) => void;
  course: string; onCourse: (v: string) => void; courses: string[];
  status: string; onStatus: (v: string) => void; placeholder: string;
}) {
  return (
    <div className="filter-bar card">
      <Field label="Search">
        <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} />
      </Field>
      <Field label="Course">
        <select value={course} onChange={(e) => onCourse(e.target.value)}>
          <option value="">All courses</option>
          {courses.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Status">
        <select value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="Published">Published</option>
          <option value="Draft">Draft</option>
        </select>
      </Field>
    </div>
  );
}


function AddToCourseButton({ kind }: { kind: 'quiz' | 'assignment' }) {
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState('');
  const navigate = useNavigate();
  const state = useAsync(
    () => open ? get<Dto[]>('/teachers/me/courses').then(asArray) : Promise.resolve([]),
    [open],
  );
  const courses = state.data ?? [];
  const label = kind === 'quiz' ? 'Add quiz' : 'Add assignment';
  return (
    <>
      <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>+ {label}</button>
      {open && (
        <Modal title={label} description="Choose which course this belongs to first." onClose={() => setOpen(false)}>
          {state.loading ? <Loading label="Loading your courses…" /> : state.error ? (
            <ErrorBox message={state.error} onRetry={state.reload} />
          ) : courses.length ? (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!courseId) return;
                setOpen(false);
                navigate(kind === 'quiz'
                  ? `/teacher/courses/${courseId}/quizzes/new`
                  : `/teacher/courses/${courseId}/assignments/new`);
              }}
            >
              <Field label="Course">
                <select required autoFocus value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">Choose a course…</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.title}{course.status ? ` · ${course.status}` : ''}</option>
                  ))}
                </select>
              </Field>
              <div className="form-actions">
                <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="btn" disabled={!courseId}>Continue</button>
              </div>
            </form>
          ) : (
            <Empty title="No courses yet">
              <p className="muted">Create a course first, then add {kind === 'quiz' ? 'quizzes' : 'assignments'} to it.</p>
              <Link className="btn" to="/teacher/courses/new">Add course</Link>
            </Empty>
          )}
        </Modal>
      )}
    </>
  );
}

export function TeacherQuizzesPage() {
  const [search, setSearch] = useState('');
  const [course, setCourse] = useState('');
  const [status, setStatus] = useState('');
  const state = useAsync(() => get<Dto[]>('/teacher/quizzes').then(asArray), []);
  const quizzes = state.data ?? [];
  const courses = useMemo(() => [...new Set(quizzes.map((q) => q.courseTitle).filter(Boolean))].sort(), [quizzes]);
  const filtered = quizzes.filter((q) =>
    (!search || `${q.title} ${q.courseTitle}`.toLowerCase().includes(search.toLowerCase())) &&
    (!course || q.courseTitle === course) &&
    (!status || q.status === status));

  if (state.loading) return <Loading label="Loading quizzes…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  return (
    <>
      <PageHeader eyebrow="Teaching" title="Quizzes" description="Every quiz across your courses. Open one to see analytics and student attempts." actions={<AddToCourseButton kind="quiz" />} />
      <FilterBar search={search} onSearch={setSearch} course={course} onCourse={setCourse} courses={courses} status={status} onStatus={setStatus} placeholder="Search quiz or course" />
      {filtered.length ? (
        <div className="work-list">
          {filtered.map((quiz) => (
            <Link key={quiz.id} className="work-row card" to={`/teacher/quizzes/${quiz.id}`}>
              <span className="work-icon work-icon-quiz" aria-hidden="true">?</span>
              <span className="work-main">
                <span className="work-title-row"><strong>{quiz.title}</strong><StatusTag status={quiz.status} /></span>
                <small>{quiz.courseTitle} · {plural(num(quiz.questionCount), 'question')} · {quiz.totalPoints ?? '—'} points · {quiz.durationMinutes ?? '—'} min</small>
                <small className={`due-label due-${dueLabel(quiz.dueAt).urgency}`}>{dueLabel(quiz.dueAt).text}</small>
              </span>
              <span className="work-stats">
                <span><strong>{num(quiz.submittedCount)}</strong><small>submitted</small></span>
                <span><strong>{num(quiz.attemptCount)}</strong><small>attempts</small></span>
                <span><strong>{pct(quiz.averagePercent)}</strong><small>average</small></span>
              </span>
              <span className="task-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      ) : (
        <Empty title={quizzes.length ? 'No quizzes match these filters' : 'No quizzes yet'}>
          <p className="muted">{quizzes.length ? 'Try a different search, course, or status.' : 'Use Add quiz and choose a course to create your first quiz.'}</p>
          <AddToCourseButton kind="quiz" />
        </Empty>
      )}
    </>
  );
}

export function TeacherQuizAnalyticsPage() {
  const { id } = useParams();
  const state = useAsync(() => get<Dto>(`/teacher/quizzes/${id}/analytics`), [id]);
  if (state.loading) return <Loading label="Loading quiz analytics…" />;
  if (state.error || !state.data) return <ErrorBox message={state.error ?? 'Quiz not found.'} onRetry={state.reload} />;
  const data = state.data;
  const quiz = data.quiz ?? {};
  const distribution = asArray(data.distribution);
  const maxDist = Math.max(1, ...distribution.map((d) => num(d.count)));
  const questions = asArray(data.questions);
  const hardest = [...questions].filter((q) => typeof q.correctPercent === 'number').sort((a, b) => a.correctPercent - b.correctPercent).slice(0, 3);
  const students = asArray(data.students);

  return (
    <>
      <PageHeader
        backTo="/teacher/quizzes" backLabel="All quizzes"
        eyebrow={quiz.courseTitle ? `${quiz.courseTitle} · Quiz analytics` : 'Quiz analytics'}
        title={quiz.title ?? 'Quiz'}
        description={`${plural(num(quiz.questionCount), 'question')} · ${quiz.totalPoints ?? '—'} points · ${quiz.durationMinutes ?? '—'} minutes${quiz.dueAt ? ` · ${dueLabel(quiz.dueAt).text}` : ''}`}
        actions={<><StatusTag status={quiz.status} /><Link className="btn btn-outline" to={`/teacher/quizzes/${id}/edit`}>Edit quiz</Link></>}
      />

      <section className="kpi-grid" aria-label="Quiz summary">
        <KpiCard label="Completion" value={pct(data.completionPercent)} hint={`${num(data.submittedCount)} of ${num(data.enrolledCount)} enrolled submitted`} tone="blue" />
        <KpiCard label="Average" value={pct(data.averagePercent)} hint={typeof data.averageScore === 'number' ? `${data.averageScore} points average` : 'No submissions yet'} />
        <KpiCard label="Median" value={pct(data.medianPercent)} hint="Middle submitted score" />
        <KpiCard label="Highest / lowest" value={`${pct(data.highestPercent)} / ${pct(data.lowestPercent)}`} hint={`${num(data.attemptCount)} attempts started`} />
      </section>

      <div className="analytics-grid">
        <section className="panel-card" aria-labelledby="dist-heading">
          <h2 id="dist-heading">Score distribution</h2>
          <p className="muted">Submitted attempts by score band.</p>
          {distribution.length && distribution.some((d) => num(d.count) > 0) ? (
            <div className="dist-chart">
              {distribution.map((band) => (
                <div key={band.label} className="dist-row">
                  <span className="dist-label">{band.label}</span>
                  <div className="dist-track"><div className="dist-fill" style={{ width: `${(num(band.count) / maxDist) * 100}%` }} /></div>
                  <strong>{num(band.count)}</strong>
                </div>
              ))}
            </div>
          ) : <p className="muted">No submitted attempts yet, so there is no distribution to show.</p>}
        </section>

        <section className="panel-card" aria-labelledby="hard-heading">
          <h2 id="hard-heading">Hardest questions</h2>
          <p className="muted">Lowest correct rate first — reteach these topics.</p>
          {hardest.length ? (
            <ol className="hard-list">
              {hardest.map((q) => (
                <li key={q.questionId}>
                  <div><strong>{q.prompt}</strong>{q.topicName && <small>{q.topicName}</small>}</div>
                  <Meter percent={q.correctPercent} label={`${Math.round(q.correctPercent)}% correct`} />
                </li>
              ))}
            </ol>
          ) : <p className="muted">Question difficulty appears after students submit.</p>}
        </section>
      </div>

      <section className="panel-card section-gap" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Question breakdown</h2>
        {questions.length ? (
          <div className="question-breakdown">
            {questions.map((q, i) => (
              <article key={q.questionId ?? i} className="breakdown-item">
                <div className="breakdown-head">
                  <div>
                    <strong>{i + 1}. {q.prompt}</strong>
                    <small>{q.topicName ? `${q.topicName} · ` : ''}{q.points} points · {num(q.correctCount)} of {num(q.answeredCount)} correct</small>
                  </div>
                  <Meter percent={q.correctPercent} />
                </div>
                <ul className="option-dist">
                  {asArray(q.options).map((option) => (
                    <li key={option.id} className={option.isCorrect ? 'option-correct' : ''}>
                      <span className="option-dist-text">{option.text}{option.isCorrect && <span className="tag tag-success">Correct</span>}</span>
                      <span className="option-dist-bar"><span style={{ width: `${Math.max(0, Math.min(100, num(option.selectedPercent)))}%` }} /></span>
                      <span className="option-dist-count">{num(option.selectedCount)} · {pct(option.selectedPercent)}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : <p className="muted">No questions in this quiz.</p>}
      </section>

      <section className="panel-card section-gap" aria-labelledby="students-heading">
        <div className="section-heading"><h2 id="students-heading">Students</h2><span className="tag tag-gray">{plural(students.length, 'attempt')}</span></div>
        {students.length ? (
          <div className="table-wrap">
            <table className="table data-table">
              <thead><tr><th>Student</th><th>Group</th><th>Status</th><th>Submitted</th><th>Score</th><th aria-label="Open" /></tr></thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.attemptId}>
                    <td><Link className="table-link" to={`/teacher/quizzes/${id}/attempts/${student.attemptId}`}><span className="mini-avatar" aria-hidden="true">{initials(student.studentName)}</span><span><strong>{student.studentName}</strong><small>{student.studentEmail}</small></span></Link></td>
                    <td>{student.groupName ?? '—'}</td>
                    <td><StatusTag status={student.status} /></td>
                    <td>{student.submittedAt ? formatDateTime(student.submittedAt) : '—'}</td>
                    <td><strong>{scoreText(student.score, student.totalPoints)}</strong>{typeof student.percent === 'number' && <small className="block muted">{pct(student.percent)}</small>}</td>
                    <td><Link to={`/teacher/quizzes/${id}/attempts/${student.attemptId}`} aria-label={`Open ${student.studentName}'s attempt`}>→</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">No student has started this quiz yet.</p>}
      </section>
    </>
  );
}

export function TeacherAttemptPage() {
  const { id, attemptId } = useParams();
  const state = useAsync(() => get<Dto>(`/attempts/${attemptId}`), [attemptId]);
  if (state.loading) return <Loading label="Loading attempt…" />;
  if (state.error || !state.data) return <ErrorBox message={state.error ?? 'Attempt not found.'} onRetry={state.reload} />;
  const attempt = state.data;
  const answers = asArray(attempt.answers);
  const percent = typeof attempt.score === 'number' && num(attempt.totalPoints) > 0 ? (attempt.score / attempt.totalPoints) * 100 : null;
  return (
    <section className="page-narrow">
      <PageHeader
        backTo={`/teacher/quizzes/${id}`} backLabel="Back to quiz analytics"
        eyebrow={attempt.courseTitle ? `${attempt.courseTitle} · ${attempt.quizTitle ?? 'Quiz'}` : 'Quiz attempt'}
        title={attempt.studentName ?? 'Student attempt'}
        description={`${attempt.studentEmail ?? ''}${attempt.submittedAt ? ` · Submitted ${formatDateTime(attempt.submittedAt)}` : ''}`}
        actions={<StatusTag status={attempt.status} />}
      />
      <section className="kpi-grid kpi-grid-3" aria-label="Attempt summary">
        <KpiCard label="Score" value={scoreText(attempt.score, attempt.totalPoints)} tone="blue" />
        <KpiCard label="Percent" value={pct(percent)} />
        <KpiCard label="Correct" value={`${answers.filter((a) => a.isCorrect).length} / ${answers.length}`} hint="Auto-graded multiple choice" />
      </section>
      {attempt.feedback && <p className="alert alert-info"><strong>Feedback:</strong> {attempt.feedback}</p>}
      <div className="stack">
        {answers.map((answer, i) => (
          <article key={answer.id ?? i} className={`card question-card ${answer.isCorrect ? 'answer-correct' : 'answer-wrong'}`}>
            <p className="tag-row">
              <span className="tag">Question {i + 1}</span>
              {answer.topicName && <span className="tag tag-gray">{answer.topicName}</span>}
              <span className={`tag ${answer.isCorrect ? 'tag-success' : 'tag-danger'}`}>{answer.isCorrect ? 'Correct' : 'Incorrect'}</span>
              <span className="muted">{answer.awardedPoints ?? 0} / {answer.points} points</span>
            </p>
            <p className="question-prompt">{answer.prompt}</p>
            <ul className="answer-options">
              {asArray(answer.options).map((option) => {
                const selected = option.id === answer.selectedOptionId;
                return (
                  <li key={option.id} className={`${option.isCorrect ? 'is-correct' : ''}${selected ? ' is-selected' : ''}`}>
                    <span>{option.text}</span>
                    {selected && <span className="tag tag-blue">Student chose</span>}
                    {option.isCorrect && <span className="tag tag-success">Correct answer</span>}
                  </li>
                );
              })}
            </ul>
            {!answer.selectedOptionId && !answer.textAnswer && <p className="muted">Not answered.</p>}
            {answer.textAnswer && <p className="submission-answer">{answer.textAnswer}</p>}
            {answer.explanation && <p className="muted"><strong>Explanation:</strong> {answer.explanation}</p>}
          </article>
        ))}
        {!answers.length && <Empty title="No answers in this attempt" />}
      </div>
    </section>
  );
}

export function TeacherAssignmentsPage() {
  const [search, setSearch] = useState('');
  const [course, setCourse] = useState('');
  const [status, setStatus] = useState('');
  const state = useAsync(() => get<Dto[]>('/teacher/assignments').then(asArray), []);
  const assignments = state.data ?? [];
  const courses = useMemo(() => [...new Set(assignments.map((a) => a.courseTitle).filter(Boolean))].sort(), [assignments]);
  const filtered = assignments.filter((a) =>
    (!search || `${a.title} ${a.courseTitle}`.toLowerCase().includes(search.toLowerCase())) &&
    (!course || a.courseTitle === course) &&
    (!status || a.status === status));

  if (state.loading) return <Loading label="Loading assignments…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  return (
    <>
      <PageHeader eyebrow="Teaching" title="Assignments" description="Every assignment across your courses. Open one to review submissions and grade." actions={<AddToCourseButton kind="assignment" />} />
      <FilterBar search={search} onSearch={setSearch} course={course} onCourse={setCourse} courses={courses} status={status} onStatus={setStatus} placeholder="Search assignment or course" />
      {filtered.length ? (
        <div className="work-list">
          {filtered.map((assignment) => {
            const waiting = Math.max(0, num(assignment.submittedCount) - num(assignment.gradedCount));
            return (
              <Link key={assignment.id} className="work-row card" to={`/teacher/assignments/${assignment.id}`}>
                <span className="work-icon work-icon-assignment" aria-hidden="true">✓</span>
                <span className="work-main">
                  <span className="work-title-row"><strong>{assignment.title}</strong><StatusTag status={assignment.status} />{waiting > 0 && <span className="tag tag-warn">{waiting} to grade</span>}</span>
                  <small>{assignment.courseTitle} · {assignment.maxPoints ?? '—'} points</small>
                  <small className={`due-label due-${dueLabel(assignment.dueAt).urgency}`}>{dueLabel(assignment.dueAt).text}</small>
                </span>
                <span className="work-stats">
                  <span><strong>{num(assignment.submittedCount)}/{num(assignment.enrolledCount)}</strong><small>submitted</small></span>
                  <span><strong>{num(assignment.gradedCount)}</strong><small>graded</small></span>
                </span>
                <span className="task-arrow" aria-hidden="true">→</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty title={assignments.length ? 'No assignments match these filters' : 'No assignments yet'}>
          <p className="muted">{assignments.length ? 'Try a different search, course, or status.' : 'Use Add assignment and choose a course to create your first assignment.'}</p>
          <AddToCourseButton kind="assignment" />
        </Empty>
      )}
    </>
  );
}

export function TeacherAssignmentDetailPage() {
  const { id } = useParams();
  const state = useAsync(() => get<Dto>(`/teacher/assignments/${id}`), [id]);
  if (state.loading) return <Loading label="Loading assignment…" />;
  if (state.error || !state.data) return <ErrorBox message={state.error ?? 'Assignment not found.'} onRetry={state.reload} />;
  const data = state.data;
  const assignment = data.assignment ?? {};
  const submissions = asArray(data.submissions);
  const waiting = Math.max(0, num(data.submittedCount) - num(data.gradedCount));
  const completion = num(data.enrolledCount) ? (num(data.submittedCount) / num(data.enrolledCount)) * 100 : null;
  return (
    <>
      <PageHeader
        backTo="/teacher/assignments" backLabel="All assignments"
        eyebrow={assignment.courseTitle ? `${assignment.courseTitle} · Assignment` : 'Assignment'}
        title={assignment.title ?? 'Assignment'}
        description={`${dueLabel(assignment.dueAt).text} · Max score ${assignment.maxPoints ?? '—'}`}
        actions={<StatusTag status={assignment.status} />}
      />
      {assignment.instructions && (
        <section className="panel-card"><h2>Instructions</h2><p>{assignment.instructions}</p></section>
      )}
      <section className="kpi-grid section-gap" aria-label="Assignment summary">
        <KpiCard label="Submitted" value={`${num(data.submittedCount)} / ${num(data.enrolledCount)}`} hint="Enrolled students" tone="blue" />
        <KpiCard label="Completion" value={pct(completion)} />
        <KpiCard label="Graded" value={num(data.gradedCount)} />
        <KpiCard label="Waiting to grade" value={waiting} tone={waiting ? 'amber' : 'green'} hint={waiting ? 'Open a submission to grade it' : 'All caught up'} />
      </section>
      <section className="panel-card section-gap" aria-labelledby="subs-heading">
        <div className="section-heading"><h2 id="subs-heading">Submissions</h2><span className="tag tag-gray">{plural(submissions.length, 'submission')}</span></div>
        {submissions.length ? (
          <div className="table-wrap">
            <table className="table data-table">
              <thead><tr><th>Student</th><th>Group</th><th>Submitted</th><th>Status</th><th>Score</th><th aria-label="Open" /></tr></thead>
              <tbody>
                {submissions.map((sub) => (
                  <tr key={sub.id}>
                    <td><Link className="table-link" to={`/teacher/assignments/${id}/submissions/${sub.id}`}><span className="mini-avatar" aria-hidden="true">{initials(sub.studentName)}</span><span><strong>{sub.studentName}</strong><small>{sub.studentEmail}</small></span></Link></td>
                    <td>{sub.groupName ?? '—'}</td>
                    <td>{sub.submittedAt ? formatDateTime(sub.submittedAt) : '—'}{sub.isLate && <span className="tag tag-warn table-tag">Late</span>}</td>
                    <td><StatusTag status={sub.status} /></td>
                    <td><strong>{scoreText(sub.score, sub.maxPoints ?? assignment.maxPoints)}</strong></td>
                    <td><Link to={`/teacher/assignments/${id}/submissions/${sub.id}`} aria-label={`Open ${sub.studentName}'s submission`}>→</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">No submissions yet. Students will appear here as they submit.</p>}
      </section>
    </>
  );
}


const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'xml', 'html', 'css', 'js', 'jsx', 'ts', 'tsx',
  'cs', 'java', 'py', 'c', 'cpp', 'h', 'hpp', 'sql', 'sh', 'yml', 'yaml', 'log',
]);

function SubmissionPreview({ submission }: { submission: Dto }) {
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fileName = String(submission.fileName ?? 'submission');
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const contentType = String(submission.contentType ?? '').toLowerCase();
  const kind = extension === 'pdf' || contentType === 'application/pdf' ? 'pdf'
    : contentType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension) ? 'image'
    : extension === 'docx' ? 'docx'
    : contentType.startsWith('text/') || TEXT_EXTENSIONS.has(extension) ? 'text'
    : 'unsupported';

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setText(null);
    setUrl(null);
    if (kind === 'unsupported' || !submission.id) {
      setLoading(false);
      return;
    }
    fetchBlob(`/submissions/${submission.id}/download`)
      .then(async (blob) => {
        if (cancelled) return;
        if (kind === 'pdf' || kind === 'image') {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        } else if (kind === 'docx') {
          const mammoth = await import('mammoth');
          const result = await mammoth.extractRawText({ arrayBuffer: await blob.arrayBuffer() });
          if (!cancelled) setText(result.value || 'This document contains no readable text.');
        } else {
          const value = await blob.text();
          if (!cancelled) setText(value.slice(0, 200_000));
        }
      })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [submission.id, kind]);

  if (loading) return <Loading label="Loading preview…" />;
  if (error) return <ErrorBox message={`Preview could not be loaded. ${error}`} />;
  if (kind === 'pdf' && url) return <iframe className="submission-preview-frame" src={url} title={`Preview of ${fileName}`} />;
  if (kind === 'image' && url) return <img className="submission-preview-image" src={url} alt={`Submitted image ${fileName}`} />;
  if ((kind === 'text' || kind === 'docx') && text !== null) {
    return <pre className="submission-preview-text" aria-label={`Preview of ${fileName}`}>{text}</pre>;
  }
  return (
    <div className="inline-empty">
      <strong>Preview is not available for this file type.</strong>
      <span>Download the file to open it on your device.</span>
    </div>
  );
}

export function TeacherSubmissionPage() {
  const { id, submissionId } = useParams();
  const action = useAction();
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const state = useAsync(() => get<Dto>(`/teacher/assignments/${id}`), [id]);
  const assignment = state.data?.assignment ?? {};
  const submission = asArray(state.data?.submissions).find((s) => String(s.id) === String(submissionId));

  if (state.loading) return <Loading label="Loading submission…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  if (!submission) return <Empty title="Submission not found"><Link className="btn" to={`/teacher/assignments/${id}`}>Back to assignment</Link></Empty>;
  if (!hydrated) {
    setScore(submission.score ?? '');
    setFeedback(submission.feedback ?? '');
    setHydrated(true);
  }
  const maxPoints = num(submission.maxPoints ?? assignment.maxPoints) || undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const value = Number(score);
      if (!Number.isFinite(value) || value < 0 || (maxPoints && value > maxPoints)) throw new Error(`Enter a score between 0 and ${maxPoints ?? 'the maximum'}.`);
      await post(`/submissions/${submission.id}/grade`, { score: value, feedback });
      state.reload();
    }, 'Submission graded.');
  };

  return (
    <section>
      <PageHeader
        backTo={`/teacher/assignments/${id}`} backLabel="Back to assignment"
        eyebrow={`${assignment.courseTitle ?? 'Course'} · ${assignment.title ?? 'Assignment'}`}
        title={submission.studentName ?? 'Student submission'}
        description={`${submission.studentEmail ?? ''}${submission.groupName ? ` · ${submission.groupName}` : ''}${submission.submittedAt ? ` · Submitted ${formatDateTime(submission.submittedAt)}` : ''}`}
        actions={<><StatusTag status={submission.status} />{submission.isLate && <span className="tag tag-warn">Late</span>}</>}
      />
      <Notice error={action.error} notice={action.notice} />
      <section className="panel-card">
        <div className="section-heading">
          <div>
            <h2>Submitted file</h2>
            <p className="muted">{submission.fileName ?? 'Submission file'}{typeof submission.sizeBytes === 'number' ? ` · ${Math.max(1, Math.round(submission.sizeBytes / 1024))} KB` : ''}</p>
          </div>
          <button type="button" className="btn btn-outline" disabled={action.busy}
            onClick={() => void action.run(() => downloadFile(`/submissions/${submission.id}/download`, submission.fileName ?? 'submission'))}>
            Download file
          </button>
        </div>
        {submission.note && <p className="submission-answer"><strong>Student note:</strong> {submission.note}</p>}
        <SubmissionPreview submission={submission} />
      </section>
      <form onSubmit={submit} className="card card-body form-stack section-gap">
        <h2>Grade</h2>
        <Field label={`Score${maxPoints ? ` (0–${maxPoints})` : ''}`}>
          <input type="number" min={0} max={maxPoints} step="0.5" required value={score} onChange={(e) => setScore(e.target.value)} />
        </Field>
        <Field label="Feedback" hint="The student sees this with their grade.">
          <textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What was good, and what to improve next time…" />
        </Field>
        <div className="form-actions">
          <button type="submit" className="btn" disabled={action.busy}>{action.busy ? 'Saving…' : submission.status === 'Graded' ? 'Update grade' : 'Save grade'}</button>
          <Link className="btn btn-outline" to={`/teacher/assignments/${id}`}>Back to submissions</Link>
        </div>
      </form>
    </section>
  );
}

function inboxHref(item: Dto): string {
  const type = String(item.type ?? '').toLowerCase();
  if (type.includes('help') && item.conversationId) return `/messages/${item.conversationId}`;
  if (item.quizId && item.attemptId) return `/teacher/quizzes/${item.quizId}/attempts/${item.attemptId}`;
  if (item.assignmentId && item.submissionId) return `/teacher/assignments/${item.assignmentId}/submissions/${item.submissionId}`;
  if (item.conversationId) return `/messages/${item.conversationId}`;
  if (item.quizId) return `/teacher/quizzes/${item.quizId}`;
  if (item.assignmentId) return `/teacher/assignments/${item.assignmentId}`;
  if (item.courseId) return `/teacher/courses/${item.courseId}/manage`;
  return '/teacher/inbox';
}
function inboxKind(item: Dto): 'help' | 'submission' | 'other' {
  const type = String(item.type ?? '').toLowerCase();
  if (type.includes('help')) return 'help';
  if (type.includes('submission') || type.includes('attempt') || type.includes('quiz') || type.includes('assignment')) return 'submission';
  return 'other';
}

export function TeacherInboxPage() {
  const [filter, setFilter] = useState<'all' | 'submission' | 'help' | 'unread' | 'chats'>('all');
  const action = useAction();
  const navigate = useNavigate();
  const state = useAsync(async () => {
    const [items, conversations] = await Promise.all([
      get<Dto[]>('/teacher/inbox').then(asArray),
      get<Dto[]>('/conversations').then(asArray).catch(() => []),
    ]);
    return { items, conversations };
  }, []);
  const items = state.data?.items ?? [];
  const conversations = state.data?.conversations ?? [];
  const unread = items.filter((i) => !i.isRead).length;
  const chatUnread = conversations.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
  const filtered = items.filter((item) =>
    filter === 'all' ? true : filter === 'unread' ? !item.isRead : filter === 'chats' ? false : inboxKind(item) === filter);

  if (state.loading) return <Loading label="Loading inbox…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;

  const open = (item: Dto) => {
    void (async () => {
      if (!item.isRead) await post(`/teacher/inbox/${item.id}/read`, {}).catch(() => undefined);
      navigate(inboxHref(item));
    })();
  };

  return (
    <>
      <PageHeader
        eyebrow="Teaching" title="Inbox"
        description={unread || chatUnread ? `${plural(unread + chatUnread, 'unread item')} — submissions, help requests, and student chats.` : 'Submissions, help requests, and student chats appear here.'}
        actions={unread > 0 ? (
          <button type="button" className="btn btn-outline" disabled={action.busy}
            onClick={() => void action.run(async () => { await post('/teacher/inbox/read-all', {}); state.reload(); }, 'All caught up.')}>
            Mark all read
          </button>
        ) : undefined}
      />
      <Notice error={action.error} notice={action.notice} />
      <div className="segmented" role="tablist" aria-label="Inbox filters">
        {([['all', `All (${items.length})`], ['unread', `Unread (${unread})`], ['submission', 'Submissions'], ['help', 'Help requests'], ['chats', `Chats (${conversations.length}${chatUnread ? ` · ${chatUnread} unread` : ''})`]] as const).map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      {filter === 'chats' ? (
        <ConversationList conversations={conversations} />
      ) : filtered.length ? (
        <div className="inbox-list card">
          {filtered.map((item) => {
            const kind = inboxKind(item);
            return (
              <article key={item.id} className={`inbox-item${item.isRead ? '' : ' inbox-unread'}`}>
                <button type="button" className="inbox-main" onClick={() => open(item)}>
                  <span className={`work-icon ${kind === 'help' ? 'work-icon-help' : 'work-icon-assignment'}`} aria-hidden="true">{kind === 'help' ? '?' : '✓'}</span>
                  <span className="inbox-text">
                    <span className="work-title-row">
                      <strong>{item.title ?? (kind === 'help' ? 'Help request' : 'New submission')}</strong>
                      {!item.isRead && <span className="tag tag-blue">Unread</span>}
                      <span className="tag tag-gray">{kind === 'help' ? 'Help' : 'Submission'}</span>
                    </span>
                    <small>
                      {[item.studentName, item.groupName, item.courseTitle].filter(Boolean).join(' · ')}
                      {item.createdAt ? ` · ${formatDateTime(item.createdAt)}` : ''}
                    </small>
                    {item.message && <span className="inbox-message">{item.message}</span>}
                  </span>
                  <span className="task-arrow" aria-hidden="true">→</span>
                </button>
                {!item.isRead && (
                  <button type="button" className="btn btn-outline btn-small" disabled={action.busy}
                    onClick={() => void action.run(async () => { await post(`/teacher/inbox/${item.id}/read`, {}); state.reload(); })}>
                    Mark read
                  </button>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <Empty title={items.length ? 'Nothing in this filter' : 'Inbox zero'}>
          <p className="muted">{items.length ? 'Try another filter.' : 'New submissions and help requests will appear here.'}</p>
        </Empty>
      )}
      {filter === 'all' && conversations.length > 0 && (
        <section className="section-gap" aria-labelledby="teacher-chats-heading">
          <div className="section-heading">
            <div>
              <h2 id="teacher-chats-heading">Student chats</h2>
              <p className="muted">Reply to help conversations here.</p>
            </div>
            {chatUnread > 0 && <span className="tag tag-blue">{plural(chatUnread, 'unread message')}</span>}
          </div>
          <ConversationList conversations={conversations} />
        </section>
      )}
    </>
  );
}
