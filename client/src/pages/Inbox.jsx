import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useI18n } from '../lib/i18n';
import { fmtDate, timeAgo } from '../lib/format';
import { Empty, PageHeader, PageLoader, StatusBadge } from '../components/ui';

export default function Inbox() {
  const { t, pick } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState('pending');
  const [pending, setPending] = useState(null);
  const [history, setHistory] = useState([]);
  const [q, setQ] = useState('');
  useEffect(() => {
    api.get('/inbox').then((r) => setPending(r.data));
    api.get('/inbox/history').then((r) => setHistory(r.data));
  }, []);
  if (!pending) return <PageLoader />;
  const match = (r) => !q || `${r.reference_no} ${r.student_name} ${r.form_title}`.toLowerCase().includes(q.toLowerCase());

  return (
    <>
      <PageHeader title={t('inbox')} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          {[['pending', `${t('pending')} (${pending.length})`], ['history', t('decided')]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-4 py-1.5 text-sm ${tab === k ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}>{l}</button>
          ))}
        </div>
        <input className="input sm:max-w-xs" placeholder={`${t('search')}…`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card overflow-x-auto">
        {tab === 'pending' ? (
          pending.filter(match).length ? (
            <table className="table">
              <thead><tr><th>{t('reference')}</th><th>{t('form')}</th><th>{t('student')}</th><th>{t('step')}</th><th>{t('waitingFor')}</th></tr></thead>
              <tbody>
                {pending.filter(match).map((r) => (
                  <tr key={r.id} className="cursor-pointer" onClick={() => navigate(`/inbox/${r.id}`)}>
                    <td className="font-mono text-xs">{r.reference_no}</td>
                    <td className="font-medium">{pick(r.form_title, r.form_title_ar)}{r.delegated && <span className="badge ms-2 bg-violet-100 text-violet-700">{t('delegated')}</span>}</td>
                    <td>{r.student_name}<div className="text-xs text-slate-400">{r.student_no}</div></td>
                    <td>{r.current_step}</td>
                    <td className="whitespace-nowrap">{timeAgo(r.step_started_at, t)}{r.overdue && <span className="badge ms-2 bg-red-100 text-red-700">{t('overdue')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />
        ) : history.filter(match).length ? (
          <table className="table">
            <thead><tr><th>{t('reference')}</th><th>{t('form')}</th><th>{t('student')}</th><th>{t('actions')}</th><th>{t('status')}</th><th>{t('date')}</th></tr></thead>
            <tbody>
              {history.filter(match).map((h) => (
                <tr key={h.id} className="cursor-pointer" onClick={() => navigate(`/requests/${h.request_id}`)}>
                  <td className="font-mono text-xs">{h.reference_no}</td><td>{h.form_title}</td><td>{h.student_name}</td>
                  <td><StatusBadge status={h.action} /></td><td><StatusBadge status={h.status} /></td><td className="whitespace-nowrap text-slate-500">{fmtDate(h.acted_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty />}
      </div>
    </>
  );
}
