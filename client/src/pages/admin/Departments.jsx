import { useEffect, useState } from 'react';
import api, { errorMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Alert, PageHeader, useToast } from '../../components/ui';

export default function Departments() {
  const { t } = useI18n();
  const toast = useToast();
  const [depts, setDepts] = useState([]);
  const [roles, setRoles] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [nd, setNd] = useState({ name: '', nameAr: '', faculty: 'Information Technology' });
  const [nr, setNr] = useState({ name: '', description: '' });
  const [error, setError] = useState('');
  const load = () => { api.get('/admin/departments').then((r) => setDepts(r.data)); api.get('/admin/roles').then((r) => setRoles(r.data)); };
  useEffect(() => { load(); api.get('/admin/users', { params: { type: 'FACULTY' } }).then((r) => setFaculty(r.data)); }, []);
  const wrap = (fn) => async (e) => { e?.preventDefault?.(); setError(''); try { await fn(); toast(t('save')); load(); } catch (err) { setError(errorMessage(err)); } };

  return (
    <>
      <PageHeader title={t('departments')} subtitle="Department heads are used by the “Head of department” workflow rule; roles are used by role-based steps." />
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad">
          <h2 className="mb-3">Departments</h2>
          <ul className="divide-y divide-slate-100">
            {depts.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div><div className="font-medium">{d.name}</div><div className="text-xs text-slate-500" dir="rtl">{d.name_ar}</div></div>
                <select className="input sm:w-56" value={d.head_id || ''} onChange={(e) => wrap(() => api.put(`/admin/departments/${d.id}`, { headId: e.target.value || null }))()}>
                  <option value="">— no head —</option>{faculty.map((f) => <option key={f.id} value={f.id}>{f.title} {f.full_name}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <form onSubmit={wrap(() => api.post('/admin/departments', nd).then(() => setNd({ name: '', nameAr: '', faculty: 'Information Technology' })))} className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <input className="input" placeholder="Name" value={nd.name} onChange={(e) => setNd({ ...nd, name: e.target.value })} required />
            <input className="input" dir="rtl" placeholder="الاسم" value={nd.nameAr} onChange={(e) => setNd({ ...nd, nameAr: e.target.value })} />
            <button className="btn-primary">{t('add')}</button>
          </form>
        </div>
        <div className="card card-pad">
          <h2 className="mb-3">Roles</h2>
          <ul className="divide-y divide-slate-100">{roles.map((r) => <li key={r.id} className="py-2.5"><span className="badge bg-brand-50 text-brand-700">{r.name}</span> <span className="ms-2 text-sm text-slate-600">{r.description}</span></li>)}</ul>
          <form onSubmit={wrap(() => api.post('/admin/roles', nr).then(() => setNr({ name: '', description: '' })))} className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <input className="input" placeholder="ROLE_NAME" value={nr.name} onChange={(e) => setNr({ ...nr, name: e.target.value.toUpperCase().replace(/[^A-Z_]/g, '') })} required />
            <input className="input" placeholder="Description" value={nr.description} onChange={(e) => setNr({ ...nr, description: e.target.value })} />
            <button className="btn-primary">{t('add')}</button>
          </form>
        </div>
      </div>
    </>
  );
}
