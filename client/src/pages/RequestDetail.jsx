import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage, openFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fileSize, fmtDate } from '../lib/format';
import { Alert, Modal, PageLoader, Spinner, StatusBadge, useToast } from '../components/ui';
import { History, StepProgress } from '../components/Progress';
import OtpInput from '../components/OtpInput';
import Icon from '../components/Icon';

function displayValue(field, value, r, pick) {
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  if (value === undefined || value === null || value === '') return '—';
  if (field.field_type === 'select') {
    const o = (field.options || []).find((x) => String(x.value) === String(value));
    return o ? pick(o.label, o.labelAr) : value;
  }
  if (field.field_type === 'faculty') {
    const u = r.facultyNames?.[value];
    return u ? `${u.title ? `${u.title} ` : ''}${u.full_name}` : value;
  }
  if (field.field_type === 'date') return fmtDate(value, 'en', false);
  return String(value);
}

export default function RequestDetail({ fromInbox }) {
  const { id } = useParams();
  const { t, pick } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // approve | reject | return | cancel
  const [comment, setComment] = useState('');
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(() => api.get(`/requests/${id}`).then((x) => setR(x.data)).catch((e) => setError(errorMessage(e))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!r) return <PageLoader />;

  const openModal = (m) => { setModal(m); setComment(''); setCode(''); setOtpSent(false); setDevOtp(''); setModalError(''); };
  const sendOtp = async () => {
    setBusy(true); setModalError('');
    try {
      const { data } = await api.post(`/requests/${id}/otp`);
      setOtpSent(true); setDevOtp(data.devOtp || '');
    } catch (e) { setModalError(errorMessage(e)); } finally { setBusy(false); }
  };
  const act = async () => {
    setBusy(true); setModalError('');
    try {
      if (modal === 'approve') await api.post(`/requests/${id}/approve`, { code, comment });
      if (modal === 'reject') await api.post(`/requests/${id}/reject`, { comment });
      if (modal === 'return') await api.post(`/requests/${id}/return`, { comment });
      if (modal === 'cancel') await api.post(`/requests/${id}/cancel`);
      toast(modal === 'cancel' ? t('CANCELLED') : t('decisionSaved'));
      setModal(null);
      if (fromInbox && modal !== 'cancel') navigate('/inbox');
      else load();
    } catch (e) { setModalError(errorMessage(e)); } finally { setBusy(false); }
  };

  const canEdit = r.isOwner && ['DRAFT', 'RETURNED'].includes(r.status);
  const canCancel = r.isOwner && (['DRAFT', 'RETURNED'].includes(r.status) || (r.status === 'IN_PROGRESS' && !r.approvals.some((a) => a.action === 'APPROVE')));
  const pdfName = `${r.reference_no}.pdf`;

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link to={fromInbox ? '/inbox' : r.isOwner ? '/requests' : '/'} className="text-sm text-slate-500 hover:underline">← {t('back')}</Link>
          <h1 className="mt-1">{pick(r.form.title, r.form.title_ar)}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <span className="font-mono">{r.reference_no}</span><StatusBadge status={r.status} /><span>{fmtDate(r.submitted_at || r.created_at)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <Link to={`/requests/${r.id}/edit`} className="btn-primary"><Icon name="pen" className="h-4 w-4" />{r.status === 'RETURNED' ? `${t('edit')} & ${t('resubmit')}` : t('edit')}</Link>}
          {canCancel && <button className="btn-secondary" onClick={() => openModal('cancel')}>{t('cancelRequest')}</button>}
          {r.status === 'APPROVED' && (
            <>
              <button className="btn-secondary" onClick={() => openFile(`/requests/${r.id}/document`)}><Icon name="file" className="h-4 w-4" />{t('openPdf')}</button>
              <button className="btn-primary" onClick={() => openFile(`/requests/${r.id}/document?download=1`, true, pdfName)}><Icon name="download" className="h-4 w-4" />{t('downloadPdf')}</button>
            </>
          )}
        </div>
      </div>

      {r.status === 'APPROVED' && r.isOwner && <div className="mb-6"><Alert tone="success">{t('approvedNotice')}</Alert></div>}
      {r.status === 'RETURNED' && r.isOwner && <div className="mb-6"><Alert tone="warning">{t('returnedNotice')}</Alert></div>}
      {r.status === 'REJECTED' && <div className="mb-6"><Alert tone="error">{t('rejectedNotice')}</Alert></div>}

      {r.canAct && (
        <div className="card mb-6 border-sky-200 bg-sky-50/60 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-sky-900">
              <div className="font-semibold">{t('needsAction')}</div>
              {r.actingOnBehalfOf && <div>{t('delegated')} — {t('onBehalfOf', { name: r.currentApprover?.full_name || '' })}</div>}
              {!user.hasSignature && <div className="text-amber-700">{t('noSignature')} <Link to="/signature" className="underline">{t('mySignature')}</Link></div>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-success" onClick={() => openModal('approve')}><Icon name="check" className="h-4 w-4" />{t('approveSign')}</button>
              <button className="btn-warning" onClick={() => openModal('return')}><Icon name="undo" className="h-4 w-4" />{t('returnForCorrection')}</button>
              <button className="btn-danger" onClick={() => openModal('reject')}><Icon name="x" className="h-4 w-4" />{t('reject')}</button>
            </div>
          </div>
        </div>
      )}

      <div className="card card-pad mb-6">
        <h2 className="mb-5">{t('progress')}</h2>
        <StepProgress steps={r.steps} approvals={r.approvals} request={r} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card">
            <h2 className="px-5 pt-5">{t('details')}</h2>
            <dl className="divide-y divide-slate-100 px-5 py-3">
              {r.fields.map((f) => (
                <div key={f.key} className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-sm text-slate-500">{pick(f.label, f.label_ar)}</dt>
                  <dd className="whitespace-pre-wrap text-sm text-slate-900 sm:col-span-2">{displayValue(f, r.form_data?.[f.key], r, pick)}</dd>
                </div>
              ))}
            </dl>
          </div>
          {r.attachments.length > 0 && (
            <div className="card card-pad">
              <h2 className="mb-3">{t('attachments')}</h2>
              <ul className="space-y-2">
                {r.attachments.map((a) => (
                  <li key={a.id}>
                    <button className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-start text-sm hover:bg-brand-50" onClick={() => openFile(`/requests/${r.id}/attachments/${a.id}`)}>
                      <span className="flex items-center gap-2 truncate"><Icon name="clip" className="h-4 w-4 text-slate-400" />{a.file_name}</span>
                      <span className="text-xs text-slate-400">{fileSize(a.size)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="space-y-6">
          {!r.isOwner && (
            <div className="card card-pad">
              <h2 className="mb-3">{t('student')}</h2>
              <div className="space-y-1 text-sm">
                <div className="font-medium text-slate-900">{r.student.full_name}</div>
                <div className="text-slate-500">{r.student.profile?.student_no} · {r.student.profile?.major}</div>
                <div className="text-slate-500">GPA {r.student.profile?.gpa ?? '—'} · Year {r.student.profile?.academic_year}</div>
                <div className="text-slate-500">{r.student.email}</div>
              </div>
            </div>
          )}
          {r.document && (
            <div className="card card-pad">
              <h2 className="mb-2">{t('verificationCode')}</h2>
              <div className="break-all font-mono text-sm text-slate-700">{r.document.verification_code}</div>
              <Link className="mt-2 inline-block text-sm text-brand-600 hover:underline" to={`/check/${r.document.verification_code}`}>{t('verifyDocument')} →</Link>
            </div>
          )}
          <div className="card card-pad">
            <h2 className="mb-4">{t('history')}</h2>
            <History approvals={r.approvals} request={r} />
          </div>
        </div>
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)}
        title={{ approve: t('signConfirm'), reject: t('reject'), return: t('returnForCorrection'), cancel: t('cancelRequest') }[modal]}
        footer={(
          <>
            <button className="btn-secondary" onClick={() => setModal(null)}>{t('close')}</button>
            {modal === 'approve' && !otpSent && <button className="btn-primary" disabled={busy} onClick={sendOtp}>{busy && <Spinner />}Send code</button>}
            {modal === 'approve' && otpSent && <button className="btn-success" disabled={busy || code.length !== 6} onClick={act}>{busy && <Spinner />}{t('approveSign')}</button>}
            {modal === 'reject' && <button className="btn-danger" disabled={busy || !comment.trim()} onClick={act}>{t('reject')}</button>}
            {modal === 'return' && <button className="btn-warning" disabled={busy || !comment.trim()} onClick={act}>{t('returnForCorrection')}</button>}
            {modal === 'cancel' && <button className="btn-danger" disabled={busy} onClick={act}>{t('cancelRequest')}</button>}
          </>
        )}>
        <div className="space-y-4">
          {modalError && <Alert tone="error">{modalError}</Alert>}
          {modal === 'cancel' && <p className="text-sm text-slate-600">{t('cancelConfirm')}</p>}
          {(modal === 'reject' || modal === 'return') && (
            <div><label className="label">{t('comment')} <span className="text-red-500">*</span></label>
              <textarea className="input" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('reasonRequired')} autoFocus /></div>
          )}
          {modal === 'approve' && (
            <>
              <div><label className="label">{t('comment')} <span className="text-xs font-normal text-slate-400">({t('optional')})</span></label>
                <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} disabled={otpSent} /></div>
              {otpSent && (
                <>
                  <p className="text-sm text-slate-600">{t('signHint')}</p>
                  {devOtp && <Alert tone="info">{t('devCode', { code: devOtp })}</Alert>}
                  <OtpInput value={code} onChange={setCode} autoFocus />
                </>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
