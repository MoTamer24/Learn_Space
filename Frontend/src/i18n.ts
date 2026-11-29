export type Lang = 'ar' | 'en';
const AR = /[\u0600-\u06FF]/;

// Longest phrases are matched first, on Arabic word boundaries.
const PHRASES: [string, string][] = [
    // sentences
    ['التوالي: نفس التيار والمقاومة الكلية مجموع. التوازي: نفس فرق الجهد والمقاومة الكلية أقل من أصغر مقاومة.', 'Series: same current, total resistance is the sum. Parallel: same voltage, total resistance is less than the smallest resistor.'],
    ['الطاقة لا تفنى ولا تستحدث وإنما تتحول من شكل لآخر، مثل تحول طاقة الوضع إلى حركة في السقوط الحر.', 'Energy is neither created nor destroyed, it only changes form, like potential energy turning into motion in free fall.'],
    ['القاعدة: لو المستحقات عدّت الحد المسموح للمجموعة أو الحد العام للطالب، الدخول بيتوقف.', 'Rule: if dues pass the group limit or the student\'s overall limit, check-in is blocked.'],
    ['ديمو لمنصة Learn Space: إدارة المجموعات والحضور بـ QR والمدفوعات والامتحانات للمدرس.', 'Learn Space platform demo: groups, QR attendance, payments and exams for teachers.'],
    ['ديمو بيانات تجريبية: الحضور بـ QR، حظر الدين، الدفع الجزئي، الامتحانات وبنك الأسئلة.', 'Demo with mock data: QR attendance, debt block, partial payment, exams and question bank.'],
    ['كل البيانات تجريبية في الكود. مفيش قاعدة بيانات، والتغييرات بتضيع لما الصفحة تتحدث.', 'All data is mock data in the code. There is no database, and changes are lost when the page reloads.'],
    ['نوع الدفع بيتحدد لكل طالب في كل مجموعة لوحده، ومش على المجموعة.', 'Payment type is set per student in each group, not on the group.'],
    ['ده محاكاة للماسح. اختار طالب من التجارب السريعة أو اكتب الكود.', 'This simulates the scanner. Pick a student from the quick samples or type the code.'],
    ['شدة التيار تتناسب طرديًا مع فرق الجهد عند ثبوت درجة الحرارة،', 'Current is directly proportional to voltage at constant temperature,'],
    ['التوالي نفس التيار، التوازي نفس الجهد والمقاومة الكلية بتقل.', 'Series has the same current, parallel has the same voltage and the total resistance drops.'],
    ['التأجيل والإلغاء يبعتوا إشعار لولي أمر كل طالب في المجموعة.', 'Postponing or cancelling sends a notice to the parent of every student in the group.'],
    ['الاختيارات بتتصحح تلقائي. المقالي بتحط له الدرجة بنفسك.', 'Multiple choice is graded automatically. For essays you enter the mark yourself.'],
    ['الغياب بيضيف إشعار تلقائي لولي الأمر في صفحة الإشعارات.', 'An absence automatically adds a notice for the parent on the Notifications page.'],
    ['اختار مجموعة عشان تشوف طلابها وحالة الدفع وتسجل دفعات.', 'Pick a group to see its students, their payment status and to record payments.'],
    ['عند توصيل مقاومتين على التوازي تكون المقاومة المكافئة', 'When two resistors are connected in parallel the equivalent resistance is'],
    ['شدة التيار بتزيد لما فرق الجهد يزيد وبثبات المقاومة،', 'Current increases when voltage increases with constant resistance,'],
    ['تذكير بمستحقات الدفع لولي أمر عمر قبل الحصة الجاية.', 'Payment reminder for Omar\'s parent before the next session.'],
    ['تذكير بمستحقات الدفع لولي أمر كريم.', 'Payment reminder for Karim\'s parent.'],
    ['قارن بين التوصيل على التوالي والتوازي في المقاومات.', 'Compare series and parallel connection of resistors.'],
    ['القياسية لها مقدار فقط، والمتجهة لها مقدار واتجاه.', 'Scalars have magnitude only, vectors have magnitude and direction.'],
    ['اتبعتت إشعارات لأولياء الأمور (في انتظار الإرسال).', 'Notices for parents were queued (waiting to be sent).'],
    ['إذا زاد فرق الجهد مع ثبوت المقاومة فإن شدة التيار', 'If voltage increases with constant resistance, the current'],
    ['اتغير نوع الدفع لهذا الطالب في المجموعة دي فقط.', 'Payment type changed for this student in this group only.'],
    ['الدفعات المسجلة نهائية ومينفعش تتلغي أو تتعدل.', 'Recorded payments are final and cannot be cancelled or edited.'],
    ['حصة تانية ثانوي الخميس الساعة 4 م زي الميعاد.', 'The 2nd year secondary session on Thursday at 4 PM is on schedule.'],
    ['بطاقة الحضور: الطالب يعرض الكود ده عند الدخول', 'Attendance card: the student shows this code at the door'],
    ['عليه مستحقات في المجموعة فوق الحد المسموح.', 'Has dues in this group above the allowed limit.'],
    ['مفيش طالب بالاسم أو الكود ده في المجموعة.', 'No student with this name or code in the group.'],
    ['اذكر نص قانون أوم واكتب صيغته الرياضية.', 'State Ohm\'s law and write its mathematical form.'],
    ['إجمالي مستحقاته فوق الحد العام المسموح.', 'Total dues are above the overall allowed limit.'],
    ['ما الفرق بين الكميات القياسية والمتجهة؟', 'What is the difference between scalar and vector quantities?'],
    ['مجموعة، ونوع الدفع لكل مجموعة لوحده.', 'group(s). Payment type is set per group.'],
    ['عمر اتغيب عن حصة الثلاثاء 24 نوفمبر.', 'Omar was absent from the Tuesday 24 November session.'],
    ['الجهاز المستخدم لقياس شدة التيار هو', 'The device used to measure current is the'],
    ['الشغل المبذول يساوي القوة مضروبة في', 'Work done equals force multiplied by'],
    ['مفيش أسئلة لسه. ضيف من بنك الأسئلة.', 'No questions yet. Add some from the question bank.'],
    ['الكمية الفيزيائية المتجهة من الآتي', 'The vector physical quantity among the following'],
    ['اتلغت الدفعة ورجع المبلغ للمتبقي.', 'Payment cancelled and the amount returned to the balance.'],
    ['الكود ده مش موجود. جرّب كود تاني.', 'This code does not exist. Try another code.'],
    ['اتضاف تذكير بالدفع في الإشعارات.', 'Payment reminder added to Notifications.'],
    ['امتحان نوفمبر، الكهرباء التيارية', 'November exam, current electricity'],
    ['إجابات مريم أحمد، امتحان نوفمبر', 'Mariam Ahmed\'s answers, November exam'],
    ['نوع الدفع للطالب في المجموعة دي', 'Payment type for this student in this group'],
    ['اشرح قانون بقاء الطاقة مع مثال.', 'Explain the law of conservation of energy with an example.'],
    ['الطالب غير مسجل في المجموعة دي.', 'The student is not enrolled in this group.'],
    ['وحدة قياس المقاومة الكهربية هي', 'The unit of electrical resistance is the'],
    ['اتعمل إعفاء كامل، المتبقي صفر.', 'Full exemption applied, the balance is zero.'],
    ['ملزمة الكهرباء التيارية (PDF)', 'Current electricity handout (PDF)'],
    ['سداد كامل: هيبقى المتبقي صفر.', 'Full payment: the balance will be zero.'],
    ['إضافة طالب وتسجيله في مجموعات', 'Add a student and enroll in groups'],
    ['دوّر على طالب بالاسم أو الكود', 'Find a student by name or code'],
    ['مدفوع بالكامل. الدفعة نهائية.', 'paid in full. The payment is final.'],
    ['اتبعتت كل الإشعارات المعلقة.', 'All pending notices were sent.'],
    ['وجّه الكاميرا على كود الطالب', 'Point the camera at the student code'],
    ['لسه مفيش نتائج للامتحان ده.', 'No results for this exam yet.'],
    ['مراجعة نهائية: أهم 50 سؤال', 'Final review: top 50 questions'],
    ['نوع الدفع بيتحدد لكل طالب.', 'Payment type is set per student.'],
    ['نسخة تجريبية، بيانات وهمية', 'Demo version, mock data'],
    ['مفيش امتحانات بالفلتر ده.', 'No exams match this filter.'],
    ['مثلا: الحصة بدأت 5:30 بدل 5:00', 'e.g. The session starts at 5:30 instead of 5:00'],
    ['ملزمة الشغل والطاقة (PDF)', 'Work and energy handout (PDF)'],
    ['امتحان أولى ثانوي، مقدمة', '1st year secondary exam, introduction'],
    ['ورقة عمل الكميات المتجهة', 'Vector quantities worksheet'],
    ['الدفعة بتتسجل على الحصة.', 'The payment is recorded on the session.'],
    ['بحث عن طالب في المجموعة', 'Search for a student in the group'],
    ['نسبة الحضور لكل مجموعة', 'Attendance rate per group'],
    ['السماح بالدخول استثناء', 'Allow entry as an exception'],
    ['المبلغ أكبر من المتبقي', 'The amount is more than the balance'],
    ['مقدمة الفيزياء والقياس', 'Introduction to physics and measurement'],
    ['اتضاف السؤال للامتحان.', 'Question added to the exam.'],
    ['كويز التوالي والتوازي', 'Series and parallel quiz'],
    ['افتح المدفوعات للسداد', 'Open Payments to settle'],
    ['المجموعات المسجل فيها', 'Enrolled groups'],
    ['اتحدث الخصم والمتبقي.', 'Discount and balance updated.'],
    ['ملخص التوالي والتوازي', 'Series and parallel summary'],
    ['الدفعة بتتسجل على شهر', 'The payment is recorded for the month of'],
    ['مسائل على بقاء الطاقة', 'Conservation of energy problems'],
    ['دفع جزئي وخصم وإعفاء', 'Partial payment, discount, exemption'],
    ['، اضغط لفتح المجموعة', ', tap to open the group'],
    ['إلغاء الخصم والإعفاء', 'Remove discount and exemption'],
    ['وحدة قياس القدرة هي', 'The unit of power is the'],
    ['الدفع الجزئي مسموح.', 'Partial payment is allowed.'],
    ['حفظ الدرجة النهائية', 'Save final mark'],
    ['اترجع السعر العادي.', 'Regular price restored.'],
    ['بحث بالاسم أو الكود', 'Search by name or code'],
    ['مثلا: ملخص الدوائر', 'e.g. Circuits summary'],
    ['كويز الشغل والطاقة', 'Work and energy quiz'],
    ['رجوع لكل المجموعات', 'Back to all groups'],
    ['الثلاثاء 24 نوفمبر', 'Tuesday 24 November'],
    ['مفيش موانع للدخول.', 'Nothing blocks check-in.'],
    ['الأربعاء 25 نوفمبر', 'Wednesday 25 November'],
    ['أولى ثانوي، الجمعة', '1st year secondary, Friday'],
    ['المحصل في المجموعة', 'Collected in group'],
    ['أهلا يا أستاذ كريم', 'Welcome, Mr. Karim'],
    ['مسح QR وحظر الدين', 'QR scan and debt block'],
    ['ابدأ تسجيل الحضور', 'Start taking attendance'],
    ['تأكيد؟ مفيش تراجع', 'Confirm? This cannot be undone'],
    ['لسه مفيش مدفوعات.', 'No payments yet.'],
    ['دفعة جزئية: هيفضل', 'Partial payment: remaining'],
    ['تساوي حاصل ضربهما', 'equals their product'],
    ['المجموعات والجدول', 'Groups and schedule'],
    ['موجود في الامتحان', 'Already in the exam'],
    ['طالب متوقع حضورهم', 'students expected to attend'],
    ['بإذن استثنائي منك', 'by your exceptional permission'],
    ['اشتراكك في المنصة', 'Your platform plan'],
    ['الإضافة بتروح على', 'Added questions go to'],
    ['المستخدم من باقتك', 'Used from your plan'],
    ['الإجابة النموذجية', 'Model answer'],
    ['اتحفظت درجة مريم', 'Mariam\'s mark saved'],
    ['طلاب عليهم متبقي', 'students have a balance'],
    ['مدفوعات المجموعة', 'Group payments'],
    ['المحصل هذا الشهر', 'Collected this month'],
    ['الخميس 26 نوفمبر', 'Thursday 26 November'],
    ['بنك أسئلة وتصحيح', 'Question bank and grading'],
    ['المحصل في نوفمبر', 'Collected in November'],
    ['اختيار من متعدد', 'Multiple choice'],
    ['أكبر من أكبرهما', 'greater than the larger one'],
    ['حل أسئلة الكويز', 'Quiz solutions'],
    ['إضافة طالب جديد', 'Add new student'],
    ['النهارده 1:10 م', 'Today 1:10 PM'],
    ['بمستحقات الدفع.', 'about outstanding payments.'],
    ['إجمالي المتبقي', 'Total outstanding'],
    ['تذكير لولي أمر', 'Reminder for the parent of'],
    ['حصص في الأسبوع', 'Sessions per week'],
    ['رفع مادة جديدة', 'Upload new material'],
    ['جلسة 18 نوفمبر', 'Session 18 November'],
    ['غياب ودفع وحصص', 'Absence, payment, sessions'],
    ['متبقي المجموعة', 'Group balance'],
    ['إضافة (محاكاة)', 'Add (simulated)'],
    ['اتجهز إشعار لـ', 'Notice prepared for'],
    ['أقل من أصغرهما', 'less than the smaller one'],
    ['السرعة المتجهة', 'Velocity'],
    ['اتضافت المادة.', 'Material added.'],
    ['جلسة 13 نوفمبر', 'Session 13 November'],
    ['تساوي مجموعهما', 'equals their sum'],
    ['جلسة 24 نوفمبر', 'Session 24 November'],
    ['تليفون الطالب', 'Student phone'],
    ['منصة المدرسين', 'Teachers platform'],
    ['جلسة النهارده', 'Today\'s session'],
    ['النهارده عندك', 'Today you have'],
    ['مثلا: مريم أو', 'e.g. Mariam or'],
    ['اسم ولي الأمر', 'Parent name'],
    ['متوسط الدرجات', 'Average mark'],
    ['مساحة التخزين', 'Storage'],
    ['الدرجة الكلية', 'Total marks'],
    ['المتبقي حاليا', 'Current balance'],
    ['شرح قانون أوم', 'Ohm\'s law explained'],
    ['ضيف للامتحان', 'Add to exam'],
    ['الدخول متوقف', 'Check-in blocked'],
    ['اتغيب عن حصة', 'was absent from the session of'],
    ['حصص النهارده', 'Today\'s sessions'],
    ['المبلغ (ج.م)', 'Amount (EGP)'],
    ['درجة الحرارة', 'Temperature'],
    ['تصحيح إجابات', 'Grade answers'],
    ['كل المجموعات', 'All groups'],
    ['ملفات وكودات', 'Profiles and QR codes'],
    ['تسجيل الحضور', 'Take attendance'],
    ['إخفاء الطلاب', 'Hide students'],
    ['جدول الأسبوع', 'Weekly schedule'],
    ['الدخول موقوف', 'Check-in blocked'],
    ['ملفات وفيديو', 'Files and video'],
    ['تعليم كمدفوع', 'Mark as paid'],
    ['إشعار عن حصة', 'Session notice'],
    ['ابعت المعلقة', 'Send pending'],
    ['تسجيل الدفعة', 'Record payment'],
    ['جهّز الإشعار', 'Prepare notice'],
    ['مواعيد وسعة', 'Times and capacity'],
    ['بعد التسوية', 'after settlement'],
    ['تبديل الثيم', 'Toggle theme'],
    ['اثنين وخميس', 'Monday and Thursday'],
    ['فودافون كاش', 'Vodafone Cash'],
    ['رجوع للطلاب', 'Back to students'],
    ['مربوطة بحصة', 'linked to the session of'],
    ['تالتة ثانوي', '3rd year secondary'],
    ['اتسجلت دفعة', 'Payment recorded:'],
    ['أيوه، مدفوع', 'Yes, paid'],
    ['تانية ثانوي', '2nd year secondary'],
    ['سبت وثلاثاء', 'Saturday and Tuesday'],
    ['أحد وأربعاء', 'Sunday and Wednesday'],
    ['بنك الأسئلة', 'Question bank'],
    ['مواد مرفوعة', 'Uploaded materials'],
    ['نوع السؤال', 'Question type'],
    ['اسم الطالب', 'Student name'],
    ['عرض الطلاب', 'Show students'],
    ['حفظ وتسجيل', 'Save and enroll'],
    ['الدرجة (من', 'Mark (out of'],
    ['كود الطالب', 'Student code'],
    ['إعفاء كامل', 'Full exemption'],
    ['اتسجل حضور', 'Attendance recorded:'],
    ['تسجيل دفعة', 'Record payment'],
    ['أولى ثانوي', '1st year secondary'],
    ['سعر الحصة', 'Session price'],
    ['واتسجل في', 'and enrolled in'],
    ['خصم (ج.م)', 'Discount (EGP)'],
    ['سعر الشهر', 'Monthly price'],
    ['إنستا باي', 'InstaPay'],
    ['النموذجية', 'Model answer'],
    ['الكل مسدد', 'All paid'],
    ['ولي الأمر', 'Parent'],
    ['المدفوعات', 'Payments'],
    ['ملخص يومك', 'Your day at a glance'],
    ['خصم أخوات', 'Sibling discount'],
    ['، الأساسي', ', primary'],
    ['النهارده', 'Today'],
    ['وضع داكن', 'Dark mode'],
    ['وضع فاتح', 'Light mode'],
    ['امتحانات', 'Exams'],
    ['لا تتغير', 'does not change'],
    ['باقة برو', 'Pro plan'],
    ['الرئيسية', 'Home'], ['لوحة التحكم', 'Dashboard'], ['متابعة وتسجيل الدفع', 'Track and record payments'], ['مفيش جديد', 'Nothing new'],
    ['غير مسجل', 'Not enrolled'],
    ['تأخر دفع', 'Late payment'],
    ['ولي أمر.', 'Parent.'],
    ['ولي أمر', 'Parent'],
    ['مراجعة نهائية', 'Final review'],
    ['أ. كريم حسن', 'Mr. Karim Hassan'],
    // exact / short words
    ['قريبًا', 'Coming soon'], ['الإشعارات', 'Notifications'], ['إشعارات', 'Notifications'], ['الطلاب', 'Students'], ['المجموعات', 'Groups'], ['المجموعة', 'Group'], ['مجموعة', 'groups'],
    ['الامتحانات', 'Exams'], ['المواد', 'Materials'], ['الحضور', 'Attendance'], ['المزيد', 'More'], ['التنقل', 'Navigation'],
    ['سعاد إبراهيم', 'Soaad Ibrahim'], ['هنا إبراهيم', 'Hana Ibrahim'], ['محمد عبد الله', 'Mohamed Abdullah'], ['وائل شعبان', 'Wael Shaaban'], ['خالد منصور', 'Khaled Mansour'],
    ['نادية صلاح', 'Nadia Salah'], ['مصطفى لطفي', 'Mostafa Lotfy'], ['ياسر عفيفي', 'Yasser Afifi'], ['ليلى عصام', 'Layla Essam'], ['مريم أحمد', 'Mariam Ahmed'],
    ['سامي جابر', 'Sami Gaber'], ['نور الدين', 'Nour El-Din'], ['روان سعيد', 'Rawan Saeed'], ['مازن فؤاد', 'Mazen Fouad'], ['زياد طارق', 'Ziad Tarek'],
    ['علي رمضان', 'Ali Ramadan'], ['عصام ناجي', 'Essam Nagy'], ['كريم وائل', 'Karim Wael'], ['أحمد سامي', 'Ahmed Sami'], ['دينا ياسر', 'Dina Yasser'],
    ['سعيد حمدي', 'Saeed Hamdy'], ['هالة فؤاد', 'Hala Fouad'], ['يوسف محمد', 'Youssef Mohamed'], ['محسن عادل', 'Mohsen Adel'], ['ياسين علي', 'Yassin Ali'],
    ['جنى مصطفى', 'Jana Mostafa'], ['أحمد فتحي', 'Ahmed Fathy'], ['منى كمال', 'Mona Kamal'], ['عمر خالد', 'Omar Khaled'], ['آدم محسن', 'Adam Mohsen'],
    ['رشا سيد', 'Rasha Sayed'], ['فؤاد زكي', 'Fouad Zaki'], ['سلمى حسن', 'Salma Hassan'], ['كريم', 'Karim'], ['عمر', 'Omar'], ['مريم', 'Mariam'],
    ['الباروميتر', 'barometer'], ['الباسكال', 'pascal'], ['الأميتر', 'ammeter'], ['الفولتميتر', 'voltmeter'], ['الترمومتر', 'thermometer'], ['الواط', 'watt'], ['الجول', 'joule'], ['النيوتن', 'newton'],
    ['الإزاحة', 'displacement'], ['الزمن', 'time'], ['الكتلة', 'mass'], ['السرعة', 'speed'], ['الأربعاء', 'Wednesday'], ['الاثنين', 'Monday'], ['الثلاثاء', 'Tuesday'], ['الخميس', 'Thursday'], ['الجمعة', 'Friday'], ['السبت', 'Saturday'], ['الأحد', 'Sunday'],
    ['والأربعاء', 'and Wednesday'], ['والاثنين', 'and Monday'], ['والثلاثاء', 'and Tuesday'], ['والخميس', 'and Thursday'], ['والجمعة', 'and Friday'], ['والسبت', 'and Saturday'], ['والأحد', 'and Sunday'],
    ['أكتوبر', 'October'], ['أغسطس', 'August'], ['سبتمبر', 'September'], ['نوفمبر', 'November'], ['يونيو', 'June'], ['يوليو', 'July'],
    ['اتبعتت', 'Sent'], ['اتأجلت', 'was postponed'], ['اتلغت', 'was cancelled'], ['اتضاف', 'added'], ['اتسجل', 'recorded'],
    ['مدفوع', 'Paid'], ['ملغاة', 'Cancelled'], ['مؤجلة', 'Postponed'], ['قادمة', 'Upcoming'], ['معلقة', 'Pending'], ['فشلت', 'Failed'], ['شغالة', 'Active'], ['شغال', 'Active'], ['متأخر', 'Late'], ['حاضر', 'Present'], ['غايب', 'Absent'],
    ['إجازة', 'Day off'], ['تمت', 'Done'], ['تأجيل', 'Postpone'], ['إلغاء', 'Cancel'], ['تعديل', 'Edit'], ['رجوع', 'Back'], ['مسح', 'Scan'], ['إعادة', 'Retry'], ['شيل', 'Remove'], ['تصفية', 'Filters'],
    ['اختيار', 'Multiple choice'], ['مقالي', 'Essay'], ['كويزات', 'Quizzes'], ['كويز', 'Quiz'], ['امتحان', 'Exam'], ['سؤال)', 'questions)'], ['سؤال', 'questions'], ['درجة', 'marks'],
    ['ملاحظات', 'Notes'], ['فيديو', 'Video'], ['ملفات', 'Files'], ['ملف', 'File'], ['واتساب', 'WhatsApp'], ['رسالة', 'SMS'], ['التطبيق', 'App'], ['كاش', 'Cash'],
    ['شهري', 'Monthly'], ['بالحصة', 'Per session'], ['مسدد', 'Paid up'], ['معفى', 'Exempt'], ['عليه', 'Owes'], ['المتبقي', 'Balance'], ['الخصم', 'Discount'], ['خصم', 'Discount'], ['سعر', 'Price'],
    ['حصص و', 'sessions and'], ['حصص', 'sessions'], ['حصة', 'session'], ['الحصة', 'session'], ['دقيقة،', 'min,'], ['دقيقة', 'min'], ['طالب', 'students'], ['الطالب', 'Student'],
    ['العنوان', 'Title'], ['الرسالة', 'Message'], ['المستوى', 'Level'], ['المادة', 'Subject'], ['النوع', 'Type'], ['الشهر', 'Month'], ['الموعد', 'Date'], ['المدة', 'Duration'], ['العدد', 'Count'], ['النتائج', 'Results'], ['الأسئلة', 'Questions'], ['التخزين', 'Storage'],
    ['فيزياء', 'Physics'], ['يتيمة', 'Orphan'], ['متفوقة', 'High achiever'], ['الأساسي', 'primary'], ['أب', 'Father'], ['أم', 'Mother'],
    ['وحدة', 'unit'], ['أوم', 'ohm'], ['فولت', 'volt'], ['أمبير', 'ampere'], ['واط', 'watt'], ['تزيد', 'increases'], ['تقل', 'decreases'], ['تنعدم', 'becomes zero'], ['الصح', 'Correct'], ['صح', 'Correct'], ['غلط', 'Wrong'],
    ['أنقص', 'Decrease'], ['زوّد', 'Increase'], ['سلّم', 'Submitted'], ['بدأ', 'started'], ['مثلا', 'e.g.'], ['كود', 'Code'], ['إلى', 'To'], ['ملف', 'File'], ['الكل', 'All'], ['ج.م', 'EGP'],
    ['الجداول', 'Schedules'], ['إضافة', 'Add'], ['إلغاء', 'Cancel'], ['تطبيق', 'Apply'], ['بعد', 'after'], ['ثانوي', 'secondary'], ['مراجعة', 'Review'], ['دلوقتي', 'Just now'], ['أمس', 'Yesterday'], ['جلسة', 'Session'],
    ['الجمعة', 'Friday'], ['حفظ', 'Save'], ['شيل', 'Remove'], ['دي', 'this'], ['أسبوع', 'week'],
    ['غياب', 'Absence'], ['تسجيل الدخول بكود', 'Check in with QR code'], ['مثلا: الحصة بدأت 5:30 بدل 5:00', 'e.g. The session starts at 5:30 instead of 5:00'],
    ['المواد اللي بتدرّسها. اضغط على مادة عشان تشوف ملفاتها وفيديوهاتها وتضيف جديد.', 'The subjects you teach. Tap a subject to see its files and videos and add new ones.'],
    ['رفع تجريبي، مفيش ملف حقيقي بيتخزن.', 'Simulated upload, no real file is stored.'],
    ['ده ديمو: الملف مش حقيقي.', 'This is a demo: the file is not real.'],
    ['دوّر على مادة بالعنوان', 'Find a resource by title'], ['بحث في المواد', 'Search resources'], ['مفيش مواد بالفلتر ده.', 'No resources match this filter.'],
    ['اضغط لفتح المادة', 'tap to open the subject'], ['رجوع للمواد', 'Back to materials'], ['إضافة ملاحظات', 'Add notes'], ['إضافة فيديو', 'Add video'], ['رفع ملف', 'Upload file'],
    ['شرح قانون بقاء الطاقة', 'Law of conservation of energy explained'], ['تشغيل', 'Play'], ['فتح', 'Open'], ['مادة،', 'resources,'], ['مادة', 'resources'],
    ['تبديل اللغة', 'Switch language'],
    ['دوّر على طالب أو اختار مجموعة عشان تشوف الطلاب', 'Search for a student or pick a group to see students'],
    ['الأسماء مش بتظهر إلا بعد البحث أو اختيار مجموعة.', 'Names only show after you search or pick a group.'],
    ['اكتب اسم أو كود طالب عشان يظهر هنا', 'Type a student name or code to show them here'],
    ['مفيش طالب بالاسم أو الكود ده.', 'No student with this name or code.'],
    ['عرض كل طلاب المجموعة', 'Show all students in the group'], ['عرض كل طلاب الحصة', 'Show all students in the session'], ['عرض كل الطلاب', 'Show all students'],
    ['دفعة مسجلة. دوّر على طالب أو اعرض كل الطلاب فوق عشان تشوف التفاصيل.', 'payments recorded. Search for a student or show all students above to see details.'],
    ['طالب في المجموعة', 'students in the group'], ['طالب في الحصة', 'students in the session'], ['طالب في', 'students in'], ['مجموعات', 'groups'], ['دفعة', 'payments'],
];

const MAP = new Map<string, string>();
PHRASES.forEach(([a, e]) => { if (!MAP.has(a)) MAP.set(a, e); });
const KEYS = [...MAP.keys()].sort((a, b) => b.length - a.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const L = '(?<![\\u0621-\\u064A])';
const R = '(?![\\u0621-\\u064A])';
const BIG = new RegExp(KEYS.map((k) => (/^[\u0621-\u064A]/.test(k) ? L : '') + esc(k) + (/[\u0621-\u064A]$/.test(k) ? R : '')).join('|'), 'g');

const TEMPLATES: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/^(\d+) مجموعات$/, (m) => `${m[1]} groups`], [/^(\d+) طالب$/, (m) => `${m[1]} students`], [/^(\d+) حصص النهارده$/, (m) => `${m[1]} sessions today`], [/^(\d+) مادة مرفوعة$/, (m) => `${m[1]} materials`], [/^(\d+) إشعار جديد$/, (m) => `${m[1]} new`],
    [/^اتسجلت دفعة (.+)\.$/, (m) => `Payment of ${m[1]} recorded.`],
    [/^اتضاف (.+) واتسجل في (\d+) مجموعة، ونوع الدفع لكل مجموعة لوحده\.$/, (m) => `${m[1]} was added and enrolled in ${m[2]} group(s). Payment type is set per group.`],
    [/^اتسجل (.+) مدفوع بالكامل\. الدفعة نهائية\.$/, (m) => `${m[1]} marked as paid in full. The payment is final.`],
    [/^اتحفظت درجة مريم: (\d+) من (\d+)\.$/, (m) => `Mariam's mark saved: ${m[1]} out of ${m[2]}.`],
    [/^اتجهز إشعار لـ (\d+) ولي أمر\.$/, (m) => `Notice prepared for ${m[1]} parent(s).`],
    [/^(.+) اتغيب عن حصة (.+)\.$/, (m) => `${m[1]} was absent from the ${m[2]} session.`],
    [/^حصة (.+) (اتلغت|اتأجلت)\.$/, (m) => `The ${m[1]} session was ${m[2] === 'اتلغت' ? 'cancelled' : 'postponed'}.`],
    [/^تذكير لولي أمر (.+) بمستحقات الدفع\.$/, (m) => `Payment reminder for ${m[1]}'s parent.`],
    [/^من (.+) إلى (.+)$/, (m) => `From ${m[1]} to ${m[2]}`],
    [/^(\d+) من (\d+)$/, (m) => `${m[1]} of ${m[2]}`],
];

export function tr(input: string): string {
    if (!AR.test(input)) return input;
    let s = input;
    for (const [re, f] of TEMPLATES) { const m = s.trim().match(re); if (m) { s = f(m); break; } }
    s = s.replace(/(\d) من (\d)/g, '$1 of $2');
    s = s.replace(BIG, (k) => MAP.get(k) ?? k);
    s = s.replace(/(\d{1,2}(?::\d{2})?) ([مص])(?![\u0621-\u064A])/g, (_, t, p) => `${t} ${p === 'م' ? 'PM' : 'AM'}`);
    s = s.replace(/(^|[^\d.])1 (students|groups|questions|marks|sessions)\b/g, (_, p, w) => `${p}1 ${w === 'students' ? 'student' : w === 'groups' ? 'group' : w === 'questions' ? 'question' : w === 'marks' ? 'mark' : 'session'}`);
    s = s.replace(/،/g, ',').replace(/؟/g, '?');
    return s;
}

// ---- DOM translator (the UI is written in Arabic; English is applied on top) ----
let lang: Lang = 'ar';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const textRec = new WeakMap<Node, { ar: string; en: string }>();
const textNodes = new Set<WeakRef<Node>>();
const attrRec = new WeakMap<Element, Record<string, { ar: string; en: string }>>();
const attrEls = new Set<WeakRef<Element>>();
let obs: MutationObserver | null = null;
const skip = (n: Node) => !!(n.parentElement && n.parentElement.closest('[data-notr]'));

function doText(n: Node) {
    if (skip(n)) return;
    const v = n.nodeValue ?? '';
    const rec = textRec.get(n);
    if (rec && v === rec.en) return;
    if (!AR.test(v)) { if (rec) textRec.delete(n); return; }
    let en = tr(v);
    if (v.trim() === 'من') en = n.previousSibling ? v.replace('من', 'of') : v.replace('من', 'From');
    const pv = n.previousSibling;
    if (pv && pv.nodeType === 3 && (pv.nodeValue ?? '').trim() === '1') en = en.replace(/^(\s*)(students|groups|questions|marks|sessions|resources|Files|Notes)\b/, (_, sp, w) => sp + ({ students: 'student', groups: 'group', questions: 'question', marks: 'mark', sessions: 'session', resources: 'resource', Files: 'File', Notes: 'Note' } as Record<string, string>)[w]);
    textRec.set(n, { ar: v, en }); textNodes.add(new WeakRef(n));
    if (en !== v) n.nodeValue = en;
}
function doAttrs(el: Element) {
    if (skip(el)) return;
    let r = attrRec.get(el);
    for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (v === null) continue;
        if (r && r[a] && v === r[a].en) continue;
        if (!AR.test(v)) continue;
        const en = tr(v);
        if (!r) { r = {}; attrRec.set(el, r); attrEls.add(new WeakRef(el)); }
        r[a] = { ar: v, en };
        if (en !== v) el.setAttribute(a, en);
    }
}
function walk(root: Node) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n: Node | null = root;
    while (n) { if (n.nodeType === 3) doText(n); else doAttrs(n as Element); n = w.nextNode(); }
}
function restore() {
    textNodes.forEach((ref) => { const n = ref.deref(); if (!n) return; const r = textRec.get(n); if (r && n.nodeValue === r.en) n.nodeValue = r.ar; textRec.delete(n); });
    textNodes.clear();
    attrEls.forEach((ref) => { const el = ref.deref(); if (!el) return; const r = attrRec.get(el); if (r) for (const a in r) if (el.getAttribute(a) === r[a].en) el.setAttribute(a, r[a].ar); attrRec.delete(el); });
    attrEls.clear();
}
const META = { title: typeof document !== 'undefined' ? document.title : '', desc: typeof document !== 'undefined' ? document.querySelector('meta[name=description]')?.getAttribute('content') ?? '' : '' };
export function getLang(): Lang { return lang; }
export function initLang() {
    let l: string | null = null;
    try { l = localStorage.getItem('ls-lang'); } catch (e) { /* ignore */ }
    const q = /[?&]lang=(ar|en)/.exec(location.search); if (q) l = q[1];
    setLang(l === 'en' ? 'en' : 'ar', false);
}
export function setLang(l: Lang, persist = true) {
    lang = l;
    const h = document.documentElement;
    h.lang = l; h.dir = l === 'en' ? 'ltr' : 'rtl';
    if (persist) { try { localStorage.setItem('ls-lang', l); } catch (e) { /* ignore */ } }
    if (obs) { obs.disconnect(); obs = null; }
    document.title = l === 'en' ? tr(META.title).replace('Learn Space | Teachers platform', 'Learn Space | Teachers Platform') : META.title;
    document.querySelector('meta[name=description]')?.setAttribute('content', l === 'en' ? tr(META.desc) : META.desc);
    if (l === 'en') {
        walk(document.body);
        obs = new MutationObserver((ms) => {
            obs!.disconnect();
            for (const m of ms) {
                if (m.type === 'characterData') doText(m.target);
                else if (m.type === 'attributes') doAttrs(m.target as Element);
                else m.addedNodes.forEach((n) => walk(n));
            }
            obs!.observe(document.body, OPTS);
        });
        obs.observe(document.body, OPTS);
    } else restore();
    window.dispatchEvent(new Event('ls-lang'));
}
const OPTS: MutationObserverInit = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS };
