import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorDetails, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fileSize } from '../lib/format';
import { Alert, PageHeader, PageLoader, Spinner, useToast } from '../components/ui';
import FormFieldInput from '../components/FormFieldInput';
import Icon from '../components/Icon';

export default function RequestForm({ edit }) {
  const { formId, id } = useParams();
  const { t, pick } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [request, setRequest] = useState(null);
  const [values, setValues] = useState({});
  const [faculty, setFaculty] = useState([]);
  const [courses, setCourses] = useState([]);
  const [files, setFiles] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setFaculty((await api.get('/forms/faculty')).data);
      setCourses((await api.get('/forms/courses')).data);
      if (edit) {
        const r = (await api.get(`/requests/${id}`)).data;
        setRequest(r);
        setForm({ ...r.form, fields: r.fields, steps: r.steps });
        setValues(r.form_data || {});
      } else {
        const f = (await api.get(`/forms/${formId}`)).data;
        setForm(f);
        const pre = {};
        f.fields.forEach((fl) => {
          if (fl.key === 'instructor' && user.profile?.advisor_id) pre.instructor = '';
        });
        setValues(pre);
      }
    })().catch((e) => setError(errorMessage(e)));
  }, [edit, id, formId, user]);

  if (error && !form) return <Alert tone="error">{error}</Alert>;
  if (!form) return <PageLoader />;

  const existing = (request?.attachments || []).filter((a) => !removed.includes(a.id));

  const save = async (submit) => {
    setBusy(true); setError(''); setErrors({});
    const fd = new FormData();
    fd.append('formData', JSON.stringify(values));
    fd.append('submit', String(submit));
    files.forEach((f) => fd.append('files', f));
    try {
      let target;
      if (edit) {
        if (removed.length) fd.append('removeAttachments', removed.join(','));
        target = (await api.put(`/requests/${id}`, fd)).data;
      } else {
        fd.append('formId', form.id);
        target = (await api.post('/requests', fd)).data;
      }
      toast(submit ? t('submittedOk') : t('draftSaved'));
      navigate(`/requests/${target.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setErrors(errorDetails(e));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setBusy(false); }
  };

  const onFiles = (list) => {
    const ok = [...list].filter((f) => ['application/pdf', 'image/jpeg', 'image/png'].includes(f.type) && f.size <= 5 * 1024 * 1024);
    if (ok.length < list.length) toast('Some files were skipped (only PDF, JPG, PNG up to 5 MB).', 'error');
    setFiles((x) => [...x, ...ok].slice(0, 5));
  };

  return (
    <>
      <PageHeader title={pick(form.title, form.title_ar)} subtitle={pick(form.description, form.description_ar)}
        actions={<Link to={edit ? `/requests/${id}` : '/new'} className="btn-secondary">{t('back')}</Link>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {error && <Alert tone="error">{error}</Alert>}
          {request?.status === 'RETURNED' && (
            <Alert tone="warning">
              {t('returnedNotice')}
              {request.approvals.filter((a) => a.action === 'RETURN').slice(-1).map((a) => <p key={a.id} className="mt-1 font-medium">“{a.comment}” — {a.approver_name}</p>)}
            </Alert>
          )}
          <div className="card card-pad space-y-4">
            {form.fields.map((f) => (
              <FormFieldInput key={f.key} field={f} faculty={faculty} courses={courses} gpa={user.profile?.gpa} value={values[f.key]} error={errors[f.key]}
                onChange={(v) => setValues((x) => ({ ...x, [f.key]: v }))} />
            ))}
          </div>
          <div className="card card-pad">
            <div className="mb-1 flex items-center gap-2 font-medium text-slate-800"><Icon name="clip" className="h-4 w-4" />{t('attachments')} {form.needs_attachment && <span className="text-xs text-red-500">({t('required')})</span>}</div>
            <p className="help mb-3">{t('attachHint')}</p>
            <label className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-sm text-slate-500 hover:border-brand-300 hover:bg-brand-50/40 ${errors.files ? 'border-red-300' : 'border-slate-300'}`}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
              <Icon name="download" className="mb-1 h-6 w-6 rotate-180" />
              <span>Drop files here or <span className="text-brand-600 underline">browse</span></span>
              <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
            </label>
            <ul className="mt-3 space-y-2">
              {existing.map((a) => (
                <li key={a.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="truncate">{a.file_name} <span className="text-slate-400">· {fileSize(a.size)}</span></span>
                  <button className="btn-ghost btn-sm text-red-600" onClick={() => setRemoved((x) => [...x, a.id])}>{t('remove')}</button>
                </li>
              ))}
              {files.map((f, i) => (
                <li key={i} className="flex items-center justify-between rounded-lg bg-brand-50 px-3 py-2 text-sm">
                  <span className="truncate">{f.name} <span className="text-slate-400">· {fileSize(f.size)}</span></span>
                  <button className="btn-ghost btn-sm text-red-600" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>{t('remove')}</button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {(!edit || request?.status === 'DRAFT') && <button className="btn-secondary" disabled={busy} onClick={() => save(false)}>{t('saveDraft')}</button>}
            <button className="btn-primary" disabled={busy} onClick={() => save(true)}>{busy && <Spinner />}{request?.status === 'RETURNED' ? t('resubmit') : t('submitRequest')}</button>
          </div>
        </div>
        <aside className="card card-pad h-fit">
          <h2 className="mb-3">{t('approvalChain')}</h2>
          <ol className="space-y-3">
            {form.steps.map((s, i) => (
              <li key={s.id} className="flex items-center gap-3 text-sm">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
                <span className="text-slate-700">{s.step_name}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}
