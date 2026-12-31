import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { get, put, upload, type Dto, type Role } from '../api';
import { homePathFor, useAuth } from '../auth';
import { Field, Loading, Logo, Notice, PageHeader } from '../components';
import { useAction, useAsync } from '../hooks';
import { asArray } from '../utils';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-form">
        <Logo />
        <div className="auth-card">
          <p className="muted">{subtitle}</p>
          <h1>{title}</h1>
          {children}
        </div>
      </div>
      <div className="auth-panel" aria-hidden="true">
        <div className="auth-panel-copy">
          <span className="auth-panel-icon">🎓</span>
          <h2>Same lecture. No two students learn the same way.</h2>
          <p>Courses, recorded lectures, quizzes and assignments — organized in one space.</p>
        </div>
      </div>
    </div>
  );
}

function PasswordField({ label, value, onChange, autoComplete, hint, minLength }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string; minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <span className="password-wrap">
        <input type={visible ? 'text' : 'password'} required minLength={minLength} autoComplete={autoComplete}
          value={value} onChange={(e) => onChange(e.target.value)} placeholder="Your password" />
        <button type="button" className="password-toggle" aria-pressed={visible}
          aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((v) => !v)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </span>
    </Field>
  );
}

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const action = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (user) navigate(homePathFor(user), { replace: true });
  }, [user, navigate]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const signedIn = await login(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && signedIn.role === 'Student' ? from : homePathFor(signedIn), { replace: true });
    });
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to LearnSpace">
      <form onSubmit={submit} className="form-stack">
        <Notice error={action.error} />
        <Field label="Email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <button type="submit" className="btn btn-block" disabled={action.busy}>
          {action.busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted center">
          New to LearnSpace? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const action = useAction();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('Student');

  useEffect(() => {
    if (user) navigate(homePathFor(user), { replace: true });
  }, [user, navigate]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      const created = await register({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        role,
        phone: phone.trim() || undefined,
      });
      navigate(homePathFor(created), { replace: true });
    });
  };

  return (
    <AuthShell title="Create your account" subtitle="Join LearnSpace">
      <form onSubmit={submit} className="form-stack">
        <Notice error={action.error} />
        <Field label="Full name">
          <input required autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name" />
        </Field>
        <Field label="Email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="new-password" minLength={8}
          hint={password.length === 0 ? 'At least 8 characters.' : password.length < 8 ? `${8 - password.length} more character${8 - password.length === 1 ? '' : 's'} needed.` : 'Length looks good.'} />
        <Field label="Phone (optional)">
          <input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" />
        </Field>
        <fieldset className="field">
          <legend>I am a…</legend>
          <div className="role-options">
            {(
              [
                { value: 'Student', title: 'Student', text: 'Browse courses, watch lectures, take quizzes' },
                { value: 'Teacher', title: 'Teacher', text: 'Create courses and grade students' },
              ] as const
            ).map((option) => (
              <label key={option.value} className={`option${role === option.value ? ' selected' : ''}`}>
                <input type="radio" name="role" value={option.value} checked={role === option.value} onChange={() => setRole(option.value)} />
                <strong>{option.title}</strong>
                <span>{option.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-block" disabled={action.busy}>
          {action.busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="muted center">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}

const TEACHING_TYPES = [
  { value: 'SchoolTeacher', label: 'School teacher' },
  { value: 'UniversityProfessor', label: 'University professor' },
  { value: 'Tutor', label: 'Private tutor' },
  { value: 'Other', label: 'Other' },
] as const;
type TeachingType = (typeof TEACHING_TYPES)[number]['value'];
const isTeachingType = (value: unknown): value is TeachingType => TEACHING_TYPES.some((t) => t.value === value);

export function TeacherProfileForm({ setup = false }: { setup?: boolean }) {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const action = useAction();
  const catalog = useAsync(async () => {
    const [subjects, levels, me] = await Promise.all([
      get<Dto[]>('/catalog/subjects'),
      get<Dto[]>('/catalog/levels'),
      user ? get<Dto>(`/teachers/${user.id}`).catch(() => null) : Promise.resolve(null),
    ]);
    return { subjects: asArray(subjects), levels: asArray(levels), me };
  }, [user?.id]);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [accentColor, setAccentColor] = useState('#2f6fed');
  const [teachingType, setTeachingType] = useState<TeachingType>('SchoolTeacher');
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [levelIds, setLevelIds] = useState<string[]>([]);
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!catalog.data || hydrated) return;
    const me = catalog.data.me?.teacher ?? catalog.data.me ?? {};
    setDisplayName(me.displayName ?? user?.displayName ?? '');
    setBio(me.bio ?? '');
    setAccentColor(me.accentColor ?? '#2f6fed');
    setTeachingType(isTeachingType(me.teachingType) ? me.teachingType : 'SchoolTeacher');
    setSubjectIds(asArray(me.subjects).map((s) => s.id).filter(Boolean));
    setLevelIds(asArray(me.levels).map((l) => l.id).filter(Boolean));
    setHydrated(true);
  }, [catalog.data, hydrated, user]);

  if (catalog.loading) return <Loading label="Loading profile…" />;

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) =>
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void action.run(async () => {
      if (!displayName.trim()) throw new Error('Enter the name students will see.');
      if (!subjectIds.length) throw new Error('Choose at least one subject you teach.');
      if (!levelIds.length) throw new Error('Choose at least one level or year you teach.');
      await put('/teachers/me/profile', { displayName: displayName.trim(), bio: bio.trim(), accentColor, teachingType, subjectIds, levelIds });
      if (logo) {
        const form = new FormData();
        form.append('file', logo);
        await upload('/teachers/me/logo', form);
      }
      if (banner) {
        const form = new FormData();
        form.append('file', banner);
        await upload('/teachers/me/banner', form);
      }
      await refreshUser();
      if (setup) navigate('/teacher', { replace: true });
    }, setup ? undefined : 'Profile saved.');
  };

  return (
    <section className="page-narrow">
      <PageHeader
        eyebrow={setup ? 'Teacher setup' : 'Teacher space'}
        title={setup ? 'Set up your teacher space' : 'My Space / Profile'}
        description={setup ? 'Tell students what you teach. You can change this later.' : 'This is how students see you on LearnSpace.'}
      />
      <form onSubmit={submit} className="card card-body form-stack">
        <Notice error={action.error ?? catalog.error} notice={action.notice} />
        <Field label="Display name" hint="Shown on your teacher space and course cards.">
          <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </Field>
        <Field label="Bio" hint="A short introduction: experience, style, and who your courses help.">
          <textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A short introduction for your students" />
        </Field>
        <div className="form-grid">
          <Field label="I teach as">
            <select value={teachingType} onChange={(e) => setTeachingType(e.target.value as TeachingType)}>
              {TEACHING_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Accent color" hint="Used to personalize your teacher space.">
            <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
          </Field>
        </div>
        <fieldset className="field">
          <legend>Subjects <span className="muted">(choose at least one)</span></legend>
          <div className="chips">
            {catalog.data?.subjects.map((s) => (
              <label key={s.id} className="check">
                <input type="checkbox" checked={subjectIds.includes(s.id)} onChange={() => toggle(subjectIds, setSubjectIds, s.id)} /> {s.name}
              </label>
            ))}
            {!catalog.data?.subjects.length && <span className="muted">No subjects available yet.</span>}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend>Levels / years <span className="muted">(choose at least one)</span></legend>
          <div className="chips">
            {catalog.data?.levels.map((l) => (
              <label key={l.id} className="check">
                <input type="checkbox" checked={levelIds.includes(l.id)} onChange={() => toggle(levelIds, setLevelIds, l.id)} /> {l.name}
              </label>
            ))}
            {!catalog.data?.levels.length && <span className="muted">No levels available yet.</span>}
          </div>
        </fieldset>
        <div className="form-grid">
          <Field label="Logo / photo" hint="JPG, PNG, or WebP, up to 5 MB.">
            <input type="file" accept="image/*" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Banner" hint="A wide image for the top of your teacher space.">
            <input type="file" accept="image/*" onChange={(e) => setBanner(e.target.files?.[0] ?? null)} />
          </Field>
        </div>
        <button type="submit" className="btn" disabled={action.busy}>
          {action.busy ? 'Saving…' : setup ? 'Finish setup' : 'Save profile'}
        </button>
      </form>
    </section>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === 'Teacher') return <TeacherProfileForm />;
  return (
    <section className="page-narrow">
      <PageHeader eyebrow="Account" title="My profile" description="Your LearnSpace account details." />
      <div className="card card-body form-stack">
        <p>
          <strong>Name:</strong> {user.displayName}
        </p>
        <p>
          <strong>Email:</strong> {user.email}
        </p>
        <p>
          <strong>Role:</strong> {user.role}
        </p>
        {user.studentCode && (
          <p>
            <strong>Student code:</strong> {user.studentCode}
          </p>
        )}
      </div>
    </section>
  );
}
