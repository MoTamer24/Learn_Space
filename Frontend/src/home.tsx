import React, { useEffect, useRef, useState } from 'react';
import * as D from './data';
import { useStore } from './store';
import { Link, isOn, Soon } from './router';
import { Badge, Card } from './ui';
import { Meter } from './screens1';
import { Icon } from './icons';

function Count({ to, money = false }: { to: number; money?: boolean }) {
    const [v, setV] = useState(0);
    const ref = useRef(0);
    useEffect(() => {
        const from = ref.current; const t0 = performance.now();
        let raf = 0;
        const tick = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); const e = 1 - Math.pow(1 - k, 3); const n = Math.round(from + (to - from) * e); ref.current = n; setV(n); if (k < 1) raf = requestAnimationFrame(tick); };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [to]);
    return <>{v.toLocaleString('en-US')}{money ? <small> ج.م</small> : null}</>;
}

const HIST = [{ m: 'يونيو', v: 3100 }, { m: 'يوليو', v: 3600 }, { m: 'أغسطس', v: 3400 }, { m: 'سبتمبر', v: 4200 }, { m: 'أكتوبر', v: 4650 }];
const ATT_RATE = [{ n: 'سبت وثلاثاء', v: 92 }, { n: 'أحد وأربعاء', v: 85 }, { n: 'اثنين وخميس', v: 78 }, { n: 'الجمعة', v: 88 }, { n: 'مراجعة', v: 95 }];

type TIcon = Parameters<typeof Icon>[0]['n'];
const TILES: { to: string; l: string; i: TIcon; c: number; sub: (s: ReturnType<typeof useStore>, t: number) => string }[] = [
    { to: '/groups', l: 'المجموعات', i: 'grid', c: 1, sub: () => `${D.GROUPS.length} مجموعات` },
    { to: '/students', l: 'الطلاب', i: 'users', c: 2, sub: (s) => `${s.students.length} طالب` },
    { to: '/attendance', l: 'الحضور', i: 'qr', c: 3, sub: (_s, t) => `${t} حصص النهارده` },
    { to: '/payments', l: 'المدفوعات', i: 'wallet', c: 4, sub: () => 'متابعة وتسجيل الدفع' },
    { to: '/exams', l: 'الامتحانات', i: 'exam', c: 5, sub: () => 'بنك أسئلة وتصحيح' },
    { to: '/materials', l: 'المواد', i: 'folder', c: 6, sub: (s) => `${s.materials.length} مادة مرفوعة` },
    { to: '/notifications', l: 'الإشعارات', i: 'bell', c: 7, sub: (s) => { const n = s.notifs.filter((x) => x.status === 'Pending').length; return n > 0 ? `${n} إشعار جديد` : 'مفيش جديد'; } },
];
export function Home() {
    const s = useStore();
    const active = s.enrollments.filter((e) => e.status === 'Active');
    const pend = s.notifs.filter((n) => n.status === 'Pending').length;
    const today = s.sessions.filter((x) => x.date.includes('الأربعاء 25'));
    return <>
        <section className="ls-hero">
            <div className="ls-hero-in">
                <small>أهلا يا أستاذ كريم</small>
                <h2>النهارده عندك <b>{today.length}</b> حصص و<b>{s.groupStudents('g1').length + s.groupStudents('g5').length}</b> طالب متوقع حضورهم</h2>
                <div className="ls-actions"><Link className="ls-btn ls-btn-primary" to="/groups"><Icon n="grid" size={18} /> المجموعات</Link><Link className="ls-btn ls-btn-ghost" to="/students">الطلاب</Link></div>
            </div>
            <div className="ls-orb" aria-hidden="true" />
        </section>
        <div className="ls-tiles">{TILES.map((t) => { const inner = <><span className="ls-tile-i"><Icon n={t.i} size={28} /></span><b>{t.l}</b><small>{t.sub(s, today.length)}</small>{!isOn(t.to) && <Soon />}</>; return isOn(t.to) ? <Link key={t.to} to={t.to} className={`ls-tile ls-t-${t.c}`}>{inner}</Link> : <div key={t.to} aria-disabled="true" className={`ls-tile ls-t-${t.c} is-off`}>{inner}</div>; })}</div>
            <Card title="نسبة الحضور لكل مجموعة">
                <div className="ls-hbars">{ATT_RATE.map((a) => <div key={a.n}><span>{a.n}</span><i><u style={{ width: `${a.v}%` }} /></i><bdi>{a.v}%</bdi></div>)}</div>
            </Card>
        <Card title="حصص النهارده">
            {today.map((x) => { const g = D.groupById(x.groupId); return <div className="ls-row" key={x.id}><div><b>{g.name}</b><small>{x.start}، {x.duration} دقيقة، {s.groupStudents(g.id).length} طالب</small></div><Badge tone="info">{s.groupStudents(g.id).length} طالب</Badge></div>; })}
        </Card>
        <Card title="اشتراكك في المنصة">
            <div className="ls-row"><div><b>{D.PLAN.name}</b><small>من {D.PLAN.startDate} إلى {D.PLAN.endDate}</small></div><Badge tone="ok">شغال</Badge></div>
            <Meter label="الطلاب" used={s.students.length} max={D.PLAN.maxStudents} unit="" />
            <Meter label="المجموعات" used={D.GROUPS.length} max={D.PLAN.maxGroups} unit="" />
            <Meter label="التخزين" used={D.PLAN.storageUsedMB + s.materials.filter((m) => !D.MATERIALS.some((x) => x.id === m.id)).reduce((a, m) => a + m.sizeMB, 0)} max={D.PLAN.maxStorageMB} unit="MB" />
        </Card>
    </>;
}
