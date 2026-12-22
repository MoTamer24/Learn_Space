import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE, get, resolveUrl, type Dto } from './api';
import { useAuth } from './auth';
import { DAYS, asArray, courseLevelName, courseSubjectName, courseTeacherName, dayName, formatTime, initials, plural, scheduleLabel, statusLabel } from './utils';

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark" aria-hidden="true">L</span>
      LearnSpace
    </span>
  );
}

const STUDENT_NAV = [
  // Primary student navigation
  { to: '/student', label: 'Dashboard', icon: '⌂' },
  { to: '/explore', label: 'Explore courses', icon: '▣' },
  { to: '/teachers', label: 'Teachers', icon: '♙' },
  { to: '/my-courses', label: 'My Courses', icon: '▤' },
  { to: '/todo', label: 'To do', icon: '☷' },
  { to: '/grades', label: 'Grades', icon: '✓' },
  { to: '/profile', label: 'Profile', icon: '◉' },
];

const TEACHER_NAV = [
  { to: '/teacher', label: 'Dashboard', icon: '⌂' },
  { to: '/teacher/courses', label: 'Courses', icon: '▤' },
  { to: '/teacher/quizzes', label: 'Quizzes', icon: '?' },
  { to: '/teacher/assignments', label: 'Assignments', icon: '✓' },
  { to: '/teacher/inbox', label: 'Inbox', icon: '✉' },
  { to: '/teacher/students', label: 'Students', icon: '♙' },
  { to: '/profile', label: 'Profile', icon: '◉' },
];

const PAGE_TITLES: Record<string, string> = {
  '/student': 'Dashboard', '/explore': 'Explore courses', '/teachers': 'Teachers', '/my-courses': 'My courses',
  '/todo': 'To do', '/grades': 'Grades', '/profile': 'Profile', '/teacher': 'Teacher dashboard',
  '/teacher/setup': 'Teacher setup', '/teacher/courses': 'Courses', '/teacher/courses/new': 'Add course', '/teacher/quizzes': 'Quizzes',
  '/teacher/assignments': 'Assignments', '/teacher/inbox': 'Inbox', '/teacher/students': 'Students', '/teacher/grading': 'Grading',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nav = user?.role === 'Teacher' ? TEACHER_NAV : STUDENT_NAV;
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (user?.role !== 'Teacher') return;
    let cancelled = false;
    get<Dto[]>('/teacher/inbox')
      .then((items) => { if (!cancelled) setUnread(asArray(items).filter((i) => !i.isRead).length); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [user?.role, location.pathname]);
  const pageTitle = PAGE_TITLES[location.pathname] ?? (location.pathname.startsWith('/courses/') ? 'Course' : location.pathname.startsWith('/quizzes/') ? 'Quiz' : location.pathname.startsWith('/teacher/') ? 'Teaching' : 'LearnSpace');

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <Link to={user?.role === 'Teacher' ? '/teacher' : '/student'} className="sidebar-brand">
          <Logo />
        </Link>
        <nav className="sidebar-nav">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/student' || item.to === '/teacher'} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <span className="sidebar-icon" aria-hidden="true">{item.icon}</span>
              <span className="sidebar-label">{item.label}</span>
              {item.to === '/teacher/inbox' && unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          className="sidebar-logout"
          onClick={() => {
            logout();
            navigate('/login');
          }}
        >
          <span className="sidebar-icon" aria-hidden="true">↪</span> Logout
        </button>
      </aside>
      <div className="app-page">
        <header className="topbar">
          <span className="topbar-title">{pageTitle}</span>
          {user && (
            <div className="topbar-user">
              <span className="user-avatar" aria-hidden="true">{initials(user.displayName)}</span>
              <span className="user-details">
                <strong>{user.displayName}</strong>
                <small>{user.role}</small>
              </span>
            </div>
          )}
        </header>
        <main className="container app-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state-box" role="status">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-box state-error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state-box">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Notice({ error, notice }: { error?: string | null; notice?: string | null }) {
  return (
    <>
      {error && (
        <p className="alert alert-error" role="alert">
          <span aria-hidden="true">!</span> {error}
        </p>
      )}
      {notice && (
        <p className="alert alert-success" role="status">
          <span aria-hidden="true">✓</span> {notice}
        </p>
      )}
    </>
  );
}

export function ProgressBar({ percent }: { percent?: number | null }) {
  const value = Math.max(0, Math.min(100, Math.round(percent ?? 0)));
  return (
    <div className="course-progress">
      <div className="course-progress-label">
        <span className="muted">Progress</span>
        <strong>{value}%</strong>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Course progress">
        <div className="progress-bar" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function StatusTag({ status }: { status?: string | null }) {
  if (!status) return null;
  const normalized = String(status).toLowerCase().replace(/\s+/g, '');
  const cls =
    ['published', 'graded', 'active', 'ready', 'submitted'].includes(normalized)
      ? 'tag tag-success'
      : ['pendinggrading', 'draft', 'late', 'notsubmitted', 'notstarted'].includes(normalized)
        ? 'tag tag-warn'
        : normalized === 'inprogress'
          ? 'tag tag-blue'
          : normalized === 'failed'
            ? 'tag tag-danger'
            : 'tag tag-gray';
  return <span className={cls}>{statusLabel(status)}</span>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  backTo,
  backLabel,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <header className="page-header">
      {backTo && (
        <Link className="back-link" to={backTo}>
          ← {backLabel ?? 'Back'}
        </Link>
      )}
      <div className="page-header-row">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1>{title}</h1>
          {description && <p className="page-description">{description}</p>}
        </div>
        {actions && <div className="page-header-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function CourseCover({ course }: { course: Dto }) {
  const [failed, setFailed] = useState(false);
  const src = resolveUrl(course.coverUrl) || (course.id ? `${API_BASE}/courses/${course.id}/cover` : undefined);
  if (!src || failed) {
    return (
      <div className="cover cover-placeholder" aria-hidden="true">
        <span>{initials(course.title)}</span>
      </div>
    );
  }
  return <img className="cover" src={src} alt="" onError={() => setFailed(true)} />;
}

export function CourseCard({ course, action }: { course: Dto; action?: ReactNode }) {
  const groups = Array.isArray(course.groups) ? course.groups : [];
  const firstGroup = groups[0];
  return (
    <article className="card course-card">
      <CourseCover course={course} />
      <div className="card-body">
        <p className="tag-row">
          <span className="tag">{courseSubjectName(course)}</span>
          {courseLevelName(course) && <span className="tag tag-gray">{courseLevelName(course)}</span>}
          <StatusTag status={course.status} />
          {course.isEnrolled && <span className="tag tag-blue">Enrolled</span>}
        </p>
        <h3>{course.title}</h3>
        <p className="muted course-teacher">{courseTeacherName(course)}</p>
        {course.description && <p className="muted small course-card-description">{course.description}</p>}
        <ul className="course-meta" aria-label="Course details">
          {typeof course.lectureCount === 'number' && <li>{plural(course.lectureCount, 'lecture')}</li>}
          {typeof course.enrollmentCount === 'number' && <li>{plural(course.enrollmentCount, 'student')}</li>}
          {firstGroup && <li>{scheduleLabel(firstGroup.schedules)}</li>}
        </ul>
        {typeof course.progressPercent === 'number' && course.isEnrolled && <ProgressBar percent={course.progressPercent} />}
        <div className="card-actions">
          {action ?? (
            <Link className="btn btn-outline" to={`/courses/${course.id}`}>
              View course
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function ConfirmButton({
  children,
  confirmText,
  onConfirm,
  className = 'btn btn-outline btn-small btn-danger-outline',
  disabled,
}: {
  children: ReactNode;
  confirmText: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => {
        if (window.confirm(confirmText)) onConfirm();
      }}
    >
      {children}
    </button>
  );
}

export function SearchFilters({
  search,
  onSearch,
  subjects,
  subjectId,
  onSubject,
  levels,
  levelId,
  onLevel,
}: {
  search: string;
  onSearch: (v: string) => void;
  subjects?: Dto[];
  subjectId?: string;
  onSubject?: (v: string) => void;
  levels?: Dto[];
  levelId?: string;
  onLevel?: (v: string) => void;
}) {
  return (
    <div className="search-filters">
      <Field label="Search">
        <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search by title or teacher" />
      </Field>
      {subjects && onSubject && (
        <Field label="Subject">
          <select value={subjectId ?? ''} onChange={(e) => onSubject(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {levels && onLevel && (
        <Field label="Level">
          <select value={levelId ?? ''} onChange={(e) => onLevel(e.target.value)}>
            <option value="">All levels</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
}

export function preventDefault(handler: () => void) {
  return (e: FormEvent) => {
    e.preventDefault();
    handler();
  };
}


export function KpiCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: 'blue' | 'green' | 'amber' | 'red' }) {
  return (
    <article className={`kpi-card${tone ? ` kpi-${tone}` : ''}`}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      {hint && <span className="kpi-hint">{hint}</span>}
    </article>
  );
}

export function Meter({ percent, label, tone }: { percent?: number | null; label?: string; tone?: 'green' | 'amber' | 'red' }) {
  const value = Math.max(0, Math.min(100, Math.round(percent ?? 0)));
  const autoTone = tone ?? (value >= 70 ? 'green' : value >= 40 ? 'amber' : 'red');
  return (
    <div className="meter" aria-label={label ?? `${value}%`}>
      <div className="meter-track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className={`meter-fill meter-${autoTone}`} style={{ width: `${value}%` }} />
      </div>
      <span className="meter-value">{value}%</span>
    </div>
  );
}

export interface WeekEntry {
  courseId?: string;
  courseTitle?: string;
  title?: string;
  groupId?: string;
  groupName?: string;
  dayOfWeek?: string | number;
  startTime?: string;
  endTime?: string;
  href?: string;
}

export function WeekView({ entries, title = 'This week', emptyText = 'No scheduled group sessions this week.' }: { entries: Dto[]; title?: string; emptyText?: string }) {
  const today = DAYS[new Date().getDay()];
  const byDay = DAYS.map((day) => ({
    day,
    items: entries
      .filter((e) => dayName(e.dayOfWeek) === day)
      .sort((a, b) => String(a.startTime ?? '').localeCompare(String(b.startTime ?? ''))),
  }));
  return (
    <section className="panel-card week-panel" aria-label={title}>
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          <p className="muted">Scheduled group sessions, Sunday to Saturday.</p>
        </div>
        <span className="tag tag-gray">{plural(entries.length, 'session')}</span>
      </div>
      {entries.length ? (
        <div className="week-grid" role="list">
          {byDay.map(({ day, items }) => (
            <div key={day} className={`week-day${day === today ? ' week-today' : ''}`} role="listitem" aria-label={day}>
              <h3>{day.slice(0, 3)}{day === today && <span className="today-pill">Today</span>}</h3>
              {items.length ? items.map((entry, i) => {
                const content = (
                  <>
                    <strong>{entry.courseTitle ?? entry.title ?? 'Session'}</strong>
                    {entry.groupName && <span>{entry.groupName}</span>}
                    <span className="week-time">{formatTime(entry.startTime)}{entry.endTime ? `–${formatTime(entry.endTime)}` : ''}</span>
                  </>
                );
                const key = `${entry.courseId ?? ''}-${entry.groupId ?? ''}-${day}-${entry.startTime}-${i}`;
                return entry.href ? (
                  <Link key={key} className="week-block" to={entry.href}>{content}</Link>
                ) : (
                  <div key={key} className="week-block">{content}</div>
                );
              }) : <span className="week-empty" aria-hidden="true">—</span>}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">{emptyText}</p>
      )}
    </section>
  );
}
