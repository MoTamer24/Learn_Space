import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { del, downloadFile, get, post, put, upload, type Dto } from '../api';
import { useAuth } from '../auth';
import { ConfirmButton, CourseCard, Empty, ErrorBox, Field, Loading, Notice, PageHeader, StatusTag } from '../components';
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
    const [data, courses] = await Promise.all([
      get<Dto>('/dashboard/teacher').catch(() => ({})),
      get<Dto[]>('/teachers/me/courses').then(asArray).catch(() => []),
    ]);
    return { data, courses: courses.length ? courses : asArray((data as Dto).courses) };
  }, []);

  if (dashboard.loading) return <Loading label="Loading your dashboard…" />;
  if (dashboard.error) return <ErrorBox message={dashboard.error} onRetry={dashboard.reload} />;
  const data: Dto = dashboard.data?.data ?? {};
  const courses = dashboard.data?.courses ?? [];
  const stats = { courses: data.courseCount, enrolledStudents: data.enrolledStudentCount, waitingForGrading: data.waitingForGradingCount };
  const upcomingGrading = asArray(data.upcomingGrading);
  const schedule = asArray(data.weeklySchedule);
  const statEntries = Object.entries(stats).filter(([, v]) => typeof v === 'number' || typeof v === 'string');

  return (
    <>
      <PageHeader
        eyebrow="Teacher dashboard"
        title={`Welcome back${user ? `, ${user.displayName.split(' ')[0]}` : ''}`}
        description={upcomingGrading.length ? `${plural(upcomingGrading.length, 'item')} waiting for grading. Start there, then manage your courses.` : 'No grading is waiting. Manage your courses or create a new one.'}
        actions={<Link className="btn" to="/teacher/courses/new">Add course</Link>}
      />

      {statEntries.length > 0 && (
        <section className="stats-grid" aria-label="Teaching overview">
          {statEntries.slice(0, 4).map(([key, value]) => (
            <article key={key} className="card stat-card">
              <span className="muted">{key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())}</span>
              <strong>{String(value)}</strong>
            </article>
          ))}
        </section>
      )}

      <div className="dashboard-layout">
        <section aria-labelledby="teacher-courses-heading">
          <div className="section-heading">
            <h2 id="teacher-courses-heading">My courses</h2>
            <Link className="btn btn-outline" to="/teacher/courses/new">
              Add course
            </Link>
          </div>
          {courses.length ? (
            <div className="grid">
              {courses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  action={
                    <>
                      <Link className="btn" to={`/teacher/courses/${course.id}/manage`}>
                        Manage
                      </Link>
                      <Link className="btn btn-outline" to={`/teacher/courses/${course.id}/students`}>
                        Students
                      </Link>
                      <Link className="btn btn-outline" to={`/courses/${course.id}`}>
                        View
                      </Link>
                    </>
                  }
                />
              ))}
            </div>
          ) : (
            <Empty title="No courses yet">
              <p className="muted">Create your first course and add lectures, quizzes and assignments.</p>
              <Link className="btn" to="/teacher/courses/new">
                Add course
              </Link>
            </Empty>
          )}
        </section>
        <aside className="panel-card">
          <div className="section-heading">
            <h2>Upcoming grading</h2>
            <Link to="/teacher/grading" className="view-all">
              View all →
            </Link>
          </div>
          {upcomingGrading.length ? (
            <ul className="upcoming-list">
              {upcomingGrading.map((item, i) => (
                <li key={item.id ?? i}>
                  <Link to="/teacher/grading">
                    <span>
                      <strong>{item.title ?? 'Submission'}</strong>
                      <small>{item.type} · {item.courseTitle ?? 'Course'} · {statusLabel(item.status)}</small>
                      {item.dueAt && <small className={`due-label due-${dueLabel(item.dueAt).urgency}`}>{dueLabel(item.dueAt).text}</small>}
                    </span>
                    <span className="task-arrow" aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing waiting for grading.</p>
          )}
          {schedule.length > 0 && (
            <>
              <h3 className="section-gap">This week</h3>
              <ul className="plain-list">
                {schedule.map((entry, i) => (
                  <li key={`${entry.courseId}-${entry.groupId}-${entry.dayOfWeek}-${entry.startTime}-${i}`}>
                    <strong>{entry.courseTitle ?? entry.title ?? 'Session'}</strong>
                    <span className="muted"> · {scheduleLabel([entry])}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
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
        backTo="/teacher"
        backLabel="Teacher dashboard"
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
              <ConfirmButton
                confirmText={`Delete topic "${topic.name}"?`}
                onConfirm={() =>
                  void action.run(async () => {
                    await del(`/courses/${courseId}/topics/${topic.id}`);
                    reload();
                  }, 'Topic deleted.')
                }
              >
                Delete
              </ConfirmButton>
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(lectures.length + 1);
  const [scheduledAt, setScheduledAt] = useState('');
  const [status, setStatus] = useState('Draft');
  const [videoFiles, setVideoFiles] = useState<Record<string, File | null>>({});
  const [linkTitle, setLinkTitle] = useState<Record<string, string>>({});
  const [linkUrl, setLinkUrl] = useState<Record<string, string>>({});
  const [resourceTitle, setResourceTitle] = useState<Record<string, string>>({});
  const [resourceFile, setResourceFile] = useState<Record<string, File | null>>({});

  const reset = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setSortOrder(lectures.length + 1);
    setScheduledAt('');
    setStatus('Draft');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const payload = { title: title.trim(), description, sortOrder, scheduledAt: fromDateTimeInput(scheduledAt), status };
      if (editingId) await put(`/courses/${courseId}/lectures/${editingId}`, payload);
      else await post(`/courses/${courseId}/lectures`, payload);
      reset();
      reload();
    }, editingId ? 'Lecture updated.' : 'Lecture added.');
  };

  return (
    <section className="card card-body" aria-labelledby="lectures-heading">
      <h2 id="lectures-heading">Lectures</h2>
      <p className="muted">Upload the personal lecture video, then add PDF files or external resource links.</p>
      <Notice error={action.error} notice={action.notice} />
      <div className="stack">
        {lectures.map((lecture) => (
          <article key={lecture.id} className="course-content-item">
            <p className="tag-row">
              <StatusTag status={lecture.status} />
              {lecture.videoStatus && <StatusTag status={lecture.videoStatus} />}
              {lecture.scheduledAt && <span className="muted small">{formatDateTime(lecture.scheduledAt)}</span>}
            </p>
            <h3>{lecture.title}</h3>
            {lecture.description && <p className="muted">{lecture.description}</p>}
            <p className="muted small">
              {lecture.hasVideo || lecture.videoFileName ? `Video: ${lecture.videoFileName ?? 'uploaded'}` : 'No video uploaded yet.'}
            </p>
            <div className="form-actions">
              <Link className="btn btn-outline btn-small" to={`/courses/${courseId}/lectures/${lecture.id}`}>
                Preview
              </Link>
              <button
                type="button"
                className="btn btn-outline btn-small"
                onClick={() => {
                  setEditingId(lecture.id);
                  setTitle(lecture.title ?? '');
                  setDescription(lecture.description ?? '');
                  setSortOrder(lecture.sortOrder ?? 1);
                  setScheduledAt(toDateTimeInput(lecture.scheduledAt));
                  setStatus(lecture.status ?? 'Draft');
                }}
              >
                Edit
              </button>
              <ConfirmButton
                confirmText={`Delete lecture "${lecture.title}"?`}
                onConfirm={() =>
                  void action.run(async () => {
                    await del(`/courses/${courseId}/lectures/${lecture.id}`);
                    reload();
                  }, 'Lecture deleted.')
                }
              >
                Delete
              </ConfirmButton>
            </div>

            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                const file = videoFiles[lecture.id];
                if (!file) return;
                void action.run(async () => {
                  const form = new FormData();
                  form.append('file', file);
                  await upload(`/courses/${courseId}/lectures/${lecture.id}/video`, form);
                  setVideoFiles((prev) => ({ ...prev, [lecture.id]: null }));
                  reload();
                }, 'Video uploaded.');
              }}
            >
              <Field label="Lecture video">
                <input type="file" accept="video/*" onChange={(e) => setVideoFiles((prev) => ({ ...prev, [lecture.id]: e.target.files?.[0] ?? null }))} />
              </Field>
              <button type="submit" className="btn btn-small" disabled={action.busy || !videoFiles[lecture.id]}>
                Upload video
              </button>
            </form>

            <div className="stack">
              <h4>Resources</h4>
              {asArray(lecture.resources).map((resource) => (
                <div key={resource.id} className="resource-row">
                  <span>
                    <strong>{resource.title}</strong>{' '}
                    <span className="muted small">{resource.url ?? resource.fileName ?? resource.type}</span>
                  </span>
                  <ConfirmButton
                    confirmText={`Remove resource "${resource.title}"?`}
                    onConfirm={() =>
                      void action.run(async () => {
                        await del(`/courses/${courseId}/lectures/${lecture.id}/resources/${resource.id}`);
                        reload();
                      }, 'Resource removed.')
                    }
                  >
                    Remove
                  </ConfirmButton>
                </div>
              ))}
              {!asArray(lecture.resources).length && <p className="muted small">No resources yet.</p>}
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action.run(async () => {
                    await post(`/courses/${courseId}/lectures/${lecture.id}/resources/link`, {
                      title: linkTitle[lecture.id]?.trim(),
                      url: linkUrl[lecture.id]?.trim(),
                      sortOrder: asArray(lecture.resources).length + 1,
                    });
                    setLinkTitle((prev) => ({ ...prev, [lecture.id]: '' }));
                    setLinkUrl((prev) => ({ ...prev, [lecture.id]: '' }));
                    reload();
                  }, 'Link resource added.');
                }}
              >
                <Field label="Link title">
                  <input required value={linkTitle[lecture.id] ?? ''} onChange={(e) => setLinkTitle((prev) => ({ ...prev, [lecture.id]: e.target.value }))} />
                </Field>
                <Field label="External URL">
                  <input type="url" required placeholder="https://…" value={linkUrl[lecture.id] ?? ''} onChange={(e) => setLinkUrl((prev) => ({ ...prev, [lecture.id]: e.target.value }))} />
                </Field>
                <button type="submit" className="btn btn-outline btn-small" disabled={action.busy}>
                  Add link
                </button>
              </form>
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const file = resourceFile[lecture.id];
                  if (!file) return;
                  void action.run(async () => {
                    const form = new FormData();
                    form.append('title', resourceTitle[lecture.id]?.trim() || file.name);
                    form.append('file', file);
                    form.append('sortOrder', String(asArray(lecture.resources).length + 1));
                    await upload(`/courses/${courseId}/lectures/${lecture.id}/resources/file`, form);
                    setResourceFile((prev) => ({ ...prev, [lecture.id]: null }));
                    setResourceTitle((prev) => ({ ...prev, [lecture.id]: '' }));
                    reload();
                  }, 'File resource added.');
                }}
              >
                <Field label="File title">
                  <input value={resourceTitle[lecture.id] ?? ''} onChange={(e) => setResourceTitle((prev) => ({ ...prev, [lecture.id]: e.target.value }))} placeholder="Lecture notes" />
                </Field>
                <Field label="PDF / file">
                  <input type="file" onChange={(e) => setResourceFile((prev) => ({ ...prev, [lecture.id]: e.target.files?.[0] ?? null }))} />
                </Field>
                <button type="submit" className="btn btn-outline btn-small" disabled={action.busy || !resourceFile[lecture.id]}>
                  Upload file
                </button>
              </form>
            </div>
          </article>
        ))}
        {!lectures.length && <p className="muted">No lectures yet.</p>}
      </div>

      <form onSubmit={submit} className="form-stack section-gap">
        <h3>{editingId ? 'Edit lecture' : 'Add lecture'}</h3>
        <Field label="Lecture title">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Description" hint="What students will learn and who the course is for.">
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="Order">
            <input type="number" min={1} value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
          </Field>
          <Field label="Date and time">
            <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
            </select>
          </Field>
        </div>
        <div className="form-actions">
          {editingId && (
            <button type="button" className="btn btn-outline" onClick={reset}>
              Cancel edit
            </button>
          )}
          <button type="submit" className="btn" disabled={action.busy}>
            {editingId ? 'Save lecture' : 'Add lecture'}
          </button>
        </div>
      </form>
    </section>
  );
}

function AssignmentManager({ courseId, assignments, reload }: { courseId: string; assignments: Dto[]; reload: () => void }) {
  const action = useAction();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [maxPoints, setMaxPoints] = useState(10);
  const [status, setStatus] = useState('Draft');

  const reset = () => {
    setEditingId(null);
    setTitle('');
    setInstructions('');
    setDueAt('');
    setMaxPoints(10);
    setStatus('Draft');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const payload = { title: title.trim(), instructions, dueAt: fromDateTimeInput(dueAt), maxPoints, status };
      if (editingId) await put(`/assignments/${editingId}`, payload);
      else await post(`/courses/${courseId}/assignments`, payload);
      reset();
      reload();
    }, editingId ? 'Assignment updated.' : 'Assignment added.');
  };

  return (
    <section className="card card-body" aria-labelledby="assignments-heading">
      <h2 id="assignments-heading">Assignments</h2>
      <Notice error={action.error} notice={action.notice} />
      <div className="course-item-list">
        {assignments.map((assignment) => (
          <article key={assignment.id} className="course-content-item">
            <p className="tag-row">
              <span className="tag tag-blue">Assignment</span>
              <StatusTag status={assignment.status} />
            </p>
            <h3>{assignment.title}</h3>
            <p className="muted">
              {assignment.dueAt ? `Due ${formatDateTime(assignment.dueAt)} · ` : ''}
              {assignment.maxPoints} points
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline btn-small"
                onClick={() => {
                  setEditingId(assignment.id);
                  setTitle(assignment.title ?? '');
                  setInstructions(assignment.instructions ?? '');
                  setDueAt(toDateTimeInput(assignment.dueAt));
                  setMaxPoints(assignment.maxPoints ?? 10);
                  setStatus(assignment.status ?? 'Draft');
                }}
              >
                Edit
              </button>
              <Link className="btn btn-outline btn-small" to={`/teacher/grading?assignmentId=${assignment.id}`}>
                Submissions
              </Link>
              <ConfirmButton
                confirmText={`Delete assignment "${assignment.title}"?`}
                onConfirm={() =>
                  void action.run(async () => {
                    await del(`/assignments/${assignment.id}`);
                    reload();
                  }, 'Assignment deleted.')
                }
              >
                Delete
              </ConfirmButton>
            </div>
          </article>
        ))}
        {!assignments.length && <p className="muted">No assignments yet.</p>}
      </div>
      <form onSubmit={submit} className="form-stack section-gap">
        <h3>{editingId ? 'Edit assignment' : 'Add assignment'}</h3>
        <Field label="Title">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Instructions">
          <textarea rows={3} required value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="Due date">
            <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </Field>
          <Field label="Max points">
            <input type="number" min={1} value={maxPoints} onChange={(e) => setMaxPoints(Number(e.target.value))} />
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
            </select>
          </Field>
        </div>
        <div className="form-actions">
          {editingId && (
            <button type="button" className="btn btn-outline" onClick={reset}>
              Cancel edit
            </button>
          )}
          <button type="submit" className="btn" disabled={action.busy}>
            {editingId ? 'Save assignment' : 'Add assignment'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function ManageCoursePage() {
  const { id } = useParams();
  const action = useAction();
  const [cover, setCover] = useState<File | null>(null);
  const [tab, setTab] = useState<'overview' | 'lectures' | 'assessments' | 'groups'>('overview');

  const detail = useAsync(async () => {
    const [course, groups, topics, lectures, quizzes, assignments] = await Promise.all([
      get<Dto>(`/courses/${id}`),
      get<Dto[]>(`/courses/${id}/groups`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${id}/topics`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${id}/lectures`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${id}/quizzes`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${id}/assignments`).then(asArray).catch(() => []),
    ]);
    return { course, groups: groups.length ? groups : asArray(course.groups), topics, lectures, quizzes, assignments };
  }, [id]);

  if (detail.loading) return <Loading label="Loading course management…" />;
  if (detail.error || !detail.data) return <ErrorBox message={detail.error ?? 'Course not found.'} onRetry={detail.reload} />;
  const { course, groups, topics, lectures, quizzes, assignments } = detail.data;
  const published = String(course.status ?? '').toLowerCase() === 'published';

  return (
    <>
      <PageHeader
        backTo="/teacher"
        backLabel="Teacher dashboard"
        eyebrow="Course management"
        title={course.title}
        description={course.description}
      />
      <p className="tag-row">
        <StatusTag status={course.status} />
        <span className="muted">{plural(course.lectureCount ?? lectures.length, 'lecture')} · {plural(course.enrollmentCount ?? 0, 'student')} · {plural(groups.length, 'group')}</span>
      </p>
      <Notice error={action.error} notice={action.notice} />
      <div className="form-actions">
        <Link className="btn btn-outline" to={`/teacher/courses/${id}/edit`}>
          Edit course details
        </Link>
        <Link className="btn btn-outline" to={`/courses/${id}`}>
          Preview as student
        </Link>
        <Link className="btn btn-outline" to={`/teacher/courses/${id}/students`}>
          Students
        </Link>
        <button
          type="button"
          className="btn"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              await post(`/courses/${id}/${published ? 'unpublish' : 'publish'}`, {});
              detail.reload();
            }, published ? 'Course moved back to draft.' : 'Course published.')
          }
        >
          {published ? 'Unpublish' : 'Publish course'}
        </button>
      </div>
      <form
        className="inline-form card card-body section-gap"
        onSubmit={(e) => {
          e.preventDefault();
          if (!cover) return;
          void action.run(async () => {
            const form = new FormData();
            form.append('file', cover);
            await upload(`/courses/${id}/cover`, form);
            setCover(null);
            detail.reload();
          }, 'Cover updated.');
        }}
      >
        <Field label="Course cover image" hint="JPG, PNG, or WebP, up to 5 MB.">
          <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        </Field>
        <button type="submit" className="btn btn-outline" disabled={action.busy || !cover}>
          Upload cover
        </button>
      </form>

      <nav className="manage-tabs" aria-label="Course management sections">
        {([
          ['overview', 'Overview'],
          ['lectures', `Lectures (${lectures.length})`],
          ['assessments', `Quizzes & assignments (${quizzes.length + assignments.length})`],
          ['groups', `Groups & topics (${groups.length})`],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" className={tab === value ? 'active' : ''} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <section className="card card-body section-gap">
          <h2>Course overview</h2>
          <div className="overview-grid">
            <div><span className="muted">Lectures</span><strong>{lectures.length}</strong><button type="button" className="link-button" onClick={() => setTab('lectures')}>Manage lectures</button></div>
            <div><span className="muted">Quizzes</span><strong>{quizzes.length}</strong><button type="button" className="link-button" onClick={() => setTab('assessments')}>Manage quizzes</button></div>
            <div><span className="muted">Assignments</span><strong>{assignments.length}</strong><button type="button" className="link-button" onClick={() => setTab('assessments')}>Manage assignments</button></div>
            <div><span className="muted">Groups</span><strong>{groups.length}</strong><button type="button" className="link-button" onClick={() => setTab('groups')}>Manage groups</button></div>
          </div>
          <p className="muted">Publish when lectures and assessments are ready for enrolled students. Draft content stays hidden from students.</p>
        </section>
      )}

      <div className="manage-grid section-gap">
        <div className="stack">
          {tab === 'groups' && <><GroupManager courseId={id!} groups={groups} reload={detail.reload} /><TopicManager courseId={id!} topics={topics} reload={detail.reload} /></>}
          {tab === 'assessments' && <AssignmentManager courseId={id!} assignments={assignments} reload={detail.reload} />}
        </div>
        <div className="stack">
          {tab === 'lectures' && <LectureManager courseId={id!} lectures={lectures} reload={detail.reload} />}
          {tab === 'assessments' && (
          <section className="card card-body" aria-labelledby="quizzes-heading">
            <div className="section-heading">
              <h2 id="quizzes-heading">Manual quizzes</h2>
              <Link className="btn" to={`/teacher/courses/${id}/quizzes/new`}>
                Add quiz
              </Link>
            </div>
            <div className="course-item-list">
              {quizzes.map((quiz) => (
                <article key={quiz.id} className="course-content-item">
                  <p className="tag-row">
                    <span className="tag">Quiz</span>
                    <StatusTag status={quiz.status} />
                  </p>
                  <h3>{quiz.title}</h3>
                  <p className="muted">
                    {quiz.questionCount ?? asArray(quiz.questions).length} questions · {quiz.totalPoints} points · {quiz.durationMinutes} minutes
                    {quiz.dueAt ? ` · Due ${formatDateTime(quiz.dueAt)}` : ''}
                  </p>
                  <div className="form-actions">
                    <Link className="btn btn-outline btn-small" to={`/teacher/quizzes/${quiz.id}/edit`}>
                      Edit quiz
                    </Link>
                    <Link className="btn btn-outline btn-small" to={`/teacher/grading?quizId=${quiz.id}`}>
                      Attempts
                    </Link>
                    <ConfirmButton
                      confirmText={`Delete quiz "${quiz.title}"? This only works before attempts exist.`}
                      onConfirm={() =>
                        void action.run(async () => {
                          await del(`/quizzes/${quiz.id}`);
                          detail.reload();
                        }, 'Quiz deleted.')
                      }
                    >
                      Delete
                    </ConfirmButton>
                  </div>
                </article>
              ))}
              {!quizzes.length && <p className="muted">No quizzes yet. Create one manually; AI generation comes later.</p>}
            </div>
          </section>
          )}
        </div>
      </div>
    </>
  );
}

interface QuestionDraft {
  topicId: string;
  type: 'MultipleChoice' | 'Written';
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
        type: (String(q.type).toLowerCase().includes('written') ? 'Written' : 'MultipleChoice') as QuestionDraft['type'],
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
        if (q.type === 'MultipleChoice') {
          if (q.options.filter((o) => o.text.trim()).length < 2) throw new Error(`Question ${i + 1} needs at least two options.`);
          if (q.options.filter((o) => o.isCorrect).length !== 1) throw new Error(`Question ${i + 1} needs exactly one correct option.`);
        }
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
          options: q.type === 'MultipleChoice' ? q.options.filter((o) => o.text.trim()).map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect })) : [],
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
        title={editing ? 'Edit quiz' : 'Create manual quiz'}
        description={`${plural(questions.length, 'question')} · ${totalPoints} total points. Students get one timed attempt.`}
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
              <Field label="Type">
                <select value={question.type} onChange={(e) => updateQuestion(qi, { type: e.target.value as QuestionDraft['type'] })}>
                  <option value="MultipleChoice">Multiple choice</option>
                  <option value="Written">Written</option>
                </select>
              </Field>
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
            {question.type === 'MultipleChoice' && (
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
            )}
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

function QuizGrading({ quizId }: { quizId: string }) {
  const action = useAction();
  const attemptsState = useAsync(() => get<Dto[]>(`/quizzes/${quizId}/attempts`).then(asArray), [quizId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [grades, setGrades] = useState<Record<string, { awardedPoints: number; teacherNote: string }>>({});
  const [feedback, setFeedback] = useState('');

  const attemptState = useAsync(
    () => (selectedId ? get<Dto>(`/attempts/${selectedId}`) : Promise.resolve(null)),
    [selectedId],
  );
  const attempt = attemptState.data;
  const answers = asArray(attempt?.answers);

  useEffect(() => {
    if (!attempt) return;
    setFeedback(attempt.feedback ?? '');
    const next: Record<string, { awardedPoints: number; teacherNote: string }> = {};
    for (const answer of asArray(attempt.answers)) {
      const key = answer.id ?? answer.answerId;
      if (key) next[key] = { awardedPoints: answer.awardedPoints ?? 0, teacherNote: answer.teacherNote ?? '' };
    }
    setGrades(next);
  }, [attempt?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (attemptsState.loading) return <Loading label="Loading attempts…" />;
  if (attemptsState.error) return <ErrorBox message={attemptsState.error} onRetry={attemptsState.reload} />;
  const attempts = attemptsState.data ?? [];

  return (
    <div className="stack">
      <Notice error={action.error} notice={action.notice} />
      {attempts.length ? (
        <div className="course-item-list">
          {attempts.map((item) => (
            <article key={item.id} className="course-content-item">
              <p className="tag-row">
                <span className="tag">Quiz attempt</span>
                <StatusTag status={item.status} />
              </p>
              <h3>{item.studentName ?? item.student?.displayName ?? 'Student'}</h3>
              <p className="muted">
                {item.submittedAt ? `Submitted ${formatDateTime(item.submittedAt)}` : 'Not submitted'}
                {item.score !== undefined && item.score !== null ? ` · Score ${item.score}` : ''}
              </p>
              <button type="button" className="btn btn-outline btn-small" onClick={() => setSelectedId(item.id)}>
                Review / grade
              </button>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted">No attempts yet.</p>
      )}

      {selectedId && attemptState.loading && <Loading label="Loading attempt…" />}
      {attempt && (
        <form
          className="card card-body form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(async () => {
              const written = answers.filter((a) => a.type === 'Written');
              await post(`/attempts/${attempt.id}/grade`, {
                feedback,
                answers: written.map((a) => {
                  const key = a.id ?? a.answerId;
                  return { answerId: key, awardedPoints: Number(grades[key]?.awardedPoints ?? 0), teacherNote: grades[key]?.teacherNote ?? '' };
                }),
              });
              attemptsState.reload();
              attemptState.reload();
            }, 'Quiz graded.');
          }}
        >
          <h3>{attempt.studentName ?? attempt.student?.displayName ?? 'Student attempt'}</h3>
          {answers.map((answer, i) => {
            const key = answer.id ?? answer.answerId;
            const isWritten = answer.type === 'Written';
            return (
              <article key={key ?? i} className="question-card">
                <h4>{answer.prompt ?? answer.question?.prompt ?? `Question ${i + 1}`}</h4>
                {answer.textAnswer && <p className="submission-answer">{answer.textAnswer}</p>}
                {answer.selectedOptionText && <p><strong>Selected:</strong> {answer.selectedOptionText}</p>}
                {answer.correctOptionText && answer.correctOptionText !== answer.selectedOptionText && <p><strong>Correct:</strong> {answer.correctOptionText}</p>}
                {isWritten ? (
                  <div className="form-grid">
                    <Field label={`Points (max ${answer.points ?? answer.maxPoints ?? ''})`}>
                      <input
                        type="number"
                        min={0}
                        max={answer.points ?? answer.maxPoints}
                        step="0.5"
                        value={grades[key]?.awardedPoints ?? 0}
                        onChange={(e) => setGrades((prev) => ({ ...prev, [key]: { ...prev[key], awardedPoints: Number(e.target.value) } }))}
                      />
                    </Field>
                    <Field label="Teacher note">
                      <input
                        value={grades[key]?.teacherNote ?? ''}
                        onChange={(e) => setGrades((prev) => ({ ...prev, [key]: { ...prev[key], teacherNote: e.target.value } }))}
                      />
                    </Field>
                  </div>
                ) : (
                  <p className="muted">
                    {answer.awardedPoints ?? 0} / {answer.points ?? answer.maxPoints ?? ''} points (auto-graded)
                  </p>
                )}
              </article>
            );
          })}
          <Field label="Feedback for student">
            <textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </Field>
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Saving…' : 'Save grade'}
          </button>
        </form>
      )}
    </div>
  );
}

function AssignmentGrading({ assignmentId }: { assignmentId: string }) {
  const action = useAction();
  const submissionsState = useAsync(() => get<Dto[]>(`/assignments/${assignmentId}/submissions`).then(asArray), [assignmentId]);
  const [scores, setScores] = useState<Record<string, { score: number; feedback: string }>>({});

  if (submissionsState.loading) return <Loading label="Loading submissions…" />;
  if (submissionsState.error) return <ErrorBox message={submissionsState.error} onRetry={submissionsState.reload} />;
  const submissions = submissionsState.data ?? [];

  return (
    <div className="stack">
      <Notice error={action.error} notice={action.notice} />
      {submissions.length ? (
        submissions.map((submission) => (
          <article key={submission.id} className="card card-body form-stack">
            <p className="tag-row">
              <span className="tag tag-blue">Assignment</span>
              <StatusTag status={submission.status ?? 'Submitted'} />
              {submission.isLate && <span className="tag tag-warn">Late</span>}
            </p>
            <h3>{submission.studentName ?? submission.student?.displayName ?? 'Student'}</h3>
            <p className="muted">
              {submission.fileName ?? 'Submitted file'}
              {submission.submittedAt ? ` · ${formatDateTime(submission.submittedAt)}` : ''}
            </p>
            {submission.note && <p className="submission-answer">{submission.note}</p>}
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-outline btn-small"
                onClick={() => void action.run(() => downloadFile(`/submissions/${submission.id}/download`, submission.fileName ?? 'submission'))}
              >
                Download file
              </button>
            </div>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void action.run(async () => {
                  await post(`/submissions/${submission.id}/grade`, {
                    score: Number(scores[submission.id]?.score ?? submission.score ?? 0),
                    feedback: scores[submission.id]?.feedback ?? submission.feedback ?? '',
                  });
                  submissionsState.reload();
                }, 'Submission graded.');
              }}
            >
              <div className="form-grid">
                <Field label="Score">
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={scores[submission.id]?.score ?? submission.score ?? 0}
                    onChange={(e) =>
                      setScores((prev) => ({ ...prev, [submission.id]: { ...prev[submission.id], score: Number(e.target.value) } }))
                    }
                  />
                </Field>
                <Field label="Feedback">
                  <input
                    value={scores[submission.id]?.feedback ?? submission.feedback ?? ''}
                    onChange={(e) =>
                      setScores((prev) => ({ ...prev, [submission.id]: { ...prev[submission.id], feedback: e.target.value } }))
                    }
                  />
                </Field>
              </div>
              <button type="submit" className="btn" disabled={action.busy}>
                Save grade
              </button>
            </form>
          </article>
        ))
      ) : (
        <p className="muted">No submissions yet.</p>
      )}
    </div>
  );
}

export function GradingPage() {
  const [params, setParams] = useSearchParams();
  const [courseId, setCourseId] = useState('');
  const quizId = params.get('quizId') ?? '';
  const assignmentId = params.get('assignmentId') ?? '';

  const coursesState = useAsync(() => get<Dto[]>('/teachers/me/courses').then(asArray), []);
  const courses = coursesState.data ?? [];
  useEffect(() => {
    if (!courseId && courses.length) setCourseId(courses[0].id);
  }, [courses, courseId]);

  const workState = useAsync(async () => {
    if (!courseId) return { quizzes: [], assignments: [] };
    const [quizzes, assignments] = await Promise.all([
      get<Dto[]>(`/courses/${courseId}/quizzes`).then(asArray).catch(() => []),
      get<Dto[]>(`/courses/${courseId}/assignments`).then(asArray).catch(() => []),
    ]);
    return { quizzes, assignments };
  }, [courseId]);

  return (
    <>
      <PageHeader eyebrow="Teaching" title="Grading" description="Review quiz attempts and assignment submissions from your students." />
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
      </div>
      {coursesState.loading || workState.loading ? (
        <Loading label="Loading grading…" />
      ) : (
        <div className="manage-grid">
          <section className="card card-body">
            <h2>Quizzes</h2>
            <div className="course-item-list">
              {(workState.data?.quizzes ?? []).map((quiz) => (
                <article key={quiz.id} className="course-content-item">
                  <h3>{quiz.title}</h3>
                  <button
                    type="button"
                    className={`btn btn-small${quizId === quiz.id ? '' : ' btn-outline'}`}
                    onClick={() => setParams({ quizId: quiz.id })}
                  >
                    View attempts
                  </button>
                </article>
              ))}
              {!workState.data?.quizzes.length && <p className="muted">No quizzes in this course.</p>}
            </div>
          </section>
          <section className="card card-body">
            <h2>Assignments</h2>
            <div className="course-item-list">
              {(workState.data?.assignments ?? []).map((assignment) => (
                <article key={assignment.id} className="course-content-item">
                  <h3>{assignment.title}</h3>
                  <button
                    type="button"
                    className={`btn btn-small${assignmentId === assignment.id ? '' : ' btn-outline'}`}
                    onClick={() => setParams({ assignmentId: assignment.id })}
                  >
                    View submissions
                  </button>
                </article>
              ))}
              {!workState.data?.assignments.length && <p className="muted">No assignments in this course.</p>}
            </div>
          </section>
        </div>
      )}
      <section className="section-gap">
        {quizId && <QuizGrading quizId={quizId} />}
        {assignmentId && <AssignmentGrading assignmentId={assignmentId} />}
        {!quizId && !assignmentId && <Empty title="Choose a quiz or assignment to grade" />}
      </section>
    </>
  );
}
