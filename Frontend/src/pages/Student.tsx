import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { API_BASE, downloadFile, fetchObjectUrl, get, post, put, query, resolveUrl, upload, type Dto } from '../api';
import { useAuth } from '../auth';
import { CourseCard, Empty, ErrorBox, Field, Loading, Notice, ProgressBar, SearchFilters, StatusTag } from '../components';
import { useAction, useAsync } from '../hooks';
import {
  asArray,
  courseLevelName,
  courseSubjectName,
  courseTeacherName,
  formatDate,
  formatDateTime,
  initials,
  pick,
  scheduleLabel,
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

function TodoList({ items }: { items: Dto[] }) {
  if (!items.length) return <p className="muted">Nothing due right now. 🎉</p>;
  return (
    <ul className="upcoming-list">
      {items.map((item, i) => {
        const type = String(pick(item, 'type', 'kind') ?? '').toLowerCase();
        const courseId = pick(item, 'courseId') ?? item.course?.id;
        const targetId = pick(item, 'quizId', 'assignmentId', 'id');
        const href = type.includes('quiz')
          ? `/quizzes/${targetId}`
          : courseId
            ? `/courses/${courseId}/assignments/${targetId}`
            : '#';
        return (
          <li key={item.id ?? i}>
            <Link to={href}>
              <span>
                <strong>{item.title ?? 'Untitled'}</strong>
                <small>
                  {pick(item, 'courseTitle') ?? item.course?.title ?? ''}
                  {item.dueAt ? ` · Due ${formatDateTime(item.dueAt)}` : ''}
                </small>
              </span>
              <span className="task-arrow" aria-hidden="true">→</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StudentDashboard() {
  const { user } = useAuth();
  const dashboard = useAsync(() => get<Dto>('/dashboard/student'), []);
  if (dashboard.loading) return <Loading label="Loading your dashboard…" />;
  if (dashboard.error) return <ErrorBox message={dashboard.error} onRetry={dashboard.reload} />;
  const data = dashboard.data ?? {};
  const courses = asArray(pick(data, 'courses', 'enrolledCourses', 'myCourses'));
  const upcoming = asArray(pick(data, 'upcoming', 'upcomingWork', 'todo', 'upcomingTasks'));
  const schedule = asArray(pick(data, 'weeklySchedule', 'schedule'));

  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="tag">Your learning dashboard</span>
          <h1>Hello, welcome back{user ? `, ${user.displayName.split(' ')[0]}` : ''}!</h1>
          <p>Keep learning, stay curious, and continue where you left off.</p>
        </div>
        <Link className="btn" to="/explore">
          Find a course
        </Link>
        <span className="welcome-illustration" aria-hidden="true">🎓</span>
      </section>

      <StatCards stats={data.stats ?? { enrolledCourses: data.enrolledCourseCount, completedLectures: data.completedLectureCount, upcomingWork: data.upcomingWorkCount }} />

      <div className="dashboard-layout">
        <section aria-labelledby="my-courses-heading">
          <div className="section-heading">
            <h2 id="my-courses-heading">My courses</h2>
            <Link to="/my-courses" className="view-all">
              View all →
            </Link>
          </div>
          {courses.length ? (
            <div className="grid">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          ) : (
            <Empty title="No enrolled courses yet">
              <p className="muted">Explore published courses and enroll with one click.</p>
              <Link className="btn" to="/explore">
                Explore courses
              </Link>
            </Empty>
          )}
        </section>
        <aside className="panel-card">
          <div className="section-heading">
            <h2>Upcoming work</h2>
            <Link to="/todo" className="view-all">
              View all →
            </Link>
          </div>
          <TodoList items={upcoming} />
          {schedule.length > 0 && (
            <>
              <h3 className="section-gap">This week</h3>
              <ul className="plain-list">
                {schedule.map((entry, i) => (
                  <li key={entry.id ?? i}>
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

export function ExplorePage() {
  const catalog = useCatalog();
  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [debounced, setDebounced] = useState('');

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
      <h1>Find your next course</h1>
      <p className="muted">Pick a course that is running now, or browse by teacher.</p>
      <div className="tabs">
        <span className="active">Ongoing courses</span>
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
        <div className="grid">
          {asArray(courses.data).map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      ) : (
        <Empty title="No courses match these filters" />
      )}
    </>
  );
}

function TeacherAvatar({ teacher, size = 'avatar' }: { teacher: Dto; size?: string }) {
  const [failed, setFailed] = useState(false);
  const src = resolveUrl(pick(teacher, 'logoUrl', 'avatarUrl')) || (teacher.id ? `${API_BASE}/teachers/${teacher.id}/logo` : undefined);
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
  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const teachers = useAsync(() => get<Dto[]>(`/teachers${query({ search: debounced, subjectId })}`), [debounced, subjectId]);

  return (
    <>
      <h1>Find your next course</h1>
      <p className="muted">Pick a course that is running now, or browse by teacher.</p>
      <div className="tabs">
        <Link to="/explore">Ongoing courses</Link>
        <span className="active">Teachers</span>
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
                  {asArray(teacher.subjects).map((s) => s.name).join(', ') || teacher.teachingType || 'Teacher'}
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
        <Empty title="No teachers match these filters" />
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
  const courses = asArray(pick(detail, 'courses', 'publishedCourses'));
  const bannerSrc = resolveUrl(data.bannerUrl) || `${API_BASE}/teachers/${id}/banner`;

  return (
    <>
      {!bannerFailed && <img className="banner" src={bannerSrc} alt="" onError={() => setBannerFailed(true)} />}
      <div className="space-header">
        <TeacherAvatar teacher={data} size="avatar avatar-large" />
        <div>
          <h1>{data.displayName ?? data.name}</h1>
          <p className="muted">
            {[data.teachingType, asArray(data.subjects).map((s) => s.name).join(', '), asArray(data.levels).map((l) => l.name).join(', ')]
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
      <h1>My courses</h1>
      <p className="muted">Pick up where you left off in your enrolled courses.</p>
      {list.length ? (
        <div className="grid">
          {list.map((enrollment) => {
            const course = enrollment.course ?? enrollment;
            const merged = {
              ...course,
              isEnrolled: true,
              progressPercent: pick(enrollment, 'progressPercent') ?? course.progressPercent,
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
  const action = useAction();
  const [groupId, setGroupId] = useState('');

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

  return (
    <>
      <p className="tag-row">
        <span className="tag">{courseSubjectName(course)}</span>
        {courseLevelName(course) && <span className="tag tag-gray">{courseLevelName(course)}</span>}
        <StatusTag status={course.status} />
        {course.isEnrolled && <span className="tag tag-blue">Enrolled</span>}
      </p>
      <h1>{course.title}</h1>
      <p className="muted">
        by{' '}
        {course.teacherId ? <Link to={`/teachers/${course.teacherId}`}>{courseTeacherName(course)}</Link> : courseTeacherName(course)}
      </p>
      {course.description && <p className="course-description">{course.description}</p>}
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
          <section className="section-gap" aria-labelledby="lectures-heading">
            <h2 id="lectures-heading">Lectures</h2>
            {detail.data.lectures.length ? (
              <div className="lecture-list">
                {detail.data.lectures.map((lecture) => (
                  <Link key={lecture.id} className="lecture-card" to={`/courses/${id}/lectures/${lecture.id}`}>
                    <span className="lecture-card-head">
                      <strong>{lecture.title}</strong>
                      <span className="muted small">{lecture.scheduledAt ? formatDateTime(lecture.scheduledAt) : ''}</span>
                    </span>
                    {lecture.description && <span className="muted">{lecture.description}</span>}
                    <span className="lecture-availability">
                      <span>{lecture.hasVideo || lecture.videoStatus ? '✓ Video' : '— Video'}</span>
                      <span>{asArray(lecture.resources).length ? `✓ ${asArray(lecture.resources).length} resources` : '— Resources'}</span>
                      <span>{asArray(lecture.quizzes).length ? '✓ Quiz' : '— Quiz'}</span>
                      {lecture.progress?.isCompleted || lecture.isCompleted ? <span className="tag">Completed</span> : null}
                    </span>
                    <span className="lecture-open">Open lecture →</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">No lectures have been added yet.</p>
            )}
          </section>

          <section className="card card-body section-gap" aria-labelledby="assignments-heading">
            <h2 id="assignments-heading">Assignments</h2>
            {detail.data.assignments.length ? (
              <div className="course-item-list">
                {detail.data.assignments.map((assignment) => (
                  <article key={assignment.id} className="course-content-item">
                    <span className="tag tag-blue">Assignment</span>
                    <h3>{assignment.title}</h3>
                    <p className="muted">
                      {assignment.dueAt ? `Due ${formatDateTime(assignment.dueAt)} · ` : ''}
                      {assignment.maxPoints} points
                      {assignment.mySubmission ? ` · ${assignment.mySubmission.status ?? 'Submitted'}` : ''}
                    </p>
                    <Link className="resource-link" to={`/courses/${id}/assignments/${assignment.id}`}>
                      Open assignment
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">No assignments yet.</p>
            )}
          </section>

          <section className="card card-body section-gap" aria-labelledby="quizzes-heading">
            <h2 id="quizzes-heading">Quizzes</h2>
            {detail.data.quizzes.length ? (
              <div className="course-item-list">
                {detail.data.quizzes.map((quiz) => (
                  <article key={quiz.id} className="course-content-item">
                    <span className="tag">Quiz</span>
                    <h3>{quiz.title}</h3>
                    <p className="muted">
                      {quiz.questionCount ?? asArray(quiz.questions).length} questions · {quiz.totalPoints} points
                      {quiz.dueAt ? ` · Due ${formatDateTime(quiz.dueAt)}` : ''}
                      {quiz.attempt ? ` · ${quiz.attempt.status ?? 'Attempted'}` : ''}
                    </p>
                    <Link className="resource-link" to={`/quizzes/${quiz.id}`}>
                      {quiz.attempt ? 'View quiz' : 'Take quiz'}
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">No quizzes yet.</p>
            )}
          </section>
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

export function LecturePage() {
  const { courseId, lectureId } = useParams();
  const { user } = useAuth();
  const action = useAction();
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const detail = useAsync(async () => {
    const [course, lectures] = await Promise.all([
      get<Dto>(`/courses/${courseId}`),
      get<Dto[]>(`/courses/${courseId}/lectures`).then(asArray),
    ]);
    const lecture = lectures.find((l) => String(l.id) === String(lectureId)) ?? null;
    return { course, lectures, lecture };
  }, [courseId, lectureId]);

  const lecture = detail.data?.lecture;
  const hasVideo = Boolean(lecture && (lecture.hasVideo || lecture.videoFileName || lecture.videoStatus === 'Ready' || lecture.videoUrl));

  useEffect(() => {
    setCompleted(Boolean(lecture?.progress?.isCompleted ?? lecture?.isCompleted));
  }, [lecture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let revoked = false;
    let objectUrl: string | null = null;
    setVideoUrl(null);
    setVideoError(null);
    if (!lecture || !hasVideo) return;
    fetchObjectUrl(`/courses/${courseId}/lectures/${lectureId}/video`)
      .then((url) => {
        objectUrl = url;
        if (revoked) URL.revokeObjectURL(url);
        else setVideoUrl(url);
      })
      .catch((err) => {
        if (!revoked) setVideoError(err instanceof Error ? err.message : 'Could not load the video.');
      });
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [courseId, lectureId, hasVideo, lecture?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
      watchSeconds: watchSeconds !== undefined ? Math.floor(watchSeconds) : lecture.progress?.watchSeconds ?? 0,
    }).catch(() => undefined);
  };

  return (
    <>
      <Link className="back-link" to={`/courses/${courseId}`}>
        ← Back to course
      </Link>
      <p className="tag-row">
        <span className="tag">{courseSubjectName(course)}</span>
        <Link className="tag tag-gray" to={`/courses/${courseId}`}>
          {course.title}
        </Link>
      </p>
      <h1>{lecture.title}</h1>
      <p className="muted">
        {course.title}
        {lecture.scheduledAt ? ` · ${formatDateTime(lecture.scheduledAt)}` : ''} · {courseTeacherName(course)}
      </p>
      {lecture.description && <p className="course-description">{lecture.description}</p>}
      <Notice error={action.error} notice={action.notice} />

      <div className="lecture-layout">
        <section className="card card-body" aria-labelledby="video-heading">
          <h2 id="video-heading">Main video</h2>
          <div className="lecture-player">
            {videoUrl ? (
              <video
                controls
                playsInline
                preload="metadata"
                src={videoUrl}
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
                    watchSeconds: lecture.progress?.watchSeconds ?? 0,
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
  const score = pick(attempt, 'score', 'totalScore', 'awardedPoints');
  const max = pick(attempt, 'maxScore', 'totalPoints') ?? quiz?.totalPoints;
  return (
    <section className="card card-body" aria-labelledby="result-heading">
      <h2 id="result-heading">Your result</h2>
      <p className="tag-row">
        <StatusTag status={attempt.status} />
        {attempt.submittedAt && <span className="muted">Submitted {formatDateTime(attempt.submittedAt)}</span>}
      </p>
      {score !== undefined && (
        <p className="score-line">
          Score: <strong>{score}</strong>
          {max !== undefined ? ` / ${max}` : ''}
        </p>
      )}
      {attempt.feedback && (
        <p>
          <strong>Teacher feedback:</strong> {attempt.feedback}
        </p>
      )}
      {String(attempt.status ?? '').toLowerCase().includes('pending') && (
        <p className="muted">Written answers are waiting for your teacher to grade them.</p>
      )}
      {answers.length > 0 && (
        <div className="stack section-gap">
          {answers.map((answer, i) => (
            <article key={answer.id ?? answer.questionId ?? i} className="question-card">
              <h3>{answer.prompt ?? answer.question?.prompt ?? `Question ${i + 1}`}</h3>
              {answer.textAnswer && <p className="submission-answer">{answer.textAnswer}</p>}
              {pick(answer, 'selectedOptionText') && <p>Your answer: {answer.selectedOptionText}</p>}
              {answer.awardedPoints !== undefined && answer.awardedPoints !== null && (
                <p className="muted">
                  {answer.awardedPoints} / {answer.points ?? answer.maxPoints ?? ''} points
                  {answer.teacherNote ? ` · ${answer.teacherNote}` : ''}
                </p>
              )}
            </article>
          ))}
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

  const quizState = useAsync(async () => {
    const quiz = await get<Dto>(`/quizzes/${id}`);
    return quiz;
  }, [id]);
  const quiz = quizState.data;

  const existingAttemptId = quiz?.attempt?.id ?? quiz?.myAttempt?.id;
  useEffect(() => {
    if (!existingAttemptId || attempt) return;
    get<Dto>(`/attempts/${existingAttemptId}`)
      .then(setAttempt)
      .catch(() => undefined);
  }, [existingAttemptId, attempt]);

  const deadline = attempt?.deadlineAt ? new Date(attempt.deadlineAt).getTime() : null;
  const isSubmitted = Boolean(attempt && (attempt.submittedAt || !['inprogress', 'in progress', 'started'].includes(String(attempt.status ?? '').toLowerCase())));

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
        <h1>{quiz.title}</h1>
        <p className="muted">
          {quiz.questionCount ?? asArray(quiz.questions).length} questions · {quiz.totalPoints} points · {quiz.durationMinutes} minutes
        </p>
        <p className="card-actions">
          <Link className="btn" to={`/teacher/quizzes/${quiz.id}/edit`}>
            Edit quiz
          </Link>
          <Link className="btn btn-outline" to={`/teacher/grading?quizId=${quiz.id}`}>
            Grade attempts
          </Link>
          {quiz.courseId && (
            <Link className="btn btn-outline" to={`/teacher/courses/${quiz.courseId}/manage`}>
              Back to course
            </Link>
          )}
        </p>
      </>
    );
  }

  const start = () =>
    void action.run(async () => {
      const started = await post<Dto>(`/quizzes/${id}/attempts`, {});
      setAttempt(started);
    });

  const submit = () => {
    if (!attempt) return;
    void action.run(async () => {
      const questions = asArray(attempt.questions);
      const payload = questions.map((q) => ({
        questionId: q.id ?? q.questionId,
        selectedOptionId: answers[q.id ?? q.questionId]?.selectedOptionId ?? null,
        textAnswer: answers[q.id ?? q.questionId]?.textAnswer ?? null,
      }));
      const result = await post<Dto>(`/attempts/${attempt.id}/submit`, { answers: payload });
      setAttempt(result?.id ? result : { ...attempt, ...result, status: result?.status ?? 'Submitted', submittedAt: result?.submittedAt ?? new Date().toISOString() });
    }, 'Quiz submitted.');
  };

  const questions = asArray(attempt?.questions);

  return (
    <section className="page-narrow">
      <p className="tag-row">
        <span className="tag">Quiz</span>
        {quiz.dueAt && <span className="muted">Due {formatDateTime(quiz.dueAt)}</span>}
        {secondsLeft !== null && !isSubmitted && (
          <span className="timer" role="timer">
            Time left {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </span>
        )}
      </p>
      <h1>{quiz.title}</h1>
      {quiz.instructions && <p>{quiz.instructions}</p>}
      <p className="muted">
        {quiz.questionCount ?? questions.length} questions · {quiz.totalPoints} points · {quiz.durationMinutes} minutes · One attempt only.
      </p>
      <Notice error={action.error} notice={action.notice} />

      {!attempt && (
        <button type="button" className="btn" disabled={action.busy} onClick={start}>
          {action.busy ? 'Starting…' : 'Start quiz'}
        </button>
      )}

      {attempt && isSubmitted && <AttemptResult attempt={attempt} quiz={quiz} />}

      {attempt && !isSubmitted && (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {questions.map((question, qi) => {
            const qid = question.id ?? question.questionId;
            const type = String(question.type ?? '').toLowerCase();
            return (
              <fieldset key={qid ?? qi} className="card question-card">
                <legend>
                  Question {qi + 1} · {type.includes('written') ? 'Written' : 'Choose one'} ({question.points} points)
                </legend>
                <p className="question-prompt">{question.prompt}</p>
                {type.includes('written') ? (
                  <textarea
                    rows={5}
                    aria-label={`Answer for question ${qi + 1}`}
                    value={answers[qid]?.textAnswer ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [qid]: { ...prev[qid], textAnswer: e.target.value } }))}
                  />
                ) : (
                  asArray(question.options).map((option) => (
                    <label key={option.id} className="check option-row">
                      <input
                        type="radio"
                        name={`q-${qid}`}
                        value={option.id}
                        checked={answers[qid]?.selectedOptionId === option.id}
                        onChange={() => setAnswers((prev) => ({ ...prev, [qid]: { ...prev[qid], selectedOptionId: option.id } }))}
                      />
                      {option.text}
                    </label>
                  ))
                )}
              </fieldset>
            );
          })}
          <button type="submit" className="btn" disabled={action.busy}>
            {action.busy ? 'Submitting…' : 'Submit quiz'}
          </button>
        </form>
      )}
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
  const submission = assignment.mySubmission ?? assignment.submission;
  const pastDue = assignment.dueAt ? new Date(assignment.dueAt).getTime() < Date.now() : false;

  return (
    <section className="page-narrow">
      <Link className="back-link" to={`/courses/${courseId}`}>
        ← Back to course
      </Link>
      <p className="tag-row">
        <span className="tag tag-blue">Assignment</span>
        <StatusTag status={assignment.status} />
      </p>
      <h1>{assignment.title}</h1>
      <p className="muted">
        {detail.data?.course?.title}
        {assignment.dueAt ? ` · Due ${formatDateTime(assignment.dueAt)}` : ''} · Max score {assignment.maxPoints}
      </p>
      <Notice error={action.error} notice={action.notice} />

      <section className="card card-body">
        <h2>Instructions</h2>
        <p>{assignment.instructions || 'No instructions provided.'}</p>
      </section>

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
    </section>
  );
}

export function TodoPage() {
  const [type, setType] = useState('all');
  const todo = useAsync(() => get<Dto>('/learning/todo'), []);
  if (todo.loading) return <Loading label="Loading your to-do list…" />;
  if (todo.error) return <ErrorBox message={todo.error} onRetry={todo.reload} />;
  const items = asArray(Array.isArray(todo.data) ? todo.data : pick(todo.data, 'items', 'todo'));
  const filtered = items.filter((item) => type === 'all' || String(item.type ?? '').toLowerCase().includes(type));

  return (
    <>
      <div className="section-heading">
        <div>
          <h1>Quizzes and assignments</h1>
          <p className="muted">Keep track of work due across your courses.</p>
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
        <Empty title="Nothing to do here" />
      )}
    </>
  );
}

export function GradesPage() {
  const grades = useAsync(() => get<Dto>('/learning/grades'), []);
  if (grades.loading) return <Loading label="Loading your grades…" />;
  if (grades.error) return <ErrorBox message={grades.error} onRetry={grades.reload} />;
  const data = grades.data ?? {};
  const overall = pick(data, 'overallPercent', 'overall', 'overallGrade');
  const courses = asArray(pick(data, 'courses', 'byCourse'));

  return (
    <>
      <h1>My grades</h1>
      <p className="muted">Your graded quizzes and assignments across enrolled courses.</p>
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
            const items = asArray(pick(course, 'items', 'grades', 'results'));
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
