import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Alert, PageHeader, PageLoader, useToast } from '../../components/ui';

const TYPES = ['text', 'textarea', 'number', 'date', 'select', 'faculty', 'course', 'courses', 'gpa'];
const newField = () => ({ key: '', label: '', labelAr: '', fieldType: 'text', isRequired: true, options: [], min: '', max: '' });

export default function FormEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [f, setF] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/workflows').then((r) => setWorkflows(r.data));
    if (isNew) setF({ code: '', title: '', titleAr: '', description: '', descriptionAr: '', htmlTemplate: '', needsAttachment: false, workflowId: '', isActive: true, fields: [newField()] });
    else api.get(`/admin/forms/${id}`).then(({ data }) => setF({
      code: data.code, title: data.title, titleAr: data.title_ar, description: data.description || '', descriptionAr: data.description_ar || '',
      htmlTemplate: data.html_template || '', needsAttachment: data.needs_attachment, workflowId: data.workflow_id || '', isActive: true,
      fields: data.fields.map((x) => ({ key: x.key, label: x.label, labelAr: x.label_ar, fieldType: x.field_type, isRequired: x.is_required,
        options: Array.isArray(x.options) ? x.options : [], min: x.options?.min ?? '', max: x.options?.max ?? '' })),
    }));
  }, [id, isNew]);
  if (!f) return <PageLoader />;

  const set = (k, v) => setF({ ...f, [k]: v });
  const setField = (i, k, v) => setF({ ...f, fields: f.fields.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const move = (i, d) => { const arr = [...f.fields]; const [x] = arr.splice(i, 1); arr.splice(i + d, 0, x); set('fields', arr); };
  const save = async () => {
    setError('');
    const body = { ...f, workflowId: f.workflowId || null, fields: f.fields.map(({ min, max, ...x }) => ({
      ...x,
      options: x.fieldType === 'select' ? x.options.filter((o) => o.value)
        : x.fieldType === 'number' && (min !== '' || max !== '') ? { min: min === '' ? null : Number(min), max: max === '' ? null : Number(max) } : null,
    })) };
    try {
      if (isNew) await api.post('/admin/forms', body); else await api.put(`/admin/forms/${id}`, body);
      toast(t('save')); navigate('/admin/forms');
    } catch (e) {
      const d = e.response?.data?.details;
      setError(`${errorMessage(e)}${Array.isArray(d) ? `: ${d.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}` : ''}`);
    }
  };

  return (
    <>
      <PageHeader title={isNew ? 'New form' : `${t('edit')}: ${f.title}`} actions={<><Link to="/admin/forms" className="btn-secondary">{t('cancel')}</Link><button className="btn-primary" onClick={save}>{t('save')}</button></>} />
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      <div className="card card-pad mb-6 grid gap-4 sm:grid-cols-2">
        <div><label className="label">Code</label><input className="input font-mono" value={f.code} disabled={!isNew} onChange={(e) => set('code', e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} placeholder="TRAINING_REQUEST" /></div>
        <div><label className="label">{t('workflows')}</label><select className="input" value={f.workflowId} onChange={(e) => set('workflowId', e.target.value)}><option value="">— none (form stays hidden) —</option>{workflows.map((w) => <option key={w.id} value={w.id}>{w.name} (v{w.version})</option>)}</select></div>
        <div><label className="label">Title (English)</label><input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} /></div>
        <div><label className="label">Title (Arabic)</label><input className="input" dir="rtl" value={f.titleAr} onChange={(e) => set('titleAr', e.target.value)} /></div>
        <div><label className="label">Description (English)</label><textarea className="input" rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
        <div><label className="label">Description (Arabic)</label><textarea className="input" dir="rtl" rows={2} value={f.descriptionAr} onChange={(e) => set('descriptionAr', e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label">Text printed on the final document <span className="font-normal text-slate-400">(optional — use {'{{fieldKey}}'} to insert answers)</span></label><textarea className="input" rows={3} value={f.htmlTemplate} onChange={(e) => set('htmlTemplate', e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.needsAttachment} onChange={(e) => set('needsAttachment', e.target.checked)} /> Supporting document is required</label>
      </div>
      <div className="mb-3 flex items-center justify-between"><h2>Fields</h2><button className="btn-secondary btn-sm" onClick={() => set('fields', [...f.fields, newField()])}>{t('add')}</button></div>
      <div className="space-y-3">
        {f.fields.map((x, i) => (
          <div key={i} className="card card-pad">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-2"><label className="label">Key</label><input className="input font-mono" value={x.key} onChange={(e) => setField(i, 'key', e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))} /></div>
              <div className="sm:col-span-3"><label className="label">Label</label><input className="input" value={x.label} onChange={(e) => setField(i, 'label', e.target.value)} /></div>
              <div className="sm:col-span-3"><label className="label">Arabic label</label><input className="input" dir="rtl" value={x.labelAr} onChange={(e) => setField(i, 'labelAr', e.target.value)} /></div>
              <div className="sm:col-span-2"><label className="label">{t('type')}</label><select className="input" value={x.fieldType} onChange={(e) => setField(i, 'fieldType', e.target.value)}>{TYPES.map((ty) => <option key={ty}>{ty}</option>)}</select></div>
              <div className="flex items-end justify-between gap-1 sm:col-span-2">
                <label className="flex items-center gap-1.5 pb-2 text-sm"><input type="checkbox" checked={x.isRequired} onChange={(e) => setField(i, 'isRequired', e.target.checked)} />{t('required')}</label>
                <div className="flex">
                  <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button className="btn-ghost btn-sm" disabled={i === f.fields.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button className="btn-ghost btn-sm text-red-600" onClick={() => set('fields', f.fields.filter((_, j) => j !== i))}>✕</button>
                </div>
              </div>
            </div>
            {x.fieldType === 'select' && (
              <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
                <div className="text-xs font-medium text-slate-500">Options (value · English · Arabic)</div>
                {x.options.map((o, k) => (
                  <div key={k} className="grid grid-cols-7 gap-2">
                    <input className="input col-span-2 font-mono" value={o.value} onChange={(e) => setField(i, 'options', x.options.map((p, m) => (m === k ? { ...p, value: e.target.value } : p)))} />
                    <input className="input col-span-2" value={o.label} onChange={(e) => setField(i, 'options', x.options.map((p, m) => (m === k ? { ...p, label: e.target.value } : p)))} />
                    <input className="input col-span-2" dir="rtl" value={o.labelAr || ''} onChange={(e) => setField(i, 'options', x.options.map((p, m) => (m === k ? { ...p, labelAr: e.target.value } : p)))} />
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => setField(i, 'options', x.options.filter((_, m) => m !== k))}>✕</button>
                  </div>
                ))}
                <button className="btn-secondary btn-sm" onClick={() => setField(i, 'options', [...x.options, { value: '', label: '', labelAr: '' }])}>{t('add')}</button>
              </div>
            )}
            {x.fieldType === 'number' && (
              <div className="mt-3 grid max-w-sm grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                <div><label className="label">Minimum</label><input type="number" className="input" value={x.min} onChange={(e) => setField(i, 'min', e.target.value)} /></div>
                <div><label className="label">Maximum</label><input type="number" className="input" value={x.max} onChange={(e) => setField(i, 'max', e.target.value)} /></div>
              </div>
            )}
            {x.fieldType === 'course' && <p className="help mt-2">The student picks one course from the course list (search or A to Z list).</p>}
            {x.fieldType === 'courses' && <p className="help mt-2">The student picks one or more courses from the course list.</p>}
            {x.fieldType === 'gpa' && <p className="help mt-2">Filled in automatically from the student&apos;s record. The student cannot change it.</p>}
            {x.fieldType === 'faculty' && <p className="help mt-2">The student picks a faculty member. A workflow step with the “Faculty member chosen in the form” rule and key “{x.key || '…'}” sends the request to that person.</p>}
          </div>
        ))}
      </div>
    </>
  );
}
