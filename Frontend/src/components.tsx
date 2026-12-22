import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE, resolveUrl, type Dto } from './api';
import { useAuth } from './auth';
import { courseLevelName, courseSubjectName, courseTeacherName, initials, plural, scheduleLabel, statusLabel } from './utils';

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark" aria-hidden="true">🎓</span>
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
  { to: '/teacher/courses/new', label: 'Add course', icon: '＋' },
  { to: '/teacher/students', label: 'Students', icon: '♙' },
  { to: '/teacher/grading', label: 'Grading', icon: '✓' },
  { to: '/profile', label: 'My Space / Profile', icon: '◉' },
];

const PAGE_TITLES: Record<string, string> = {
  '/student': 'Dashboard', '/explore': 'Explore courses', '/teachers': 'Teachers', '/my-courses': 'My courses',
  '/todo': 'To do', '/grades': 'Grades', '/profile': 'Profile', '/teacher': 'Teacher dashboard',
  '/teacher/setup': 'Teacher setup', '/teacher/courses/new': 'Add course', '/teacher/students': 'Students',
  '/teacher/grading': 'Grading',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nav = user?.role === 'Teacher' ? TEACHER_NAV : STUDENT_NAV;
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
              {item.label}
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
