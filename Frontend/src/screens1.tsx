import React, { useState } from 'react';
import { Link } from './router';
import * as D from './data';
import { useStore } from './store';
import { Badge, Btn, Card, Chips, Field, Qr, Stat, SearchBox, matchQ, Empty } from './ui';

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

export function Meter({ label, used, max, unit }: { label: string; used: number; max: number; unit: string }) {
    const pct = Math.min(100, Math.round((used / max) * 100));
    return <div className="ls-meter"><div><span>{label}</span><bdi>{used.toLocaleString('en-US')} / {max.toLocaleString('en-US')} {unit}</bdi></div><i><u style={{ width: `${pct}%` }} /></i></div>;
}

export function Groups() {
    const s = useStore();
    const [open, setOpen] = useState<string | null>('g2');
    const [gq, setGq] = useState('');
    const [gAll, setGAll] = useState(false);
    return <>
        <Card title="جدول الأسبوع">
            <div className="ls-week">{DAYS.map((d) => { const items = D.GROUPS.flatMap((g) => g.schedule.filter((x) => x.day === d).map((x) => ({ g, x }))); return <div key={d} className="ls-day"><b>{d}</b>{items.length === 0 ? <small>إجازة</small> : items.map(({ g, x }) => <span key={g.id} className="ls-slot ls-pt-Monthly">{x.start} <em>{g.name.split('،')[0]}</em></span>)}</div>; })}</div>
        </Card>
        {D.GROUPS.map((g) => {
            const list = s.groupStudents(g.id);
            return <Card key={g.id} title={g.name} action={<Badge tone="info">{list.length} طالب</Badge>}>
                <div className="ls-facts">
                    <span>المادة<b>{D.slName(g.sl)}</b></span>
                    <span>حصص في الأسبوع<b>{g.schedule.length}</b></span>
                    <span>العدد<b>{list.length} من {g.capacity}</b></span>
                </div>
                <div className="ls-sched">{g.schedule.map((x) => <Badge key={x.day}>{x.day} {x.start}</Badge>)}</div>
                <Btn kind="ghost" onClick={() => { setOpen(open === g.id ? null : g.id); setGq(''); setGAll(false); }}>{open === g.id ? 'إخفاء الطلاب' : `عرض الطلاب (${list.length})`}</Btn>
                {open === g.id && <div className="ls-sub"><SearchBox value={gq} onChange={setGq} shown={list.filter((x) => matchQ(gq, x.name, x.code)).length} total={list.length} />{(gq.trim() || gAll) ? <>{list.filter((x) => matchQ(gq, x.name, x.code)).length === 0 && <small className="ls-note">مفيش طالب بالاسم أو الكود ده في المجموعة.</small>}{list.filter((x) => matchQ(gq, x.name, x.code)).map((st) => <div className="ls-row" key={st.id}><div><b>{st.name}</b><small><bdi>{st.code}</bdi></small></div></div>)}</> : <Empty title="اكتب اسم أو كود طالب عشان يظهر هنا" count={<>{list.length} طالب في المجموعة</>} onAll={() => setGAll(true)} allLabel="عرض كل طلاب المجموعة" />}</div>}
            </Card>;
        })}
    </>;
}

export function Students() {
    const s = useStore();
    const [q, setQ] = useState('');
    const [gf, setGf] = useState('all');
    const [sel, setSel] = useState<string | null>(null);
    const reveal = q.trim() !== '' || gf !== 'all';
    const list = s.students.filter((st) => matchQ(q, st.name, st.code)).filter((st) => gf === 'all' || s.findEnroll(st.id, gf));
    if (sel) return <StudentDetail id={sel} back={() => setSel(null)} />;
    return <>
        <AddStudent />
        <Card>
            <Field label="بحث بالاسم أو الكود"><input className="ls-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثلا: مريم أو LS-1002" /></Field>
            <Chips value={gf} onChange={setGf} options={[{ v: 'all', l: 'الكل' }, ...D.GROUPS.map((g) => ({ v: g.id, l: g.name.split('،')[0] + ' ' + g.schedule[0].day }))]} />
        </Card>
        {!reveal && <Card><Empty title="دوّر على طالب أو اختار مجموعة عشان تشوف الطلاب" text="الأسماء مش بتظهر إلا بعد البحث أو اختيار مجموعة." count={<>{s.students.length} طالب في {D.GROUPS.length} مجموعات</>} /></Card>}
        {reveal && <Card title={`${list.length} طالب`}>
            {list.length === 0 && <small className="ls-note">مفيش طالب بالاسم أو الكود ده.</small>}
            {list.map((st) => { return <button type="button" className="ls-row ls-tap" key={st.id} onClick={() => setSel(st.id)}><div><b>{st.name}</b><small><bdi>{st.code}</bdi> · {s.enrollOf(st.id).length} مجموعة</small></div></button>; })}
        </Card>}
    </>;
}

function StudentDetail({ id, back }: { id: string; back: () => void }) {
    const s = useStore();
    const st = s.student(id);
    const ens = s.enrollOf(id);
    return <>
        <Btn kind="ghost" onClick={back}>رجوع للطلاب</Btn>
        <Card title={st.name} action={<Badge tone="info">{ens.length} مجموعة</Badge>}>
            <div className="ls-qrbox"><Qr code={st.code} size={132} /><div><b><bdi>{st.code}</bdi></b><small>بطاقة الحضور: الطالب يعرض الكود ده عند الدخول</small></div></div>
            <div className="ls-facts"><span>تليفون الطالب<b><bdi>{st.phone}</bdi></b></span></div>
            {st.parents.map((p) => <div className="ls-row" key={p.name}><div><b>{p.name}</b><small>{p.relation}{p.primary ? '، الأساسي' : ''}</small></div><bdi>{p.phone}</bdi></div>)}
        </Card>
        <Card title="المجموعات المسجل فيها">
            {ens.map((e) => { const g = D.groupById(e.groupId); return <div className="ls-row" key={e.id}><div><b>{g.name}</b><small>{D.slName(g.sl)} · بدأ {e.start}</small></div><Badge tone="info">{g.schedule.map((x) => x.day).join(' و')}</Badge></div>; })}
        </Card>
    </>;
}

function AddStudent() {
    const s = useStore();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [parent, setParent] = useState('');
    const [picks, setPicks] = useState<Record<string, 'none' | D.PriceType>>({});
    const chosen = Object.entries(picks).filter(([, v]) => v !== 'none');
    if (!open) return <Btn onClick={() => setOpen(true)}>إضافة طالب جديد</Btn>;
    return <Card title="إضافة طالب وتسجيله في مجموعات">
        <Field label="اسم الطالب"><input className="ls-input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="تليفون الطالب"><input className="ls-input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="اسم ولي الأمر"><input className="ls-input" value={parent} onChange={(e) => setParent(e.target.value)} /></Field>
        <small className="ls-note">نوع الدفع بيتحدد لكل طالب في كل مجموعة لوحده، ومش على المجموعة.</small>
        {D.GROUPS.map((g) => <div key={g.id} className="ls-sub"><b>{g.name}</b><small>{g.schedule.map((x) => x.day).join(' و')}</small>
            <Chips value={picks[g.id] ?? 'none'} onChange={(v) => setPicks({ ...picks, [g.id]: v })} options={[{ v: 'none', l: 'غير مسجل' }, { v: 'Monthly', l: 'شهري' }, { v: 'Session', l: 'بالحصة' }]} /></div>)}
        <div className="ls-actions">
            <Btn disabled={!name.trim() || chosen.length === 0} onClick={() => { s.addStudent(name.trim(), phone, parent.trim() || 'ولي الأمر', chosen.map(([g, t]) => ({ groupId: g, priceType: t as D.PriceType }))); setOpen(false); setName(''); setPhone(''); setParent(''); setPicks({}); }}>حفظ وتسجيل ({chosen.length})</Btn>
            <Btn kind="ghost" onClick={() => setOpen(false)}>إلغاء</Btn>
        </div>
    </Card>;
}
