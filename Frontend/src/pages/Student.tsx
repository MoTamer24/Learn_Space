import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { API_BASE, downloadFile, fetchObjectUrl, get, post, put, query, resolveUrl, upload, type Dto } from '../api';
import { useAuth } from '../auth';
import { CourseCard, Empty, ErrorBox, Field, KpiCard, Loading, Modal, Notice, PageHeader, ProgressBar, SearchFilters, StatusTag, WeekView, showToast } from '../components';
import { AssignmentAttachments } from '../AssignmentAttachments';
import { useAction, useAsync } from '../hooks';
import {
  asArray,
  courseLevelName,
  courseSubjectName,
  courseTeacherName,
  formatDate,
  formatDateTime,
  initials,
  dueLabel,
  pick,
  plural,
  scheduleLabel,
  statusLabel,
  teachingTypeLabel,
} from '../utils';

function useCatalog() {
  return useAsync(async () => {
    const [subjects, levels] = await Promise.all([get<Dto[]>('/catalog/subjects'), get<Dto[]>('/catalog/levels')]);
    return { subjects: asArray(subjects), levels: asArray(levels) };
  }, []);
}

function StatCards({ stats }: { stats: Dto | undefined }) {
  if (!stats) return null;
  const entries = Array.isArray(stats)
    ? stats.map((s: Dto) => [s.label ?? s.title ?? 'Stat', s.value ?? s.count ?? '—'])
    : Object.entries(stats).filter(([, v]) => typeof v === 'number' || typeof v === 'string');
  if (!entries.length) return null;
  const label = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
  return (
    <section className="stats-grid" aria-label="Overview">
      {entries.slice(0, 4).map(([key, value]) => (
        <article key={String(key)} className="card stat-card">
          <span className="muted">{label(String(key))}</span>
          <strong>{String(value)}</strong>
        </article>
      ))}
    </section>
  );
}

function TodoList({ items, compact = false }: { items: Dto[]; compact?: boolean }) {
  if (!items.length) return <p className="muted">Nothing due right now. You are all caught up.</p>;
  return (
    <ul className="upcoming-list">
      {items.map((item, i) => {
        const type = String(item.type ?? '').toLowerCase();
        const isQuiz = type.includes('quiz');
        const href = isQuiz ? `/quizzes/${item.id}` : `/courses/${item.courseId}/assignments/${item.id}`;
        const due = dueLabel(item.dueAt);
        const status = item.status ?? (isQuiz ? 'NotStarted' : 'NotSubmitted');
        return (
          <li key={`${item.type}-${item.id ?? i}`}>
            <Link to={href} className="todo-item">
              <span className={`todo-type ${isQuiz ? 'todo-type-quiz' : 'todo-type-assignment'}`} aria-hidden="true">
                {isQuiz ? '?' : '✓'}
              </span>
              <span className="todo-main">
                <span className="todo-title-row">
                  <strong>{item.title ?? 'Untitled'}</strong>
                  <StatusTag status={status} />
                </span>
                <small>
                  {isQuiz ? 'Quiz' : 'Assignment'} · {item.courseTitle ?? 'Course'}
                  {!compact && typeof item.maxPoints === 'number' ? ` · ${item.maxPoints} points` : ''}
                </small>
                <small className={`due-label due-${due.urgency}`}>{due.text}</small>
              </span>
              <span className="task-arrow" aria-hidden="true">→</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function HelpButton({ endpoint, questions, contextLabel }: { endpoint: string; questions?: Dto[]; contextLabel: string }) {
  const action = useAction();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [questionId, setQuestionId] = useState('');
  return (
    <div className="help-button-row">
      <button type="button" className="btn btn-outline" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        ? Ask your teacher — I don’t understand
      </button>
      {open && (
        <Modal
          title="Ask your teacher"
          description={`Stuck on ${contextLabel}? This starts a private conversation in Chat.`}
          onClose={() => setOpen(false)}
        >
          <Notice error={action.error} notice={action.notice} />
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!message.trim()) return;
              void action.run(async () => {
                const result = await post<Dto>(endpoint, questionId ? { message: message.trim(), questionId } : { message: message.trim() });
                setMessage('');
                setQuestionId('');
                setOpen(false);
                if (result?.conversationId) navigate(`/messages/${result.conversationId}`);
                else navigate('/chat');
              });
            }}
          >
            {questions && questions.length > 0 && (
              <Field label="About which question? (optional)">
                <select value={questionId} onChange={(e) => setQuestionId(e.target.value)}>
                  <option value="">General question</option>
                  {questions.map((q, i) => (
                    <option key={q.questionId ?? q.id ?? i} value={q.questionId ?? q.id}>
                      Question {i + 1}: {String(q.prompt ?? '').slice(0, 80)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="I don't understand…">
              <textarea rows={4} required autoFocus value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write what is confusing you…" />
            </Field>
            <div className="form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn" disabled={action.busy || !message.trim()}>
                {action.busy ? 'Sending…' : 'Send to teacher'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function StudentDashboard() {
  const { user } = useAuth();
  const dashboard = useAsync(() => get<Dto>('/dashboard/student'), []);
  if (dashboard.loading) return <Loading label="Loading your dashboard…" />;
  if (dashboard.error) return <ErrorBox message={dashboard.error} onRetry={dashboard.reload} />;
  const data = dashboard.data ?? {};
  const courses = asArray(data.courses);
  const upcoming = asArray(data.upcoming);
  const schedule = asArray(data.weeklySchedule).map((entry) => ({
    ...entry,
    href: entry.courseId ? `/courses/${entry.courseId}` : undefined,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Student dashboard"
        title={`Welcome back${user ? `, ${user.displayName.split(' ')[0]}` : ''}`}
        description={upcoming.length ? `You have ${plural(upcoming.length, 'item')} to do. Start with the next one.` : 'You are all caught up. Continue a course or explore something new.'}
        actions={<Link className="btn btn-outline" to="/explore">Find a course</Link>}
      />

      <div className="dashboard-top-grid">
        <section className="panel-card next-up" aria-labelledby="next-up-heading">
          <div className="section-heading">
            <div>
              <h2 id="next-up-heading">Next up</h2>
              <p className="muted">Actionable quizzes and assignments, soonest first.</p>
            </div>
            <Link to="/todo" className="view-all">View all →</Link>
          </div>
          <TodoList items={upcoming.slice(0, 4)} compact />
        </section>

        <section className="panel-card" aria-labelledby="my-courses-heading">
          <div className="section-heading">
            <div>
              <h2 id="my-courses-heading">My courses</h2>
              <p className="muted">{plural(courses.length, 'enrolled course')} · {plural(data.completedLectureCount ?? 0, 'completed lecture')}</p>
            </div>
            <Link to="/my-courses" className="view-all">All courses →</Link>
          </div>
          {courses.length ? (
            <ul className="course-list">
              {courses.slice(0, 5).map((course) => (
                <li key={course.id}>
                  <div className="course-list-main">
                    <span className="course-list-title"><strong>{course.title}</strong>{typeof course.progressPercent === 'number' && <span className="tag tag-blue">{Math.round(course.progressPercent)}%</span>}</span>
                    <small>{courseTeacherName(course)} · {plural(course.lectureCount ?? 0, 'lecture')}</small>
                    {typeof course.progressPercent === 'number' && <ProgressBar percent={course.progressPercent} />}
                  </div>
                  <div className="course-list-actions">
                    <Link className="btn btn-small" to={`/courses/${course.id}`}>Continue</Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inline-empty">
              <strong>No enrolled courses yet.</strong>
              <span>Explore published courses and enroll with one click.</span>
              <Link className="btn" to="/explore">Explore courses</Link>
            </div>
          )}
        </section>
      </div>

      <WeekView entries={schedule} title="Your week" emptyText="No scheduled group sessions yet. Sessions appear here after you enroll in a course group." />
    </>
  );
}

export function ExplorePage() {
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const subjectId = params.get('subject') ?? '';
  const levelId = params.get('level') ?? '';
  const setFilter = (key: string) => (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const setSearch = setFilter('q');
  const setSubjectId = setFilter('subject');
  const setLevelId = setFilter('level');
  const [debounced, setDebounced] = useState(search);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const courses = useAsync(
    () => get<Dto[]>(`/courses${query({ search: debounced, subjectId, levelId })}`),
    [debounced, subjectId, levelId],
  );

  return (
    <>
      <PageHeader eyebrow="Explore" title="Find your next course" description="Browse published courses, or switch to teachers to find a space you like." />
      <div className="tabs" aria-label="Explore">
        <span className="active" aria-current="page">Ongoing courses</span>
        <Link to="/teachers">Teachers</Link>
      </div>
      <SearchFilters
        search={search}
        onSearch={setSearch}
        subjects={catalog.data?.subjects}
        subjectId={subjectId}
        onSubject={setSubjectId}
        levels={catalog.data?.levels}
        levelId={levelId}
        onLevel={setLevelId}
      />
      {courses.loading ? (
        <Loading label="Loading courses…" />
      ) : courses.error ? (
        <ErrorBox message={courses.error} onRetry={courses.reload} />
      ) : asArray(courses.data).length ? (
        <>
        <p className="muted result-count" aria-live="polite">{plural(asArray(courses.data).length, 'course')} found</p>
        <div className="grid">
          {asArray(courses.data).map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
        </>
      ) : (
        <Empty title="No courses match these filters"><p className="muted">Try a shorter search, or clear the filters above.</p></Empty>
      )}
    </>
  );
}

function TeacherAvatar({ teacher, size = 'avatar' }: { teacher: Dto; size?: string }) {
  const [failed, setFailed] = useState(false);
  const src = resolveUrl(teacher.logoUrl) || (teacher.id ? `${API_BASE}/teachers/${teacher.id}/logo` : undefined);
  if (!src || failed) {
    return (
      <span className={`${size} avatar-placeholder`} aria-hidden="true">
        {initials(teacher.displayName ?? teacher.name)}
      </span>
    );
  }
  return <img className={size} src={src} alt="" onError={() => setFailed(true)} />;
}

export function TeachersPage() {
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const subjectId = params.get('subject') ?? '';
  const setFilter = (key: string) => (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const setSearch = setFilter('q');
  const setSubjectId = setFilter('subject');
  const [debounced, setDebounced] = useState(search);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const teachers = useAsync(() => get<Dto[]>(`/teachers${query({ search: debounced, subjectId })}`), [debounced, subjectId]);

  return (
    <>
      <PageHeader eyebrow="Explore" title="Teachers" description="Browse teacher spaces and their published courses." />
      <div className="tabs" aria-label="Explore">
        <Link to="/explore">Ongoing courses</Link>
        <span className="active" aria-current="page">Teachers</span>
      </div>
      <SearchFilters search={search} onSearch={setSearch} subjects={catalog.data?.subjects} subjectId={subjectId} onSubject={setSubjectId} />
      {teachers.loading ? (
        <Loading label="Loading teachers…" />
      ) : teachers.error ? (
        <ErrorBox message={teachers.error} onRetry={teachers.reload} />
      ) : asArray(teachers.data).length ? (
        <div className="teacher-grid">
          {asArray(teachers.data).map((teacher) => (
            <article key={teacher.id} className="card teacher-row">
              <TeacherAvatar teacher={teacher} />
              <div className="teacher-info">
                <h3>{teacher.displayName ?? teacher.name}</h3>
                <p className="muted">
                  {asArray(teacher.subjects).map((s) => s.name).join(', ') || teachingTypeLabel(teacher.teachingType)}
                  {typeof teacher.courseCount === 'number' ? ` · ${teacher.courseCount} course${teacher.courseCount === 1 ? '' : 's'}` : ''}
                </p>
              </div>
              <Link className="btn btn-outline" to={`/teachers/${teacher.id}`}>
                View Space
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="No teachers match these filters"><p className="muted">Try a shorter search, or clear the filters above.</p></Empty>
      )}
    </>
  );
}

export function TeacherSpacePage() {
  const { id } = useParams();
  const [bannerFailed, setBannerFailed] = useState(false);
  const teacher = useAsync(() => get<Dto>(`/teachers/${id}`), [id]);
  if (teacher.loading) return <Loading label="Loading teacher space…" />;
  if (teacher.error) return <ErrorBox message={teacher.error} onRetry={teacher.reload} />;
  const detail = teacher.data ?? {};
  const data = detail.teacher ?? detail;
  const courses = asArray(detail.courses);
  const bannerSrc = resolveUrl(data.bannerUrl) || `${API_BASE}/teachers/${id}/banner`;

  return (
    <>
      {!bannerFailed && <img className="banner" src={bannerSrc} alt="" onError={() => setBannerFailed(true)} />}
      <div className="space-header">
        <TeacherAvatar teacher={data} size="avatar avatar-large" />
        <div>
          <h1>{data.displayName ?? data.name}</h1>
          <p className="muted">
            {[teachingTypeLabel(data.teachingType), asArray(data.subjects).map((s) => s.name).join(', '), asArray(data.levels).map((l) => l.name).join(', ')]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </div>
      {data.bio && <p className="space-bio">{data.bio}</p>}
      <h2 className="section-heading">Courses</h2>
      {courses.length ? (
        <div className="grid">
          {courses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      ) : (
        <Empty title="No published courses yet" />
      )}
    </>
  );
}

export function MyCoursesPage() {
  const enrollments = useAsync(() => get<Dto[]>('/enrollments/me'), []);
  if (enrollments.loading) return <Loading label="Loading your courses…" />;
  if (enrollments.error) return <ErrorBox message={enrollments.error} onRetry={enrollments.reload} />;
  const list = asArray(enrollments.data);

  return (
    <>
      <PageHeader eyebrow="Learning" title="My courses" description="Pick up where you left off in your enrolled courses." actions={<Link className="btn btn-outline" to="/explore">Explore more</Link>} />
      {list.length ? (
        <div className="grid">
          {list.map((enrollment) => {
            const course = enrollment.course ?? enrollment;
            const merged = {
              ...course,
              isEnrolled: true,
              progressPercent: course.progressPercent,
              groups: enrollment.group ? [enrollment.group, ...asArray(course.groups).filter((g) => g.id !== enrollment.group.id)] : course.groups,
            };
            return (
              <CourseCard
                key={enrollment.enrollmentId ?? enrollment.id ?? course.id}
                course={merged}
                action={
                  <Link className="btn btn-outline" to={`/courses/${course.id}`}>
                    Open course
                  </Link>
                }
              />
            );
          })}
        </div>
      ) : (
        <Empty title="You are not enrolled in any course yet">
          <Link className="btn" to="/explore">
            Explore courses
          </Link>
        </Empty>
      )}
    </>
  );
}

export function CourseDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const section = location.pathname.endsWith('/lectures') ? 'lectures'
    : location.pathname.endsWith('/quizzes') ? 'quizzes'
    : location.pathname.endsWith('/assignments') ? 'assignments' : 'overview';
  const action = useAction();
  const [groupId, setGroupId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('newest');

  const detail = useAsync(async () => {
    const course = await get<Dto>(`/courses/${id}`);
    const canSeeContent = course.isEnrolled || (user?.role === 'Teacher' && course.teacherId === user.id) || course.isOwner;
    let lectures: Dto[] = [];
    let quizzes: Dto[] = [];
    let assignments: Dto[] = [];
    if (canSeeContent) {
      [lectures, quizzes, assignments] = await Promise.all([
        get<Dto[]>(`/courses/${id}/lectures`).then(asArray).catch(() => []),
        get<Dto[]>(`/courses/${id}/quizzes`).then(asArray).catch(() => []),
        get<Dto[]>(`/courses/${id}/assignments`).then(asArray).catch(() => []),
      ]);
    }
    return { course, lectures, quizzes, assignments, canSeeContent };
  }, [id, user?.id]);

  const course = detail.data?.course;
  const groups = useMemo(() => asArray(course?.groups), [course]);

  useEffect(() => {
    if (groups.length && !groupId) {
      const preferred = groups.find((g) => g.isDefault) ?? groups[0];
      setGroupId(preferred.id);
    }
  }, [groups, groupId]);

  if (detail.loading) return <Loading label="Loading course…" />;
  if (detail.error || !course) return <ErrorBox message={detail.error ?? 'Course not found.'} onRetry={detail.reload} />;

  const isOwner = user?.role === 'Teacher' && (course.teacherId === user.id || course.isOwner);
  const enroll = () =>
    void action.run(async () => {
      await post(`/courses/${id}/enroll`, groupId ? { groupId } : {});
      detail.reload();
    }, 'You are enrolled. Welcome aboard!');

  const applyListControls = (items: Dto[], dateKey: string) => {
    const filtered = items.filter((item) =>
      (!search || `${item.title ?? ''} ${item.description ?? ''}`.toLowerCase().includes(search.toLowerCase())) &&
      (!statusFilter || String(item.mySubmission?.status ?? item.myAttempt?.status ?? (item.maxPoints !== undefined && !item.mySubmission ? 'NotSubmitted' : item.questionCount !== undefined && !item.myAttempt ? 'NotStarted' : item.status ?? '')) === statusFilter));
    return [...filtered].sort((a, b) => {
      if (sort === 'title') return String(a.title ?? '').localeCompare(String(b.title ?? ''));
      if (sort === 'status') return String(a.mySubmission?.status ?? a.myAttempt?.status ?? a.status ?? '').localeCompare(String(b.mySubmission?.status ?? b.myAttempt?.status ?? b.status ?? ''));
      const ad = new Date(a[dateKey] ?? a.createdAt ?? 0).getTime() || 0;
      const bd = new Date(b[dateKey] ?? b.createdAt ?? 0).getTime() || 0;
      return sort === 'oldest' || sort === 'due' ? ad - bd : bd - ad;
    });
  };
  const lectures = applyListControls(detail.data?.lectures ?? [], 'scheduledAt');
  const quizzes = applyListControls(detail.data?.quizzes ?? [], 'dueAt');
  const assignments = applyListControls(detail.data?.assignments ?? [], 'dueAt');
  const upcoming: Dto[] = [
    ...assignments.filter((a) => !a.mySubmission).map((a) => ({ ...a, kind: 'Assignment', href: `/courses/${id}/assignments/${a.id}` })),
    ...quizzes.filter((q) => !q.myAttempt || q.myAttempt.status === 'InProgress').map((q) => ({ ...q, kind: 'Quiz', href: `/quizzes/${q.id}` })),
  ].sort((a: Dto, b: Dto) => new Date(a.dueAt ?? '9999-12-31').getTime() - new Date(b.dueAt ?? '9999-12-31').getTime()).slice(0, 5);
  const nextLecture = (detail.data?.lectures ?? []).find((l) => !l.isCompleted) ?? (detail.data?.lectures ?? [])[0];
  const listControls = (statuses: [string, string][]) => (
    <div className="filter-bar card list-controls">
      <Field label="Search"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title" /></Field>
      <Field label="Status">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Sort by">
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="due">Due / scheduled soonest</option>
          <option value="title">Title A–Z</option>
          <option value="status">Status</option>
        </select>
      </Field>
    </div>
  );

  return (
    <>
      <PageHeader
        backTo={user?.role === 'Teacher' ? '/teacher' : course.isEnrolled ? '/my-courses' : '/explore'}
        backLabel={user?.role === 'Teacher' ? 'Teacher dashboard' : course.isEnrolled ? 'My courses' : 'Explore courses'}
        eyebrow={`${courseSubjectName(course)}${courseLevelName(course) ? ` · ${courseLevelName(course)}` : ''}`}
        title={course.title}
        description={course.description || undefined}
      />
      <p className="tag-row">
        <StatusTag status={course.status} />
        {course.isEnrolled && <span className="tag tag-blue">Enrolled</span>}
        <span className="muted">by {course.teacherId ? <Link to={`/teachers/${course.teacherId}`}>{courseTeacherName(course)}</Link> : courseTeacherName(course)}</span>
        {typeof course.lectureCount === 'number' && <span className="muted">{plural(course.lectureCount, 'lecture')}</span>}
        {typeof course.enrollmentCount === 'number' && <span className="muted">{plural(course.enrollmentCount, 'student')}</span>}
      </p>
      {(course.startDate || course.endDate) && (
        <p className="muted">
          {formatDate(course.startDate)} – {formatDate(course.endDate)}
        </p>
      )}
      {typeof course.progressPercent === 'number' && course.isEnrolled && (
        <div className="card card-body">
          <ProgressBar percent={course.progressPercent} />
        </div>
      )}

      <Notice error={action.error} notice={action.notice} />

      {detail.data?.canSeeContent && (
        <nav className="manage-tabs course-tabs" aria-label="Course sections">
          <NavLink end to={`/courses/${id}`} className={({ isActive }) => isActive ? 'active' : ''}>Overview</NavLink>
          <NavLink to={`/courses/${id}/lectures`} className={({ isActive }) => isActive ? 'active' : ''}>Lectures ({detail.data.lectures.length})</NavLink>
          <NavLink to={`/courses/${id}/quizzes`} className={({ isActive }) => isActive ? 'active' : ''}>Quizzes ({detail.data.quizzes.length})</NavLink>
          <NavLink to={`/courses/${id}/assignments`} className={({ isActive }) => isActive ? 'active' : ''}>Assignments ({detail.data.assignments.length})</NavLink>
        </nav>
      )}

      {isOwner && (
        <p className="card-actions">
          <Link className="btn" to={`/teacher/courses/${course.id}/manage`}>
            Manage course
          </Link>
          <Link className="btn btn-outline" to={`/teacher/courses/${course.id}/students`}>
            Students
          </Link>
        </p>
      )}

      {user?.role === 'Student' && !course.isEnrolled && (
        <section className="card card-body" aria-labelledby="enroll-heading">
          <h2 id="enroll-heading">Enroll in this course</h2>
          {groups.length > 1 ? (
            <Field label="Choose your group">
              <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                {groups.map((group) => (
                  <option key={group.id} value={group.id} disabled={group.capacity && group.enrolledCount >= group.capacity}>
                    {group.name} · {scheduleLabel(group.schedules)}
                    {group.capacity ? ` · ${group.enrolledCount ?? 0}/${group.capacity}` : ''}
                  </option>
                ))}
              </select>
            </Field>
          ) : groups.length === 1 ? (
            <p className="muted">
              {groups[0].name} · {scheduleLabel(groups[0].schedules)}
            </p>
          ) : null}
          <button type="button" className="btn" disabled={action.busy} onClick={enroll}>
            {action.busy ? 'Enrolling…' : 'Enroll'}
          </button>
        </section>
      )}

      {detail.data?.canSeeContent ? (
        <>
          {section === 'overview' && (
            <>
              <section className="kpi-grid section-gap" aria-label="Course summary">
                <KpiCard label="Progress" value={`${Math.round(course.progressPercent ?? 0)}%`} hint={`${detail.data.lectures.filter((l) => l.isCompleted).length} of ${detail.data.lectures.length} lectures completed`} tone="blue" />
                <KpiCard label="Lectures" value={detail.data.lectures.length} tone="teal" />
                <KpiCard label="Quizzes" value={detail.data.quizzes.length} hint={`${detail.data.quizzes.filter((q) => q.myAttempt?.status === 'Graded').length} completed`} tone="violet" />
                <KpiCard label="Assignments" value={detail.data.assignments.length} hint={`${detail.data.assignments.filter((a) => a.mySubmission).length} submitted`} tone="orange" />
              </section>
              <div className="dashboard-top-grid section-gap">
                <section className="panel-card">
                  <div className="section-heading"><h2>Continue learning</h2></div>
                  {nextLecture ? (
                    <>
                      <p><strong>{nextLecture.title}</strong></p>
                      {nextLecture.description && <p className="muted">{nextLecture.description}</p>}
                      <Link className="btn" to={`/courses/${id}/lectures/${nextLecture.id}`}>{nextLecture.isCompleted ? 'Review lecture' : 'Continue lecture'} →</Link>
                    </>
                  ) : <p className="muted">No lectures have been added yet.</p>}
                </section>
                <section className="panel-card">
                  <div className="section-heading"><h2>Upcoming work</h2><Link className="view-all" to="/todo">To do →</Link></div>
                  {upcoming.length ? (
                    <ul className="upcoming-list">
                      {upcoming.map((item) => (
                        <li key={`${item.kind}-${item.id}`}>
                          <Link className="todo-item" to={item.href}>
                            <span className={`todo-type ${item.kind === 'Quiz' ? 'todo-type-quiz' : 'todo-type-assignment'}`} aria-hidden="true">{item.kind === 'Quiz' ? '?' : '✓'}</span>
                            <span className="todo-main"><strong>{item.title}</strong><small>{item.kind} · {dueLabel(item.dueAt).text}</small></span>
                            <span className="task-arrow" aria-hidden="true">→</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted">Nothing upcoming. You are all caught up in this course.</p>}
                </section>
              </div>
            </>
          )}

          {section === 'lectures' && (<>
          {listControls([['Published', 'Published'], ['Draft', 'Draft']])}
          <section className="section-gap" aria-labelledby="lectures-heading">
            <h2 id="lectures-heading">Lectures</h2>
            {lectures.length ? (
              <div className="lecture-list">
                {lectures.map((lecture) => (
                  <Link key={lecture.id} className="lecture-card" to={`/courses/${id}/lectures/${lecture.id}`}>
                    <span className="lecture-card-head">
                      <strong>{lecture.title}</strong>
                      <span className="muted small">{lecture.scheduledAt ? formatDateTime(lecture.scheduledAt) : ''}</span>
                    </span>
                    {lecture.description && <span className="muted">{lecture.description}</span>}
                    <span className="lecture-availability">
                      <span>{lecture.hasVideo ? '✓ Video' : '— Video'}</span>
                      <span>{asArray(lecture.resources).length ? `✓ ${asArray(lecture.resources).length} resources` : '— Resources'}</span>
                      <span>{asArray(lecture.quizzes).length ? '✓ Quiz' : '— Quiz'}</span>
                      {lecture.isCompleted ? <span className="tag tag-success">Completed</span> : null}
                    </span>
                    <span className="lecture-open">Open lecture →</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">{detail.data.lectures.length ? 'No lectures match these filters.' : 'No lectures have been added yet.'}</p>
            )}
          </section>
          </>)}

          {section === 'assignments' && (<>
          {listControls([['NotSubmitted', 'Not submitted'], ['Submitted', 'Submitted'], ['Graded', 'Graded'], ['Published', 'Published'], ['Draft', 'Draft']])}
          <section className="card card-body section-gap" aria-labelledby="assignments-heading">
            <h2 id="assignments-heading">Assignments</h2>
            {assignments.length ? (
              <div className="course-item-list">
                {assignments.map((assignment) => (
                  <article key={assignment.id} className="course-content-item">
                    <span className="tag tag-blue">Assignment</span>
                    <h3>{assignment.title}</h3>
                    <p className="muted">
                      {assignment.dueAt ? `Due ${formatDateTime(assignment.dueAt)} · ` : ''}
                      {assignment.maxPoints} points
                      {assignment.mySubmission ? ` · ${statusLabel(assignment.mySubmission.status)}` : ''}
                    </p>
                    <Link className="resource-link" to={`/courses/${id}/assignments/${assignment.id}`}>
                      Open assignment
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">{detail.data.assignments.length ? 'No assignments match these filters.' : 'No assignments yet.'}</p>
            )}
          </section>
          </>)}

          {section === 'quizzes' && (<>
          {listControls([['NotStarted', 'Not started'], ['InProgress', 'In progress'], ['Graded', 'Graded'], ['Published', 'Published'], ['Draft', 'Draft']])}
          <section className="card card-body section-gap" aria-labelledby="quizzes-heading">
            <h2 id="quizzes-heading">Quizzes</h2>
            {quizzes.length ? (
              <div className="course-item-list">
                {quizzes.map((quiz) => (
                  <article key={quiz.id} className="course-content-item">
                    <span className="tag">Quiz</span>
                    <h3>{quiz.title}</h3>
                    <p className="muted">
                      {quiz.questionCount ?? asArray(quiz.questions).length} questions · {quiz.totalPoints} points
                      {quiz.dueAt ? ` · Due ${formatDateTime(quiz.dueAt)}` : ''}
                      {quiz.myAttempt ? ` · ${statusLabel(quiz.myAttempt.status)}` : ''}
                    </p>
                    <Link className="resource-link" to={`/quizzes/${quiz.id}`}>
                      {quiz.myAttempt ? 'View quiz' : 'Take quiz'}
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">{detail.data.quizzes.length ? 'No quizzes match these filters.' : 'No quizzes yet.'}</p>
            )}
          </section>
          </>)}
        </>
      ) : (
        user?.role === 'Student' && <p className="muted section-gap">Enroll to watch lectures, open resources, and take quizzes.</p>
      )}
      {user?.role === 'Teacher' && !isOwner && (
        <p className="muted section-gap">
          This course belongs to another teacher.{' '}
          <button type="button" className="link-button" onClick={() => navigate('/teacher')}>
            Back to your dashboard
          </button>
        </p>
      )}
    </>
  );
}

function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function LecturePage() {
  const { courseId, lectureId } = useParams();
  const { user } = useAuth();
  const action = useAction();
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [transcript, setTranscript] = useState<Dto | null>(null);
  const [activeSegment, setActiveSegment] = useState(-1);
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [transcriptTick, setTranscriptTick] = useState(0);
  const [speed, setSpeed] = useState(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const segmentRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const detail = useAsync(async () => {
    const [course, lectures] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      get<Dto[]>(`/courses/${courseId}/lectures`).then(asArray),
    ]);
    const lecture = lectures.find((l) => String(l.id) === String(lectureId)) ?? null;
    return { course, lectures, lecture };
  }, [courseId, lectureId]);

  const lecture = detail.data?.lecture;
  const hasVideo = Boolean(lecture && lecture.hasVideo);

  useEffect(() => {
    setCompleted(Boolean(lecture?.isCompleted));
  }, [lecture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    setVideoUrl(null);
    setVideoError(null);
    if (!lecture || !hasVideo) return;
    get<Dto>(`/courses/${courseId}/lectures/${lectureId}/video-url`)
      .then((data) => {
        if (!cancelled) setVideoUrl(resolveUrl(String(data.url ?? '')) ?? null);
      })
      .catch((err) => {
        if (!cancelled) setVideoError(err instanceof Error ? err.message : 'Could not load the video.');
      });
    return () => { cancelled = true; };
  }, [courseId, lectureId, hasVideo, lecture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const load = async () => {
      try {
        const data = await get<Dto>(`/courses/${courseId}/lectures/${lectureId}/transcript`);
        if (cancelled) return;
        setTranscript(data);
        if (data.status === 'Uploaded' || data.status === 'Transcribing') {
          timer = window.setTimeout(load, 4000);
        }
      } catch {
        if (!cancelled) setTranscript(null);
      }
    };
    if (lecture) void load();
    return () => { cancelled = true; if (timer) window.clearTimeout(timer); };
  }, [courseId, lectureId, lecture?.id, transcriptTick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (detail.loading) return <Loading label="Loading lecture…" />;
  if (detail.error) return <ErrorBox message={detail.error} onRetry={detail.reload} />;
  if (!lecture) {
    return (
      <Empty title="Lecture not found">
        <Link className="btn" to={`/courses/${courseId}`}>
          Back to course
        </Link>
      </Empty>
    );
  }

  const course = detail.data?.course ?? {};
  const lectures = detail.data?.lectures ?? [];
  const index = lectures.findIndex((l) => String(l.id) === String(lectureId));
  const resources = asArray(lecture.resources);
  const quizzes = asArray(lecture.quizzes);

  const saveProgress = (isCompleted: boolean, watchSeconds?: number) => {
    if (user?.role !== 'Student') return;
    void put(`/courses/${courseId}/lectures/${lectureId}/progress`, {
      isCompleted,
      watchSeconds: watchSeconds !== undefined ? Math.floor(watchSeconds) : lecture.watchSeconds ?? 0,
    }).catch(() => undefined);
  };

  return (
    <>
      <PageHeader
        backTo={`/courses/${courseId}`}
        backLabel="Back to course"
        eyebrow={`${course.title} · ${courseSubjectName(course)}`}
        title={lecture.title}
        description={lecture.description || undefined}
      />
      <p className="tag-row">
        <StatusTag status={lecture.status} />
        <StatusTag status={lecture.videoStatus} />
        {completed && <span className="tag tag-success">Completed</span>}
        <span className="muted">{lecture.scheduledAt ? formatDateTime(lecture.scheduledAt) : ''} · {courseTeacherName(course)}</span>
      </p>
      <Notice error={action.error} notice={action.notice} />

      <div className="lecture-layout">
        <section className="card card-body" aria-labelledby="video-heading">
          <h2 id="video-heading">Main video</h2>
          <div className="lecture-player">
            {videoUrl ? (
              <video
                ref={videoRef}
                controls
                playsInline
                preload="metadata"
                src={videoUrl}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  const segs = asArray(transcript?.segments);
                  const idx = segs.findIndex((seg) => t >= Number(seg.start) && t < Number(seg.end));
                  if (idx !== activeSegment) {
                    setActiveSegment(idx);
                    if (idx >= 0) segmentRefs.current[idx]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                  }
                }}
                onPause={(e) => saveProgress(completed, e.currentTarget.currentTime)}
                onEnded={(e) => {
                  setCompleted(true);
                  saveProgress(true, e.currentTarget.currentTime);
                }}
              />
            ) : videoError ? (
              <p className="muted">{videoError}</p>
            ) : hasVideo ? (
              <p className="muted">Loading video…</p>
            ) : (
              <p className="muted">No main video has been attached to this lecture yet.</p>
            )}
          </div>
          {videoUrl && (
            <div className="speed-row" aria-label="Playback speed">
              <span className="muted small">Speed</span>
              {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <button key={rate} type="button" className={`speed-chip${speed === rate ? ' active' : ''}`} aria-pressed={speed === rate}
                  onClick={() => { setSpeed(rate); if (videoRef.current) videoRef.current.playbackRate = rate; }}>
                  {rate}×
                </button>
              ))}
            </div>
          )}
          {user?.role === 'Student' && (
            <button
              type="button"
              className="btn btn-outline section-gap"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  const next = !completed;
                  await put(`/courses/${courseId}/lectures/${lectureId}/progress`, {
                    isCompleted: next,
                    watchSeconds: lecture.watchSeconds ?? 0,
                  });
                  setCompleted(next);
                }, completed ? 'Marked as not completed.' : 'Lecture marked as completed.')
              }
            >
              {completed ? '✓ Completed — undo' : 'Mark as completed'}
            </button>
          )}
        </section>

        <aside className="stack">
          <section className="card card-body" aria-labelledby="resources-heading">
            <h2 id="resources-heading">Lecture materials</h2>
            {resources.length ? (
              <div className="resource-list">
                {resources.map((resource) => {
                  const isLink = String(resource.type ?? '').toLowerCase().includes('link') || Boolean(resource.url);
                  return isLink ? (
                    <a key={resource.id} className="lecture-material" href={resource.url} target="_blank" rel="noopener noreferrer">
                      <span className="lecture-material-icon">↗</span>
                      <span>
                        <strong>{resource.title}</strong>
                        <small className="muted">External resource</small>
                      </span>
                    </a>
                  ) : (
                    <button
                      key={resource.id}
                      type="button"
                      className="lecture-material"
                      onClick={() =>
                        void action.run(() =>
                          downloadFile(
                            `/courses/${courseId}/lectures/${lectureId}/resources/${resource.id}/download`,
                            resource.fileName ?? resource.title ?? 'resource',
                          ),
                        )
                      }
                    >
                      <span className="lecture-material-icon">PDF</span>
                      <span>
                        <strong>{resource.title}</strong>
                        <small className="muted">{resource.fileName ?? 'Download file'}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted">No materials have been added to this lecture.</p>
            )}
          </section>

          <section className="card card-body" aria-labelledby="lecture-quiz-heading">
            <h2 id="lecture-quiz-heading">Quiz</h2>
            {quizzes.length ? (
              quizzes.map((quiz) => (
                <div key={quiz.id} className="stack">
                  <span className="tag">Quiz</span>
                  <h3>{quiz.title}</h3>
                  {quiz.instructions && <p>{quiz.instructions}</p>}
                  <p className="muted">
                    {quiz.dueAt ? `Due ${formatDateTime(quiz.dueAt)} · ` : ''}
                    {quiz.totalPoints} points
                  </p>
                  <Link className="btn" to={`/quizzes/${quiz.id}`}>
                    Take quiz
                  </Link>
                </div>
              ))
            ) : (
              <p className="muted">No quiz is attached to this lecture.</p>
            )}
          </section>
        </aside>
      </div>


      <section className="card card-body section-gap" aria-labelledby="transcript-heading">
        <h2 id="transcript-heading">Transcript</h2>
        {!transcript || transcript.status === 'None' ? (
          <p className="muted">No transcript yet. Upload a video and it will be transcribed automatically.</p>
        ) : transcript.status === 'Uploaded' || transcript.status === 'Transcribing' ? (
          <p className="muted">⏳ Transcribing lecture… this updates automatically.</p>
        ) : transcript.status === 'Failed' ? (
          <>
            <p className="muted">Transcription failed{transcript.error ? `: ${transcript.error}` : '.'}</p>
            {user?.role === 'Teacher' && (
              <button type="button" className="btn" disabled={action.busy}
                onClick={() => void action.run(async () => {
                  await post(`/courses/${courseId}/lectures/${lectureId}/transcription/retry`, {});
                  setTranscript({ ...transcript, status: 'Uploaded', error: null });
                  setTranscriptTick((t) => t + 1);
                }, 'Transcription queued again.')}>
                Retry transcription
              </button>
            )}
          </>
        ) : (
          <>
          <div className="transcript-tools">
            <label className="field transcript-search">
              <span>Search transcript</span>
              <input type="search" value={transcriptQuery} onChange={(e) => setTranscriptQuery(e.target.value)} placeholder="اكتب كلمة من المحاضرة…" />
            </label>
            <button type="button" className="btn btn-outline btn-small" onClick={() => {
              const text = asArray(transcript.segments).map((seg) => `[${formatTimestamp(Number(seg.start))}] ${seg.text}`).join('\n');
              void navigator.clipboard?.writeText(text).then(() => showToast('Transcript copied.'));
            }}>Copy transcript</button>
          </div>
          {transcriptQuery.trim() && (
            <p className="muted small" aria-live="polite">
              {plural(asArray(transcript.segments).filter((seg) => String(seg.text ?? '').includes(transcriptQuery.trim())).length, 'matching line')}
            </p>
          )}
          <div className="transcript-panel">
            {asArray(transcript.segments).map((seg, i) => ({ seg, i })).filter(({ seg }) => !transcriptQuery.trim() || String(seg.text ?? '').includes(transcriptQuery.trim())).map(({ seg, i }) => (
              <button key={seg.index ?? i} type="button"
                ref={(el) => { segmentRefs.current[i] = el; }}
                className={`transcript-line${i === activeSegment ? ' active' : ''}`}
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = Number(seg.start);
                    void videoRef.current.play().catch(() => undefined);
                  }
                }}>
                <span className="transcript-time">{formatTimestamp(Number(seg.start))}</span>
                <span className="transcript-text" dir="rtl" lang="ar">{seg.text}</span>
              </button>
            ))}
            {transcriptQuery.trim() && !asArray(transcript.segments).some((seg) => String(seg.text ?? '').includes(transcriptQuery.trim())) && (
              <p className="muted">No transcript line contains “{transcriptQuery.trim()}”.</p>
            )}
          </div>
          </>
        )}
      </section>

      <nav className="lecture-pager" aria-label="Lecture navigation">
        {index > 0 && (
          <Link className="lecture-pager-link" to={`/courses/${courseId}/lectures/${lectures[index - 1].id}`}>
            <span className="muted small">Previous lecture</span>
            <strong>{lectures[index - 1].title}</strong>
          </Link>
        )}
        {index >= 0 && index < lectures.length - 1 && (
          <Link className="lecture-pager-link pager-next" to={`/courses/${courseId}/lectures/${lectures[index + 1].id}`}>
            <span className="muted small">Next lecture</span>
            <strong>{lectures[index + 1].title}</strong>
          </Link>
        )}
      </nav>
    </>
  );
}

function AttemptResult({ attempt, quiz }: { attempt: Dto; quiz?: Dto }) {
  const answers = asArray(attempt.answers);
  const score = attempt.score;
  const max = attempt.totalPoints ?? quiz?.totalPoints;
  const pending = String(attempt.status ?? '') === 'PendingGrading';
  return (
    <section className="card card-body" aria-labelledby="result-heading">
      <div className="section-heading">
        <h2 id="result-heading">Your result</h2>
        <StatusTag status={attempt.status} />
      </div>
      {attempt.submittedAt && <p className="muted">Submitted {formatDateTime(attempt.submittedAt)}</p>}
      {score !== undefined && score !== null ? (
        <p className="score-line">
          Score: <strong>{score}</strong>
          {max !== undefined ? ` / ${max}` : ''}
        </p>
      ) : (
        <p className="muted">Your final score will appear after grading.</p>
      )}
      {attempt.feedback && (
        <p className="submission-answer">
          <strong>Teacher feedback:</strong> {attempt.feedback}
        </p>
      )}
      {pending && <p className="alert alert-info">Written answers are waiting for your teacher to grade them.</p>}
      {answers.length > 0 && (
        <div className="stack section-gap">
          {answers.map((answer, i) => {
            const selected = answer.selectedOptionText ?? asArray(answer.options).find((o) => o.id === answer.selectedOptionId)?.text;
            const correct = answer.correctOptionText ?? asArray(answer.options).find((o) => o.isCorrect)?.text;
            return (
              <article key={answer.id ?? i} className="question-card">
                <p className="tag-row">
                  <span className="tag tag-gray">Question {i + 1}</span>
                  {answer.topicName && <span className="tag">{answer.topicName}</span>}
                  {answer.isCorrect === true && <span className="tag tag-success">Correct</span>}
                  {answer.isCorrect === false && <span className="tag tag-danger">Incorrect</span>}
                </p>
                <h3>{answer.prompt ?? `Question ${i + 1}`}</h3>
                {answer.textAnswer && (
                  <p>
                    <strong>Your answer:</strong>
                    <span className="submission-answer block">{answer.textAnswer}</span>
                  </p>
                )}
                {selected && <p><strong>Your answer:</strong> {selected}</p>}
                {!selected && !answer.textAnswer && <p className="muted">No answer submitted.</p>}
                {correct && correct !== selected && <p><strong>Correct answer:</strong> {correct}</p>}
                {answer.explanation && <p className="muted">{answer.explanation}</p>}
                <p className="muted">
                  {answer.awardedPoints ?? '—'} / {answer.points ?? ''} points
                  {answer.teacherNote ? ` · ${answer.teacherNote}` : ''}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function QuizPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const action = useAction();
  const [attempt, setAttempt] = useState<Dto | null>(null);
  const [answers, setAnswers] = useState<Record<string, { selectedOptionId?: string; textAnswer?: string }>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const draftKey = attempt?.id ? `learnspace-quiz-draft-${attempt.id}` : null;
  useEffect(() => {
    if (!draftKey || !attempt || attempt.status !== 'InProgress') return;
    try { localStorage.setItem(draftKey, JSON.stringify(answers)); } catch { /* storage unavailable */ }
    // Server autosave (debounced) so one attempt survives a disconnect/device switch.
    const timer = setTimeout(() => {
      const payload = asArray(attempt.answers).map((answer: Dto) => ({
        questionId: answer.questionId,
        selectedOptionId: answers[answer.id]?.selectedOptionId ?? null,
        textAnswer: answers[answer.id]?.textAnswer ?? null,
      }));
      post(`/attempts/${attempt.id}/answers`, { answers: payload }).catch(() => { /* local draft still saved */ });
    }, 800);
    return () => clearTimeout(timer);
  }, [answers, draftKey, attempt]);
  useEffect(() => {
    if (!attempt || attempt.status !== 'InProgress') return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [attempt]);

  const quizState = useAsync(async () => get<Dto>(`/quizzes/${id}`), [id]);
  const quiz = quizState.data;
  const existingAttemptId = quiz?.myAttempt?.id;

  useEffect(() => {
    if (!existingAttemptId || attempt) return;
    get<Dto>(`/attempts/${existingAttemptId}`)
      .then((loaded) => {
        setAttempt(loaded);
        const restored: Record<string, { selectedOptionId?: string; textAnswer?: string }> = {};
        for (const answer of asArray(loaded.answers)) {
          if (answer.id) restored[answer.id] = { selectedOptionId: answer.selectedOptionId ?? undefined, textAnswer: answer.textAnswer ?? undefined };
        }
        try {
          const draft = localStorage.getItem(`learnspace-quiz-draft-${loaded.id}`);
          if (draft && loaded.status === 'InProgress') Object.assign(restored, JSON.parse(draft));
        } catch { /* ignore corrupt draft */ }
        setAnswers(restored);
      })
      .catch(() => undefined);
  }, [existingAttemptId, attempt]);

  const deadline = attempt?.deadlineAt ? new Date(attempt.deadlineAt).getTime() : null;
  const isSubmitted = Boolean(attempt && attempt.status !== 'InProgress');

  useEffect(() => {
    if (!deadline || isSubmitted) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.floor((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline, isSubmitted]);

  if (quizState.loading) return <Loading label="Loading quiz…" />;
  if (quizState.error || !quiz) return <ErrorBox message={quizState.error ?? 'Quiz not found.'} onRetry={quizState.reload} />;

  if (user?.role === 'Teacher') {
    return (
      <>
        <PageHeader
          backTo={quiz.courseId ? `/teacher/courses/${quiz.courseId}/manage` : '/teacher'}
          backLabel="Back to course"
          eyebrow={quiz.courseTitle ?? 'Quiz'}
          title={quiz.title}
          description={`${plural(quiz.questionCount ?? asArray(quiz.questions).length, 'question')} · ${quiz.totalPoints} points · ${quiz.durationMinutes} minutes`}
        />
        <p className="card-actions">
          <Link className="btn" to={`/teacher/quizzes/${quiz.id}/edit`}>Edit quiz</Link>
          <Link className="btn btn-outline" to={`/teacher/quizzes/${quiz.id}`}>View analytics</Link>
        </p>
      </>
    );
  }

  const questions = asArray(attempt?.answers);
  const answeredCount = questions.filter((q) => {
    const value = answers[q.id];
    return Boolean(value?.selectedOptionId || value?.textAnswer?.trim());
  }).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const start = () =>
    void action.run(async () => {
      const started = await post<Dto>(`/quizzes/${id}/attempts`, {});
      setAttempt(started);
      setAnswers({});
      setConfirmingSubmit(false);
    });

  const submit = () => {
    if (!attempt) return;
    void action.run(async () => {
      const payload = questions.map((answer) => ({
        questionId: answer.questionId,
        selectedOptionId: answers[answer.id]?.selectedOptionId ?? null,
        textAnswer: answers[answer.id]?.textAnswer?.trim() ? answers[answer.id]?.textAnswer : null,
      }));
      const result = await post<Dto>(`/attempts/${attempt.id}/submit`, { answers: payload });
      setAttempt(result);
      try { localStorage.removeItem(`learnspace-quiz-draft-${attempt.id}`); } catch { /* ignore */ }
      setConfirmingSubmit(false);
      quizState.reload();
    }, 'Quiz submitted.');
  };

  return (
    <section className="page-narrow">
      <PageHeader
        backTo={quiz.courseId ? `/courses/${quiz.courseId}` : '/todo'}
        backLabel={quiz.courseId ? 'Back to course' : 'Back to To do'}
        eyebrow={quiz.courseTitle ? `${quiz.courseTitle} · Quiz` : 'Quiz'}
        title={quiz.title}
        description={quiz.instructions || undefined}
      />
      <div className="quiz-meta card card-body">
        <span>{plural(quiz.questionCount ?? questions.length, 'question')}</span>
        <span>{quiz.totalPoints} points</span>
        <span>{quiz.durationMinutes} minutes</span>
        <span>One attempt only</span>
        {quiz.dueAt && <span className={`due-label due-${dueLabel(quiz.dueAt).urgency}`}>{dueLabel(quiz.dueAt).text}</span>}
        {attempt && <StatusTag status={attempt.status} />}
        {secondsLeft !== null && !isSubmitted && (
          <span className={`timer${secondsLeft < 300 ? ' timer-urgent' : ''}`} role="timer">
            Time left {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </span>
        )}
      </div>
      <Notice error={action.error} notice={action.notice} />

      {!attempt && (
        <section className="card card-body">
          <h2>Ready to start?</h2>
          <p className="muted">The timer starts when you begin. You can review every question before submitting.</p>
          <button type="button" className="btn" disabled={action.busy} onClick={start}>
            {action.busy ? 'Starting…' : existingAttemptId ? 'Resume quiz' : 'Start quiz'}
          </button>
        </section>
      )}

      {attempt && isSubmitted && <AttemptResult attempt={attempt} quiz={quiz} />}

      {attempt && !isSubmitted && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (unansweredCount > 0 && !confirmingSubmit) {
              setConfirmingSubmit(true);
              return;
            }
            submit();
          }}
        >
          <div className="quiz-progress card card-body" aria-live="polite">
            <div className="course-progress-label">
              <span>{answeredCount} of {questions.length} answered</span>
              <strong>{questions.length ? Math.round((answeredCount / questions.length) * 100) : 0}%</strong>
            </div>
            <div className="progress" role="progressbar" aria-valuenow={answeredCount} aria-valuemin={0} aria-valuemax={questions.length} aria-label="Questions answered">
              <div className="progress-bar" style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }} />
            </div>
            {unansweredCount > 0 && <p className="muted small">{plural(unansweredCount, 'question')} still unanswered.</p>}
            <p className="muted small">Answers are saved on this device as you go — a closed tab will not lose them.</p>
            <nav className="quiz-navigator" aria-label="Jump to question">
              {questions.map((q, qi) => {
                const done = Boolean(answers[q.id]?.selectedOptionId || answers[q.id]?.textAnswer?.trim());
                return (
                  <button key={q.id ?? qi} type="button" className={`quiz-nav-chip${done ? ' done' : ''}`}
                    aria-label={`Question ${qi + 1}${done ? ', answered' : ', unanswered'}`}
                    onClick={() => document.getElementById(`quiz-question-${qi}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                    {qi + 1}
                  </button>
                );
              })}
            </nav>
          </div>

          {questions.length === 0 && (
            <ErrorBox message="This quiz attempt has no questions. Tell your teacher, then try again later." onRetry={quizState.reload} />
          )}

          {questions.map((question, qi) => {
            const answerId = question.id;
            const isWritten = question.type === 'Written';
            const answered = Boolean(answers[answerId]?.selectedOptionId || answers[answerId]?.textAnswer?.trim());
            return (
              <fieldset key={answerId ?? qi} id={`quiz-question-${qi}`} className={`card question-card${answered ? ' question-answered' : ''}`}>
                <legend>
                  Question {qi + 1} of {questions.length} · {isWritten ? 'Written' : 'Choose one'} · {question.points} points
                  {answered ? ' · Answered' : ''}
                </legend>
                {question.topicName && <p className="tag-row"><span className="tag">{question.topicName}</span></p>}
                <p className="question-prompt" dir="auto">{question.prompt}</p>
                {isWritten ? (
                  <textarea dir="auto"
                    rows={5}
                    aria-label={`Answer for question ${qi + 1}`}
                    placeholder="Write your answer…"
                    value={answers[answerId]?.textAnswer ?? ''}
                    onChange={(e) => {
                      setConfirmingSubmit(false);
                      setAnswers((prev) => ({ ...prev, [answerId]: { ...prev[answerId], textAnswer: e.target.value } }));
                    }}
                  />
                ) : (
                  asArray(question.options).map((option) => (
                    <label key={option.id} dir="auto" className={`check option-row${answers[answerId]?.selectedOptionId === option.id ? ' option-selected' : ''}`}>
                      <input
                        type="radio"
                        name={`q-${answerId}`}
                        value={option.id}
                        checked={answers[answerId]?.selectedOptionId === option.id}
                        onChange={() => {
                          setConfirmingSubmit(false);
                          setAnswers((prev) => ({ ...prev, [answerId]: { ...prev[answerId], selectedOptionId: option.id } }));
                        }}
                      />
                      {option.text}
                    </label>
                  ))
                )}
              </fieldset>
            );
          })}

          {confirmingSubmit && unansweredCount > 0 && (
            <div className="alert alert-warning" role="alert">
              <strong>{plural(unansweredCount, 'question')} {unansweredCount === 1 ? 'is' : 'are'} unanswered.</strong>{' '}
              You cannot change answers after submitting. Submit anyway, or keep answering above.
            </div>
          )}
          <div className="form-actions sticky-actions">
            {confirmingSubmit && (
              <button type="button" className="btn btn-outline" onClick={() => setConfirmingSubmit(false)}>
                Keep answering
              </button>
            )}
            <button type="submit" className="btn" disabled={action.busy || questions.length === 0}>
              {action.busy ? 'Submitting…' : confirmingSubmit ? 'Submit anyway' : 'Submit quiz'}
            </button>
          </div>
        </form>
      )}
      <HelpButton endpoint={`/quizzes/${id}/help`} questions={asArray(quiz.questions).length ? asArray(quiz.questions) : questions} contextLabel="this quiz" />
    </section>
  );
}

export function AssignmentPage() {
  const { courseId, assignmentId } = useParams();
  const { user } = useAuth();
  const action = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');

  const detail = useAsync(async () => {
    const [course, assignments] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      get<Dto[]>(`/courses/${courseId}/assignments`).then(asArray),
    ]);
    return { course, assignment: assignments.find((a) => String(a.id) === String(assignmentId)) ?? null };
  }, [courseId, assignmentId]);

  if (detail.loading) return <Loading label="Loading assignment…" />;
  if (detail.error) return <ErrorBox message={detail.error} onRetry={detail.reload} />;
  const assignment = detail.data?.assignment;
  if (!assignment) {
    return (
      <Empty title="Assignment not found">
        <Link className="btn" to={`/courses/${courseId}`}>
          Back to course
        </Link>
      </Empty>
    );
  }
  const submission = assignment.mySubmission;
  const pastDue = assignment.dueAt ? new Date(assignment.dueAt).getTime() < Date.now() : false;

  return (
    <section className="page-narrow">
      <PageHeader
        backTo={`/courses/${courseId}`}
        backLabel="Back to course"
        eyebrow={`${detail.data?.course?.title ?? 'Course'} · Assignment`}
        title={assignment.title}
        description={`${dueLabel(assignment.dueAt).text} · Max score ${assignment.maxPoints}`}
      />
      <p className="tag-row"><StatusTag status={assignment.status} />{submission && <StatusTag status={submission.status} />}</p>
      <Notice error={action.error} notice={action.notice} />

      <section className="card card-body">
        <h2>Instructions</h2>
        <p>{assignment.instructions || 'No instructions provided.'}</p>
      </section>

      <AssignmentAttachments assignmentId={assignment.id} attachments={assignment.attachments} />

      {submission && (
        <section className="card card-body section-gap">
          <h2>Your submission</h2>
          <p className="tag-row">
            <StatusTag status={submission.status ?? 'Submitted'} />
            {submission.isLate && <span className="tag tag-warn">Late</span>}
            {submission.submittedAt && <span className="muted">{formatDateTime(submission.submittedAt)}</span>}
          </p>
          {submission.fileName && <p>{submission.fileName}</p>}
          {submission.score !== undefined && submission.score !== null && (
            <p className="score-line">
              Score: <strong>{submission.score}</strong> / {assignment.maxPoints}
            </p>
          )}
          {submission.feedback && (
            <p>
              <strong>Teacher feedback:</strong> {submission.feedback}
            </p>
          )}
          {submission.id && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void action.run(() => downloadFile(`/submissions/${submission.id}/download`, submission.fileName ?? 'submission'))}
            >
              Download my file
            </button>
          )}
        </section>
      )}

      {user?.role === 'Student' && (
        <section className="card card-body section-gap">
          <h2>{submission ? 'Replace submission' : 'Submit your work'}</h2>
          {pastDue && <p className="muted">The deadline has passed; a new submission may be marked late or rejected.</p>}
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!file) return;
              void action.run(async () => {
                const form = new FormData();
                form.append('file', file);
                if (note.trim()) form.append('note', note.trim());
                await upload(`/assignments/${assignmentId}/submission`, form);
                setFile(null);
                detail.reload();
              }, 'Assignment submitted.');
            }}
          >
            <Field label="Choose a file">
              <input type="file" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            {file && <p className="muted">{file.name}</p>}
            <Field label="Note (optional)">
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <button type="submit" className="btn" disabled={action.busy || !file}>
              {action.busy ? 'Submitting…' : 'Submit'}
            </button>
          </form>
        </section>
      )}
      {user?.role === 'Student' && <HelpButton endpoint={`/assignments/${assignmentId}/help`} contextLabel="this assignment" />}
    </section>
  );
}

export function TodoPage() {
  const [type, setType] = useState('all');
  const todo = useAsync(() => get<Dto>('/learning/todo'), []);
  if (todo.loading) return <Loading label="Loading your to-do list…" />;
  if (todo.error) return <ErrorBox message={todo.error} onRetry={todo.reload} />;
  const items = asArray(todo.data);
  const filtered = items.filter((item) => type === 'all' || String(item.type ?? '').toLowerCase().includes(type));

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Student work</p>
          <h1>To do</h1>
          <p className="page-description">Only work that still needs your action. Submitted and graded items live in Grades.</p>
        </div>
        <Field label="Type">
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">All work</option>
            <option value="quiz">Quizzes</option>
            <option value="assignment">Assignments</option>
          </select>
        </Field>
      </div>
      {filtered.length ? (
        <div className="card card-body">
          <TodoList items={filtered} />
        </div>
      ) : (
        <Empty title="Nothing to do here"><p className="muted">Submitted and graded work is available in Grades.</p><Link className="btn" to="/grades">View grades</Link></Empty>
      )}
    </>
  );
}

export function GradesPage() {
  const grades = useAsync(() => get<Dto>('/learning/grades'), []);
  if (grades.loading) return <Loading label="Loading your grades…" />;
  if (grades.error) return <ErrorBox message={grades.error} onRetry={grades.reload} />;
  const data = grades.data ?? {};
  const overall = data.overallPercent;
  const courses = asArray(data.courses);

  return (
    <>
      <PageHeader eyebrow="Student work" title="My grades" description="Submitted, pending, and graded quizzes and assignments across your enrolled courses." />
      {typeof overall === 'number' && (
        <section className="card card-body overall-grade">
          <div>
            <span className="muted">Overall grade</span>
            <p className="overall-grade-value">{Math.round(overall)}%</p>
          </div>
          <ProgressBar percent={overall} />
        </section>
      )}
      {courses.length ? (
        <div className="stack section-gap">
          {courses.map((course, i) => {
            const items = asArray(course.items);
            return (
              <section key={course.courseId ?? course.id ?? i} className="card card-body">
                <div className="section-heading">
                  <h2>{course.courseTitle ?? course.title ?? 'Course'}</h2>
                  {typeof course.percent === 'number' && <strong>{Math.round(course.percent)}%</strong>}
                  {typeof course.overallPercent === 'number' && <strong>{Math.round(course.overallPercent)}%</strong>}
                </div>
                {items.length ? (
                  <ul className="plain-list">
                    {items.map((item, j) => (
                      <li key={item.id ?? j} className="grade-row">
                        <span>
                          <span className={String(item.type ?? '').toLowerCase().includes('quiz') ? 'tag' : 'tag tag-blue'}>
                            {String(item.type ?? '').toLowerCase().includes('quiz') ? 'Quiz' : 'Assignment'}
                          </span>{' '}
                          <strong>{item.title}</strong>
                          {item.feedback && <small className="muted block">{item.feedback}</small>}
                        </span>
                        <span>
                          <StatusTag status={item.status} />{' '}
                          <strong>
                            {item.score ?? '—'}
                            {item.maxScore ?? item.maxPoints ? ` / ${item.maxScore ?? item.maxPoints}` : ''}
                          </strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No graded work yet.</p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <Empty title="No grades yet">
          <p className="muted">Grades appear here after you submit quizzes and assignments.</p>
        </Empty>
      )}
    </>
  );
}
