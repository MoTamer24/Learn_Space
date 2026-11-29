import React, { useEffect, useState } from 'react';
export const ENABLED = ['/', '/groups', '/students'];
export const isOn = (p: string) => ENABLED.includes(p);
export function useRoute() {
    const get = () => { const h = window.location.hash.replace('#', '') || '/'; if (!isOn(h)) { window.location.replace('#/'); return '/'; } return h; };
    const [r, setR] = useState(get);
    useEffect(() => { const f = () => { setR(get()); window.scrollTo({ top: 0 }); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
    return r;
}
export const Link = ({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) => <a className={className} href={`#${to}`}>{children}</a>;

export const Soon = () => <span className="ls-soon">قريبًا</span>;
