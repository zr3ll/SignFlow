import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useI18n } from '../lib/i18n';
import { PageHeader, PageLoader } from '../components/ui';
import RequestsTable from '../components/RequestsTable';

const FILTERS = ['ALL', 'IN_PROGRESS', 'RETURNED', 'APPROVED', 'REJECTED', 'DRAFT', 'CANCELLED'];

export default function MyRequests() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('ALL');
  useEffect(() => { api.get('/requests').then((r) => setRows(r.data)); }, []);
  if (!rows) return <PageLoader />;
  const shown = filter === 'ALL' ? rows : rows.filter((r) => r.status === filter);
  return (
    <>
      <PageHeader title={t('myRequests')} actions={<Link className="btn-primary" to="/new">{t('newRequest')}</Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm ${filter === f ? 'bg-brand-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {f === 'ALL' ? 'All' : t(f)} <span className="opacity-60">{f === 'ALL' ? rows.length : rows.filter((r) => r.status === f).length}</span>
          </button>
        ))}
      </div>
      <div className="card"><RequestsTable rows={shown} /></div>
    </>
  );
}
