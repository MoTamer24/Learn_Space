import React, { useEffect, useState } from 'react';
import * as D from './data';
import { useStore } from './store';
import { Link } from './router';
import { Badge, Btn, Card, Chips, Field, Qr, SearchBox, matchQ, Empty } from './ui';

const ATT_AR: Record<D.AttStatus, string> = { Present: 'حاضر', Absent: 'غايب', Late: 'متأخر' };

export function Attendance() {
    const s = useStore();
    const [sid, setSid] = useState('ss2');
    const [aq, setAq] = useState('');
    const [aAll, setAAll] = useState(false);
    const [code, setCode] = useState('');
    const [scanned, setScanned] = useState<string | null>(null);
    const [amt, setAmt] = useState('');
    const [err, setErr] = useState('');
    const ss = s.sessions.find((x) => x.id === sid)!;
    const g = D.groupById(ss.groupId);
    const list = s.groupStudents(g.id);
    const present = list.filter((st) => s.attendance[`${sid}:${st.id}`] === 'Present' || s.attendance[`${sid}:${st.id}`] === 'Late').length;

    function scan(c: string) {
        setErr('');
        const st = s.students.find((x) => x.code.toLowerCase() === c.trim().toLowerCase());
        if (!st) { setScanned(null); setErr('الكود ده مش موجود. جرّب كود تاني.'); return; }
        setScanned(st.id);
        const v = s.verdict(st.id, g.id);
        setAmt(String(s.findEnroll(st.id, g.id)?.outstanding ?? ''));
        if (v.level !== 'block') s.mark(sid, st.id, 'Present');
    }
    const st = scanned ? s.student(scanned) : null;
    const v = st ? s.verdict(st.id, g.id) : null;
    const e = st ? s.findEnroll(st.id, g.id) : undefined;
    const allowed = st ? s.overrides[`${sid}:${st.id}`] : false;
    const marked = st ? s.attendance[`${sid}:${st.id}`] : undefined;
    const [paid, setPaid] = useState(false);
    useEffect(() => { if (paid && st && v && v.level !== 'block' && marked !== 'Present') { s.mark(sid, st.id, 'Present'); setPaid(false); } });
    const samples = ['LS-1003', 'LS-1005', 'LS-1004', 'LS-1010'];

    return <>
        <Card>
            <Chips value={sid} onChange={(x) => { setSid(x); setScanned(null); setErr(''); setAq(''); setAAll(false); }} options={s.sessions.map((x) => ({ v: x.id, l: `${x.date.split(' ')[0]} ${x.start} ${D.groupById(x.groupId).name.split('،')[0]}` }))} />
            <div className="ls-row"><div><b>{g.name}</b><small>{ss.date}، {ss.start}، {ss.duration} دقيقة</small></div>{ss.status ? <Badge tone={ss.status === 'Done' ? 'ok' : 'warn'}>{ss.status === 'Done' ? 'تمت' : ss.status === 'Cancelled' ? 'ملغاة' : 'مؤجلة'}</Badge> : <Badge tone="info">قادمة</Badge>}</div>
            <div className="ls-actions">
                <Btn kind="ghost" onClick={() => s.setSessionStatus(sid, 'Done')}>تمت</Btn>
                <Btn kind="ghost" onClick={() => s.setSessionStatus(sid, 'Postponed')}>تأجيل</Btn>
                <Btn kind="ghost" onClick={() => s.setSessionStatus(sid, 'Cancelled')}>إلغاء</Btn>
            </div>
            <small className="ls-note">التأجيل والإلغاء يبعتوا إشعار لولي أمر كل طالب في المجموعة.</small>
        </Card>
        <Card title="تسجيل الدخول بكود QR" className="ls-scan">
            <div className="ls-viewfinder" aria-hidden="true"><span /><span /><span /><span />{st ? <Qr code={st.code} size={96} /> : <small>وجّه الكاميرا على كود الطالب</small>}</div>
            <small className="ls-note">ده محاكاة للماسح. اختار طالب من التجارب السريعة أو اكتب الكود.</small>
            <div className="ls-chips ls-samples">{samples.map((c) => <button type="button" key={c} onClick={() => { setCode(c); scan(c); }}><bdi>{c}</bdi> {s.students.find((x) => x.code === c)!.name}</button>)}</div>
            <div className="ls-inline"><Field label="كود الطالب"><input className="ls-input" dir="ltr" value={code} onChange={(ev) => setCode(ev.target.value)} placeholder="LS-1001" /></Field><Btn onClick={() => scan(code)}>مسح</Btn></div>
            {err && <div className="ls-alert ls-alert-bad">{err}</div>}
            {st && v && v.level === 'block' && !allowed && marked !== 'Present' && <div className="ls-alert ls-alert-bad">
                <b>الدخول متوقف: {st.name}</b>
                <p>{v.reason}</p>
                <small>القاعدة: لو المستحقات عدّت الحد المسموح للمجموعة أو الحد العام للطالب، الدخول بيتوقف.</small>
                <div className="ls-actions"><Link className="ls-btn ls-btn-primary" to="/payments">افتح المدفوعات للسداد</Link></div>
                <div className="ls-actions"><Btn kind="ghost" onClick={() => { s.allowOnce(sid, st.id); s.mark(sid, st.id, 'Present'); }}>السماح بالدخول استثناء</Btn></div>
            </div>}
            {st && v && v.level === 'block' && (allowed || marked === 'Present') && <div className="ls-alert ls-alert-warn">اتسجل حضور {st.name} {allowed ? 'بإذن استثنائي منك' : 'بعد التسوية'}.</div>}
                        {st && v && v.level === 'exempt' && <div className="ls-alert ls-alert-ok"><b>اتسجل حضور {st.name}</b><p>{v.reason}</p></div>}
            {st && v && v.level === 'ok' && <div className="ls-alert ls-alert-ok"><b>اتسجل حضور {st.name}</b><p>{v.reason}</p></div>}
        </Card>
        <Card title={`الحضور: ${present} من ${list.length}`}>
            <SearchBox value={aq} onChange={setAq} shown={list.filter((x) => matchQ(aq, x.name, x.code)).length} total={list.length} />
            {(aq.trim() || aAll) ? <>
            {list.filter((x) => matchQ(aq, x.name, x.code)).length === 0 && <small className="ls-note">مفيش طالب بالاسم أو الكود ده في المجموعة.</small>}
            {list.filter((x) => matchQ(aq, x.name, x.code)).map((x) => { const a = s.attendance[`${sid}:${x.id}`]; const vv = s.verdict(x.id, g.id); return <div className="ls-att" key={x.id}>
                <div><b>{x.name}</b>{vv.level === 'block' && <small><span className="ls-bad">الدخول موقوف</span></small>}</div>
                <div className="ls-seg">{(['Present', 'Late', 'Absent'] as D.AttStatus[]).map((k) => <button type="button" key={k} className={a === k ? `is-on ls-s-${k}` : ''} onClick={() => s.mark(sid, x.id, a === k ? null : k)}>{ATT_AR[k]}</button>)}</div>
            </div>; })}
            </> : <Empty title="اكتب اسم أو كود طالب عشان يظهر هنا" count={<>{list.length} طالب في الحصة</>} onAll={() => setAAll(true)} allLabel="عرض كل طلاب الحصة" />}
            <small className="ls-note">الغياب بيضيف إشعار تلقائي لولي الأمر في صفحة الإشعارات.</small>
        </Card>
    </>;
}

export function Payments() {
    const s = useStore();
    const [gid, setGid] = useState<string | null>(null);
    const [eid, setEid] = useState<string | null>(null);
    const [conf, setConf] = useState<string | null>(null);
    const [pq, setPq] = useState('');
    const [pAll, setPAll] = useState(false);
    const [disc, setDisc] = useState('');
    const [amt, setAmt] = useState('');
    const [method, setMethod] = useState<D.Method>('Cash');
    const live = (p: D.Payment) => !p.deleted && p.billingMonth !== 'أكتوبر 2026';
    const gEns = (id: string) => s.enrollments.filter((x) => x.groupId === id && x.status === 'Active');
    const gCollected = (id: string) => s.payments.filter((p) => live(p) && s.enrollments.find((x) => x.id === p.enrollmentId)?.groupId === id).reduce((a, p) => a + p.amount, 0);
    const month = s.payments.filter(live).reduce((a, p) => a + p.amount, 0);
    const owed = s.enrollments.filter((x) => x.status === 'Active').reduce((a, x) => a + x.outstanding, 0);
    const stats = <div className="ls-stats"><div className="ls-stat ls-t-ok"><span>المحصل في نوفمبر</span><b>{D.money(month)}</b></div><div className="ls-stat ls-t-bad"><span>إجمالي المتبقي</span><b>{D.money(owed)}</b></div></div>;
    if (!gid) return <>
        {stats}
        <small className="ls-note">اختار مجموعة عشان تشوف طلابها وحالة الدفع وتسجل دفعات.</small>
        <div className="ls-exgrid ls-bankgrid">{D.GROUPS.map((g) => { const en = gEns(g.id); const debt = en.reduce((a, x) => a + x.outstanding, 0); const late = en.filter((x) => x.outstanding > 0).length; return <button type="button" key={g.id} className="ls-card ls-gcard ls-tap" onClick={() => { setGid(g.id); setEid(null); setAmt(''); setPq(''); setPAll(false); }}>
            <div className="ls-card-h"><h3>{g.name}</h3><Badge tone="info">{en.length} طالب</Badge></div>
            <div className="ls-facts"><span>المحصل هذا الشهر<b className="ls-good">{D.money(gCollected(g.id))}</b></span><span>المتبقي<b className={debt > 0 ? 'ls-bad' : 'ls-good'}>{D.money(debt)}</b></span><span>شهري<b>{en.filter((x) => x.priceType === 'Monthly').length} طالب</b></span><span>بالحصة<b>{en.filter((x) => x.priceType === 'Session').length} طالب</b></span></div>
            <small>{late > 0 ? `${late} طلاب عليهم متبقي` : 'الكل مسدد'}، اضغط لفتح المجموعة</small>
        </button>; })}</div>
    </>;
    const g = D.groupById(gid);
    const en = gEns(gid);
    const cur = en.find((x) => x.id === eid);
    const n = Number(amt) || 0;
    const tooMuch = !!cur && n > cur.outstanding;
    const rows = s.payments.filter((p) => s.enrollments.find((x) => x.id === p.enrollmentId)?.groupId === gid);
    return <>
        <Btn kind="ghost" onClick={() => { setGid(null); setEid(null); setPq(''); setPAll(false); }}>رجوع لكل المجموعات</Btn>
        <div className="ls-stats"><div className="ls-stat ls-t-ok"><span>المحصل في المجموعة</span><b>{D.money(gCollected(gid))}</b></div><div className="ls-stat ls-t-bad"><span>متبقي المجموعة</span><b>{D.money(en.reduce((a, x) => a + x.outstanding, 0))}</b></div></div>
        <Card title={g.name} action={<Badge tone="info">{en.length} طالب</Badge>}>
            <small className="ls-note">سعر الشهر {D.money(g.monthlyPrice)} · سعر الحصة {D.money(g.sessionPrice)}. نوع الدفع بيتحدد لكل طالب.</small>
            <SearchBox value={pq} onChange={setPq} shown={en.filter((x) => { const t = s.student(x.studentId); return matchQ(pq, t.name, t.code); }).length} total={en.length} />
            {(pq.trim() || pAll) ? <>
            {en.filter((x) => { const t = s.student(x.studentId); return matchQ(pq, t.name, t.code); }).length === 0 && <small className="ls-note">مفيش طالب بالاسم أو الكود ده في المجموعة.</small>}
            {en.filter((x) => { const t = s.student(x.studentId); return matchQ(pq, t.name, t.code); }).map((x) => { const st = s.student(x.studentId); return <div className={`ls-row ls-prow ${eid === x.id ? 'is-sel' : ''}`} key={x.id}>
                <div><b>{st.name}</b><small>{D.PT_AR[x.priceType]} · {D.money(D.ePrice(x))}{x.exemption === 'Full' ? ' · معفى' : x.exemption === 'Partial' ? ` · خصم ${D.money(x.discount)}` : ''}</small></div>
                <div className="ls-end">{x.exemption === 'Full' ? <Badge tone="info">معفى</Badge> : x.outstanding > 0 ? <Badge tone="bad">عليه {D.money(x.outstanding)}</Badge> : <Badge tone="ok">مسدد</Badge>}
                    {<><button type="button" className="ls-mini" onClick={() => { setEid(x.id); setAmt(''); setDisc(String(x.discount)); }}>{x.exemption === 'Full' ? 'تعديل' : 'تسجيل دفعة'}</button>{x.outstanding > 0 && x.exemption !== 'Full' && (conf === x.id
                        ? <span className="ls-confirm"><small>تأكيد؟ مفيش تراجع</small><button type="button" className="ls-mini ls-mini-ok" onClick={() => { s.setPaid(x.id); setConf(null); s.say(`اتسجل ${st.name} مدفوع بالكامل. الدفعة نهائية.`); }}>أيوه، مدفوع</button><button type="button" className="ls-mini" onClick={() => setConf(null)}>رجوع</button></span>
                        : <button type="button" className="ls-mini ls-mini-ok" onClick={() => setConf(x.id)}>تعليم كمدفوع</button>)}</>}</div>
            </div>; })}
            </> : <Empty title="اكتب اسم أو كود طالب عشان يظهر هنا" count={<>{en.length} طالب في المجموعة</>} onAll={() => setPAll(true)} allLabel="عرض كل طلاب المجموعة" />}
        </Card>
        {cur && <Card title={`تسجيل دفعة: ${s.student(cur.studentId).name}`} action={<Badge>{D.PT_AR[cur.priceType]}</Badge>}>
            <div className="ls-ledger">
                <div><span>سعر {cur.priceType === 'Monthly' ? 'الشهر' : 'الحصة'}</span><b>{D.money(D.ePrice(cur))}</b></div>
                <div><span>الخصم</span><b>− {D.money(cur.discount)}</b></div>
                <div><span>المتبقي حاليا</span><b className={cur.outstanding ? 'ls-bad' : 'ls-good'}>{D.money(cur.outstanding)}</b></div>
                <small>{cur.priceType === 'Monthly' ? `الدفعة بتتسجل على شهر ${D.MONTH}.` : 'الدفعة بتتسجل على الحصة.'} الدفع الجزئي مسموح.</small>
            </div>
            <Field label="نوع الدفع للطالب في المجموعة دي"><Chips value={cur.priceType} onChange={(v) => { s.setPriceType(cur.id, v); s.say('اتغير نوع الدفع لهذا الطالب في المجموعة دي فقط.'); }} options={[{ v: 'Monthly', l: 'شهري' }, { v: 'Session', l: 'بالحصة' }]} /></Field>
            <div className="ls-inline"><Field label="خصم (ج.م)"><input className="ls-input" inputMode="numeric" value={disc} onChange={(ev) => setDisc(ev.target.value.replace(/\D/g, ''))} /></Field><Btn kind="ghost" onClick={() => { s.setDiscount(cur.id, Number(disc) || 0); s.say('اتحدث الخصم والمتبقي.'); }}>تطبيق</Btn></div>
            <div className="ls-actions">
                {cur.exemption !== 'Full' && <Btn kind="ghost" onClick={() => { s.setExemption(cur.id, 'Full', 'إعفاء كامل'); s.say('اتعمل إعفاء كامل، المتبقي صفر.'); }}>إعفاء كامل</Btn>}
                {cur.exemption !== 'None' && <Btn kind="ghost" onClick={() => { s.setExemption(cur.id, 'None', ''); setDisc('0'); s.say('اترجع السعر العادي.'); }}>إلغاء الخصم والإعفاء</Btn>}
            </div>
            <Field label="المبلغ (ج.م)"><input className="ls-input" inputMode="numeric" value={amt} onChange={(ev) => setAmt(ev.target.value.replace(/\D/g, ''))} placeholder="مثلا 200" /></Field>
            <Chips value={method} onChange={setMethod} options={(Object.keys(D.METHOD_AR) as D.Method[]).map((m) => ({ v: m, l: D.METHOD_AR[m] }))} />
            {tooMuch && <div className="ls-alert ls-alert-bad">المبلغ أكبر من المتبقي ({D.money(cur.outstanding)}).</div>}
            {n > 0 && !tooMuch && <small className="ls-note">{n < cur.outstanding ? `دفعة جزئية: هيفضل ${D.money(cur.outstanding - n)}.` : 'سداد كامل: هيبقى المتبقي صفر.'}</small>}
            <Btn disabled={n <= 0 || tooMuch || cur.exemption === 'Full'} onClick={() => { s.pay(cur.id, n, method, cur.priceType === 'Monthly' ? { billingMonth: D.MONTH } : { sessionId: 'جلسة النهارده' }); setAmt(''); }}>تسجيل الدفعة</Btn>
        </Card>}
        <Card title="مدفوعات المجموعة">
            {rows.length === 0 && <small className="ls-note">لسه مفيش مدفوعات.</small>}
            {rows.length > 0 && !(pq.trim() || pAll) && <small className="ls-note">{rows.length} دفعة مسجلة. دوّر على طالب أو اعرض كل الطلاب فوق عشان تشوف التفاصيل.</small>}
            {(pq.trim() || pAll) && rows.filter((p) => { const t = s.student(s.enrollments.find((x) => x.id === p.enrollmentId)!.studentId); return matchQ(pq, t.name, t.code); }).slice(0, 14).map((p) => { const e = s.enrollments.find((x) => x.id === p.enrollmentId)!; const st = s.student(e.studentId); return <div className={`ls-row ${p.deleted ? 'is-deleted' : ''}`} key={p.id}><div><b>{st.name}</b><small>{D.METHOD_AR[p.method]} · {p.billingMonth ?? p.sessionId} · {p.date}</small></div><div className="ls-end"><b>{D.money(p.amount)}</b></div></div>; })}
            <small className="ls-note">الدفعات المسجلة نهائية ومينفعش تتلغي أو تتعدل.</small>
        </Card>
    </>;
}
