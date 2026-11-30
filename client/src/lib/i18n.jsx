import { createContext, useContext, useEffect, useState } from 'react';

const en = {
  appName: 'SignFlow',
  tagline: 'University requests, approved and signed online',
  // nav
  dashboard: 'Dashboard', newRequest: 'New request', myRequests: 'My requests', inbox: 'Inbox', mySignature: 'My signature',
  delegation: 'Delegation', notifications: 'Notifications', profile: 'Profile', logout: 'Log out', administration: 'Administration',
  users: 'Users', departments: 'Departments & roles', forms: 'Forms', workflows: 'Workflows', auditTrail: 'Audit trail', reports: 'Reports',
  allRequests: 'All requests', verifyDocument: 'Verify a document',
  // status
  DRAFT: 'Draft', IN_PROGRESS: 'In progress', RETURNED: 'Returned', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
  APPROVE: 'Approved', REJECT: 'Rejected', RETURN: 'Returned for correction',
  // common
  save: 'Save', cancel: 'Cancel', submit: 'Submit', close: 'Close', edit: 'Edit', back: 'Back', search: 'Search', loading: 'Loading…',
  view: 'View', download: 'Download', print: 'Print', yes: 'Yes', no: 'No', optional: 'optional', create: 'Create', add: 'Add', remove: 'Remove',
  reference: 'Reference', form: 'Form', status: 'Status', submitted: 'Submitted', currentStep: 'Current step', student: 'Student', date: 'Date',
  actions: 'Actions', comment: 'Comment', waitingFor: 'Waiting for', step: 'Step', name: 'Name', email: 'E-mail', role: 'Role', type: 'Type',
  justNow: 'just now', minutesAgo: '{n} min ago', hoursAgo: '{n} h ago', daysAgo: '{n} days ago', noData: 'Nothing here yet.',
  // login
  login: 'Log in', password: 'Password', loginTitle: 'Log in to SignFlow', loginHint: 'Use your university e-mail and password.',
  otpTitle: 'Enter the verification code', otpSent: 'We sent a 6-digit code to {email}.', verify: 'Verify', resend: 'Send a new code',
  devCode: 'Development mode: your code is {code}', forgot: 'Forgot your password?', sendReset: 'Send reset link', newPassword: 'New password',
  resetDone: 'Password changed. You can log in now.', demoAccounts: 'Demo accounts (password: Password123!)',
  // student
  hello: 'Hello, {name}', chooseForm: 'Choose the request you need', approvalChain: 'Approval chain', start: 'Start',
  attachments: 'Attachments', attachHint: 'PDF, JPG or PNG, up to 5 MB each', required: 'required', saveDraft: 'Save as draft',
  submitRequest: 'Submit request', submittedOk: 'Your request was submitted.', draftSaved: 'Draft saved.', resubmit: 'Resubmit',
  cancelRequest: 'Cancel request', cancelConfirm: 'Cancel this request? This cannot be undone.', downloadPdf: 'Download signed PDF', openPdf: 'Open PDF',
  returnedNotice: 'This request was returned to you for correction. Edit it and resubmit.', approvedNotice: 'Fully approved. Your signed document is ready.',
  rejectedNotice: 'This request was rejected.', history: 'History', details: 'Request details', progress: 'Progress', verificationCode: 'Verification code',
  totalRequests: 'Total requests', inProgress: 'In progress', approved: 'Approved', needsAction: 'Needs your action',
  // approver
  pending: 'Pending', decided: 'Decided by me', approveSign: 'Approve & sign', reject: 'Reject', returnForCorrection: 'Return for correction',
  signConfirm: 'Confirm your signature', signHint: 'Enter the code we sent to your e-mail to apply your signature.', onBehalfOf: 'on behalf of {name}',
  overdue: 'Overdue', reasonRequired: 'Please write a reason (the student will see it).', delegated: 'Delegated',
  noSignature: 'You have no signature yet. Create one before approving.', decisionSaved: 'Decision saved.',
  // signature
  drawSignature: 'Draw your signature', uploadSignature: 'Or upload a PNG image', clear: 'Clear', currentSignature: 'Current signature',
  saveSignature: 'Save signature', signatureSaved: 'Signature saved.', signatureNote: 'Your signature is stored securely and is only applied after you confirm a one-time code.',
  // delegation
  delegateTo: 'Delegate to', from: 'From', to: 'To', givenDelegations: 'Delegations I gave', receivedDelegations: 'Delegations I received', end: 'End',
  active: 'Active', ended: 'Ended',
  // verify
  verifyTitle: 'Document verification', validDoc: 'Authentic document', invalidDoc: 'Document not found — it may be forged',
  issuedTo: 'Issued to', issuedOn: 'Issued on', signedBy: 'Signed by', checkFile: 'Check a PDF file',
  checkFileHint: 'Upload the PDF to confirm it has not been changed since it was issued.', fileMatches: 'The file is identical to the issued document.',
  fileModified: 'Warning: this file has been modified.', enterCode: 'Enter the verification code printed under the QR code',
  // profile
  changePassword: 'Change password', currentPassword: 'Current password', passwordChanged: 'Password changed.',
};

const ar = {
  appName: 'SignFlow', tagline: 'الطلبات الجامعية، تُعتمد وتُوقّع إلكترونياً',
  dashboard: 'الرئيسية', newRequest: 'طلب جديد', myRequests: 'طلباتي', inbox: 'صندوق الوارد', mySignature: 'توقيعي',
  delegation: 'التفويض', notifications: 'الإشعارات', profile: 'الملف الشخصي', logout: 'تسجيل الخروج', administration: 'الإدارة',
  users: 'المستخدمون', departments: 'الأقسام والأدوار', forms: 'النماذج', workflows: 'مسارات الاعتماد', auditTrail: 'سجل التدقيق', reports: 'التقارير',
  allRequests: 'كل الطلبات', verifyDocument: 'التحقق من وثيقة',
  DRAFT: 'مسودة', IN_PROGRESS: 'قيد المعالجة', RETURNED: 'معاد للتعديل', APPROVED: 'معتمد', REJECTED: 'مرفوض', CANCELLED: 'ملغى',
  APPROVE: 'تمت الموافقة', REJECT: 'مرفوض', RETURN: 'أعيد للتعديل',
  save: 'حفظ', cancel: 'إلغاء', submit: 'إرسال', close: 'إغلاق', edit: 'تعديل', back: 'رجوع', search: 'بحث', loading: 'جارٍ التحميل…',
  view: 'عرض', download: 'تنزيل', print: 'طباعة', yes: 'نعم', no: 'لا', optional: 'اختياري', create: 'إنشاء', add: 'إضافة', remove: 'حذف',
  reference: 'الرقم المرجعي', form: 'النموذج', status: 'الحالة', submitted: 'تاريخ الإرسال', currentStep: 'المرحلة الحالية', student: 'الطالب', date: 'التاريخ',
  actions: 'إجراءات', comment: 'ملاحظة', waitingFor: 'بانتظار', step: 'المرحلة', name: 'الاسم', email: 'البريد الإلكتروني', role: 'الدور', type: 'النوع',
  justNow: 'الآن', minutesAgo: 'قبل {n} دقيقة', hoursAgo: 'قبل {n} ساعة', daysAgo: 'قبل {n} يوم', noData: 'لا يوجد شيء بعد.',
  login: 'تسجيل الدخول', password: 'كلمة المرور', loginTitle: 'تسجيل الدخول إلى SignFlow', loginHint: 'استخدم بريدك الجامعي وكلمة المرور.',
  otpTitle: 'أدخل رمز التحقق', otpSent: 'أرسلنا رمزاً من 6 أرقام إلى {email}.', verify: 'تحقق', resend: 'إرسال رمز جديد',
  devCode: 'وضع التطوير: الرمز هو {code}', forgot: 'نسيت كلمة المرور؟', sendReset: 'إرسال رابط الاستعادة', newPassword: 'كلمة المرور الجديدة',
  resetDone: 'تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.', demoAccounts: 'حسابات تجريبية (كلمة المرور: Password123!)',
  hello: 'مرحباً، {name}', chooseForm: 'اختر الطلب الذي تحتاجه', approvalChain: 'مسار الاعتماد', start: 'ابدأ',
  attachments: 'المرفقات', attachHint: 'PDF أو JPG أو PNG، حتى 5 ميغابايت لكل ملف', required: 'مطلوب', saveDraft: 'حفظ كمسودة',
  submitRequest: 'إرسال الطلب', submittedOk: 'تم إرسال طلبك.', draftSaved: 'تم حفظ المسودة.', resubmit: 'إعادة الإرسال',
  cancelRequest: 'إلغاء الطلب', cancelConfirm: 'هل تريد إلغاء هذا الطلب؟ لا يمكن التراجع.', downloadPdf: 'تنزيل الوثيقة الموقعة', openPdf: 'فتح الوثيقة',
  returnedNotice: 'أعيد هذا الطلب إليك للتعديل. عدّله ثم أعد إرساله.', approvedNotice: 'تم اعتماد الطلب بالكامل. الوثيقة الموقعة جاهزة.',
  rejectedNotice: 'تم رفض هذا الطلب.', history: 'السجل', details: 'تفاصيل الطلب', progress: 'سير الطلب', verificationCode: 'رمز التحقق',
  totalRequests: 'مجموع الطلبات', inProgress: 'قيد المعالجة', approved: 'معتمدة', needsAction: 'بحاجة لإجراء منك',
  pending: 'بانتظار القرار', decided: 'قراراتي', approveSign: 'موافقة وتوقيع', reject: 'رفض', returnForCorrection: 'إعادة للتعديل',
  signConfirm: 'تأكيد التوقيع', signHint: 'أدخل الرمز المرسل إلى بريدك لتطبيق توقيعك.', onBehalfOf: 'نيابة عن {name}',
  overdue: 'متأخر', reasonRequired: 'يرجى كتابة السبب (سيظهر للطالب).', delegated: 'مفوض',
  noSignature: 'لا يوجد لديك توقيع بعد. أنشئ توقيعك قبل الموافقة.', decisionSaved: 'تم حفظ القرار.',
  drawSignature: 'ارسم توقيعك', uploadSignature: 'أو ارفع صورة PNG', clear: 'مسح', currentSignature: 'التوقيع الحالي',
  saveSignature: 'حفظ التوقيع', signatureSaved: 'تم حفظ التوقيع.', signatureNote: 'يُحفظ توقيعك بشكل آمن ولا يُطبّق إلا بعد تأكيدك برمز لمرة واحدة.',
  delegateTo: 'التفويض إلى', from: 'من', to: 'إلى', givenDelegations: 'التفويضات التي منحتها', receivedDelegations: 'التفويضات الممنوحة لي', end: 'إنهاء',
  active: 'فعّال', ended: 'منتهٍ',
  verifyTitle: 'التحقق من الوثيقة', validDoc: 'وثيقة أصلية', invalidDoc: 'الوثيقة غير موجودة — قد تكون مزورة',
  issuedTo: 'صادرة إلى', issuedOn: 'تاريخ الإصدار', signedBy: 'الموقعون', checkFile: 'فحص ملف PDF',
  checkFileHint: 'ارفع الملف للتأكد من أنه لم يتغير منذ إصداره.', fileMatches: 'الملف مطابق للوثيقة الصادرة.',
  fileModified: 'تحذير: تم تعديل هذا الملف.', enterCode: 'أدخل رمز التحقق المطبوع أسفل رمز QR',
  changePassword: 'تغيير كلمة المرور', currentPassword: 'كلمة المرور الحالية', passwordChanged: 'تم تغيير كلمة المرور.',
};

const dict = { en, ar };
const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('sf_lang') || 'en'; } catch { return 'en'; }
  });
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('sf_lang', lang); } catch { /* ignore */ }
  }, [lang]);
  const t = (key, vars) => {
    let s = dict[lang][key] ?? en[key] ?? key;
    if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replace(`{${k}}`, v); });
    return s;
  };
  /** Picks the Arabic or English version of a database value. */
  const pick = (enVal, arVal) => (lang === 'ar' && arVal ? arVal : enVal);
  return <I18nContext.Provider value={{ lang, setLang, t, pick }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
