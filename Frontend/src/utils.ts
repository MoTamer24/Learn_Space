import type { Dto } from './api';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function dayName(day: unknown): string {
  if (typeof day === 'number') return DAYS[day] ?? String(day);
  return String(day ?? '');
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatTime(value?: string | null): string {
  if (!value) return '';
  const parts = String(value).split(':');
  if (parts.length < 2) return String(value);
  const h = Number(parts[0]);
  const m = parts[1].slice(0, 2);
  if (Number.isNaN(h)) return String(value);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${suffix}`;
}

/** Convert an ISO date/datetime to a value for <input type="date">. */
export function toDateInput(value?: string | null): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

/** Convert an ISO datetime to a value for <input type="datetime-local">. */
export function toDateTimeInput(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
}

/** First defined value among candidate keys (DTO shape tolerance). */
export function pick(obj: Dto | undefined | null, ...keys: string[]): any {
  if (!obj) return undefined;
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  return undefined;
}

export function asArray(value: unknown): Dto[] {
  return Array.isArray(value) ? (value as Dto[]) : [];
}

export function scheduleLabel(schedules: unknown): string {
  const list = asArray(schedules);
  if (!list.length) return 'Schedule not set';
  return list
    .map((s) => `${dayName(s.dayOfWeek).slice(0, 3)} ${formatTime(s.startTime)}${s.endTime ? `–${formatTime(s.endTime)}` : ''}`)
    .join(' · ');
}

export function courseTeacherName(course: Dto): string {
  return pick(course.teacher, 'displayName', 'name') ?? course.teacherName ?? 'Teacher';
}
export function courseSubjectName(course: Dto): string {
  return pick(course.subject, 'name') ?? course.subjectName ?? (typeof course.subject === 'string' ? course.subject : 'Course');
}
export function courseLevelName(course: Dto): string | undefined {
  return pick(course.level, 'name') ?? course.levelName ?? (typeof course.level === 'string' ? course.level : undefined);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}


const TEACHING_TYPE_LABELS: Record<string, string> = {
  SchoolTeacher: 'School teacher',
  UniversityProfessor: 'University professor',
  Tutor: 'Private tutor',
  Other: 'Other',
};

export function teachingTypeLabel(value?: string | null): string {
  if (!value) return 'Teacher';
  return TEACHING_TYPE_LABELS[value] ?? value;
}

export function statusLabel(status?: string | null): string {
  if (!status) return '';
  const labels: Record<string, string> = {
    NotStarted: 'Not started',
    InProgress: 'In progress',
    NotSubmitted: 'Not submitted',
    PendingGrading: 'Pending grading',
    Submitted: 'Submitted',
    Graded: 'Graded',
    Published: 'Published',
    Draft: 'Draft',
    Active: 'Active',
    Ready: 'Video ready',
    None: 'No video',
    Failed: 'Video failed',
  };
  return labels[status] ?? status.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function dueLabel(value?: string | null): { text: string; urgency: 'overdue' | 'soon' | 'normal' | 'none' } {
  if (!value) return { text: 'No due date', urgency: 'none' };
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return { text: `Due ${value}`, urgency: 'normal' };
  const diffMs = due.getTime() - Date.now();
  const diffHours = diffMs / 3_600_000;
  if (diffMs < 0) return { text: `Overdue · was due ${formatDateTime(value)}`, urgency: 'overdue' };
  if (diffHours < 24) return { text: `Due today · ${formatDateTime(value)}`, urgency: 'soon' };
  if (diffHours < 72) return { text: `Due soon · ${formatDateTime(value)}`, urgency: 'soon' };
  return { text: `Due ${formatDateTime(value)}`, urgency: 'normal' };
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
