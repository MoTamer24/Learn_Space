import React, { useState } from 'react';
import * as D from './data';
import { useStore } from './store';
import { Badge, Btn, Card, Chips, Field, SearchBox, matchQ } from './ui';
import { Icon } from './icons';
import { Meter } from './screens1';

const total = (a: D.Assessment) => a.questions.reduce((x, q) => x + q.mark, 0);
const qOf = (id: string) => D.QUESTIONS.find((q) => q.id === id)!;

export function Exams() {
    const s = useStore();
    const [tab, setTab] = useState<'exams' | 'bank' | 'review'>('exams');
    const [aid, setAid] = useState('a1');
    const [lvl, setLvl] = useState('all');
    const [type, setType] = useState<'all' | 'MCQ' | 'Essay'>('all');
    const [kind, setKind] = useState<'all' | 'Exam' | 'Quiz'>('all');
    const [gf, setGf] = useState('all');
    const shown = s.assessments.filter((x) => (kind === 'all' || x.type === kind) && (gf === 'all' || x.groupId === gf));
    const a = shown.find((x) => x.id === aid) ?? shown[0] ?? s.assessments[0];
    const [awarded, setAwarded] = useState<Record<string, number>>(Object.fromEntries(D.ANSWERS0.filter((x) => x.awarded !== undefined).map((x) => [x.qid, x.awarded!])));
    const bank = D.QUESTIONS.filter((q) => (lvl === 'all' || q.sl === lvl) && (type === 'all' || q.type === type));
    const res = s.results.filter((r) => r.assessmentId === a.id);
    const reviewTotal = D.ANSWERS0.reduce((acc, x) => { const q = qOf(x.qid); const m = D.ASSESSMENTS[0].questions.find((z) => z.qid === x.qid)!.mark; return acc + (q.type === 'MCQ' ? (x.selected === q.correct ? m : 0) : awarded[x.qid] ?? 0); }, 0);
    const tiles = <div className="ls-extiles">{shown.length === 0 && <small className="ls-note">مفيش امتحانات بالفلتر ده.</small>}{shown.map((x) => <button type="button" key={x.id} className={`ls-extile ${x.id === a.id ? 'is-on' : ''}`} onClick={() => setAid(x.id)}>
        <span className="ls-extile-h"><b>{x.title.split('،')[0]}</b><Badge tone={x.type === 'Exam' ? 'info' : 'warn'}>{x.type === 'Exam' ? 'امتحان' : 'كويز'}</Badge></span>
        <small>{D.groupById(x.groupId).name.split('،')[0]} · {x.date}</small>
        <small>{x.questions.length} سؤال · {total(x)} درجة</small>
    </button>)}</div>;
    return <div className="ls-ex">
        <Chips value={tab} onChange={setTab} options={[{ v: 'exams', l: 'الامتحانات' }, { v: 'bank', l: 'بنك الأسئلة' }, { v: 'review', l: 'تصحيح إجابات' }]} />
        {tab !== 'review' && <Card title="تصفية">
            <div className="ls-filters">
                <Field label="النوع"><Chips value={kind} onChange={setKind} options={[{ v: 'all', l: 'الكل' }, { v: 'Exam', l: 'امتحانات' }, { v: 'Quiz', l: 'كويزات' }]} /></Field>
                <Field label="المجموعة"><select className="ls-input" value={gf} onChange={(ev) => setGf(ev.target.value)}><option value="all">كل المجموعات</option>{D.GROUPS.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
            </div>
            {tiles}
        </Card>}
        {tab === 'exams' && <>
            <Card title={a.title} action={<Badge tone={a.type === 'Exam' ? 'info' : 'warn'}>{a.type === 'Exam' ? 'امتحان' : 'كويز'}</Badge>}>
                <div className="ls-exkpis"><span>المجموعة<b>{D.groupById(a.groupId).name.split('،')[0]}</b></span><span>الموعد<b>{a.date}</b></span><span>المدة<b>{a.duration} دقيقة</b></span><span>الدرجة الكلية<b>{total(a)}</b></span></div>
            </Card>
            <div className="ls-exgrid">
                <Card title={`الأسئلة (${a.questions.length})`}>
                    {a.questions.length === 0 && <div className="ls-alert ls-alert-warn">مفيش أسئلة لسه. ضيف من بنك الأسئلة.</div>}
                    {a.questions.map((x, i) => { const q = qOf(x.qid); return <div className="ls-qrow" key={x.qid}><span className="ls-qnum">{i + 1}</span><div><b>{q.text}</b><small>{q.type === 'MCQ' ? 'اختيار من متعدد' : 'مقالي'}</small></div><div className="ls-end"><Badge>{x.mark} درجة</Badge><button type="button" className="ls-mini" onClick={() => s.removeFromExam(a.id, x.qid)}>شيل</button></div></div>; })}
                </Card>
                <Card title={`النتائج (${res.length})`}>
                    {res.length === 0 && <small className="ls-note">لسه مفيش نتائج للامتحان ده.</small>}
                    {res.map((r) => { const pct = Math.round((r.mark / total(a)) * 100); return <div className="ls-row" key={r.studentId}><div><b>{s.student(r.studentId).name}</b><small>سلّم {r.submittedAt}</small></div><Badge tone={pct >= 85 ? 'ok' : pct >= 50 ? 'warn' : 'bad'}><bdi dir="ltr">{r.mark} / {total(a)}</bdi></Badge></div>; })}
                    {res.length > 0 && <small className="ls-note">متوسط الدرجات: {(res.reduce((x, r) => x + r.mark, 0) / res.length).toFixed(1)} من {total(a)}</small>}
                </Card>
            </div>
        </>}
        {tab === 'bank' && <>
            <Card title="بنك الأسئلة">
                <div className="ls-filters">
                    <Field label="المستوى"><Chips value={lvl} onChange={setLvl} options={[{ v: 'all', l: 'الكل' }, ...D.SUBJECT_LEVELS.map((x) => ({ v: x.id, l: x.level }))]} /></Field>
                    <Field label="نوع السؤال"><Chips value={type} onChange={setType} options={[{ v: 'all', l: 'الكل' }, { v: 'MCQ', l: 'اختيار' }, { v: 'Essay', l: 'مقالي' }]} /></Field>
                </div>
                <small className="ls-note">الإضافة بتروح على: {a.title} ({bank.length} سؤال)</small>
            </Card>
            <div className="ls-exgrid ls-bankgrid">{bank.map((q) => { const inExam = a.questions.some((x) => x.qid === q.id); return <Card key={q.id}>
                <div className="ls-row"><div><b>{q.text}</b><small>{D.slName(q.sl)} · {q.type === 'MCQ' ? 'اختيار من متعدد' : 'مقالي'}</small></div></div>
                {q.type === 'MCQ' ? <ol className="ls-opts">{q.options!.map((o, i) => <li key={o} className={i === q.correct ? 'ls-correct' : ''}>{o}</li>)}</ol> : <small className="ls-note">الإجابة النموذجية: {q.model}</small>}
                <Btn kind={inExam ? 'ghost' : 'primary'} disabled={inExam} onClick={() => { s.addToExam(a.id, q.id, q.type === 'MCQ' ? 2 : 5); s.say('اتضاف السؤال للامتحان.'); }}>{inExam ? 'موجود في الامتحان' : 'ضيف للامتحان'}</Btn>
            </Card>; })}</div>
        </>}
        {tab === 'review' && <>
            <Card title="إجابات مريم أحمد، امتحان نوفمبر" action={<Badge tone="info"><bdi dir="ltr">{reviewTotal} / {total(D.ASSESSMENTS[0])}</bdi></Badge>}>
                <small className="ls-note">الاختيارات بتتصحح تلقائي. المقالي بتحط له الدرجة بنفسك.</small>
                {D.ANSWERS0.map((x) => { const q = qOf(x.qid); const m = D.ASSESSMENTS[0].questions.find((z) => z.qid === x.qid)!.mark; const right = x.selected === q.correct; return <div className="ls-ans" key={x.qid}>
                    <b>{q.text}</b>
                    {q.type === 'MCQ' ? <div className="ls-row"><span>{q.options![x.selected!]}</span>{right ? <Badge tone="ok">صح <bdi dir="ltr">{m}/{m}</bdi></Badge> : <Badge tone="bad">غلط <bdi dir="ltr">0/{m}</bdi> (الصح: {q.options![q.correct!]})</Badge>}</div>
                        : <><p className="ls-essay">{x.text}</p><small className="ls-note">النموذجية: {q.model}</small>
                            <div className="ls-stepper"><span>الدرجة (من {m})</span><button type="button" aria-label="أنقص" onClick={() => setAwarded({ ...awarded, [x.qid]: Math.max(0, (awarded[x.qid] ?? 0) - 1) })}>−</button><b>{awarded[x.qid] ?? 0}</b><button type="button" aria-label="زوّد" onClick={() => setAwarded({ ...awarded, [x.qid]: Math.min(m, (awarded[x.qid] ?? 0) + 1) })}>+</button></div></>}
                </div>; })}
                <Btn onClick={() => { s.setResult('a1', 's2', reviewTotal); s.say(`اتحفظت درجة مريم: ${reviewTotal} من ${total(D.ASSESSMENTS[0])}.`); }}>حفظ الدرجة النهائية</Btn>
            </Card>
        </>}
    </div>;
}

export function Materials() {
    const s = useStore();
    const [open, setOpen] = useState<string | null>(null);
    const [f, setF] = useState<'all' | 'File' | 'Video' | 'Notes'>('all');
    const [q, setQ] = useState('');
    const [form, setForm] = useState<null | 'File' | 'Video' | 'Notes'>(null);
    const [title, setTitle] = useState('');
    const used = D.PLAN.storageUsedMB + s.materials.filter((m) => !D.MATERIALS.some((x) => x.id === m.id)).reduce((a, m) => a + m.sizeMB, 0);
    const ICON = { File: 'file', Video: 'video', Notes: 'note' } as const;
    const LBL = { File: 'ملف', Video: 'فيديو', Notes: 'ملاحظات' } as const;
    const cnt = (sl: string, t?: string) => s.materials.filter((m) => m.sl === sl && (!t || m.type === t)).length;
    const storage = <Card title="مساحة التخزين"><Meter label="المستخدم من باقتك" used={used} max={D.PLAN.maxStorageMB} unit="MB" /></Card>;
    if (!open) return <div className="ls-ex">
        {storage}
        <small className="ls-note">المواد اللي بتدرّسها. اضغط على مادة عشان تشوف ملفاتها وفيديوهاتها وتضيف جديد.</small>
        <div className="ls-exgrid ls-bankgrid">{D.SUBJECT_LEVELS.map((x) => <button type="button" key={x.id} className="ls-card ls-gcard ls-tap ls-subj" onClick={() => { setOpen(x.id); setF('all'); setQ(''); setForm(null); }}>
            <div className="ls-subj-h"><span className="ls-subj-ic"><Icon n="folder" size={26} /></span><div><h3>{x.subject}</h3><small>{x.level}</small></div></div>
            <div className="ls-subj-n"><span><Icon n="file" size={15} />{cnt(x.id, 'File')} ملفات</span><span><Icon n="video" size={15} />{cnt(x.id, 'Video')} فيديو</span><span><Icon n="note" size={15} />{cnt(x.id, 'Notes')} ملاحظات</span></div>
            <small>{cnt(x.id)} مادة، اضغط لفتح المادة</small>
        </button>)}</div>
    </div>;
    const sub = D.SUBJECT_LEVELS.find((x) => x.id === open)!;
    const all = s.materials.filter((m) => m.sl === open);
    const list = all.filter((m) => (f === 'all' || m.type === f) && matchQ(q, m.title, ''));
    return <div className="ls-ex">
        <Btn kind="ghost" onClick={() => setOpen(null)}>رجوع للمواد</Btn>
        <Card title={`${sub.subject} ${sub.level}`} action={<Badge tone="info">{all.length} مادة</Badge>}>
            <div className="ls-actions">
                <Btn onClick={() => { setForm('File'); setTitle(''); }}><Icon n="upload" size={16} /> رفع ملف</Btn>
                <Btn kind="ghost" onClick={() => { setForm('Video'); setTitle(''); }}><Icon n="video" size={16} /> إضافة فيديو</Btn>
                <Btn kind="ghost" onClick={() => { setForm('Notes'); setTitle(''); }}><Icon n="note" size={16} /> إضافة ملاحظات</Btn>
            </div>
            {form && <div className="ls-sub">
                <Field label="العنوان"><input className="ls-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلا: ملخص الدوائر" /></Field>
                <Chips value={form} onChange={setForm} options={[{ v: 'File', l: 'ملف' }, { v: 'Video', l: 'فيديو' }, { v: 'Notes', l: 'ملاحظات' }]} />
                <small className="ls-note">رفع تجريبي، مفيش ملف حقيقي بيتخزن.</small>
                <div className="ls-actions"><Btn disabled={!title.trim()} onClick={() => { s.addMaterial({ title: title.trim(), type: form, sl: open, sizeMB: form === 'Video' ? 250 : form === 'File' ? 8 : 1 }); setTitle(''); setForm(null); }}>إضافة (محاكاة)</Btn><Btn kind="ghost" onClick={() => setForm(null)}>إلغاء</Btn></div>
            </div>}
        </Card>
        <Card title={`المواد (${list.length})`}>
            <Chips value={f} onChange={setF} options={[{ v: 'all', l: 'الكل' }, { v: 'File', l: `ملفات (${cnt(open, 'File')})` }, { v: 'Video', l: `فيديو (${cnt(open, 'Video')})` }, { v: 'Notes', l: `ملاحظات (${cnt(open, 'Notes')})` }]} />
            <SearchBox value={q} onChange={setQ} shown={list.length} total={all.length} placeholder="دوّر على مادة بالعنوان" label="بحث في المواد" />
            {list.length === 0 && <small className="ls-note">مفيش مواد بالفلتر ده.</small>}
            {list.map((m) => <div className="ls-row ls-mat" key={m.id}>
                <span className={`ls-mat-ic ls-mat-${m.type}`}><Icon n={ICON[m.type]} size={20} /></span>
                <div><b>{m.title}</b><small>{LBL[m.type]}{m.sessionId ? ` · مربوطة بحصة ${s.sessions.find((x) => x.id === m.sessionId)?.date}` : ''} · {m.date} · {m.sizeMB} MB</small></div>
                <div className="ls-end"><button type="button" className="ls-mini" onClick={() => s.say('ده ديمو: الملف مش حقيقي.')}>{m.type === 'Video' ? 'تشغيل' : 'فتح'}</button></div>
            </div>)}
        </Card>
    </div>;
}

export function Notifications() {
    const s = useStore();
    const [f, setF] = useState<'all' | D.Notif['type']>('all');
    const [gid, setGid] = useState('g3');
    const [msg, setMsg] = useState('');
    const list = s.notifs.filter((n) => f === 'all' || n.type === f);
    const pending = s.notifs.filter((n) => n.status === 'Pending').length;
    const T = { Absence: 'غياب', Session: 'حصة', LatePayment: 'تأخر دفع' } as const;
    return <>
        <Card title="إشعار عن حصة">
            <Field label="المجموعة"><select className="ls-input" value={gid} onChange={(e) => setGid(e.target.value)}>{D.GROUPS.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
            <Field label="الرسالة"><input className="ls-input" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="مثلا: الحصة بدأت 5:30 بدل 5:00" /></Field>
            <Btn disabled={!msg.trim()} onClick={() => { s.groupStudents(gid).forEach((st) => s.addNotif({ type: 'Session', studentId: st.id, to: s.primaryParent(st.id), message: msg.trim(), channel: 'WhatsApp' })); setMsg(''); s.say(`اتجهز إشعار لـ ${s.groupStudents(gid).length} ولي أمر.`); }}>جهّز الإشعار</Btn>
        </Card>
        <Card title={`الإشعارات (${list.length})`} action={pending > 0 ? <Btn onClick={s.sendPending}>ابعت المعلقة ({pending})</Btn> : undefined}>
            <Chips value={f} onChange={setF} options={[{ v: 'all', l: 'الكل' }, { v: 'Absence', l: 'غياب' }, { v: 'Session', l: 'حصة' }, { v: 'LatePayment', l: 'تأخر دفع' }]} />
            {list.map((n) => <div className="ls-row" key={n.id}><div><b>{T[n.type]}، {s.student(n.studentId).name}</b><small>إلى {n.to} · {n.channel === 'WhatsApp' ? 'واتساب' : n.channel === 'SMS' ? 'رسالة' : 'التطبيق'} · {n.at}</small><span className="ls-msg">{n.message}</span></div><div className="ls-end"><Badge tone={n.status === 'Sent' ? 'ok' : n.status === 'Pending' ? 'warn' : 'bad'}>{n.status === 'Sent' ? 'اتبعتت' : n.status === 'Pending' ? 'معلقة' : 'فشلت'}</Badge>{n.status === 'Failed' && <button type="button" className="ls-mini" onClick={() => s.retry(n.id)}>إعادة</button>}</div></div>)}
        </Card>
    </>;
}
