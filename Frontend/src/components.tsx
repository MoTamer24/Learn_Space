import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE, get, resolveUrl, type Dto } from './api';
import { useAuth } from './auth';
import { DAYS, asArray, courseLevelName, courseSubjectName, courseTeacherName, dayName, errorMessage, formatTime, initials, plural, scheduleLabel, statusLabel } from './utils';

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
  { to: '/student', label: 'Dashboard', icon: '⌂', tone: 'home' },
  { to: '/explore', label: 'Explore courses', icon: '▣', tone: 'courses' },
  { to: '/teachers', label: 'Teachers', icon: '♙', tone: 'people' },
  { to: '/my-courses', label: 'My Courses', icon: '▤', tone: 'courses' },
  { to: '/todo', label: 'To do', icon: '☷', tone: 'assignments' },
  { to: '/grades', label: 'Grades', icon: '✓', tone: 'grades' },
  { to: '/chat', label: 'Chat', icon: '💬', tone: 'chat' },
  { to: '/profile', label: 'Profile', icon: '◉', tone: 'people' },
];

const TEACHER_NAV = [
  { to: '/teacher', label: 'Dashboard', icon: '⌂', tone: 'home' },
  { to: '/teacher/courses', label: 'Courses', icon: '▤', tone: 'courses' },
  { to: '/teacher/quizzes', label: 'Quizzes', icon: '?', tone: 'quizzes' },
  { to: '/teacher/assignments', label: 'Assignments', icon: '✓', tone: 'assignments' },
  { to: '/teacher/inbox', label: 'Inbox', icon: '✉', tone: 'inbox' },
  { to: '/teacher/chat', label: 'Chat', icon: '💬', tone: 'chat' },
  { to: '/teacher/students', label: 'Students', icon: '♙', tone: 'people' },
  { to: '/profile', label: 'Profile', icon: '◉', tone: 'people' },
];

const PAGE_TITLES: Record<string, string> = {
  '/student': 'Dashboard', '/explore': 'Explore courses', '/teachers': 'Teachers', '/my-courses': 'My courses',
  '/todo': 'To do', '/grades': 'Grades', '/chat': 'Chat', '/profile': 'Profile', '/teacher': 'Teacher dashboard',
  '/teacher/setup': 'Teacher setup', '/teacher/courses': 'Courses', '/teacher/courses/new': 'Add course', '/teacher/quizzes': 'Quizzes',
  '/teacher/assignments': 'Assignments', '/teacher/inbox': 'Inbox', '/teacher/chat': 'Chat', '/teacher/students': 'Students', '/teacher/grading': 'Grading',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nav = user?.role === 'Teacher' ? TEACHER_NAV : STUDENT_NAV;
  const [chatUnread, setChatUnread] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const [inboxUnread, setInboxUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const conversations = get<Dto[]>('/conversations').then(asArray).catch(() => []);
    const notifications = user.role === 'Teacher'
      ? get<Dto[]>('/teacher/inbox').then(asArray).catch(() => [])
      : Promise.resolve([]);
    Promise.all([conversations, notifications])
      .then(([chats, items]) => {
        if (cancelled) return;
        setChatUnread(chats.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0));
        setInboxUnread(items.filter((i) => !i.isRead).length);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [user?.id, user?.role, location.pathname]);
  const pageTitle = PAGE_TITLES[location.pathname] ?? (location.pathname.startsWith('/courses/') ? 'Course' : location.pathname.startsWith('/messages/') ? 'Messages' : location.pathname.startsWith('/quizzes/') ? 'Quiz' : location.pathname.startsWith('/teacher/') ? 'Teaching' : 'LearnSpace');
  useEffect(() => { setNavOpen(false); }, [location.pathname]);
  useEffect(() => {
    document.title = `${pageTitle} · LearnSpace`;
    window.scrollTo({ top: 0 });
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [location.pathname, pageTitle]);
  useEffect(() => {
    document.body.style.overflow = navOpen ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  }, [navOpen]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      {navOpen && <button type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <aside className={`sidebar${navOpen ? ' sidebar-open' : ''}`} aria-label="Main navigation">
        <Link to={user?.role === 'Teacher' ? '/teacher' : '/student'} className="sidebar-brand">
          <Logo />
        </Link>
        <nav className="sidebar-nav">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/student' || item.to === '/teacher'} data-tone={item.tone} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <span className="sidebar-icon" aria-hidden="true">{item.icon}</span>
              <span className="sidebar-label">{item.label}</span>
              {item.to === '/teacher/inbox' && inboxUnread > 0 && <span className="nav-badge" aria-label={`${inboxUnread} unread notifications`}>{inboxUnread > 99 ? '99+' : inboxUnread}</span>}
              {(item.to === '/teacher/chat' || item.to === '/chat') && chatUnread > 0 && <span className="nav-badge nav-badge-chat" aria-label={`${chatUnread} unread messages`}>{chatUnread > 99 ? '99+' : chatUnread}</span>}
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
          <button type="button" className="nav-toggle" aria-expanded={navOpen} aria-label={navOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setNavOpen((v) => !v)}>
            <span aria-hidden="true">{navOpen ? '×' : '☰'}</span>
          </button>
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
        <main className="container app-content" id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function Modal({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Keep the latest onClose in a ref: callers pass inline arrows that change
  // on every render/keystroke, and the focus effect must run only on open —
  // otherwise typing re-focuses the close (×) button after each letter.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ) ?? []);
    const initial = focusable().find((el) => !el.classList.contains('modal-close')) ?? focusable()[0] ?? panel;
    initial?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} className="modal-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p className="muted">{description}</p>}
          </div>
          <button type="button" className="modal-close" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="skeleton-wrap" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="skeleton skeleton-title" aria-hidden="true" />
      <div className="skeleton-grid" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton-card">
            <div className="skeleton skeleton-cover" />
            <div className="skeleton skeleton-line skeleton-line-short" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line skeleton-line-mid" />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ToastItem { id: number; message: string; kind: 'success' | 'error' }
export function showToast(message: string, kind: 'success' | 'error' = 'success') {
  window.dispatchEvent(new CustomEvent('learnspace-toast', { detail: { message, kind } }));
}
export function ToastViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; kind: 'success' | 'error' }>).detail;
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message: detail.message, kind: detail.kind }]);
      window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
    };
    window.addEventListener('learnspace-toast', onToast);
    return () => window.removeEventListener('learnspace-toast', onToast);
  }, []);
  return (
    <div className="toast-viewport" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
          <span aria-hidden="true">{toast.kind === 'success' ? '✓' : '!'}</span>
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}>×</button>
        </div>
      ))}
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

export function Empty({ title, children, icon = '✦' }: { title: string; children?: ReactNode; icon?: string }) {
  return (
    <div className="state-box">
      <span className="empty-medallion" aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Notice({ error }: { error?: string | null; notice?: string | null }) {
  return (
    <>
      {error && (
        <p className="alert alert-error" role="alert">
          <span aria-hidden="true">!</span> {error}
        </p>
      )}
      {/* Success feedback is shown as a toast (see useAction); errors stay inline next to the form. */}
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

export function toneIndex(seed: unknown): number {
  const text = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 6;
}

export function CourseCover({ course }: { course: Dto }) {
  const [failed, setFailed] = useState(false);
  const src = resolveUrl(course.coverUrl) || (course.id ? `${API_BASE}/courses/${course.id}/cover` : undefined);
  if (!src || failed) {
    return (
      <div className={`cover cover-placeholder cover-tone-${toneIndex(course.title ?? course.id)}`} aria-hidden="true">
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

/**
 * Destructive teacher action: opens a modal that explains what will be
 * deleted and requires the teacher's account password before it will call
 * onConfirm(password). A failed attempt (e.g. wrong password -> 403) keeps
 * the modal open with the error; the password is cleared after every try
 * and is never stored or logged.
 */
export function DeleteButton({
  children,
  confirmText,
  onConfirm,
  className = 'btn btn-outline btn-small btn-danger-outline',
  disabled,
}: {
  children: ReactNode;
  confirmText: string;
  onConfirm: (password: string) => Promise<void>;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setPassword('');
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(password);
      setPassword('');
      setOpen(false);
    } catch (err) {
      setPassword('');
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && (
        <Modal title="Confirm deletion" onClose={close}>
          <form className="form-stack" onSubmit={submit}>
            <div className="delete-warning" role="note">
              <span className="delete-warning-icon" aria-hidden="true">!</span>
              <p>{confirmText}</p>
            </div>
            <p className="muted">
              This cannot be undone. Enter your account password to confirm you want to delete it.
            </p>
            {error && (
              <p className="alert alert-error" role="alert">
                <span aria-hidden="true">!</span> {error}
              </p>
            )}
            <Field label="Your password">
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password to delete"
              />
            </Field>
            <div className="form-actions delete-actions">
              <button type="button" className="btn btn-outline" onClick={close} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger" disabled={busy || !password}>
                {busy ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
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
      {(search || subjectId || levelId) && (
        <button type="button" className="btn btn-outline clear-filters" onClick={() => { onSearch(''); onSubject?.(''); onLevel?.(''); }}>
          Clear filters
        </button>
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


const KPI_ICONS: [RegExp, string][] = [
  [/attention|inbox|unread/i, '✉'],
  [/grade|waiting|submitted|completion/i, '✓'],
  [/student/i, '♙'],
  [/course|published/i, '▤'],
  [/quiz|correct|score|average|median|percent|progress/i, '?'],
  [/lecture/i, '▶'],
  [/assignment/i, '✎'],
];

export function KpiCard({ label, value, hint, tone, icon }: { label: string; value: ReactNode; hint?: string; tone?: 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'teal' | 'orange'; icon?: string }) {
  const glyph = icon ?? KPI_ICONS.find(([pattern]) => pattern.test(label))?.[1] ?? '✦';
  return (
    <article className={`kpi-card${tone ? ` kpi-${tone}` : ''}`}>
      <span className="kpi-icon" aria-hidden="true">{glyph}</span>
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
                const toneClass = `week-block week-tone-${toneIndex(entry.courseId ?? entry.courseTitle ?? entry.title)}`;
                return entry.href ? (
                  <Link key={key} className={toneClass} to={entry.href}>{content}</Link>
                ) : (
                  <div key={key} className={toneClass}>{content}</div>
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


export function ListControls({
  search, onSearch, status, onStatus, statuses, sort, onSort, placeholder = 'Search by title',
}: {
  search: string; onSearch: (v: string) => void;
  status: string; onStatus: (v: string) => void; statuses: [string, string][];
  sort: string; onSort: (v: string) => void; placeholder?: string;
}) {
  return (
    <div className="filter-bar card list-controls">
      <Field label="Search"><input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} /></Field>
      <Field label="Status">
        <select value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      {(search || status) && (
        <button type="button" className="btn btn-outline clear-filters" onClick={() => { onSearch(''); onStatus(''); }}>
          Clear filters
        </button>
      )}
      <Field label="Sort by">
        <select value={sort} onChange={(e) => onSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="due">Due / scheduled soonest</option>
          <option value="title">Title A–Z</option>
          <option value="status">Status</option>
        </select>
      </Field>
    </div>
  );
}

export function sortAndFilterItems(items: Dto[], search: string, status: string, sort: string, dateKey: string): Dto[] {
  const filtered = items.filter((item) =>
    (!search || `${item.title ?? ''} ${item.description ?? ''} ${item.instructions ?? ''}`.toLowerCase().includes(search.toLowerCase())) &&
    (!status || String(item.status ?? '') === status));
  return [...filtered].sort((a, b) => {
    if (sort === 'title') return String(a.title ?? '').localeCompare(String(b.title ?? ''));
    if (sort === 'status') return String(a.status ?? '').localeCompare(String(b.status ?? ''));
    const ad = new Date(a[dateKey] ?? a.createdAt ?? 0).getTime() || 0;
    const bd = new Date(b[dateKey] ?? b.createdAt ?? 0).getTime() || 0;
    return sort === 'oldest' || sort === 'due' ? ad - bd : bd - ad;
  });
}
