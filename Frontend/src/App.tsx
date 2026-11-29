import React, { useState } from 'react';
import { StoreProvider, useStore } from './store';
import { useRoute, Link, isOn, Soon } from './router';
import { Icon } from './icons';
import { Logo } from './ui';
import { getLang, setLang } from './i18n';
import { Home } from './home';
import { Groups, Students } from './screens1';
import { Attendance, Payments } from './screens2';
import { Exams, Materials, Notifications } from './screens3';

type IconName = Parameters<typeof Icon>[0]['n'];
const ALL: { to: string; l: string; sub: string; i: IconName }[] = [
    { to: '/', l: 'الرئيسية', sub: 'ملخص يومك', i: 'home' },
    { to: '/groups', l: 'المجموعات والجدول', sub: 'مواعيد وسعة', i: 'grid' },
    { to: '/students', l: 'الطلاب', sub: 'ملفات وكودات QR', i: 'users' },
    { to: '/attendance', l: 'الحضور', sub: 'مسح QR وحظر الدين', i: 'qr' },
    { to: '/payments', l: 'المدفوعات', sub: 'دفع جزئي وخصم وإعفاء', i: 'wallet' },
    { to: '/exams', l: 'الامتحانات', sub: 'بنك أسئلة وتصحيح', i: 'exam' },
    { to: '/materials', l: 'المواد', sub: 'ملفات وفيديو', i: 'folder' },
    { to: '/notifications', l: 'الإشعارات', sub: 'غياب ودفع وحصص', i: 'bell' },
];
const BAR = ['/', '/groups', '/attendance', '/students'];
const NavLink = ({ p, children, className = '' }: { p: string; children: React.ReactNode; className?: string }) => isOn(p) ? <Link to={p} className={className}>{children}</Link> : <span className={`${className} is-off`} aria-disabled="true">{children}<Soon /></span>;
const SCREEN: Record<string, React.ReactElement> = { '/': <Home />, '/groups': <Groups />, '/students': <Students />, '/attendance': <Attendance />, '/payments': <Payments />, '/exams': <Exams />, '/materials': <Materials />, '/notifications': <Notifications /> };

function useTheme() {
    const [t, setT] = useState<string>(() => document.documentElement.dataset.theme || 'dark');
    const toggle = () => { const n = t === 'dark' ? 'light' : 'dark'; setT(n); document.documentElement.dataset.theme = n; try { localStorage.setItem('ls-theme', n); } catch (e) { /* ignore */ } };
    return { t, toggle };
}
function useLang() {
    const [l, setL] = useState(getLang());
    React.useEffect(() => { const f = () => setL(getLang()); window.addEventListener('ls-lang', f); return () => window.removeEventListener('ls-lang', f); }, []);
    return { l, toggle: () => setLang(l === 'ar' ? 'en' : 'ar') };
}
function Shell() {
    const th = useTheme();
    const lg = useLang();
    const route = useRoute();
    const s = useStore();
    const [more, setMore] = useState(false);
    const cur = ALL.find((x) => x.to === route) ?? ALL[0];
    const pending = s.notifs.filter((n) => n.status === 'Pending').length;
    return <div className="ls-app">
        <div className="ls-bg" aria-hidden="true"><i /><i /><i /></div>
        <div className="ls-content">
            <header className="ls-top">
                <Link className={`ls-brand ls-brand-m${route !== '/' ? ' ls-brand-in' : ''}`} to="/" aria-label="الرئيسية"><Logo /><div><b>Learn Space</b><small>منصة المدرسين</small></div></Link>
                {route !== '/' && <Link className="ls-back" to="/" aria-label="لوحة التحكم" title="لوحة التحكم"><Icon n="grid" size={18} /><span>لوحة التحكم</span></Link>}
                {route !== '/' && <div className="ls-title"><h1>{cur.l}</h1></div>}
                <i className="ls-spacer" />
                <button type="button" className="ls-theme ls-theme-m ls-lang" data-notr onClick={lg.toggle} aria-label="Switch language / تبديل اللغة" title="Switch language / تبديل اللغة"><b>{lg.l === 'ar' ? 'EN' : 'ع'}</b></button>
                <button type="button" className="ls-theme ls-theme-m" onClick={th.toggle} aria-label="تبديل الثيم" title="تبديل الثيم"><Icon n={th.t === 'dark' ? 'sun' : 'moon'} size={20} /></button>
                <span className="ls-bell is-off" aria-disabled="true" title="قريبًا" aria-label="الإشعارات - قريبًا"><Icon n="bell" size={22} /></span>
            </header>
            <main className="ls-main" key={route}>{SCREEN[route] ?? <Home />}</main>
            <p className="ls-foot">كل البيانات تجريبية في الكود. مفيش قاعدة بيانات، والتغييرات بتضيع لما الصفحة تتحدث.</p>
        </div>
        <nav className="ls-tabbar" aria-label="التنقل">
            {BAR.slice(0, 2).map((p) => { const t = ALL.find((x) => x.to === p)!; return <NavLink key={p} p={p} className={route === p ? 'is-on' : ''}><Icon n={t.i} /><span>{p === '/groups' ? 'المجموعات' : t.l}</span></NavLink>; })}
            <NavLink p="/attendance" className="ls-fab"><Icon n="qr" size={26} /><span>الحضور</span></NavLink>
            {BAR.slice(3).map((p) => { const t = ALL.find((x) => x.to === p)!; return <NavLink key={p} p={p} className={route === p ? 'is-on' : ''}><Icon n={t.i} /><span>{p === '/groups' ? 'المجموعات' : t.l}</span></NavLink>; })}
            <button type="button" className={more || ''} onClick={() => setMore(!more)}><Icon n="more" /><span>المزيد</span></button>
        </nav>
        {more && <div className="ls-sheet" onClick={() => setMore(false)}><div onClick={(e) => e.stopPropagation()}>{['/payments', '/exams', '/materials', '/notifications'].map((p) => { const t = ALL.find((x) => x.to === p)!; return <span key={p} className="is-off" aria-disabled="true"><Icon n={t.i} size={24} /><b>{t.l}</b><small>{t.sub}</small><Soon /></span>; })}</div></div>}
        {s.toast && <div className="ls-toast" role="status">{s.toast}</div>}
    </div>;
}
export function App() { return <StoreProvider><Shell /></StoreProvider>; }
