import React, { createContext, useContext, useState } from 'react';
import * as D from './data';

export type Verdict = { level: 'ok' | 'warn' | 'block' | 'exempt'; reason: string };

export function useStoreState() {
    const [students, setStudents] = useState(D.STUDENTS);
    const [enrollments, setEnrollments] = useState(D.ENROLLMENTS);
    const [payments, setPayments] = useState(D.PAYMENTS);
    const [sessions, setSessions] = useState(D.SESSIONS);
    const [attendance, setAttendance] = useState<Record<string, D.AttStatus>>(D.ATTENDANCE0);
    const [assessments, setAssessments] = useState(D.ASSESSMENTS);
    const [results, setResults] = useState(D.RESULTS);
    const [materials, setMaterials] = useState(D.MATERIALS);
    const [notifs, setNotifs] = useState(D.NOTIFS);
    const [overrides, setOverrides] = useState<Record<string, boolean>>({});
    const [toast, setToast] = useState('');
    const say = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3500); };

    const student = (id: string) => students.find((s) => s.id === id)!;
    const enrollOf = (studentId: string) => enrollments.filter((e) => e.studentId === studentId && e.status === 'Active');
    const findEnroll = (studentId: string, groupId: string) => enrollments.find((e) => e.studentId === studentId && e.groupId === groupId && e.status === 'Active');
    const totalOwed = (studentId: string) => enrollOf(studentId).reduce((a, e) => a + e.outstanding, 0);
    const groupStudents = (groupId: string) => enrollments.filter((e) => e.groupId === groupId && e.status === 'Active').map((e) => student(e.studentId));

    function verdict(studentId: string, groupId: string): Verdict {
        const e = findEnroll(studentId, groupId);
        const s = student(studentId);
        if (!e) return { level: 'block', reason: 'الطالب غير مسجل في المجموعة دي.' };
        if (e.exemption === 'Full') return { level: 'exempt', reason: 'مفيش موانع للدخول.' };
        const g = D.groupById(groupId);
        const limit = e.maxDebt ?? g.maxDebt;
        if (limit !== undefined && e.outstanding > limit) return { level: 'block', reason: 'عليه مستحقات في المجموعة فوق الحد المسموح.' };
        const total = totalOwed(studentId);
        if (s.maxDebt !== undefined && total > s.maxDebt) return { level: 'block', reason: 'إجمالي مستحقاته فوق الحد العام المسموح.' };
        if (e.outstanding > 0) return { level: 'ok', reason: 'مفيش موانع للدخول.' };
        return { level: 'ok', reason: 'مفيش موانع للدخول.' };
    }

    function addNotif(n: Omit<D.Notif, 'id' | 'at' | 'status'> & { status?: D.Notif['status'] }) {
        setNotifs((l) => [{ id: `n${l.length + 1}-${Date.now()}`, at: 'دلوقتي', status: 'Pending', ...n }, ...l]);
    }
    const primaryParent = (studentId: string) => student(studentId).parents.find((p) => p.primary)!.name;

    function mark(sessionId: string, studentId: string, status: D.AttStatus | null) {
        setAttendance((a) => { const c = { ...a }; const k = `${sessionId}:${studentId}`; if (status) c[k] = status; else delete c[k]; return c; });
        if (status === 'Absent') {
            const ss = sessions.find((x) => x.id === sessionId)!;
            addNotif({ type: 'Absence', studentId, to: primaryParent(studentId), message: `${student(studentId).name} اتغيب عن حصة ${ss.date}.`, channel: 'WhatsApp' });
        }
    }

    function pay(enrollmentId: string, amount: number, method: D.Method, label: { billingMonth?: string; sessionId?: string }) {
        setEnrollments((l) => l.map((e) => (e.id === enrollmentId ? { ...e, outstanding: Math.max(0, e.outstanding - amount) } : e)));
        setPayments((l) => [{ id: `p${Date.now()}`, enrollmentId, date: 'النهارده', amount, method, deleted: false, ...label }, ...l]);
        say(`اتسجلت دفعة ${D.money(amount)}.`);
    }
    function removePayment(id: string) {
        const p = payments.find((x) => x.id === id)!;
        if (p.deleted) return;
        setPayments((l) => l.map((x) => (x.id === id ? { ...x, deleted: true } : x)));
        setEnrollments((l) => l.map((e) => (e.id === p.enrollmentId ? { ...e, outstanding: e.outstanding + p.amount } : e)));
        say('اتلغت الدفعة ورجع المبلغ للمتبقي.');
    }
    function setPaid(enrollmentId: string) {
        const e = enrollments.find((x) => x.id === enrollmentId)!;
        if (e.outstanding > 0) pay(enrollmentId, e.outstanding, 'Cash', e.priceType === 'Monthly' ? { billingMonth: D.MONTH } : { sessionId: 'جلسة النهارده' });
    }
    function setPriceType(enrollmentId: string, priceType: D.PriceType) {
        setEnrollments((l) => l.map((e) => (e.id === enrollmentId ? { ...e, priceType } : e)));
    }
    function addStudent(name: string, phone: string, parentName: string, picks: { groupId: string; priceType: D.PriceType }[]) {
        const n = students.length + 1;
        const id = `s${n}`;
        setStudents((l) => [...l, { id, code: `LS-${1000 + n}`, name, phone: phone || '01000000000', parents: [{ name: parentName, phone: '01100000000', relation: 'ولي أمر', primary: true }] }]);
        setEnrollments((l) => [...l, ...picks.map((p, i) => ({ id: `e${l.length + i + 1}`, studentId: id, groupId: p.groupId, priceType: p.priceType, start: 'النهارده', status: 'Active' as const, exemption: 'None' as const, discount: 0, outstanding: 0 }))]);
        say(`اتضاف ${name} واتسجل في ${picks.length} مجموعة، ونوع الدفع لكل مجموعة لوحده.`);
    }
    function setDiscount(enrollmentId: string, discount: number) {
        setEnrollments((l) => l.map((e) => {
            if (e.id !== enrollmentId) return e;
            const delta = discount - e.discount;
            return { ...e, discount, exemption: discount > 0 && e.exemption === 'None' ? 'Partial' : e.exemption, outstanding: Math.max(0, e.outstanding - delta) };
        }));
    }
    function setExemption(enrollmentId: string, exemption: D.Exemption, reason: string) {
        setEnrollments((l) => l.map((e) => {
            if (e.id !== enrollmentId) return e;
            const g = D.groupById(e.groupId);
            if (exemption === 'Full') return { ...e, exemption, reason, outstanding: 0 };
            if (exemption === 'None') return { ...e, exemption, reason: undefined, discount: 0, outstanding: e.exemption === 'Full' ? D.ePrice(e) : e.outstanding + e.discount };
            return { ...e, exemption, reason };
        }));
    }
    function allowOnce(sessionId: string, studentId: string) { setOverrides((o) => ({ ...o, [`${sessionId}:${studentId}`]: true })); }
    function setSessionStatus(id: string, status?: D.Session['status']) {
        setSessions((l) => l.map((s) => (s.id === id ? { ...s, status } : s)));
        const ss = sessions.find((s) => s.id === id)!;
        if (status === 'Cancelled' || status === 'Postponed') {
            students.filter((st) => enrollments.some((e) => e.studentId === st.id && e.groupId === ss.groupId && e.status === 'Active')).forEach((st) => addNotif({ type: 'Session', studentId: st.id, to: primaryParent(st.id), message: `حصة ${ss.date} ${status === 'Cancelled' ? 'اتلغت' : 'اتأجلت'}.`, channel: 'WhatsApp' }));
            say('اتبعتت إشعارات لأولياء الأمور (في انتظار الإرسال).');
        }
    }
    function sendPending() { setNotifs((l) => l.map((n) => (n.status === 'Pending' ? { ...n, status: 'Sent', at: 'دلوقتي' } : n))); say('اتبعتت كل الإشعارات المعلقة.'); }
    function retry(id: string) { setNotifs((l) => l.map((n) => (n.id === id ? { ...n, status: 'Sent', channel: 'WhatsApp', at: 'دلوقتي' } : n))); }
    function remind(studentId: string) {
        const owed = totalOwed(studentId);
        addNotif({ type: 'LatePayment', studentId, to: primaryParent(studentId), message: `تذكير لولي أمر ${student(studentId).name} بمستحقات الدفع.`, channel: 'WhatsApp' });
        say('اتضاف تذكير بالدفع في الإشعارات.');
    }
    function addToExam(assessmentId: string, qid: string, markValue: number) {
        setAssessments((l) => l.map((a) => (a.id === assessmentId && !a.questions.some((q) => q.qid === qid) ? { ...a, questions: [...a.questions, { qid, mark: markValue }] } : a)));
    }
    function removeFromExam(assessmentId: string, qid: string) {
        setAssessments((l) => l.map((a) => (a.id === assessmentId ? { ...a, questions: a.questions.filter((q) => q.qid !== qid) } : a)));
    }
    function setResult(assessmentId: string, studentId: string, markValue: number) {
        setResults((l) => l.map((r) => (r.assessmentId === assessmentId && r.studentId === studentId ? { ...r, mark: markValue } : r)));
    }
    function addMaterial(m: Omit<D.Material, 'id' | 'date'>) { setMaterials((l) => [{ id: `m${Date.now()}`, date: 'النهارده', ...m }, ...l]); say('اتضافت المادة.'); }

    return { students, enrollments, payments, sessions, attendance, assessments, results, materials, notifs, overrides, toast, say, student, enrollOf, findEnroll, totalOwed, groupStudents, verdict, mark, pay, removePayment, setPaid, setPriceType, addStudent, setDiscount, setExemption, allowOnce, setSessionStatus, sendPending, retry, remind, addToExam, removeFromExam, setResult, addMaterial, addNotif, primaryParent };
}
export type Store = ReturnType<typeof useStoreState>;
const Ctx = createContext<Store>(null as unknown as Store);
export const StoreProvider = ({ children }: { children: React.ReactNode }) => <Ctx.Provider value={useStoreState()}>{children}</Ctx.Provider>;
export const useStore = () => useContext(Ctx);
