import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { del, downloadFile, fetchObjectUrl, get, post, put, upload, type Dto } from '../api';
import { AssignmentAttachments } from '../AssignmentAttachments';
import { LectureAiPanel } from './Rag';
import { useAuth } from '../auth';
import { DeleteButton, CourseCard, Empty, ErrorBox, Field, KpiCard, ListControls, Loading, Notice, PageHeader, StatusTag, WeekView, sortAndFilterItems } from '../components';
import { useAction, useAsync } from '../hooks';
import {
  DAYS,
  asArray,
  formatDateTime,
  fromDateTimeInput,
  dueLabel,
  pick,
  plural,
  scheduleLabel,
  statusLabel,
  toDateInput,
  toDateTimeInput,
} from '../utils';

interface ScheduleRow {
  dayOfWeek: string;
  startTime: string;
  endTime: string;
}

function toScheduleRows(schedules: unknown): ScheduleRow[] {
  const rows = asArray(schedules).map((s) => ({
    dayOfWeek: typeof s.dayOfWeek === 'number' ? DAYS[s.dayOfWeek] : String(s.dayOfWeek ?? 'Sunday'),
    startTime: String(s.startTime ?? '18:00').slice(0, 5),
    endTime: String(s.endTime ?? '19:00').slice(0, 5),
  }));
  return rows.length ? rows : [{ dayOfWeek: 'Sunday', startTime: '18:00', endTime: '19:00' }];
}

function ScheduleEditor({ rows, onChange }: { rows: ScheduleRow[]; onChange: (rows: ScheduleRow[]) => void }) {
  const update = (index: number, patch: Partial<ScheduleRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <fieldset className="field">
      <legend>Weekly session schedule</legend>
      <div className="stack">
        {rows.map((row, i) => (
          <div key={i} className="schedule-row">
            <label>
              <span className="sr-only">Day</span>
              <select value={row.dayOfWeek} onChange={(e) => update(i, { dayOfWeek: e.target.value })}>
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Start time</span>
              <input type="time" value={row.startTime} onChange={(e) => update(i, { startTime: e.target.value })} />
            </label>
            <label>
              <span className="sr-only">End time</span>
              <input type="time" value={row.endTime} onChange={(e) => update(i, { endTime: e.target.value })} />
            </label>
            <button
              type="button"
              className="btn btn-outline btn-small"
              disabled={rows.length === 1}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
              aria-label="Remove session"
            >
              Remove
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-outline btn-small" onClick={() => onChange([...rows, { dayOfWeek: 'Tuesday', startTime: '18:00', endTime: '19:00' }])}>
          Add session
        </button>
      </div>
    </fieldset>
  );
}

export function TeacherDashboard() {
  const { user } = useAuth();
  const dashboard = useAsync(async () => {
    const [data, courses, inbox] = await Promise.all([
      get<Dto>('/dashboard/teacher').catch(() => ({})),
      get<Dto[]>('/teachers/me/courses').then(asArray).catch(() => []),
      get<Dto[]>('/teacher/inbox').then(asArray).catch(() => []),
    ]);
    return { data, courses: courses.length ? courses : asArray((data as Dto).courses), inbox };
  }, []);

  if (dashboard.loading) return <Loading label="Loading your dashboard…" />;
  if (dashboard.error) return <ErrorBox message={dashboard.error} onRetry={dashboard.reload} />;
  const data: Dto = dashboard.data?.data ?? {};
  const courses = dashboard.data?.courses ?? [];
  const inbox = dashboard.data?.inbox ?? [];
  const unread = inbox.filter((i) => !i.isRead);
  const helpCount = unread.filter((i) => String(i.type ?? '').toLowerCase().includes('help')).length;
  const schedule = asArray(data.weeklySchedule).map((entry) => ({
    ...entry,
    href: entry.courseId ? `/teacher/courses/${entry.courseId}/manage` : undefined,
  }));
  const waiting = typeof data.waitingForGradingCount === 'number' ? data.waitingForGradingCount : asArray(data.upcomingGrading).length;
  const publishedCount = courses.filter((c) => String(c.status).toLowerCase() === 'published').length;

  return (
    <>
      <PageHeader
        eyebrow="Teacher dashboard"
        title={`Welcome back${user ? `, ${user.displayName.split(' ')[0]}` : ''}`}
        description="What needs your attention, your week, and your courses — in that order."
        actions={<Link className="btn" to="/teacher/courses/new">Add course</Link>}
      />

      <section className="kpi-grid" aria-label="Teaching summary">
        <KpiCard label="Needs attention" value={unread.length} hint={helpCount ? `${plural(helpCount, 'help request')} unread` : 'Unread inbox items'} tone={unread.length ? 'red' : 'green'} />
        <KpiCard label="Waiting to grade" value={waiting} hint="Assignment submissions" tone={waiting ? 'orange' : 'green'} />
        <KpiCard label="Students" value={data.enrolledStudentCount ?? '—'} hint={`Across ${plural(courses.length, 'course')}`} tone="teal" />
        <KpiCard label="Published courses" value={`${publishedCount} / ${courses.length}`} hint={courses.length - publishedCount ? `${courses.length - publishedCount} still draft` : 'Everything is live'} tone="violet" />
      </section>

      <div className="dashboard-top-grid">
        <section className="panel-card action-center" aria-labelledby="action-heading">
          <div className="section-heading">
            <div>
              <h2 id="action-heading">Action center</h2>
              <p className="muted">Only unread submissions and help requests — read items move out of your way.</p>
            </div>
            <Link to="/teacher/inbox" className="view-all">Open inbox{unread.length ? ` (${unread.length})` : ''} →</Link>
          </div>
          {unread.length ? (
            <ul className="action-list">
              {unread.slice(0, 5).map((item) => {
                const isHelp = String(item.type ?? '').toLowerCase().includes('help');
                const href = isHelp && item.conversationId ? `/messages/${item.conversationId}`
                  : item.quizId && item.attemptId
                  ? `/teacher/quizzes/${item.quizId}/attempts/${item.attemptId}`
                  : item.assignmentId && item.submissionId
                    ? `/teacher/assignments/${item.assignmentId}/submissions/${item.submissionId}`
                    : item.quizId ? `/teacher/quizzes/${item.quizId}`
                    : item.assignmentId ? `/teacher/assignments/${item.assignmentId}`
                    : item.courseId ? `/teacher/courses/${item.courseId}/manage` : '/teacher/inbox';
                return (
                  <li key={item.id}>
                    <Link to={href} className="action-unread">
                      <span className={`work-icon ${isHelp ? 'work-icon-help' : 'work-icon-assignment'}`} aria-hidden="true">{isHelp ? '?' : '✓'}</span>
                      <span className="action-main">
                        <strong>{item.title ?? (isHelp ? 'Help request' : 'New submission')}</strong>
                        <small>{[item.studentName, item.groupName, item.courseTitle].filter(Boolean).join(' · ')}</small>
                      </span>
                      <span className="tag tag-blue">Unread</span>
                      <span className="task-arrow" aria-hidden="true">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="inline-empty inline-empty-caught-up">
              <span className="empty-medallion empty-medallion-small" aria-hidden="true">✓</span>
              <strong>All caught up</strong>
              <span>Nothing unread. New submissions and help requests will appear here.</span>
            </div>
          )}
          <div className="quick-links">
            <Link to="/teacher/quizzes">Quizzes</Link>
            <Link to="/teacher/assignments">Assignments</Link>
            <Link to="/teacher/chat">Chat</Link>
            <Link to="/teacher/students">Students</Link>
          </div>
        </section>

        <section className="panel-card" aria-labelledby="dash-courses-heading">
          <div className="section-heading">
            <div>
              <h2 id="dash-courses-heading">Your courses</h2>
              <p className="muted">Open a course to manage lectures, groups, and assessments.</p>
            </div>
            <Link to="/teacher/courses" className="view-all">All courses →</Link>
          </div>
          {courses.length ? (
            <ul className="course-list">
              {courses.slice(0, 5).map((course) => (
                <li key={course.id}>
                  <div className="course-list-main">
                    <span className="course-list-title"><strong>{course.title}</strong><StatusTag status={course.status} /></span>
                    <small>{plural(course.lectureCount ?? 0, 'lecture')} · {plural(course.enrollmentCount ?? 0, 'student')} · {plural(asArray(course.groups).length, 'group')}</small>
                  </div>
                  <div className="course-list-actions">
                    <Link className="btn btn-small" to={`/teacher/courses/${course.id}/manage`}>Manage</Link>
                    <Link className="text-link" to={`/teacher/courses/${course.id}/students`}>Students</Link>
                    <Link className="text-link" to={`/courses/${course.id}`}>Preview</Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">
              <strong>No courses yet.</strong>
              <span>Create your first course to add lectures, quizzes, and assignments.</span>
              <Link className="btn" to="/teacher/courses/new">Add course</Link>
            </div>
          )}
        </section>
      </div>

      <WeekView entries={schedule} title="Your teaching week" emptyText="No group sessions scheduled yet. Add a schedule when you create a course or group." />
    </>
  );
}

export function TeacherCoursesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const state = useAsync(() => get<Dto[]>('/teachers/me/courses').then(asArray), []);
  const courses = state.data ?? [];
  const filtered = courses.filter((c) =>
    (!search || String(c.title ?? '').toLowerCase().includes(search.toLowerCase())) &&
    (!status || c.status === status));
  if (state.loading) return <Loading label="Loading courses…" />;
  if (state.error) return <ErrorBox message={state.error} onRetry={state.reload} />;
  return (
    <>
      <PageHeader
        eyebrow="Teaching" title="Courses"
        description="Drafts stay hidden from students until you publish."
        actions={<Link className="btn" to="/teacher/courses/new">Add course</Link>}
      />
      <div className="filter-bar card">
        <Field label="Search"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your courses" /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="Published">Published</option><option value="Draft">Draft</option>
          </select>
        </Field>
      </div>
      {filtered.length ? (
        <div className="grid course-grid-even">
          {filtered.map((course) => (
            <CourseCard key={course.id} course={course} action={
              <>
                <Link className="btn" to={`/teacher/courses/${course.id}/manage`}>Manage</Link>
                <Link className="text-link" to={`/teacher/courses/${course.id}/students`}>Students</Link>
                <Link className="text-link" to={`/courses/${course.id}`}>Preview</Link>
              </>
            } />
          ))}
        </div>
      ) : (
        <Empty title={courses.length ? 'No courses match these filters' : 'No courses yet'}>
          <p className="muted">{courses.length ? 'Try a different search or status.' : 'Create your first course and add lectures, quizzes and assignments.'}</p>
          <Link className="btn" to="/teacher/courses/new">Add course</Link>
        </Empty>
      )}
    </>
  );
}

export function CourseFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const action = useAction();

  const initial = useAsync(async () => {
    const [subjects, levels, course] = await Promise.all([
      get<Dto[]>('/catalog/subjects').then(asArray),
      get<Dto[]>('/catalog/levels').then(asArray),
      editing ? get<Dto>(`/courses/${id}`) : Promise.resolve(null),
    ]);
    return { subjects, levels, course };
  }, [id]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [groupName, setGroupName] = useState('Main group');
  const [groupCapacity, setGroupCapacity] = useState(50);
  const [schedules, setSchedules] = useState<ScheduleRow[]>(toScheduleRows([]));
  const [cover, setCover] = useState<File | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!initial.data || hydrated) return;
    const course = initial.data.course;
    if (course) {
      setTitle(course.title ?? '');
      setDescription(course.description ?? '');
      setSubjectId(course.subjectId ?? course.subject?.id ?? '');
      setLevelId(course.levelId ?? course.level?.id ?? '');
      setStartDate(toDateInput(course.startDate));
      setEndDate(toDateInput(course.endDate));
    } else {
      setSubjectId(initial.data.subjects[0]?.id ?? '');
      setLevelId(initial.data.levels[0]?.id ?? '');
    }
    setHydrated(true);
  }, [initial.data, hydrated]);

  if (initial.loading) return <Loading label="Loading course form…" />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      if (startDate && endDate && endDate < startDate) throw new Error('End date cannot be before the start date.');
      const base = {
        title: title.trim(),
        description,
        subjectId: subjectId || null,
        levelId: levelId || null,
        startDate: startDate || null,
        endDate: endDate || null,
      };
      let courseId = id;
      if (editing) {
        await put(`/courses/${id}`, base);
      } else {
        const created = await post<Dto>('/courses', { ...base, groupName, groupCapacity, schedules });
        courseId = created.id;
      }
      if (cover && courseId) {
        const form = new FormData();
        form.append('file', cover);
        await upload(`/courses/${courseId}/cover`, form);
      }
      navigate(`/teacher/courses/${courseId}/manage`);
    });
  };

  return (
    <section className="page-narrow">
      <PageHeader
        backTo="/teacher/courses"
        backLabel="All courses"
        eyebrow="Courses"
        title={editing ? 'Edit course' : 'Add a course'}
        description={editing ? 'Update the course details students see.' : 'Add course details and set the repeating weekly session for the main group. It starts as a draft.'}
      />
      <form onSubmit={submit} className="card card-body form-stack">
        <Notice error={action.error ?? initial.error} notice={action.notice} />
        <Field label="Course title" hint="Use a clear name students will recognize.">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Intro to Physics" />
        </Field>
        <div className="form-grid">
          <Field label="Subject">
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
              <option value="" disabled>
                Choose a subject
              </option>
              {initial.data?.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Level">
            <select value={levelId} onChange={(e) => setLevelId(e.target.value)}>
              <option value="">No level</option>
              {initial.data?.levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Description" hint="What students will learn and who the course is for.">
          <textarea rows={4} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will students learn?" />
        </Field>
        <Field label="Course cover image" hint="JPG, PNG, or WebP, up to 5 MB.">
          <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        </Field>
        <div className="form-grid">
          <Field label="Start date">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="End date">
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        {!editing && (
          <>
            <div className="form-grid">
              <Field label="Main group name">
                <input required value={groupName} onChange={(e) => setGroupName(e.target.value)} />
              </Field>
              <Field label="Group capacity" hint="Maximum students in the main group.">
                <input type="number" min={1} value={groupCapacity} onChange={(e) => setGroupCapacity(Number(e.target.value))} />
              </Field>
            </div>
            <ScheduleEditor rows={schedules} onChange={setSchedules} />
          </>
        )}
        <div className="form-actions">
          <Link className="btn btn-outline" to="/teacher">
            Cancel
          </Link>
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Saving…' : editing ? 'Save course' : 'Create draft course'}
          </button>
        </div>
      </form>
    </section>
  );
}

function GroupManager({ courseId, groups, reload }: { courseId: string; groups: Dto[]; reload: () => void }) {
  const action = useAction();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(50);
  const [isDefault, setIsDefault] = useState(false);
  const [schedules, setSchedules] = useState<ScheduleRow[]>(toScheduleRows([]));

  const reset = () => {
    setEditingId(null);
    setName('');
    setCapacity(50);
    setIsDefault(false);
    setSchedules(toScheduleRows([]));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const payload = { name: name.trim(), capacity, isDefault, schedules };
      if (editingId) await put(`/courses/${courseId}/groups/${editingId}`, payload);
      else await post(`/courses/${courseId}/groups`, payload);
      reset();
      reload();
    }, editingId ? 'Group updated.' : 'Group added.');
  };

  return (
    <section className="card card-body" aria-labelledby="groups-heading">
      <h2 id="groups-heading">Groups</h2>
      <p className="muted">Groups are cohorts inside this course. Students pick a group when they enroll.</p>
      <Notice error={action.error} notice={action.notice} />
      <div className="course-item-list">
        {groups.map((group) => (
          <article key={group.id} className="course-content-item">
            <h3>
              {group.name} {group.isDefault && <span className="tag">Default</span>}
            </h3>
            <p className="muted">
              {scheduleLabel(group.schedules)}
              {group.capacity ? ` · ${group.enrolledCount ?? 0}/${group.capacity} students` : ''}
            </p>
            <button
              type="button"
              className="btn btn-outline btn-small"
              onClick={() => {
                setEditingId(group.id);
                setName(group.name ?? '');
                setCapacity(group.capacity ?? 50);
                setIsDefault(Boolean(group.isDefault));
                setSchedules(toScheduleRows(group.schedules));
              }}
            >
              Edit group
            </button>
          </article>
        ))}
        {!groups.length && <p className="muted">No groups yet.</p>}
      </div>
      <form onSubmit={submit} className="form-stack section-gap">
        <h3>{editingId ? 'Edit group' : 'Add group'}</h3>
        <div className="form-grid">
          <Field label="Group name">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Group A" />
          </Field>
          <Field label="Capacity">
            <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Default group for one-click enrollment
        </label>
        <ScheduleEditor rows={schedules} onChange={setSchedules} />
        <div className="form-actions">
          {editingId && (
            <button type="button" className="btn btn-outline" onClick={reset}>
              Cancel edit
            </button>
          )}
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Saving…' : editingId ? 'Save group' : 'Add group'}
          </button>
        </div>
      </form>
    </section>
  );
}

function TopicManager({ courseId, topics, reload }: { courseId: string; topics: Dto[]; reload: () => void }) {
  const action = useAction();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const payload = { name: name.trim(), description };
      if (editingId) await put(`/courses/${courseId}/topics/${editingId}`, payload);
      else await post(`/courses/${courseId}/topics`, payload);
      setEditingId(null);
      setName('');
      setDescription('');
      reload();
    }, editingId ? 'Topic updated.' : 'Topic added.');
  };

  return (
    <section className="card card-body" aria-labelledby="topics-heading">
      <h2 id="topics-heading">Topics</h2>
      <p className="muted">Approved topics used to tag quiz questions now and personalized practice later.</p>
      <Notice error={action.error} notice={action.notice} />
      <div className="course-item-list">
        {topics.map((topic) => (
          <article key={topic.id} className="course-content-item">
            <h3>{topic.name}</h3>
            {topic.description && <p className="muted">{topic.description}</p>}
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline btn-small"
                onClick={() => {
                  setEditingId(topic.id);
                  setName(topic.name ?? '');
                  setDescription(topic.description ?? '');
                }}
              >
                Edit
              </button>
              <DeleteButton
                confirmText={`Delete topic "${topic.name}"? Quiz questions tagged with it will lose the tag.`}
                onConfirm={async (password) => {
                  await del(`/courses/${courseId}/topics/${topic.id}`, password);
                  action.setNotice('Topic deleted.');
                  reload();
                }}
              >
                Delete
              </DeleteButton>
            </div>
          </article>
        ))}
        {!topics.length && <p className="muted">No topics yet.</p>}
      </div>
      <form onSubmit={submit} className="form-stack section-gap">
        <Field label="Topic name">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Newton's laws" />
        </Field>
        <Field label="Description" hint="What students will learn and who the course is for.">
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="form-actions">
          {editingId && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setEditingId(null);
                setName('');
                setDescription('');
              }}
            >
              Cancel edit
            </button>
          )}
          <button type="submit" className="btn" disabled={action.busy}>
            {editingId ? 'Save topic' : 'Add topic'}
          </button>
        </div>
      </form>
    </section>
  );
}

function LectureManager({ courseId, lectures, reload }: { courseId: string; lectures: Dto[]; reload: () => void }) {
  const action = useAction();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const visibleLectures = sortAndFilterItems(lectures, search, statusFilter, sort, 'scheduledAt');
  return (
    <section className="card card-body" aria-labelledby="lectures-heading">
      <div className="section-heading">
        <div>
          <h2 id="lectures-heading">Lectures</h2>
          <p className="muted">Open a lecture to manage its video and resources.</p>
        </div>
        <Link className="btn" to={`/teacher/courses/${courseId}/lectures/new`}>+ Add lecture</Link>
      </div>
      <Notice error={action.error} notice={action.notice} />
      <ListControls search={search} onSearch={setSearch} status={statusFilter} onStatus={setStatusFilter} statuses={[['Published', 'Published'], ['Draft', 'Draft']]} sort={sort} onSort={setSort} placeholder="Search lectures" />
      <div className="course-item-list">
        {visibleLectures.map((lecture) => (
          <article key={lecture.id} className="course-content-item lecture-list-item">
            <Link className="lecture-list-main" to={`/teacher/courses/${courseId}/lectures/${lecture.id}`}>
              <strong>{lecture.title}</strong>
              <span className="muted small">
                {lecture.scheduledAt ? formatDateTime(lecture.scheduledAt) : 'No date set'}
                {lecture.hasVideo || lecture.videoFileName ? ' · Video uploaded' : ' · No video yet'}
              </span>
            </Link>
            <StatusTag status={lecture.status} />
            {lecture.indexingStatus && lecture.indexingStatus !== 'None' && (
              <StatusTag status={lecture.indexingStatus} label={`AI index: ${lecture.indexingStatus}`} />
            )}
            <DeleteButton
              confirmText={`Delete lecture "${lecture.title}"? Its video and resources will be removed for students.`}
              onConfirm={async (password) => {
                await del(`/courses/${courseId}/lectures/${lecture.id}`, password);
                action.setNotice('Lecture deleted.');
                reload();
              }}
            >
              Delete
            </DeleteButton>
          </article>
        ))}
        {!visibleLectures.length && <p className="muted">{lectures.length ? 'No lectures match these filters.' : 'No lectures yet.'}</p>}
      </div>
    </section>
  );
}

export function LectureFormPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const action = useAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [scheduledAt, setScheduledAt] = useState('');
  const [status, setStatus] = useState('Draft');
  const course = useAsync(() => get<Dto>(`/courses/${courseId}`), [courseId]);
  return (
    <section className="page-narrow">
      <PageHeader backTo={`/teacher/courses/${courseId}/manage`} backLabel="Back to course"
        eyebrow={course.data?.title ? `${course.data.title} · Lecture` : 'Lecture'}
        title="Add lecture"
        description="Create the lecture first, then add its video and resources on the next page." />
      <Notice error={action.error} notice={action.notice} />
      <form className="card card-body form-stack" onSubmit={(e) => {
        e.preventDefault();
        void action.run(async () => {
          const created = await post<Dto>(`/courses/${courseId}/lectures`, {
            title: title.trim(), description, sortOrder,
            scheduledAt: fromDateTimeInput(scheduledAt), status,
          });
          navigate(`/teacher/courses/${courseId}/lectures/${created.id}`);
        });
      }}>
        <Field label="Lecture title"><input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Description"><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="form-grid">
          <Field label="Order"><input type="number" min={1} value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} /></Field>
          <Field label="Date and time"><input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Draft">Draft</option><option value="Published">Published</option>
            </select>
          </Field>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn" disabled={action.busy}>{action.busy ? 'Creating…' : 'Create lecture'}</button>
          <Link className="btn btn-outline" to={`/teacher/courses/${courseId}/manage`}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}

export function LectureManagePage() {
  const { courseId, lectureId } = useParams();
  const action = useAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [scheduledAt, setScheduledAt] = useState('');
  const [status, setStatus] = useState('Draft');
  const [hydrated, setHydrated] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceFile, setResourceFile] = useState<File | null>(null);

  const detail = useAsync(async () => {
    const [course, lectures] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      get<Dto[]>(`/courses/${courseId}/lectures`).then(asArray),
    ]);
    return { course, lecture: lectures.find((l) => String(l.id) === String(lectureId)) ?? null };
  }, [courseId, lectureId]);
  const lecture = detail.data?.lecture;

  useEffect(() => {
    if (!lecture || hydrated) return;
    setTitle(lecture.title ?? '');
    setDescription(lecture.description ?? '');
    setSortOrder(lecture.sortOrder ?? 1);
    setScheduledAt(toDateTimeInput(lecture.scheduledAt));
    setStatus(lecture.status ?? 'Draft');
    setHydrated(true);
  }, [lecture, hydrated]);

  const hasVideo = Boolean(lecture && (lecture.hasVideo || lecture.videoFileName));
  const transcriptionStatus = String(lecture?.videoStatus ?? 'None');
  useEffect(() => {
    if (transcriptionStatus !== 'Uploaded' && transcriptionStatus !== 'Transcribing') return;
    const timer = setInterval(() => detail.reload(), 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcriptionStatus]);
  useEffect(() => {
    if (!hasVideo) return;
    let revoked = false;
    let url: string | null = null;
    fetchObjectUrl(`/courses/${courseId}/lectures/${lectureId}/video`)
      .then((value) => { if (!revoked) { url = value; setVideoUrl(value); } })
      .catch(() => undefined);
    return () => { revoked = true; if (url) URL.revokeObjectURL(url); };
  }, [courseId, lectureId, hasVideo]);

  if (detail.loading) return <Loading label="Loading lecture…" />;
  if (detail.error) return <ErrorBox message={detail.error} onRetry={detail.reload} />;
  if (!lecture) return <Empty title="Lecture not found"><Link className="btn" to={`/teacher/courses/${courseId}/manage`}>Back to course</Link></Empty>;
  const resources = asArray(lecture.resources);

  return (
    <section>
      <PageHeader backTo={`/teacher/courses/${courseId}/manage`} backLabel="Back to course"
        eyebrow={`${detail.data?.course?.title ?? 'Course'} · Lecture`}
        title={lecture.title}
        description={lecture.scheduledAt ? formatDateTime(lecture.scheduledAt) : 'No date set'}
        actions={<><StatusTag status={lecture.status} /><Link className="btn btn-outline" to={`/courses/${courseId}/lectures/${lecture.id}`}>Preview as student</Link></>} />
      <Notice error={action.error} notice={action.notice} />

      <form className="card card-body form-stack" onSubmit={(e) => {
        e.preventDefault();
        void action.run(async () => {
          await put(`/courses/${courseId}/lectures/${lecture.id}`, {
            title: title.trim(), description, sortOrder,
            scheduledAt: fromDateTimeInput(scheduledAt), status,
          });
          detail.reload();
        }, 'Lecture updated.');
      }}>
        <h2>Lecture details</h2>
        <Field label="Lecture title"><input required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Description"><textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="form-grid">
          <Field label="Order"><input type="number" min={1} value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} /></Field>
          <Field label="Date and time"><input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} /></Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Draft">Draft</option><option value="Published">Published</option>
            </select>
          </Field>
        </div>
        <div className="form-actions"><button type="submit" className="btn" disabled={action.busy}>Save lecture</button></div>
      </form>

      <section className="card card-body section-gap" aria-labelledby="lecture-video-heading">
        <h2 id="lecture-video-heading">Lecture video</h2>
        <p className="muted">{hasVideo ? `Video: ${lecture.videoFileName ?? 'uploaded'}` : 'No video uploaded yet.'}</p>
        {hasVideo && (
          <p className="muted">
            Transcript: <strong>{transcriptionStatus}</strong>
            {transcriptionStatus === 'Uploaded' || transcriptionStatus === 'Transcribing'
              ? ' — processing automatically, this page refreshes itself.'
              : transcriptionStatus === 'Transcribed'
                ? ' — open Preview as student to see the synced transcript.'
                : transcriptionStatus === 'Failed'
                  ? ` — ${lecture.transcriptionError ?? 'transcription failed.'}`
                  : ''}
            {transcriptionStatus === 'Failed' && (
              <> <button type="button" className="btn btn-small" disabled={action.busy}
                onClick={() => void action.run(async () => {
                  await post(`/courses/${courseId}/lectures/${lecture.id}/transcription/retry`, {});
                  detail.reload();
                }, 'Transcription queued again.')}>Retry transcription</button></>
            )}
          </p>
        )}
        {videoUrl && <video className="lecture-video" controls src={videoUrl} />}
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          if (!videoFile) return;
          void action.run(async () => {
            const form = new FormData();
            form.append('file', videoFile);
            await upload(`/courses/${courseId}/lectures/${lecture.id}/video`, form);
            setVideoFile(null);
            detail.reload();
          }, 'Video uploaded.');
        }}>
          <Field label={hasVideo ? 'Replace video' : 'Lecture video'}>
            <input type="file" accept="video/*" onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)} />
          </Field>
          <button type="submit" className="btn btn-small" disabled={action.busy || !videoFile}>Upload video</button>
        </form>
      </section>

      <LectureAiPanel
        courseId={courseId!}
        lectureId={lecture.id}
        initialStatus={lecture.indexingStatus ?? null}
        initialError={lecture.indexingError ?? null}
      />

      <section className="card card-body section-gap" aria-labelledby="lecture-resources-heading">
        <h2 id="lecture-resources-heading">Resources</h2>
        <div className="stack">
          {resources.map((resource) => (
            <div key={resource.id} className="resource-row">
              <span><strong>{resource.title}</strong>{' '}<span className="muted small">{resource.url ?? resource.fileName ?? resource.type}</span></span>
              <span className="form-actions">
                {resource.url
                  ? <a className="btn btn-outline btn-small" href={resource.url} target="_blank" rel="noreferrer">Open</a>
                  : <button type="button" className="btn btn-outline btn-small" disabled={action.busy}
                      onClick={() => void action.run(() => downloadFile(`/courses/${courseId}/lectures/${lecture.id}/resources/${resource.id}/download`, resource.fileName ?? resource.title ?? 'resource'))}>
                      Download
                    </button>}
                <DeleteButton confirmText={`Remove resource "${resource.title}" from this lecture?`}
                  onConfirm={async (password) => {
                    await del(`/courses/${courseId}/lectures/${lecture.id}/resources/${resource.id}`, password);
                    action.setNotice('Resource removed.');
                    detail.reload();
                  }}>
                  Remove
                </DeleteButton>
              </span>
            </div>
          ))}
          {!resources.length && <p className="muted">No resources yet.</p>}
        </div>
        <form className="inline-form section-gap" onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            await post(`/courses/${courseId}/lectures/${lecture.id}/resources/link`, {
              title: linkTitle.trim(), url: linkUrl.trim(), sortOrder: resources.length + 1,
            });
            setLinkTitle(''); setLinkUrl(''); detail.reload();
          }, 'Link resource added.');
        }}>
          <Field label="Link title"><input required value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} /></Field>
          <Field label="External URL"><input type="url" required placeholder="https://…" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} /></Field>
          <button type="submit" className="btn btn-outline btn-small" disabled={action.busy}>Add link</button>
        </form>
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          if (!resourceFile) return;
          void action.run(async () => {
            const form = new FormData();
            form.append('title', resourceTitle.trim() || resourceFile.name);
            form.append('file', resourceFile);
            form.append('sortOrder', String(resources.length + 1));
            await upload(`/courses/${courseId}/lectures/${lecture.id}/resources/file`, form);
            setResourceFile(null); setResourceTitle(''); detail.reload();
          }, 'File resource added.');
        }}>
          <Field label="File title"><input value={resourceTitle} onChange={(e) => setResourceTitle(e.target.value)} placeholder="Lecture notes" /></Field>
          <Field label="PDF / file"><input type="file" onChange={(e) => setResourceFile(e.target.files?.[0] ?? null)} /></Field>
          <button type="submit" className="btn btn-outline btn-small" disabled={action.busy || !resourceFile}>Upload file</button>
        </form>
      </section>
    </section>
  );
}


function AssignmentManager({ courseId, assignments, reload }: { courseId: string; assignments: Dto[]; reload: () => void }) {
  const action = useAction();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const visibleAssignments = sortAndFilterItems(assignments, search, statusFilter, sort, 'dueAt');
  return (
    <section className="card card-body" aria-labelledby="assignments-heading">
      <div className="section-heading">
        <div>
          <h2 id="assignments-heading">Assignments</h2>
          <p className="muted">Existing assignments. Adding and editing happen on their own pages.</p>
        </div>
        <Link className="btn" to={`/teacher/courses/${courseId}/assignments/new`}>+ Add assignment</Link>
      </div>
      <Notice error={action.error} notice={action.notice} />
      <ListControls search={search} onSearch={setSearch} status={statusFilter} onStatus={setStatusFilter} statuses={[['Published', 'Published'], ['Draft', 'Draft']]} sort={sort} onSort={setSort} placeholder="Search assignments" />
      <div className="course-item-list">
        {visibleAssignments.map((assignment) => (
          <article key={assignment.id} className="course-content-item">
            <p className="tag-row"><span className="tag tag-blue">Assignment</span><StatusTag status={assignment.status} /></p>
            <h3>{assignment.title}</h3>
            <p className="muted">
              {assignment.dueAt ? `Due ${formatDateTime(assignment.dueAt)} · ` : ''}{assignment.maxPoints} points
              {asArray(assignment.attachments).length ? ` · ${asArray(assignment.attachments).length} attachment(s)` : ''}
            </p>
            <div className="form-actions">
              <Link className="btn btn-outline btn-small" to={`/teacher/courses/${courseId}/assignments/${assignment.id}/edit`}>Edit</Link>
              <Link className="btn btn-outline btn-small" to={`/teacher/assignments/${assignment.id}`}>Submissions</Link>
              <DeleteButton confirmText={`Delete assignment "${assignment.title}"? This only works before students submit.`}
                onConfirm={async (password) => {
                  await del(`/assignments/${assignment.id}`, password);
                  action.setNotice('Assignment deleted.');
                  reload();
                }}>
                Delete
              </DeleteButton>
            </div>
          </article>
        ))}
        {!visibleAssignments.length && <p className="muted">{assignments.length ? 'No assignments match these filters.' : 'No assignments yet.'}</p>}
      </div>
    </section>
  );
}

export function AssignmentFormPage() {
  const { courseId, assignmentId } = useParams();
  const navigate = useNavigate();
  const action = useAction();
  const editing = Boolean(assignmentId);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [maxPoints, setMaxPoints] = useState(10);
  const [status, setStatus] = useState('Draft');
  const [staged, setStaged] = useState<File[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const detail = useAsync(async () => {
    const [course, assignments] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      editing ? get<Dto[]>(`/courses/${courseId}/assignments`).then(asArray) : Promise.resolve([] as Dto[]),
    ]);
    return { course, assignment: assignments.find((a) => String(a.id) === String(assignmentId)) ?? null };
  }, [courseId, assignmentId, editing]);
  const existing = detail.data?.assignment;

  useEffect(() => {
    if (!existing || hydrated) return;
    setTitle(existing.title ?? '');
    setInstructions(existing.instructions ?? '');
    setDueAt(toDateTimeInput(existing.dueAt));
    setMaxPoints(existing.maxPoints ?? 10);
    setStatus(existing.status ?? 'Draft');
    setHydrated(true);
  }, [existing, hydrated]);

  if (detail.loading) return <Loading label="Loading assignment…" />;
  if (detail.error) return <ErrorBox message={detail.error} onRetry={detail.reload} />;
  if (editing && !existing) return <Empty title="Assignment not found"><Link className="btn" to={`/teacher/courses/${courseId}/manage`}>Back to course</Link></Empty>;

  return (
    <section className="page-narrow">
      <PageHeader backTo={`/teacher/courses/${courseId}/manage`} backLabel="Back to course"
        eyebrow={detail.data?.course?.title ? `${detail.data.course.title} · Assignment` : 'Assignment'}
        title={editing ? 'Edit assignment' : 'Add assignment'}
        description="Attach starter files or images for students below." />
      <Notice error={action.error} notice={action.notice} />
      <form className="card card-body form-stack" onSubmit={(e) => {
        e.preventDefault();
        void action.run(async () => {
          const payload = { title: title.trim(), instructions, dueAt: fromDateTimeInput(dueAt), maxPoints, status };
          let id = assignmentId;
          if (editing) await put(`/assignments/${assignmentId}`, payload);
          else {
            const created = await post<Dto>(`/courses/${courseId}/assignments`, payload);
            id = created.id;
          }
          for (const file of staged) {
            const form = new FormData();
            form.append('file', file);
            form.append('title', file.name);
            await upload(`/assignments/${id}/attachments`, form);
          }
          navigate(editing ? `/teacher/assignments/${id}` : `/teacher/courses/${courseId}/assignments/${id}/edit`);
        }, editing ? 'Assignment updated.' : 'Assignment added.');
      }}>
        <Field label="Title"><input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Instructions"><textarea rows={4} required value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
        <div className="form-grid">
          <Field label="Due date"><input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></Field>
          <Field label="Max points"><input type="number" min={1} value={maxPoints} onChange={(e) => setMaxPoints(Number(e.target.value))} /></Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Draft">Draft</option><option value="Published">Published</option>
            </select>
          </Field>
        </div>
        <Field label={editing ? 'Add more attachments (files/images)' : 'Attachments (files/images)'}
          hint="Uploaded when you save. Students can preview and download them.">
          <input type="file" multiple onChange={(e) => setStaged(Array.from(e.target.files ?? []))} />
        </Field>
        {staged.length > 0 && <p className="muted small">{staged.map((f) => f.name).join(', ')}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Saving…' : editing ? 'Save assignment' : 'Add assignment'}
          </button>
          <Link className="btn btn-outline" to={`/teacher/courses/${courseId}/manage`}>Cancel</Link>
        </div>
      </form>
      {editing && existing && (
        <AssignmentAttachments assignmentId={existing.id} attachments={existing.attachments} canEdit reload={detail.reload} />
      )}
    </section>
  );
}


type ManageTab = 'overview' | 'lectures' | 'quizzes' | 'assignments' | 'groups' | 'topics';

export function ManageCoursePage({ initialTab = 'overview' }: { initialTab?: ManageTab }) {
  const { id, courseId } = useParams();
  const courseIdValue = id ?? courseId;
  const action = useAction();
  const [cover, setCover] = useState<File | null>(null);
  const [tab, setTab] = useState<ManageTab>(initialTab);
  const [quizSearch, setQuizSearch] = useState('');
  const [quizStatus, setQuizStatus] = useState('');
  const [quizSort, setQuizSort] = useState('newest');

  const detail = useAsync(async () => {
    const [course, groups, topics, lectures, quizzes, assignments] = await Promise.all([
      get<Dto>(`/courses/${courseIdValue}`),
      get<Dto[]>(`/courses/${courseIdValue}/groups`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseIdValue}/topics`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseIdValue}/lectures`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseIdValue}/quizzes`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseIdValue}/assignments`).then(asArray).catch(() => []),
    ]);
    return { course, groups: groups.length ? groups : asArray(course.groups), topics, lectures, quizzes, assignments };
  }, [courseIdValue]);

  if (detail.loading) return <Loading label="Loading course management…" />;
  if (detail.error || !detail.data) return <ErrorBox message={detail.error ?? 'Course not found.'} onRetry={detail.reload} />;
  const { course, groups, topics, lectures, quizzes, assignments } = detail.data;
  const published = String(course.status ?? '').toLowerCase() === 'published';
  const visibleQuizzes = sortAndFilterItems(quizzes, quizSearch, quizStatus, quizSort, 'dueAt');
  const addActions = (
    <>
      <Link className="btn" to={`/teacher/courses/${courseIdValue}/lectures/new`}>+ Add lecture</Link>
      <Link className="btn" to={`/teacher/courses/${courseIdValue}/quizzes/new`}>+ Add quiz</Link>
      <Link className="btn" to={`/teacher/courses/${courseIdValue}/assignments/new`}>+ Add assignment</Link>
    </>
  );

  return (
    <>
      <PageHeader
        backTo="/teacher/courses"
        backLabel="All courses"
        eyebrow="Course management"
        title={course.title}
        description={course.description}
        actions={addActions}
      />
      <p className="tag-row">
        <StatusTag status={course.status} />
        <span className="muted">{plural(course.lectureCount ?? lectures.length, 'lecture')} · {plural(course.enrollmentCount ?? 0, 'student')} · {plural(groups.length, 'group')}</span>
      </p>
      <Notice error={action.error} notice={action.notice} />
      <div className="form-actions">
        <Link className="btn btn-outline" to={`/teacher/courses/${courseIdValue}/edit`}>Edit course details</Link>
        <Link className="btn btn-outline" to={`/courses/${courseIdValue}`}>Preview as student</Link>
        <Link className="btn btn-outline" to={`/teacher/courses/${courseIdValue}/students`}>Students</Link>
        <Link className="btn btn-outline" to={`/teacher/courses/${courseIdValue}/question-pool`}>AI question pool</Link>
        <button
          type="button"
          className="btn btn-outline"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              await post(`/courses/${courseIdValue}/${published ? 'unpublish' : 'publish'}`, {});
              detail.reload();
            }, published ? 'Course moved back to draft.' : 'Course published.')
          }
        >
          {published ? 'Unpublish' : 'Publish course'}
        </button>
      </div>

      <nav className="manage-tabs" aria-label="Course management sections">
        {([
          ['overview', 'Overview'],
          ['lectures', `Lectures (${lectures.length})`],
          ['quizzes', `Quizzes (${quizzes.length})`],
          ['assignments', `Assignments (${assignments.length})`],
          ['groups', `Groups (${groups.length})`],
          ['topics', `Topics (${topics.length})`],
        ] as [ManageTab, string][]).map(([value, label]) => (
          <button key={value} type="button" className={tab === value ? 'active' : ''} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <>
          <section className="card card-body section-gap">
            <div className="section-heading">
              <div>
                <h2>Course overview</h2>
                <p className="muted">Add content, then publish when it is ready for enrolled students. Draft content stays hidden.</p>
              </div>
              <div className="form-actions">{addActions}</div>
            </div>
            <div className="overview-grid">
              <div><span className="muted">Lectures</span><strong>{lectures.length}</strong><button type="button" className="link-button" onClick={() => setTab('lectures')}>Manage lectures</button></div>
              <div><span className="muted">Quizzes</span><strong>{quizzes.length}</strong><button type="button" className="link-button" onClick={() => setTab('quizzes')}>Manage quizzes</button></div>
              <div><span className="muted">Assignments</span><strong>{assignments.length}</strong><button type="button" className="link-button" onClick={() => setTab('assignments')}>Manage assignments</button></div>
              <div><span className="muted">Groups</span><strong>{groups.length}</strong><button type="button" className="link-button" onClick={() => setTab('groups')}>Manage groups</button></div>
              <div><span className="muted">Topics</span><strong>{topics.length}</strong><button type="button" className="link-button" onClick={() => setTab('topics')}>Manage topics</button></div>
              <div><span className="muted">Students</span><strong>{course.enrollmentCount ?? 0}</strong><Link className="link-button" to={`/teacher/courses/${courseIdValue}/students`}>View students</Link></div>
              <div><span className="muted">AI questions</span><strong>Pool</strong><Link className="link-button" to={`/teacher/courses/${courseIdValue}/question-pool`}>Review AI drafts</Link></div>
            </div>
          </section>
          <form
            className="inline-form card card-body section-gap"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cover) return;
              void action.run(async () => {
                const form = new FormData();
                form.append('file', cover);
                await upload(`/courses/${courseIdValue}/cover`, form);
                setCover(null);
                detail.reload();
              }, 'Cover updated.');
            }}
          >
            <Field label="Course cover image" hint="JPG, PNG, or WebP, up to 5 MB.">
              <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
            </Field>
            <button type="submit" className="btn btn-outline" disabled={action.busy || !cover}>Upload cover</button>
          </form>
        </>
      )}

      <div className="section-gap">
        {tab === 'lectures' && <LectureManager courseId={courseIdValue!} lectures={lectures} reload={detail.reload} />}
        {tab === 'assignments' && <AssignmentManager courseId={courseIdValue!} assignments={assignments} reload={detail.reload} />}
        {tab === 'groups' && <GroupManager courseId={courseIdValue!} groups={groups} reload={detail.reload} />}
        {tab === 'topics' && <TopicManager courseId={courseIdValue!} topics={topics} reload={detail.reload} />}
        {tab === 'quizzes' && (
          <section className="card card-body" aria-labelledby="quizzes-heading">
            <div className="section-heading">
              <div>
                <h2 id="quizzes-heading">Quizzes</h2>
                <p className="muted">Multiple-choice and auto-graded. Open analytics to see how students performed.</p>
              </div>
              <span className="form-actions">
                <Link className="btn btn-outline" to={`/teacher/courses/${courseIdValue}/question-pool`}>AI question pool</Link>
                <Link className="btn" to={`/teacher/courses/${courseIdValue}/quizzes/new`}>+ Add quiz</Link>
              </span>
            </div>
            <ListControls search={quizSearch} onSearch={setQuizSearch} status={quizStatus} onStatus={setQuizStatus} statuses={[['Published', 'Published'], ['Draft', 'Draft']]} sort={quizSort} onSort={setQuizSort} placeholder="Search quizzes" />
            <div className="course-item-list">
              {visibleQuizzes.map((quiz) => (
                <article key={quiz.id} className="course-content-item">
                  <p className="tag-row"><span className="tag">Quiz</span><StatusTag status={quiz.status} /></p>
                  <h3>{quiz.title}</h3>
                  <p className="muted">
                    {quiz.questionCount ?? asArray(quiz.questions).length} questions · {quiz.totalPoints} points · {quiz.durationMinutes} minutes
                    {quiz.dueAt ? ` · Due ${formatDateTime(quiz.dueAt)}` : ''}
                  </p>
                  <div className="form-actions">
                    <Link className="btn btn-outline btn-small" to={`/teacher/quizzes/${quiz.id}`}>Analytics</Link>
                    <Link className="btn btn-outline btn-small" to={`/teacher/quizzes/${quiz.id}/edit`}>Edit quiz</Link>
                    <DeleteButton
                      confirmText={`Delete quiz "${quiz.title}"? This only works before attempts exist.`}
                      onConfirm={async (password) => {
                        await del(`/quizzes/${quiz.id}`, password);
                        action.setNotice('Quiz deleted.');
                        detail.reload();
                      }}
                    >
                      Delete
                    </DeleteButton>
                  </div>
                </article>
              ))}
              {!visibleQuizzes.length && <p className="muted">{quizzes.length ? 'No quizzes match these filters.' : 'No quizzes yet. Quizzes are multiple-choice and auto-graded.'}</p>}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

interface QuestionDraft {
  topicId: string;
  type: 'MultipleChoice';
  prompt: string;
  points: number;
  explanation: string;
  options: { text: string; isCorrect: boolean }[];
}

const emptyQuestion = (): QuestionDraft => ({
  topicId: '',
  type: 'MultipleChoice',
  prompt: '',
  points: 1,
  explanation: '',
  options: [
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
  ],
});

export function QuizBuilderPage() {
  const { courseId: routeCourseId, id: quizId } = useParams();
  const editing = Boolean(quizId);
  const navigate = useNavigate();
  const action = useAction();

  const initial = useAsync(async () => {
    const quiz = editing ? await get<Dto>(`/quizzes/${quizId}`) : null;
    const courseId = routeCourseId ?? quiz?.courseId ?? quiz?.course?.id;
    const [course, topics, lectures] = await Promise.all([
      courseId ? get<Dto>(`/courses/${courseId}`) : Promise.resolve(null),
      courseId ? get<Dto[]>(`/courses/${courseId}/topics`).then(asArray).catch(() => []) : Promise.resolve([]),
      courseId ? get<Dto[]>(`/courses/${courseId}/lectures`).then(asArray).catch(() => []) : Promise.resolve([]),
    ]);
    return { quiz, course, courseId, topics, lectures };
  }, [routeCourseId, quizId]);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [lectureId, setLectureId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [status, setStatus] = useState('Draft');
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!initial.data || hydrated) return;
    const quiz = initial.data.quiz;
    if (quiz) {
      setTitle(quiz.title ?? '');
      setInstructions(quiz.instructions ?? '');
      setLectureId(quiz.lectureId ?? quiz.lecture?.id ?? '');
      setTopicId(quiz.topicId ?? quiz.topic?.id ?? '');
      setDueAt(toDateTimeInput(quiz.dueAt));
      setDurationMinutes(quiz.durationMinutes ?? 30);
      setStatus(quiz.status ?? 'Draft');
      const loaded = asArray(quiz.questions).map((q) => ({
        topicId: q.topicId ?? q.topic?.id ?? '',
        type: 'MultipleChoice' as const,
        prompt: q.prompt ?? '',
        points: q.points ?? 1,
        explanation: q.explanation ?? '',
        options: asArray(q.options).length
          ? asArray(q.options).map((o) => ({ text: o.text ?? '', isCorrect: Boolean(o.isCorrect) }))
          : emptyQuestion().options,
      }));
      if (loaded.length) setQuestions(loaded);
    }
    setHydrated(true);
  }, [initial.data, hydrated]);

  if (initial.loading) return <Loading label="Loading quiz builder…" />;
  if (initial.error) return <ErrorBox message={initial.error} onRetry={initial.reload} />;
  const courseId = initial.data?.courseId;
  const topics = initial.data?.topics ?? [];
  const lectures = initial.data?.lectures ?? [];
  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  const updateQuestion = (index: number, patch: Partial<QuestionDraft>) =>
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      for (const [i, q] of questions.entries()) {
        if (q.options.filter((o) => o.text.trim()).length < 2) throw new Error(`Question ${i + 1} needs at least two options.`);
        if (q.options.filter((o) => o.isCorrect).length !== 1) throw new Error(`Question ${i + 1} needs exactly one correct option.`);
      }
      const payload = {
        lectureId: lectureId || null,
        topicId: topicId || null,
        title: title.trim(),
        instructions,
        dueAt: fromDateTimeInput(dueAt),
        durationMinutes,
        status,
        questions: questions.map((q) => ({
          topicId: q.topicId || topicId || null,
          type: q.type,
          prompt: q.prompt.trim(),
          points: Number(q.points),
          explanation: q.explanation,
          options: q.options.filter((o) => o.text.trim()).map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect })),
        })),
      };
      if (editing) await put(`/quizzes/${quizId}`, payload);
      else await post(`/courses/${courseId}/quizzes`, payload);
      navigate(`/teacher/courses/${courseId}/manage`);
    });
  };

  return (
    <section className="page-narrow">
      <PageHeader
        backTo={courseId ? `/teacher/courses/${courseId}/manage` : '/teacher'}
        backLabel="Back to course"
        eyebrow={initial.data?.course?.title ?? 'Manual quiz'}
        title={editing ? 'Edit quiz' : 'Create quiz'}
        description={`${plural(questions.length, 'multiple-choice question')} · ${totalPoints} total points. Auto-graded, one timed attempt.`}
      />
      <form onSubmit={submit} className="form-stack">
        <Notice error={action.error} notice={action.notice} />
        <section className="card card-body form-stack">
          <Field label="Quiz title">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Quiz 1 · Newton's laws" />
          </Field>
          <Field label="Instructions">
            <textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </Field>
          <div className="form-grid">
            <Field label="Attached lecture">
              <select value={lectureId} onChange={(e) => setLectureId(e.target.value)}>
                <option value="">No lecture</option>
                {lectures.map((lecture) => (
                  <option key={lecture.id} value={lecture.id}>
                    {lecture.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Main topic">
              <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                <option value="">No topic</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Due date">
              <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </Field>
            <Field label="Duration (minutes)">
              <input type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
            </Field>
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
              </select>
            </Field>
          </div>
        </section>

        {questions.map((question, qi) => (
          <fieldset key={qi} className="card card-body form-stack">
            <legend className="question-legend">Question {qi + 1}</legend>
            <div className="form-grid">
              <Field label="Points">
                <input type="number" min={0.5} step="0.5" value={question.points} onChange={(e) => updateQuestion(qi, { points: Number(e.target.value) })} />
              </Field>
              <Field label="Topic">
                <select value={question.topicId} onChange={(e) => updateQuestion(qi, { topicId: e.target.value })}>
                  <option value="">Use quiz topic</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Question prompt">
              <textarea rows={2} required value={question.prompt} onChange={(e) => updateQuestion(qi, { prompt: e.target.value })} />
            </Field>
            <div className="stack">
                <span className="field-label">Options — select the correct one</span>
                {question.options.map((option, oi) => (
                  <div key={oi} className="option-editor-row">
                    <label className="check">
                      <input
                        type="radio"
                        name={`correct-${qi}`}
                        checked={option.isCorrect}
                        onChange={() =>
                          updateQuestion(qi, { options: question.options.map((o, j) => ({ ...o, isCorrect: j === oi })) })
                        }
                        aria-label={`Mark option ${oi + 1} correct`}
                      />
                      Correct
                    </label>
                    <input
                      value={option.text}
                      onChange={(e) =>
                        updateQuestion(qi, { options: question.options.map((o, j) => (j === oi ? { ...o, text: e.target.value } : o)) })
                      }
                      placeholder={`Option ${oi + 1}`}
                      aria-label={`Option ${oi + 1} text`}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-small"
                      disabled={question.options.length <= 2}
                      onClick={() => updateQuestion(qi, { options: question.options.filter((_, j) => j !== oi) })}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-outline btn-small"
                  onClick={() => updateQuestion(qi, { options: [...question.options, { text: '', isCorrect: false }] })}
                >
                  Add option
                </button>
              </div>
            <Field label="Explanation (optional)">
              <textarea rows={2} value={question.explanation} onChange={(e) => updateQuestion(qi, { explanation: e.target.value })} />
            </Field>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline btn-small"
                disabled={questions.length === 1}
                onClick={() => setQuestions((prev) => prev.filter((_, j) => j !== qi))}
              >
                Remove question
              </button>
            </div>
          </fieldset>
        ))}

        <button type="button" className="btn btn-outline" onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}>
          Add question
        </button>
        <div className="form-actions">
          <Link className="btn btn-outline" to={courseId ? `/teacher/courses/${courseId}/manage` : '/teacher'}>
            Cancel
          </Link>
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Saving…' : editing ? 'Save quiz' : 'Create quiz'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function StudentsPage() {
  const { id: routeCourseId } = useParams();
  const [courseId, setCourseId] = useState(routeCourseId ?? '');
  const [groupFilter, setGroupFilter] = useState('all');

  const coursesState = useAsync(() => get<Dto[]>('/teachers/me/courses').then(asArray), []);
  const courses = coursesState.data ?? [];

  useEffect(() => {
    if (!courseId && courses.length) setCourseId(courses[0].id);
  }, [courses, courseId]);

  const studentsState = useAsync(
    () => (courseId ? get<Dto[]>(`/courses/${courseId}/students`).then(asArray) : Promise.resolve([])),
    [courseId],
  );
  const students = studentsState.data ?? [];
  const groups = Array.from(new Set(students.map((s) => s.groupName ?? s.group?.name).filter(Boolean))) as string[];
  const filtered = students.filter((s) => groupFilter === 'all' || (s.groupName ?? s.group?.name) === groupFilter);

  return (
    <>
      <PageHeader eyebrow="Teaching" title="My students" description="Students enrolled in your courses, by group and progress." />
      <div className="search-filters">
        <Field label="Course">
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Group">
          <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
            <option value="all">All groups</option>
            {groups.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {coursesState.loading || studentsState.loading ? (
        <Loading label="Loading students…" />
      ) : studentsState.error ? (
        <ErrorBox message={studentsState.error} onRetry={studentsState.reload} />
      ) : filtered.length ? (
        <div className="table-wrap card">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Email</th>
                <th scope="col">Group</th>
                <th scope="col">Enrolled</th>
                <th scope="col">Progress</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student, i) => (
                <tr key={student.id ?? student.studentId ?? i}>
                  <td>{student.displayName ?? student.studentName ?? student.name}</td>
                  <td>{student.email}</td>
                  <td>{student.groupName ?? student.group?.name ?? '—'}</td>
                  <td>{student.enrolledAt ? formatDateTime(student.enrolledAt) : '—'}</td>
                  <td>{typeof student.progressPercent === 'number' ? `${Math.round(student.progressPercent)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No students enrolled yet" />
      )}
    </>
  );
}

export function GradingPage() {
  return (
    <>
      <PageHeader eyebrow="Teaching" title="Grading" description="Quizzes are auto-graded. Grade assignment submissions from the Assignments page." />
      <div className="dashboard-top-grid">
        <section className="panel-card">
          <h2>Quizzes</h2>
          <p className="muted">See analytics, hardest questions, and every student attempt.</p>
          <Link className="btn" to="/teacher/quizzes">Open quizzes</Link>
        </section>
        <section className="panel-card">
          <h2>Assignments</h2>
          <p className="muted">Review submitted files and save grades with feedback.</p>
          <Link className="btn" to="/teacher/assignments">Open assignments</Link>
        </section>
      </div>
    </>
  );
}
