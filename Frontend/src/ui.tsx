import React from 'react';
import { QR } from './qrdata';
import { tr } from './i18n';

export function Qr({ code, size = 120 }: { code: string; size?: number }) {
    const rows = QR[code] ?? [];
    const n = rows.length + 8;
    const rects: string[] = [];
    rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '1') rects.push(`M${x + 4} ${y + 4}h1v1h-1z`); }));
    return <svg className="ls-qr" width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={`كود QR ${code}`} shapeRendering="crispEdges">
        <rect width={n} height={n} fill="#fff" /><path d={rects.join('')} fill="#251f21" />
    </svg>;
}
export const Badge = ({ tone = 'neutral', children }: { tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'info'; children: React.ReactNode }) => <span className={`ls-badge ls-${tone}`}>{children}</span>;
export const Card = ({ title, action, children, className = '' }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) => <section className={`ls-card ${className}`}>{(title || action) && <div className="ls-card-h"><h3>{title}</h3>{action}</div>}{children}</section>;
export const Stat = ({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) => <div className={`ls-stat ${tone ? `ls-t-${tone}` : ''}`}><span>{label}</span><b>{value}</b></div>;
export const Btn = ({ kind = 'primary', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' }) => <button type="button" {...p} className={`ls-btn ls-btn-${kind} ${p.className ?? ''}`} />;
export const Chips = <T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) => <div className="ls-chips" role="tablist">{options.map((o) => <button type="button" key={o.v} role="tab" aria-selected={o.v === value} className={o.v === value ? 'is-on' : ''} onClick={() => onChange(o.v)}>{o.l}</button>)}</div>;
export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="ls-field"><span>{label}</span>{children}</label>;

export const Logo = ({ size = 40 }: { size?: number }) => { const id = 'lg' + React.useId().replace(/:/g, ''); return <svg className="ls-logo" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Learn Space"><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5fb4c8" /><stop offset=".5" stopColor="#7c83e8" /><stop offset="1" stopColor="#9b7be0" /></linearGradient></defs><rect width="64" height="64" rx="18" fill="#14132a" /><rect x="2" y="2" width="60" height="60" rx="16" fill="none" stroke="{`url(#${id})`}" strokeWidth="3" /><path d="M32 17 10 28l22 11 22-11z" fill={`url(#${id})`} /><path d="M19 35v9c0 3 6 6 13 6s13-3 13-6v-9l-13 6.5z" fill={`url(#${id})`} opacity=".85" /><path d="M54 28v12" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" /><path d="M50 13l1.6 3.4L55 18l-3.4 1.6L50 23l-1.6-3.4L45 18l3.4-1.6z" fill="#fff" /></svg>; };

export const matchQ = (q: string, name: string, code: string) => { const t = q.trim().toLowerCase(); return !t || name.toLowerCase().includes(t) || tr(name).toLowerCase().includes(t) || code.toLowerCase().includes(t); };
export const SearchBox = ({ value, onChange, shown, total, placeholder = 'دوّر على طالب بالاسم أو الكود', label = 'بحث عن طالب في المجموعة' }: { value: string; onChange: (v: string) => void; shown: number; total: number; placeholder?: string; label?: string }) => <div className="ls-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg><input className="ls-input" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />{value.trim() && <small>{shown} من {total}</small>}</div>;

export const Empty = ({ title, text, count, onAll, allLabel = 'عرض كل الطلاب' }: { title: string; text?: string; count?: React.ReactNode; onAll?: () => void; allLabel?: string }) => <div className="ls-empty"><span className="ls-empty-ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></span><b>{title}</b>{text && <small>{text}</small>}{count && <span className="ls-empty-n">{count}</span>}{onAll && <button type="button" className="ls-mini" onClick={onAll}>{allLabel}</button>}</div>;
