import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put, type Dto } from '../api';
import { Empty, ErrorBox, Field, Loading, Notice, PageHeader } from '../components';
import { useAction, useAsync } from '../hooks';

const emptyOptions = () => [
  { text: '', isCorrect: true }, { text: '', isCorrect: false },
  { text: '', isCorrect: false }, { text: '', isCorrect: false },
];

function QuestionCard({ q, actions }: { q: Dto; actions?: React.ReactNode }) {
  return (
    <article className="card"><div className="card-body">
      <div className="tag-row">
        <span className="tag tag-blue">{q.difficulty}</span>
        {q.topicName && <span className="tag tag-gray" dir="auto">{q.topicName}</span>}
      </div>
      <p className="muted small-text">
        {[q.status, q.subtopicName, q.detailTag ? `#${q.detailTag}` : '', q.source,
          q.isFake ? 'Fake draft — no real model call' : ''].filter(Boolean).join(' · ')}
      </p>
      <p dir="auto"><strong>{q.prompt}</strong></p>
      <ol>
        {(q.options ?? []).map((o: Dto) => (
          <li key={o.id} dir="auto">{o.text} {o.isCorrect && <span className="muted small-text">(correct)</span>}</li>
        ))}
      </ol>
      {q.explanation && <p dir="auto"><em>Why:</em> {q.explanation}</p>}
      {q.sourceReference && <p dir="auto"><em>Source:</em> {q.sourceReference}</p>}
      {actions && <div className="card-actions">{actions}</div>}
    </div></article>
  );
}

export function QuizPoolPage() {
  const { courseId = '' } = useParams();
  const navigate = useNavigate();
  const action = useAction();
  const [tab, setTab] = useState<'review' | 'approved' | 'builder' | 'topics'>('review');
  const [lectureId, setLectureId] = useState('');
  const [objectives, setObjectives] = useState('');
  const [count, setCount] = useState(5);
  const [genPrompt, setGenPrompt] = useState('');
  const [genMessage, setGenMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<Dto | null>(null);
  const [manual, setManual] = useState({ prompt: '', explanation: '', sourceReference: '', detailTag: '', difficulty: 'Medium', topicId: '' });
  const [manualOptions, setManualOptions] = useState(emptyOptions());
  const [specs, setSpecs] = useState({ title: '', lectureId: '', topicId: '', count: 10, difficulty: '', prompt: '', opensAt: '', closesAt: '', durationMinutes: 30 });
  const [preview, setPreview] = useState<Dto[]>([]);
  const [previewMessage, setPreviewMessage] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState('');
  const [newSubtopic, setNewSubtopic] = useState({ parentId: '', name: '' });
  const [panel, setPanel] = useState<'generate' | 'manual' | null>(null);

  const state = useAsync(async () => {
    const [course, summary, drafts, approved, lectures, topics, proposals] = await Promise.all([
      get(`/courses/${courseId}`),
      get(`/courses/${courseId}/pool/summary`),
      get(`/courses/${courseId}/pool?status=Draft`),
      get(`/courses/${courseId}/pool?status=Approved`),
      get(`/courses/${courseId}/lectures`),
      get(`/courses/${courseId}/topics`),
      get(`/courses/${courseId}/subtopic-proposals`),
    ]);
    return { course, summary, drafts, approved, lectures, topics, proposals };
  }, [courseId]);
  const data = state.data;
  const coreTopics = useMemo(() => (data?.topics ?? []).filter((t: Dto) => (t.level ?? 1) === 1 && t.status !== 'Rejected'), [data]);
  const subTopics = useMemo(() => (data?.topics ?? []).filter((t: Dto) => t.level === 2 && t.status === 'Approved'), [data]);

  useEffect(() => {
    if (!lectureId && data?.lectures?.length) setLectureId(data.lectures[0].id);
  }, [data, lectureId]);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPanel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);

  if (state.loading) return <Loading label="Loading question pool…" />;
  if (state.error || !data) return <ErrorBox message={state.error ?? 'Could not load the pool.'} onRetry={state.reload} />;

  const reload = () => state.reload();
  const generate = () => action.run(async () => {
    const result = await post(`/courses/${courseId}/pool/generate`, {
      lectureId, objectives, count, prompt: genPrompt,
    });
    setGenMessage(result.message);
    reload();
  }, 'Drafts generated for review');
  const setStatus = (id: string, verb: string) => action.run(async () => {
    await post(`/pool/${id}/${verb}`);
    reload();
  }, verb === 'approve' ? 'Question approved into the pool' : 'Question rejected');
  const saveEdit = () => editing && action.run(async () => {
    await put(`/pool/${editing.id}`, {
      lectureId: editing.lectureId, topicId: editing.topicId, subtopicId: editing.subtopicId,
      prompt: editing.prompt, points: editing.points, explanation: editing.explanation,
      sourceReference: editing.sourceReference, detailTag: editing.detailTag,
      difficulty: editing.difficulty,
      options: editing.options.map((o: Dto) => ({ text: o.text, isCorrect: o.isCorrect })),
    });
    setEditing(null);
    reload();
  }, 'Question saved');
  const addManual = () => action.run(async () => {
    await post(`/courses/${courseId}/pool/manual`, {
      lectureId: lectureId || null, topicId: manual.topicId || null,
      prompt: manual.prompt, points: 1, explanation: manual.explanation,
      sourceReference: manual.sourceReference, detailTag: manual.detailTag,
      difficulty: manual.difficulty, options: manualOptions,
    });
    setManual({ prompt: '', explanation: '', sourceReference: '', detailTag: '', difficulty: 'Medium', topicId: '' });
    setManualOptions(emptyOptions());
    setPanel(null);
    reload();
  }, 'Manual question added to the approved pool');
  const runPreview = (excludeIds: string[] = []) => action.run(async () => {
    const result = await post(`/courses/${courseId}/quiz-builder/preview`, {
      lectureId: specs.lectureId || null,
      topicIds: specs.topicId ? [specs.topicId] : [],
      count: specs.count, difficulty: specs.difficulty || null,
      prompt: specs.prompt, excludeIds,
    });
    setPreview(result.selected);
    setPreviewMessage(result.message);
  });
  const replaceOne = (id: string) => action.run(async () => {
    const result = await post(`/courses/${courseId}/quiz-builder/preview`, {
      lectureId: specs.lectureId || null, topicIds: specs.topicId ? [specs.topicId] : [],
      count: 1, difficulty: specs.difficulty || null, prompt: specs.prompt,
      excludeIds: preview.map((q) => q.id),
    });
    if (!result.selected.length) throw new Error('No other approved question matches these specs.');
    setPreview(preview.map((q) => (q.id === id ? result.selected[0] : q)));
  }, 'Question replaced');
  const createQuiz = (publish: boolean) => action.run(async () => {
    const quiz = await post(`/courses/${courseId}/quiz-builder/create`, {
      title: specs.title, lectureId: specs.lectureId || null,
      opensAt: specs.opensAt ? new Date(specs.opensAt).toISOString() : null,
      closesAt: specs.closesAt ? new Date(specs.closesAt).toISOString() : null,
      durationMinutes: specs.durationMinutes,
      poolItemIds: preview.map((q) => q.id), publish,
    });
    navigate(`/teacher/quizzes/${quiz.id}`);
  }, publish ? 'Quiz published and frozen' : 'Quiz draft created');

  const manualMissing = [
    ...(!manual.prompt.trim() ? ['question prompt'] : []),
    ...manualOptions.map((o, i) => (!o.text.trim() ? `option ${i + 1}` : '')).filter(Boolean),
    ...(manualOptions.filter((o) => o.isCorrect).length !== 1 ? ['exactly one correct option'] : []),
  ];

  return (
    <div>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/teacher/courses">Courses</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/teacher/courses/${courseId}/manage`} dir="auto">{data.course?.title ?? 'Course'}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Question pool</span>
      </nav>
      <PageHeader title="Question pool & quiz builder"
        description="AI drafts from your slides, you approve each one, quizzes auto-fill from approved questions only." />
      <Notice error={action.error} notice={action.notice} />
      <div className="tag-row" role="tablist" aria-label="Pool sections">
        {(['review', 'approved', 'builder', 'topics'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t}
            className={`btn btn-small ${tab === t ? '' : 'btn-outline'}`} onClick={() => setTab(t)}>
            {t === 'review' ? `Review drafts (${data.summary.draft})` : t === 'approved' ? `Approved (${data.summary.approved})` : t === 'builder' ? 'Quiz builder' : 'Topics'}
          </button>
        ))}
      </div>

      {tab === 'review' && (
        <>
          <div className="card-actions pool-actions">
            <button className="btn" onClick={() => setPanel('generate')}>Generate</button>
            <button className="btn btn-outline" onClick={() => setPanel('manual')}>Add question</button>
          </div>
          {editing ? (
            <section className="card"><div className="card-body">
              <h2>Edit question</h2>
              <Field label="Prompt"><textarea dir="auto" value={editing.prompt} rows={3}
                onChange={(e) => setEditing({ ...editing, prompt: e.target.value })} /></Field>
              {editing.options.map((o: Dto, i: number) => (
                <Field key={o.id} label={`Option ${i + 1}${o.isCorrect ? ' (correct)' : ''}`}>
                  <input dir="auto" value={o.text} onChange={(e) => {
                    const options = editing.options.map((x: Dto, j: number) => j === i ? { ...x, text: e.target.value } : x);
                    setEditing({ ...editing, options });
                  }} />
                </Field>
              ))}
              <Field label="Explanation"><textarea dir="auto" value={editing.explanation ?? ''} rows={2}
                onChange={(e) => setEditing({ ...editing, explanation: e.target.value })} /></Field>
              <div className="card-actions">
                <button className="btn" disabled={action.busy} onClick={saveEdit}>Save</button>
                <button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div></section>
          ) : data.drafts.length === 0 ? (
            <Empty title="No drafts waiting">Use Generate to draft questions from a lecture's slides, or Add question to write one yourself.</Empty>
          ) : (
            <div className="grid">
              {data.drafts.map((q: Dto) => (
                <QuestionCard key={q.id} q={q} actions={<>
                  <button className="btn btn-small" disabled={action.busy} onClick={() => setStatus(q.id, 'approve')}>Approve</button>
                  <button className="btn btn-small btn-outline" onClick={() => setEditing(q)}>Edit</button>
                  <button className="btn btn-small btn-danger-outline" disabled={action.busy} onClick={() => setStatus(q.id, 'reject')}>Reject</button>
                </>} />
              ))}
            </div>
          )}

        </>
      )}

      {tab === 'approved' && (
        data.approved.length === 0
          ? <Empty title="Pool is empty">Approve drafts in the review tab and they will appear here, ready for the quiz builder.</Empty>
          : <div className="grid">{data.approved.map((q: Dto) => <QuestionCard key={q.id} q={q} />)}</div>
      )}

      {tab === 'builder' && (
        <>
          <section className="card"><div className="card-body">
<h2>Quiz specs</h2>
            <p>Auto-fill uses approved pool questions only. Your prompt guides selection, it never creates unapproved questions for a graded quiz.</p>
            <h3>Questions · الأسئلة</h3>
            <Field label="Quiz title"><input dir="auto" value={specs.title}
              onChange={(e) => setSpecs({ ...specs, title: e.target.value })} /></Field>
            <div className="form-grid form-grid-2">
              <Field label="Lecture (optional filter)">
              <select value={specs.lectureId} onChange={(e) => setSpecs({ ...specs, lectureId: e.target.value })}>
                <option value="">Any lecture</option>
                {(data.lectures ?? []).map((l: Dto) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </Field>
              <Field label="Core topic (optional filter)">
              <select value={specs.topicId} onChange={(e) => setSpecs({ ...specs, topicId: e.target.value })}>
                <option value="">Any topic</option>
                {coreTopics.map((t: Dto) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
              <Field label="Question count"><input type="number" min={1} max={100} value={specs.count}
              onChange={(e) => setSpecs({ ...specs, count: Number(e.target.value) })} /></Field>
              <Field label="Difficulty">
              <select value={specs.difficulty} onChange={(e) => setSpecs({ ...specs, difficulty: e.target.value })}>
                <option value="">Any</option><option>Easy</option><option>Medium</option><option>Hard</option>
              </select>
            </Field>
            </div>
            <Field label="Teacher prompt (guides selection)"><input dir="auto" value={specs.prompt}
              onChange={(e) => setSpecs({ ...specs, prompt: e.target.value })} placeholder="Prefer applied Jenkins questions" /></Field>
            <h3>Schedule · المواعيد</h3>
            <div className="form-grid form-grid-2">
              <Field label="Opens at"><input type="datetime-local" value={specs.opensAt}
              onChange={(e) => setSpecs({ ...specs, opensAt: e.target.value })} /></Field>
              <Field label="Closes at"><input type="datetime-local" value={specs.closesAt}
              onChange={(e) => setSpecs({ ...specs, closesAt: e.target.value })} /></Field>
              <Field label="Duration per student (minutes)"><input type="number" min={1} max={1440} value={specs.durationMinutes}
              onChange={(e) => setSpecs({ ...specs, durationMinutes: Number(e.target.value) })} /></Field>
            </div>
            <p>Student time ends at the earlier of their duration and the close time. One attempt, questions and options shuffled per student, answer key after the window closes.</p>
                        <button className="btn" disabled={action.busy} onClick={() => runPreview()}>Preview auto-fill</button>
            {previewMessage && <p role="status">{previewMessage}</p>}
          </div></section>
          {preview.length > 0 && (
            <>
              <h2>Preview ({preview.length} questions)</h2>
              <div className="grid">
                {preview.map((q) => (
                  <QuestionCard key={q.id} q={q} actions={
                    <button className="btn btn-small btn-outline" disabled={action.busy} onClick={() => replaceOne(q.id)}>Replace</button>
                  } />
                ))}
              </div>
              <div className="card-actions">
                <button className="btn btn-outline" disabled={action.busy || !specs.title} onClick={() => createQuiz(false)}>Create draft quiz</button>
                <button className="btn" disabled={action.busy || !specs.title} onClick={() => createQuiz(true)}>Publish (freezes questions)</button>
              </div>
            </>
          )}
        </>
      )}

      {tab === 'topics' && (
        <>
          <section className="card"><div className="card-body">
            <h2>Core topics (level 1, yours)</h2>
            <div className="tag-row">{coreTopics.map((t: Dto) => <span key={t.id} className="tag tag-blue">{t.name}</span>)}</div>
            <Field label="New core topic"><input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="CI" /></Field>
            <button className="btn btn-small" disabled={action.busy || !newTopic} onClick={() => action.run(async () => {
              await post(`/courses/${courseId}/topics`, { name: newTopic });
              setNewTopic(''); reload();
            }, 'Core topic added')}>Add core topic</button>
            <h3>Approved subtopics (level 2)</h3>
            <div className="tag-row">{subTopics.map((t: Dto) => <span key={t.id} className="tag tag-gray">{t.name}</span>)}</div>
            <Field label="Under core topic">
              <select value={newSubtopic.parentId} onChange={(e) => setNewSubtopic({ ...newSubtopic, parentId: e.target.value })}>
                <option value="">Choose…</option>
                {coreTopics.map((t: Dto) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            <Field label="New subtopic"><input value={newSubtopic.name}
              onChange={(e) => setNewSubtopic({ ...newSubtopic, name: e.target.value })} placeholder="Jenkins" /></Field>
            <button className="btn btn-small" disabled={action.busy || !newSubtopic.parentId || !newSubtopic.name}
              onClick={() => action.run(async () => {
                await post(`/courses/${courseId}/topics/${newSubtopic.parentId}/subtopics`, { name: newSubtopic.name });
                setNewSubtopic({ parentId: '', name: '' }); reload();
              }, 'Subtopic added')}>Add subtopic</button>
            <p>Level 3 is a detail tag on each question only — no deeper hierarchy.</p>
          </div></section>
          <section className="card"><div className="card-body">
            <h2>AI-proposed subtopics awaiting approval</h2>
            {data.proposals.length === 0
              ? <p>No pending proposals. They appear here when generation suggests a new subtopic.</p>
              : data.proposals.map((p: Dto) => (
                <div key={p.id} className="tag-row">
                  <span className="tag tag-warn">{p.parentName} → {p.name}</span>
                  <button className="btn btn-small" disabled={action.busy} onClick={() => action.run(async () => {
                    await post(`/topics/${p.id}/approve-subtopic`, {}); reload();
                  }, 'Subtopic approved')}>Approve</button>
                  <button className="btn btn-small btn-danger-outline" disabled={action.busy} onClick={() => action.run(async () => {
                    await post(`/topics/${p.id}/reject-subtopic`); reload();
                  }, 'Subtopic rejected')}>Reject</button>
                </div>
              ))}
          </div></section>
        </>
      )}

      {panel && (
        <>
          <button className="side-panel-scrim" aria-label="Close panel" onClick={() => setPanel(null)} />
          <aside className="side-panel" role="dialog" aria-modal="true"
            aria-label={panel === 'generate' ? 'Generate drafts from slides' : 'Add a manual question'}>
            <button className="btn btn-small btn-outline side-panel-close" onClick={() => setPanel(null)}>Close ✕</button>
            {panel === 'generate' ? (<>
<h2>Generate drafts from slides</h2>
            <p>Upload slides (.pptx/.docx/.pdf/.txt) as lecture resources first — text is extracted once and stored. Drafts carry the correct answer, explanation and slide source to speed your review.</p>
            <Field label="Lecture">
              <select value={lectureId} onChange={(e) => setLectureId(e.target.value)}>
                {(data.lectures ?? []).map((l: Dto) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </Field>
            <Field label="Objectives (what this lecture should teach)">
              <textarea dir="auto" value={objectives} onChange={(e) => setObjectives(e.target.value)} rows={3} />
            </Field>
            <Field label="Teacher prompt (optional)">
              <input dir="auto" value={genPrompt} onChange={(e) => setGenPrompt(e.target.value)} placeholder="Focus on applied questions" />
            </Field>
            <Field label="How many drafts">
              <input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />
            </Field>
            <button className="btn" disabled={action.busy || !lectureId} onClick={generate}>Generate drafts</button>
            {genMessage && <p role="status">{genMessage}</p>}
            </>) : (<>
<h2>Add a manual question (enters approved)</h2>
            <Field label="Prompt"><textarea dir="auto" value={manual.prompt} rows={2}
              onChange={(e) => setManual({ ...manual, prompt: e.target.value })} /></Field>
            <Field label="Core topic">
              <select value={manual.topicId} onChange={(e) => setManual({ ...manual, topicId: e.target.value })}>
                <option value="">No topic</option>
                {coreTopics.map((t: Dto) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            {manualOptions.map((o, i) => (
              <Field key={i} label={`Option ${i + 1}`}>
                <input dir="auto" value={o.text} onChange={(e) => setManualOptions(manualOptions.map((x, j) => j === i ? { ...x, text: e.target.value } : x))} />
                <label><input type="radio" style={{ width: 'auto', minHeight: 0 }} name="manual-correct" checked={o.isCorrect}
                  onChange={() => setManualOptions(manualOptions.map((x, j) => ({ ...x, isCorrect: j === i })))} /> correct</label>
              </Field>
            ))}
            <Field label="Explanation"><input dir="auto" value={manual.explanation}
              onChange={(e) => setManual({ ...manual, explanation: e.target.value })} /></Field>
            <button className="btn" disabled={action.busy || manualMissing.length > 0}
              title={manualMissing.length ? `Missing: ${manualMissing.join(', ')}` : undefined}
              onClick={addManual}>Add to approved pool</button>
            {manualMissing.length > 0 && (
              <p className="muted small-text" role="status">To add this question, fill in: {manualMissing.join(', ')}.</p>
            )}
            </>)}
          </aside>
        </>
      )}
      <p><Link to={`/teacher/courses/${courseId}/manage`}>← Back to course</Link></p>
    </div>
  );
}
