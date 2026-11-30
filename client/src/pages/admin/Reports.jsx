import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { PageHeader, PageLoader } from '../../components/ui';

const COLORS = { IN_PROGRESS: '#0ea5e9', RETURNED: '#f59e0b', APPROVED: '#10b981', REJECTED: '#ef4444', CANCELLED: '#94a3b8' };

export default function Reports() {
  const { t } = useI18n();
  const [r, setR] = useState(null);
  useEffect(() => { api.get('/admin/reports').then((x) => setR(x.data)); }, []);
  if (!r) return <PageLoader />;
  const maxForm = Math.max(1, ...r.byForm.map((f) => f.total));
  const maxMonth = Math.max(1, ...r.perMonth.map((m) => m.count));
  return (
    <>
      <PageHeader title={t('reports')} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card card-pad"><div className="text-sm text-slate-500">{t('totalRequests')}</div><div className="text-3xl font-semibold">{r.total}</div></div>
        {['APPROVED', 'IN_PROGRESS'].map((s) => <div key={s} className="card card-pad"><div className="text-sm text-slate-500">{t(s)}</div><div className="text-3xl font-semibold">{r.byStatus.find((x) => x.status === s)?.count || 0}</div></div>)}
        <div className="card card-pad"><div className="text-sm text-slate-500">{t('overdue')}</div><div className={`text-3xl font-semibold ${r.overdue ? 'text-red-600' : ''}`}>{r.overdue}</div></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad">
          <h2 className="mb-4">Requests by status</h2>
          <div className="flex h-4 overflow-hidden rounded-full bg-slate-100">
            {r.byStatus.map((s) => <div key={s.status} style={{ width: `${(s.count / Math.max(1, r.total)) * 100}%`, background: COLORS[s.status] }} title={`${t(s.status)}: ${s.count}`} />)}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
            {r.byStatus.map((s) => <li key={s.status} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: COLORS[s.status] }} />{t(s.status)} <span className="ms-auto font-medium">{s.count}</span></li>)}
          </ul>
        </div>
        <div className="card card-pad">
          <h2 className="mb-4">Submitted per month</h2>
          <div className="flex h-40 items-end gap-2">
            {r.perMonth.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-medium">{m.count}</span>
                <div className="w-full rounded-t bg-brand-500" style={{ height: `${(m.count / maxMonth) * 120}px` }} />
                <span className="text-[11px] text-slate-500">{m.month}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card overflow-x-auto lg:col-span-2">
          <h2 className="px-5 pt-5">By form</h2>
          <table className="table mt-3">
            <thead><tr><th>{t('form')}</th><th>Total</th><th>{t('APPROVED')}</th><th>{t('REJECTED')}</th><th>Open</th><th>Avg. time to approve</th></tr></thead>
            <tbody>
              {r.byForm.map((f) => (
                <tr key={f.code}>
                  <td><div className="font-medium">{f.title}</div><div className="mt-1 h-1.5 rounded-full bg-brand-100"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(f.total / maxForm) * 100}%` }} /></div></td>
                  <td>{f.total}</td><td>{f.approved}</td><td>{f.rejected}</td><td>{f.open}</td><td>{f.avg_hours === null ? '—' : `${f.avg_hours} h`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
