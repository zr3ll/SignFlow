import { useEffect, useState } from 'react';
import api, { openFile } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { fmtDate } from '../../lib/format';
import { Alert, Empty, PageHeader, PageLoader } from '../../components/ui';

export default function AuditLog() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [chain, setChain] = useState(null);
  const [f, setF] = useState({ action: '', user: '', reference: '', from: '', to: '' });
  const load = () => api.get('/admin/audit', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }).then((r) => setData(r.data));
  useEffect(() => { load(); api.get('/admin/audit/verify').then((r) => setChain(r.data)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <PageHeader title={t('auditTrail')} subtitle="Every action is recorded. Each entry contains the hash of the previous one, so any change to the log is detected."
        actions={<button className="btn-secondary" onClick={() => openFile('/admin/audit/export', true, 'signflow-audit-log.csv')}>Export CSV</button>} />
      {chain && <div className="mb-4">{chain.valid ? <Alert tone="success">Integrity check passed: all {chain.total} entries are unchanged.</Alert> : <Alert tone="error">Tamper warning: the chain breaks at entry #{chain.brokenAt}.</Alert>}</div>}
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <select className="input sm:col-span-2" value={f.action} onChange={set('action')}><option value="">All actions</option>{data?.actions.map((a) => <option key={a}>{a}</option>)}</select>
        <input className="input" placeholder="User" value={f.user} onChange={set('user')} />
        <input className="input" placeholder={t('reference')} value={f.reference} onChange={set('reference')} />
        <input type="date" className="input" value={f.from} onChange={set('from')} />
        <input type="date" className="input" value={f.to} onChange={set('to')} />
        <button className="btn-primary sm:col-span-6 sm:justify-self-end">{t('search')}</button>
      </form>
      {!data ? <PageLoader /> : (
        <div className="card overflow-x-auto">
          {data.items.length ? (
            <table className="table">
              <thead><tr><th>#</th><th>{t('date')}</th><th>User</th><th>Action</th><th>{t('reference')}</th><th>Details</th><th>Hash</th></tr></thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td className="text-slate-400">{a.id}</td>
                    <td className="whitespace-nowrap text-slate-600">{fmtDate(a.created_at)}</td>
                    <td>{a.user_name || <span className="text-slate-400">public</span>}</td>
                    <td><span className="badge bg-slate-100 font-mono text-slate-700">{a.action}</span></td>
                    <td className="font-mono text-xs">{a.reference_no || ''}</td>
                    <td className="max-w-xs truncate text-xs text-slate-500" title={JSON.stringify(a.details)}>{a.details ? JSON.stringify(a.details) : ''}</td>
                    <td className="font-mono text-xs text-slate-400">{a.hash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </div>
      )}
    </>
  );
}
