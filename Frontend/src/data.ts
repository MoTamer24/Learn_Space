export type PriceType = 'Monthly' | 'Session';
export type Exemption = 'None' | 'Partial' | 'Full';
export type Method = 'Cash' | 'VodafoneCash' | 'InstaPay';
export type AttStatus = 'Present' | 'Absent' | 'Late';

export const TEACHER = { id: 't1', name: 'أ. كريم حسن', subject: 'فيزياء', phone: '01001234567' };
export const PLAN = { name: 'باقة برو', price: 250, maxStudents: 150, maxGroups: 8, maxStorageMB: 5000, storageUsedMB: 1860, startDate: '1 نوفمبر 2026', endDate: '30 نوفمبر 2026', status: 'Active' };
export const TEACHER_PAYMENTS = [
    { id: 'tp1', month: 'نوفمبر 2026', amount: 250, status: 'مدفوع' },
    { id: 'tp2', month: 'أكتوبر 2026', amount: 250, status: 'مدفوع' },
    { id: 'tp3', month: 'سبتمبر 2026', amount: 250, status: 'مدفوع' },
];

export const SUBJECT_LEVELS = [
    { id: 'sl1', subject: 'فيزياء', level: 'تالتة ثانوي' },
    { id: 'sl2', subject: 'فيزياء', level: 'تانية ثانوي' },
    { id: 'sl3', subject: 'فيزياء', level: 'أولى ثانوي' },
];
export const slName = (id: string) => { const s = SUBJECT_LEVELS.find((x) => x.id === id)!; return `${s.subject} ${s.level}`; };

export type Group = { id: string; name: string; sl: string; capacity: number; monthlyPrice: number; sessionPrice: number; status: string; maxDebt?: number; schedule: { day: string; start: string; end: string }[] };
export const GROUPS: Group[] = [
    { id: 'g1', name: 'تالتة ثانوي، سبت وثلاثاء', sl: 'sl1', capacity: 25, monthlyPrice: 400, sessionPrice: 80, status: 'شغالة', maxDebt: 500, schedule: [{ day: 'السبت', start: '5:00 م', end: '7:00 م' }, { day: 'الثلاثاء', start: '5:00 م', end: '7:00 م' }] },
    { id: 'g2', name: 'تالتة ثانوي، أحد وأربعاء', sl: 'sl1', capacity: 20, monthlyPrice: 400, sessionPrice: 80, status: 'شغالة', maxDebt: 400, schedule: [{ day: 'الأحد', start: '7:00 م', end: '9:00 م' }, { day: 'الأربعاء', start: '7:00 م', end: '9:00 م' }] },
    { id: 'g3', name: 'تانية ثانوي، اثنين وخميس', sl: 'sl2', capacity: 25, monthlyPrice: 300, sessionPrice: 60, status: 'شغالة', schedule: [{ day: 'الاثنين', start: '4:00 م', end: '6:00 م' }, { day: 'الخميس', start: '4:00 م', end: '6:00 م' }] },
    { id: 'g4', name: 'أولى ثانوي، الجمعة', sl: 'sl3', capacity: 30, monthlyPrice: 240, sessionPrice: 60, status: 'شغالة', maxDebt: 120, schedule: [{ day: 'الجمعة', start: '11:00 ص', end: '1:00 م' }] },
    { id: 'g5', name: 'مراجعة نهائية، الأربعاء', sl: 'sl1', capacity: 15, monthlyPrice: 300, sessionPrice: 80, status: 'شغالة', maxDebt: 160, schedule: [{ day: 'الأربعاء', start: '3:00 م', end: '4:30 م' }] },
];

export type Student = { id: string; code: string; name: string; phone: string; maxDebt?: number; parents: { name: string; phone: string; relation: string; primary: boolean }[] };
const P = (name: string, phone: string, relation: string, primary = true) => ({ name, phone, relation, primary });
export const STUDENTS: Student[] = [
    { id: 's1', code: 'LS-1001', name: 'يوسف محمد', phone: '01012345601', parents: [P('محمد عبد الله', '01123456701', 'أب')] },
    { id: 's2', code: 'LS-1002', name: 'مريم أحمد', phone: '01012345602', parents: [P('نادية صلاح', '01123456702', 'أم'), P('أحمد فتحي', '01223456702', 'أب', false)] },
    { id: 's3', code: 'LS-1003', name: 'عمر خالد', phone: '01012345603', parents: [P('خالد منصور', '01123456703', 'أب')] },
    { id: 's4', code: 'LS-1004', name: 'سلمى حسن', phone: '01012345604', parents: [P('سعاد إبراهيم', '01123456704', 'أم')] },
    { id: 's5', code: 'LS-1005', name: 'ياسين علي', phone: '01012345605', parents: [P('علي رمضان', '01123456705', 'أب')] },
    { id: 's6', code: 'LS-1006', name: 'هنا إبراهيم', phone: '01012345606', parents: [P('منى كمال', '01123456706', 'أم')] },
    { id: 's7', code: 'LS-1007', name: 'أحمد سامي', phone: '01012345607', parents: [P('سامي جابر', '01123456707', 'أب')] },
    { id: 's8', code: 'LS-1008', name: 'نور الدين', phone: '01012345608', parents: [P('هالة فؤاد', '01123456708', 'أم')] },
    { id: 's9', code: 'LS-1009', name: 'جنى مصطفى', phone: '01012345609', parents: [P('مصطفى لطفي', '01123456709', 'أب')] },
    { id: 's10', code: 'LS-1010', name: 'كريم وائل', phone: '01012345610', maxDebt: 500, parents: [P('وائل شعبان', '01123456710', 'أب')] },
    { id: 's11', code: 'LS-1011', name: 'ليلى عصام', phone: '01012345611', parents: [P('عصام ناجي', '01123456711', 'أب')] },
    { id: 's12', code: 'LS-1012', name: 'زياد طارق', phone: '01012345612', parents: [P('رشا سيد', '01123456712', 'أم')] },
    { id: 's13', code: 'LS-1013', name: 'آدم محسن', phone: '01012345613', parents: [P('محسن عادل', '01123456713', 'أب')] },
    { id: 's14', code: 'LS-1014', name: 'روان سعيد', phone: '01012345614', parents: [P('سعيد حمدي', '01123456714', 'أب')] },
    { id: 's15', code: 'LS-1015', name: 'مازن فؤاد', phone: '01012345615', parents: [P('فؤاد زكي', '01123456715', 'أب')] },
    { id: 's16', code: 'LS-1016', name: 'دينا ياسر', phone: '01012345616', parents: [P('ياسر عفيفي', '01123456716', 'أب')] },
];

export type Enrollment = { id: string; studentId: string; groupId: string; priceType: PriceType; start: string; status: 'Active' | 'Ended'; exemption: Exemption; reason?: string; discount: number; maxDebt?: number; outstanding: number };
const E = (id: string, studentId: string, groupId: string, outstanding: number, extra: Partial<Enrollment> = {}): Enrollment => ({ id, studentId, groupId, priceType: 'Monthly', start: '1 سبتمبر 2026', status: 'Active', exemption: 'None', discount: 0, outstanding, ...extra });
export const ENROLLMENTS: Enrollment[] = [
    E('e1', 's1', 'g1', 0),
    E('e2', 's2', 'g1', 150, { exemption: 'Partial', reason: 'متفوقة', discount: 100 }),
    E('e3', 's3', 'g1', 800),
    E('e4', 's4', 'g2', 0, { exemption: 'Full', reason: 'يتيمة' }),
    E('e5', 's5', 'g2', 400),
    E('e6', 's6', 'g2', 0),
    E('e7', 's7', 'g2', 200, { exemption: 'Partial', reason: 'خصم أخوات', discount: 200 }),
    E('e8', 's8', 'g3', 300),
    E('e9', 's9', 'g3', 0),
    E('e10', 's10', 'g3', 600),
    E('e11', 's11', 'g4', 120, { priceType: 'Session' }),
    E('e12', 's12', 'g4', 0, { priceType: 'Session' }),
    E('e13', 's13', 'g4', 60, { priceType: 'Session' }),
    E('e14', 's14', 'g5', 0, { priceType: 'Session' }),
    E('e15', 's15', 'g1', 0, { priceType: 'Session' }),
    E('e16', 's16', 'g1', 400),
    E('e17', 's3', 'g5', 160, { priceType: 'Session' }),
    E('e18', 's7', 'g5', 0, { priceType: 'Session' }),
    E('e19', 's13', 'g5', 80),
];

export type Payment = { id: string; enrollmentId: string; date: string; amount: number; method: Method; billingMonth?: string; sessionId?: string; deleted: boolean };
export const PAYMENTS: Payment[] = [
    { id: 'p1', enrollmentId: 'e2', date: '3 نوفمبر', amount: 150, method: 'Cash', billingMonth: 'نوفمبر 2026', deleted: false },
    { id: 'p2', enrollmentId: 'e1', date: '2 نوفمبر', amount: 400, method: 'VodafoneCash', billingMonth: 'نوفمبر 2026', deleted: false },
    { id: 'p3', enrollmentId: 'e6', date: '5 نوفمبر', amount: 400, method: 'InstaPay', billingMonth: 'نوفمبر 2026', deleted: false },
    { id: 'p4', enrollmentId: 'e7', date: '8 نوفمبر', amount: 200, method: 'Cash', billingMonth: 'نوفمبر 2026', deleted: false },
    { id: 'p5', enrollmentId: 'e9', date: '9 نوفمبر', amount: 300, method: 'Cash', billingMonth: 'نوفمبر 2026', deleted: false },
    { id: 'p6', enrollmentId: 'e12', date: '13 نوفمبر', amount: 120, method: 'Cash', sessionId: 'جلسة 13 نوفمبر', deleted: false },
    { id: 'p7', enrollmentId: 'e14', date: '18 نوفمبر', amount: 160, method: 'InstaPay', sessionId: 'جلسة 18 نوفمبر', deleted: false },
    { id: 'p8', enrollmentId: 'e15', date: '4 نوفمبر', amount: 80, method: 'Cash', sessionId: 'جلسة 24 نوفمبر', deleted: false },
    { id: 'p9', enrollmentId: 'e3', date: '6 أكتوبر', amount: 400, method: 'Cash', billingMonth: 'أكتوبر 2026', deleted: false },
    { id: 'p10', enrollmentId: 'e18', date: '18 نوفمبر', amount: 80, method: 'Cash', sessionId: 'جلسة 18 نوفمبر', deleted: false },
];

export type Session = { id: string; groupId: string; date: string; start: string; duration: number; status?: 'Done' | 'Cancelled' | 'Postponed' };
export const SESSIONS: Session[] = [
    { id: 'ss1', groupId: 'g1', date: 'الثلاثاء 24 نوفمبر', start: '5:00 م', duration: 120, status: 'Done' },
    { id: 'ss2', groupId: 'g5', date: 'الأربعاء 25 نوفمبر', start: '3:00 م', duration: 90 },
    { id: 'ss3', groupId: 'g2', date: 'الأربعاء 25 نوفمبر', start: '7:00 م', duration: 120 },
    { id: 'ss4', groupId: 'g3', date: 'الخميس 26 نوفمبر', start: '4:00 م', duration: 120 },
];
export const ATTENDANCE0: Record<string, AttStatus> = {
    'ss1:s1': 'Present', 'ss1:s2': 'Present', 'ss1:s3': 'Absent', 'ss1:s15': 'Present', 'ss1:s16': 'Late',
};

export type Question = { id: string; sl: string; type: 'MCQ' | 'Essay'; text: string; options?: string[]; correct?: number; model?: string };
export const QUESTIONS: Question[] = [
    { id: 'q1', sl: 'sl1', type: 'MCQ', text: 'وحدة قياس المقاومة الكهربية هي:', options: ['أوم', 'فولت', 'أمبير', 'واط'], correct: 0 },
    { id: 'q2', sl: 'sl1', type: 'MCQ', text: 'إذا زاد فرق الجهد مع ثبوت المقاومة فإن شدة التيار:', options: ['تزيد', 'تقل', 'تنعدم', 'لا تتغير'], correct: 0 },
    { id: 'q3', sl: 'sl1', type: 'Essay', text: 'اذكر نص قانون أوم واكتب صيغته الرياضية.', model: 'شدة التيار تتناسب طرديًا مع فرق الجهد عند ثبوت درجة الحرارة، I = V / R' },
    { id: 'q4', sl: 'sl1', type: 'MCQ', text: 'عند توصيل مقاومتين على التوازي تكون المقاومة المكافئة:', options: ['أقل من أصغرهما', 'تساوي مجموعهما', 'أكبر من أكبرهما', 'تساوي حاصل ضربهما'], correct: 0 },
    { id: 'q5', sl: 'sl1', type: 'Essay', text: 'قارن بين التوصيل على التوالي والتوازي في المقاومات.', model: 'التوالي: نفس التيار والمقاومة الكلية مجموع. التوازي: نفس فرق الجهد والمقاومة الكلية أقل من أصغر مقاومة.' },
    { id: 'q6', sl: 'sl1', type: 'MCQ', text: 'الجهاز المستخدم لقياس شدة التيار هو:', options: ['الأميتر', 'الفولتميتر', 'الترمومتر', 'الباروميتر'], correct: 0 },
    { id: 'q7', sl: 'sl2', type: 'MCQ', text: 'الشغل المبذول يساوي القوة مضروبة في:', options: ['الإزاحة', 'الزمن', 'الكتلة', 'السرعة'], correct: 0 },
    { id: 'q8', sl: 'sl2', type: 'MCQ', text: 'وحدة قياس القدرة هي:', options: ['الواط', 'الجول', 'النيوتن', 'الباسكال'], correct: 0 },
    { id: 'q9', sl: 'sl2', type: 'Essay', text: 'اشرح قانون بقاء الطاقة مع مثال.', model: 'الطاقة لا تفنى ولا تستحدث وإنما تتحول من شكل لآخر، مثل تحول طاقة الوضع إلى حركة في السقوط الحر.' },
    { id: 'q10', sl: 'sl3', type: 'MCQ', text: 'الكمية الفيزيائية المتجهة من الآتي:', options: ['السرعة المتجهة', 'الكتلة', 'الزمن', 'درجة الحرارة'], correct: 0 },
    { id: 'q11', sl: 'sl3', type: 'Essay', text: 'ما الفرق بين الكميات القياسية والمتجهة؟', model: 'القياسية لها مقدار فقط، والمتجهة لها مقدار واتجاه.' },
];

export type Assessment = { id: string; title: string; type: 'Exam' | 'Quiz'; groupId: string; date: string; duration: number; questions: { qid: string; mark: number }[] };
export const ASSESSMENTS: Assessment[] = [
    { id: 'a1', title: 'امتحان نوفمبر، الكهرباء التيارية', type: 'Exam', groupId: 'g1', date: '21 نوفمبر', duration: 45, questions: [{ qid: 'q1', mark: 2 }, { qid: 'q2', mark: 2 }, { qid: 'q4', mark: 2 }, { qid: 'q6', mark: 2 }, { qid: 'q3', mark: 4 }, { qid: 'q5', mark: 8 }] },
    { id: 'a2', title: 'كويز التوالي والتوازي', type: 'Quiz', groupId: 'g2', date: '23 نوفمبر', duration: 15, questions: [{ qid: 'q4', mark: 3 }, { qid: 'q6', mark: 3 }, { qid: 'q2', mark: 4 }] },
    { id: 'a3', title: 'كويز الشغل والطاقة', type: 'Quiz', groupId: 'g3', date: '26 نوفمبر', duration: 20, questions: [{ qid: 'q7', mark: 2 }, { qid: 'q8', mark: 2 }, { qid: 'q9', mark: 6 }] },
    { id: 'a4', title: 'امتحان أولى ثانوي، مقدمة', type: 'Exam', groupId: 'g4', date: '28 نوفمبر', duration: 40, questions: [] },
];
export const RESULTS: { assessmentId: string; studentId: string; mark: number; submittedAt: string }[] = [
    { assessmentId: 'a1', studentId: 's1', mark: 17, submittedAt: '21 نوفمبر 6:35 م' },
    { assessmentId: 'a1', studentId: 's2', mark: 13, submittedAt: '21 نوفمبر 6:41 م' },
    { assessmentId: 'a1', studentId: 's3', mark: 9, submittedAt: '21 نوفمبر 6:44 م' },
    { assessmentId: 'a1', studentId: 's15', mark: 19, submittedAt: '21 نوفمبر 6:30 م' },
    { assessmentId: 'a1', studentId: 's16', mark: 11, submittedAt: '21 نوفمبر 6:46 م' },
    { assessmentId: 'a2', studentId: 's4', mark: 9, submittedAt: '23 نوفمبر 7:12 م' },
    { assessmentId: 'a2', studentId: 's5', mark: 7, submittedAt: '23 نوفمبر 7:14 م' },
    { assessmentId: 'a2', studentId: 's6', mark: 10, submittedAt: '23 نوفمبر 7:10 م' },
    { assessmentId: 'a2', studentId: 's7', mark: 8, submittedAt: '23 نوفمبر 7:15 م' },
];
// answers of student s2 on exam a1: selected option index for MCQ, text for essay, awarded mark for essay
export const ANSWERS0: { qid: string; selected?: number; text?: string; awarded?: number }[] = [
    { qid: 'q1', selected: 0 }, { qid: 'q2', selected: 0 }, { qid: 'q4', selected: 1 }, { qid: 'q6', selected: 0 },
    { qid: 'q3', text: 'شدة التيار بتزيد لما فرق الجهد يزيد وبثبات المقاومة، I = V / R', awarded: 3 },
    { qid: 'q5', text: 'التوالي نفس التيار، التوازي نفس الجهد والمقاومة الكلية بتقل.', awarded: 4 },
];

export type Material = { id: string; title: string; type: 'File' | 'Video' | 'Notes'; sl: string; sessionId?: string; sizeMB: number; date: string };
export const MATERIALS: Material[] = [
    { id: 'm1', title: 'ملزمة الكهرباء التيارية (PDF)', type: 'File', sl: 'sl1', sizeMB: 14, date: '2 نوفمبر' },
    { id: 'm2', title: 'شرح قانون أوم', type: 'Video', sl: 'sl1', sessionId: 'ss1', sizeMB: 420, date: '24 نوفمبر' },
    { id: 'm3', title: 'ملخص التوالي والتوازي', type: 'Notes', sl: 'sl1', sizeMB: 1, date: '15 نوفمبر' },
    { id: 'm4', title: 'حل أسئلة الكويز', type: 'Video', sl: 'sl1', sizeMB: 310, date: '23 نوفمبر' },
    { id: 'm8', title: 'مراجعة نهائية: أهم 50 سؤال', type: 'File', sl: 'sl1', sessionId: 'ss2', sizeMB: 22, date: '25 نوفمبر' },
    { id: 'm5', title: 'ملزمة الشغل والطاقة (PDF)', type: 'File', sl: 'sl2', sizeMB: 11, date: '10 نوفمبر' },
    { id: 'm6', title: 'مسائل على بقاء الطاقة', type: 'Notes', sl: 'sl2', sizeMB: 2, date: '19 نوفمبر' },
    { id: 'm10', title: 'شرح قانون بقاء الطاقة', type: 'Video', sl: 'sl2', sizeMB: 365, date: '12 نوفمبر' },
    { id: 'm7', title: 'مقدمة الفيزياء والقياس', type: 'Video', sl: 'sl3', sizeMB: 380, date: '13 نوفمبر' },
    { id: 'm9', title: 'ورقة عمل الكميات المتجهة', type: 'File', sl: 'sl3', sizeMB: 4, date: '20 نوفمبر' },
];

export type Notif = { id: string; type: 'Absence' | 'Session' | 'LatePayment'; studentId: string; to: string; message: string; channel: 'WhatsApp' | 'SMS' | 'App'; status: 'Sent' | 'Pending' | 'Failed'; at: string };
export const NOTIFS: Notif[] = [
    { id: 'n1', type: 'Absence', studentId: 's3', to: 'خالد منصور', message: 'عمر اتغيب عن حصة الثلاثاء 24 نوفمبر.', channel: 'WhatsApp', status: 'Sent', at: 'أمس 7:30 م' },
    { id: 'n2', type: 'LatePayment', studentId: 's10', to: 'وائل شعبان', message: 'تذكير بمستحقات الدفع لولي أمر كريم.', channel: 'WhatsApp', status: 'Sent', at: 'أمس 9:00 م' },
    { id: 'n3', type: 'Session', studentId: 's8', to: 'هالة فؤاد', message: 'حصة تانية ثانوي الخميس الساعة 4 م زي الميعاد.', channel: 'SMS', status: 'Failed', at: 'أمس 10:15 م' },
    { id: 'n4', type: 'LatePayment', studentId: 's3', to: 'خالد منصور', message: 'تذكير بمستحقات الدفع لولي أمر عمر قبل الحصة الجاية.', channel: 'WhatsApp', status: 'Pending', at: 'النهارده 1:10 م' },
];

export const MONTH = 'نوفمبر 2026';
export const METHOD_AR: Record<Method, string> = { Cash: 'كاش', VodafoneCash: 'فودافون كاش', InstaPay: 'إنستا باي' };
export const money = (n: number) => `${n.toLocaleString('en-US')} ج.م`;
export const groupById = (id: string) => GROUPS.find((g) => g.id === id)!;

export const ePrice = (e: { priceType: PriceType; groupId: string }) => { const g = groupById(e.groupId); return e.priceType === 'Monthly' ? g.monthlyPrice : g.sessionPrice; };
export const PT_AR: Record<PriceType, string> = { Monthly: 'شهري', Session: 'بالحصة' };
