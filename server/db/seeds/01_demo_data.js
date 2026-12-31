/**
 * Demo data: roles, one department, one student and one account for every
 * other role (all with password "Password123!"), the course list, and the
 * five request forms with their workflows.
 * Running it again resets these tables.
 */
const bcrypt = require('bcryptjs');
const { makeSignaturePng } = require('../../src/utils/signatureArt');
const storage = require('../../src/services/storage');

const PASSWORD = 'Password123!';

exports.seed = async function seed(knex) {
  // Clear (audit_logs is append-only, so it is truncated with its trigger disabled).
  await knex.raw('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_update');
  await knex.raw(`TRUNCATE audit_logs, otp_codes, notifications, signed_documents, attachments, approvals, requests,
    form_fields, form_templates, workflow_steps, workflows, delegations, signatures, student_profiles, user_roles,
    courses, users, departments, roles RESTART IDENTITY CASCADE`);
  await knex.raw('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_update');

  const roles = await knex('roles').insert([
    { name: 'ADMIN', description: 'System administrator' },
    { name: 'ADVISOR', description: 'Academic advisor' },
    { name: 'INSTRUCTOR', description: 'Course instructor' },
    { name: 'DEPT_HEAD', description: 'Head of department' },
    { name: 'DEAN', description: 'Dean of the Faculty of Information Technology' },
    { name: 'ADMISSION_DEAN', description: 'Dean of Admission and Registration' },
    { name: 'REGISTRAR', description: 'Registration office' },
  ]).returning('*');
  const role = Object.fromEntries(roles.map((r) => [r.name, r.id]));

  const depts = await knex('departments').insert([
    { name: 'Computer Science', name_ar: 'علم الحاسوب', faculty: 'Information Technology' },
  ]).returning('*');
  const dept = Object.fromEntries(depts.map((d) => [d.name, d.id]));

  const hash = await bcrypt.hash(PASSWORD, 10);
  // One student and one account for every other role, so the demo is easy to follow.
  const people = [
    { key: 'admin', full_name: 'System Administrator', email: 'admin@asu.edu.jo', user_type: 'ADMIN', roles: ['ADMIN'] },
    { key: 'ahmad', full_name: 'Ahmad Khalil', full_name_ar: 'أحمد خليل', title: 'Dr.', email: 'ahmad.khalil@asu.edu.jo', user_type: 'FACULTY', department: 'Computer Science', roles: ['ADVISOR'] },
    { key: 'lina', full_name: 'Lina Haddad', full_name_ar: 'لينا حداد', title: 'Dr.', email: 'lina.haddad@asu.edu.jo', user_type: 'FACULTY', department: 'Computer Science', roles: ['INSTRUCTOR'] },
    { key: 'omar', full_name: 'Omar Nasser', full_name_ar: 'عمر ناصر', title: 'Dr.', email: 'omar.nasser@asu.edu.jo', user_type: 'FACULTY', department: 'Computer Science', roles: ['DEPT_HEAD'] },
    { key: 'khaled', full_name: 'Khaled Saleh', full_name_ar: 'خالد صالح', title: 'Prof.', email: 'khaled.saleh@asu.edu.jo', user_type: 'FACULTY', department: 'Computer Science', roles: ['DEAN'] },
    { key: 'rania', full_name: 'Rania Odeh', full_name_ar: 'رانيا عودة', title: 'Prof.', email: 'rania.odeh@asu.edu.jo', user_type: 'FACULTY', roles: ['ADMISSION_DEAN'] },
    { key: 'yousef', full_name: 'Yousef Hamdan', full_name_ar: 'يوسف حمدان', title: 'Mr.', email: 'registrar@asu.edu.jo', user_type: 'FACULTY', roles: ['REGISTRAR'] },
    { key: 'ali', full_name: 'Ali Hassan', full_name_ar: 'علي حسن', email: 'ali.hassan@std.asu.edu.jo', user_type: 'STUDENT', department: 'Computer Science', student: { student_no: '202110001', major: 'Computer Science', academic_year: 4, gpa: 3.45, advisor: 'ahmad' } },
  ];

  const ids = {};
  for (const p of people) {
    const [u] = await knex('users').insert({
      full_name: p.full_name, full_name_ar: p.full_name_ar || null, title: p.title || null, email: p.email,
      password_hash: hash, user_type: p.user_type, department_id: p.department ? dept[p.department] : null,
    }).returning('*');
    ids[p.key] = u.id;
    if (p.roles?.length) await knex('user_roles').insert(p.roles.map((r) => ({ user_id: u.id, role_id: role[r] })));
  }
  for (const p of people.filter((x) => x.student)) {
    const s = p.student;
    await knex('student_profiles').insert({ user_id: ids[p.key], student_no: s.student_no, major: s.major, academic_year: s.academic_year, gpa: s.gpa, advisor_id: ids[s.advisor] });
  }
  await knex('departments').where({ id: dept['Computer Science'] }).update({ head_id: ids.omar });

  // Courses the student can choose from (shown sorted A to Z).
  await knex('courses').insert([
    ['CS101', 'Introduction to Programming', 'مقدمة في البرمجة'],
    ['CS201', 'Data Structures', 'تراكيب البيانات'],
    ['CS211', 'Object-Oriented Programming', 'البرمجة الكينونية'],
    ['CS231', 'Discrete Mathematics', 'الرياضيات المتقطعة'],
    ['CS241', 'Computer Organization', 'تنظيم الحاسوب'],
    ['CS301', 'Algorithms', 'الخوارزميات'],
    ['CS311', 'Database Systems', 'أنظمة قواعد البيانات'],
    ['CS321', 'Operating Systems', 'أنظمة التشغيل'],
    ['CS331', 'Computer Networks', 'شبكات الحاسوب'],
    ['CS341', 'Software Engineering', 'هندسة البرمجيات'],
    ['CS351', 'Web Programming', 'برمجة الويب'],
    ['CS361', 'Artificial Intelligence', 'الذكاء الاصطناعي'],
    ['CS371', 'Information Security', 'أمن المعلومات'],
    ['CS401', 'Compiler Construction', 'بناء المترجمات'],
    ['CS411', 'Mobile Application Development', 'تطوير تطبيقات الأجهزة الذكية'],
    ['CS421', 'Cloud Computing', 'الحوسبة السحابية'],
    ['CS491', 'Graduation Project 1', 'مشروع التخرج 1'],
    ['CS492', 'Graduation Project 2', 'مشروع التخرج 2'],
  ].map(([code, name, nameAr]) => ({ code, name, name_ar: nameAr, credit_hours: 3, department_id: dept['Computer Science'] })));

  // Ready-made signatures for the demo faculty (they can replace them on the "My Signature" page).
  for (const p of people.filter((x) => x.user_type === 'FACULTY')) {
    const imagePath = storage.save('signatures', makeSignaturePng(p.full_name), '.png');
    await knex('signatures').insert({ user_id: ids[p.key], image_path: imagePath, is_active: true });
  }

  // ---- Workflows ----
  async function workflow(name, steps) {
    const [w] = await knex('workflows').insert({ name, version: 1, created_by: ids.admin }).returning('*');
    await knex('workflow_steps').insert(steps.map((s, i) => ({ workflow_id: w.id, step_order: i + 1, due_hours: 48, ...s })));
    return w.id;
  }
  const wf = {
    sick: await workflow('Sick leave approval', [
      { step_name: 'Course instructor', approver_rule: 'FIELD_USER', field_key: 'instructor' },
      { step_name: 'Head of department', approver_rule: 'DEPT_HEAD' },
    ]),
    overload: await workflow('Credit overload approval', [
      { step_name: 'Academic advisor', approver_rule: 'STUDENT_ADVISOR' },
      { step_name: 'Head of department', approver_rule: 'DEPT_HEAD' },
      { step_name: 'Dean of Admission and Registration', approver_rule: 'ROLE', role_id: role.ADMISSION_DEAN },
    ]),
    addDrop: await workflow('Late add/drop approval', [
      { step_name: 'Academic advisor', approver_rule: 'STUDENT_ADVISOR' },
      { step_name: 'Course instructor', approver_rule: 'FIELD_USER', field_key: 'instructor' },
      { step_name: 'Head of department', approver_rule: 'DEPT_HEAD' },
      { step_name: 'Registrar', approver_rule: 'ROLE', role_id: role.REGISTRAR },
    ]),
    exam: await workflow('Exam postponement approval', [
      { step_name: 'Course instructor', approver_rule: 'FIELD_USER', field_key: 'instructor' },
      { step_name: 'Head of department', approver_rule: 'DEPT_HEAD' },
      { step_name: 'Dean of the Faculty', approver_rule: 'ROLE', role_id: role.DEAN },
    ]),
    letter: await workflow('Official letter approval', [
      { step_name: 'Registrar', approver_rule: 'ROLE', role_id: role.REGISTRAR, due_hours: 24 },
    ]),
  };

  // ---- Forms ----
  async function form(f, fields) {
    const [row] = await knex('form_templates').insert({ version: 1, is_active: true, ...f }).returning('*');
    await knex('form_fields').insert(fields.map((x, i) => ({
      form_id: row.id, is_required: true, display_order: i + 1, ...x, options: x.options ? JSON.stringify(x.options) : null,
    })));
  }

  await form({
    code: 'SICK_LEAVE', title: 'Sick Leave / Absence Excuse', title_ar: 'عذر غياب مرضي',
    description: 'Excuse an absence from lectures for medical reasons. A medical report is required.',
    description_ar: 'تبرير الغياب عن المحاضرات لأسباب صحية. يلزم إرفاق تقرير طبي.',
    needs_attachment: true, workflow_id: wf.sick,
    html_template: 'The student requests that the absence from {{course}} between {{absenceFrom}} and {{absenceTo}} be excused for medical reasons, as shown in the attached medical report.',
  }, [
    { key: 'course', label: 'Course', label_ar: 'المادة', field_type: 'course' },
    { key: 'instructor', label: 'Course instructor', label_ar: 'مدرس المادة', field_type: 'faculty' },
    { key: 'absenceFrom', label: 'Absent from', label_ar: 'الغياب من تاريخ', field_type: 'date' },
    { key: 'absenceTo', label: 'Absent until', label_ar: 'الغياب حتى تاريخ', field_type: 'date' },
    { key: 'reason', label: 'Reason', label_ar: 'السبب', field_type: 'textarea' },
  ]);

  await form({
    code: 'CREDIT_OVERLOAD', title: 'Credit Overload Request', title_ar: 'طلب زيادة الساعات الدراسية',
    description: 'Register more credit hours than the normal semester load.',
    description_ar: 'تسجيل ساعات معتمدة أكثر من الساعات الدراسية الاعتيادية.',
    workflow_id: wf.overload,
    html_template: 'I, the undersigned, request permission to register {{requestedHours}} extra credit hours this semester on top of the normal load of {{currentHours}} hours, for the following reason: {{justification}}',
  }, [
    { key: 'semester', label: 'Semester', label_ar: 'الفصل الدراسي', field_type: 'select', options: [
      { value: 'FIRST', label: 'First semester', labelAr: 'الفصل الأول' },
      { value: 'SECOND', label: 'Second semester', labelAr: 'الفصل الثاني' },
      { value: 'SUMMER', label: 'Summer semester', labelAr: 'الفصل الصيفي' },
    ] },
    { key: 'currentGpa', label: 'Cumulative GPA (from your record)', label_ar: 'المعدل التراكمي (من سجلك)', field_type: 'gpa' },
    { key: 'currentHours', label: 'Normal load (credit hours)', label_ar: 'العدد الاعتيادي (ساعات)', field_type: 'number' },
    { key: 'requestedHours', label: 'Extra credit hours requested (1 to 6)', label_ar: 'عدد الساعات الإضافية المطلوبة (1 إلى 6)', field_type: 'number', options: { min: 1, max: 6 } },
    { key: 'courses', label: 'Courses to register', label_ar: 'المواد المراد تسجيلها', field_type: 'courses' },
    { key: 'justification', label: 'Justification', label_ar: 'المبررات', field_type: 'textarea' },
  ]);

  await form({
    code: 'LATE_ADD_DROP', title: 'Late Course Add / Drop', title_ar: 'إضافة / سحب مادة متأخر',
    description: 'Add or drop a course after the official add/drop period.',
    description_ar: 'إضافة أو سحب مادة بعد انتهاء فترة السحب والإضافة الرسمية.',
    workflow_id: wf.addDrop,
  }, [
    { key: 'action', label: 'Action', label_ar: 'الإجراء', field_type: 'select', options: [
      { value: 'ADD', label: 'Add course', labelAr: 'إضافة مادة' },
      { value: 'DROP', label: 'Drop course', labelAr: 'سحب مادة' },
    ] },
    { key: 'course', label: 'Course', label_ar: 'المادة', field_type: 'course' },
    { key: 'section', label: 'Section', label_ar: 'الشعبة', field_type: 'text' },
    { key: 'instructor', label: 'Course instructor', label_ar: 'مدرس المادة', field_type: 'faculty' },
    { key: 'reason', label: 'Reason', label_ar: 'السبب', field_type: 'textarea' },
  ]);

  await form({
    code: 'EXAM_POSTPONEMENT', title: 'Exam Postponement Request', title_ar: 'طلب تأجيل امتحان',
    description: 'Postpone a midterm or final exam with a valid excuse.',
    description_ar: 'تأجيل امتحان منتصف الفصل أو الامتحان النهائي بعذر مقبول.',
    needs_attachment: true, workflow_id: wf.exam,
  }, [
    { key: 'course', label: 'Course', label_ar: 'المادة', field_type: 'course' },
    { key: 'instructor', label: 'Course instructor', label_ar: 'مدرس المادة', field_type: 'faculty' },
    { key: 'examType', label: 'Exam', label_ar: 'الامتحان', field_type: 'select', options: [
      { value: 'MIDTERM', label: 'Midterm exam', labelAr: 'امتحان منتصف الفصل' },
      { value: 'FINAL', label: 'Final exam', labelAr: 'الامتحان النهائي' },
    ] },
    { key: 'examDate', label: 'Exam date', label_ar: 'تاريخ الامتحان', field_type: 'date' },
    { key: 'reason', label: 'Reason', label_ar: 'السبب', field_type: 'textarea' },
  ]);

  await form({
    code: 'OFFICIAL_LETTER', title: 'Official Letter Request', title_ar: 'طلب كتاب رسمي',
    description: 'Request an official letter, such as proof of enrolment.',
    description_ar: 'طلب كتاب رسمي مثل إثبات الانتظام في الدراسة.',
    workflow_id: wf.letter,
    html_template: 'To {{addressee}}:\nApplied Science Private University certifies that the student named above is enrolled in the university. This letter was issued at the student\'s request.',
  }, [
    { key: 'letterType', label: 'Letter type', label_ar: 'نوع الكتاب', field_type: 'select', options: [
      { value: 'ENROLMENT', label: 'Proof of enrolment', labelAr: 'إثبات انتظام' },
      { value: 'EXPECTED_GRADUATION', label: 'Expected graduation', labelAr: 'تخرج متوقع' },
      { value: 'TRAINING', label: 'Training / internship', labelAr: 'تدريب ميداني' },
    ] },
    { key: 'addressee', label: 'Addressed to', label_ar: 'موجه إلى', field_type: 'text' },
    { key: 'language', label: 'Language', label_ar: 'اللغة', field_type: 'select', options: [
      { value: 'EN', label: 'English', labelAr: 'الإنجليزية' },
      { value: 'AR', label: 'Arabic', labelAr: 'العربية' },
    ] },
    { key: 'notes', label: 'Notes', label_ar: 'ملاحظات', field_type: 'textarea', is_required: false },
  ]);
};
