import { useEffect, useState } from 'react';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fmtDate } from '../lib/format';
import { Alert, Empty, PageHeader, useToast } from '../components/ui';

export default function Delegations() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [data, setData] = useState({ given: [], received: [] });
  const [faculty, setFaculty] = useState([]);
  const [form, setForm] = useState({ delegateId: '', startDate: today, endDate: today });
  const [error, setError] = useState('');
  const load = () => api.get('/delegations').then((r) => setData(r.data));
  useEffect(() => { load(); api.get('/forms/faculty').then((r) => setFaculty(r.data.filter((f) => f.id !== user.id))); }, [user.id]);

  const create = async (e) => {
    e.preventDefault(); setError('');
    try { await api.post('/delegations', form); toast(t('save')); load(); } catch (err) { setError(errorMessage(err)); }
  };
  const end = async (id) => { await api.delete(`/delegations/${id}`); load(); };
  const isActive = (d) => d.is_active && d.end_date.slice(0, 10) >= today;

  const List = ({ rows, mine }) => (rows.length ? (
    <ul className="divide-y divide-slate-100">
      {rows.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
          <div><div className="font-medium">{d.other_name}</div><div className="text-slate-500">{fmtDate(d.start_date, 'en', false)} → {fmtDate(d.end_date, 'en', false)}</div></div>
          <div className="flex items-center gap-2">
            <span className={`badge ${isActive(d) ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{isActive(d) ? t('active') : t('ended')}</span>
            {mine && isActive(d) && <button className="btn-ghost btn-sm text-red-600" onClick={() => end(d.id)}>{t('end')}</button>}
          </div>
        </li>
      ))}
    </ul>
  ) : <Empty />);

  return (
    <>
      <PageHeader title={t('delegation')} subtitle="Let a colleague approve on your behalf while you are away. Documents will show “signed on behalf of”." />
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={create} className="card card-pad h-fit space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <div><label className="label">{t('delegateTo')}</label>
            <select className="input" value={form.delegateId} onChange={(e) => setForm({ ...form, delegateId: e.target.value })} required>
              <option value="">—</option>{faculty.map((f) => <option key={f.id} value={f.id}>{f.title} {f.full_name}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">{t('from')}</label><input type="date" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required /></div>
            <div><label className="label">{t('to')}</label><input type="date" className="input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required /></div>
          </div>
          <button className="btn-primary w-full">{t('save')}</button>
        </form>
        <div className="space-y-6 lg:col-span-2">
          <div className="card card-pad"><h2 className="mb-1">{t('givenDelegations')}</h2><List rows={data.given} mine /></div>
          <div className="card card-pad"><h2 className="mb-1">{t('receivedDelegations')}</h2><List rows={data.received} /></div>
        </div>
      </div>
    </>
  );
}
