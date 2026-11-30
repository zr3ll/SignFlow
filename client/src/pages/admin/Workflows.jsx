import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { PageHeader, PageLoader } from '../../components/ui';

export default function Workflows() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get('/admin/workflows').then((r) => setRows(r.data)); }, []);
  if (!rows) return <PageLoader />;
  return (
    <>
      <PageHeader title={t('workflows')} subtitle="Each workflow is an ordered list of approval steps. Drag steps to reorder them in the builder." actions={<Link className="btn-primary" to="/admin/workflows/new">{t('add')}</Link>} />
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((w) => (
          <Link key={w.id} to={`/admin/workflows/${w.id}`} className="card card-pad transition hover:border-brand-300 hover:shadow-md">
            <div className="flex items-start justify-between"><div className="font-semibold">{w.name}</div><span className="badge bg-slate-100 text-slate-600">v{w.version}</span></div>
            <div className="mt-3 flex flex-wrap items-center gap-1 text-xs">
              {w.steps.map((s, i) => <span key={s.id} className="flex items-center gap-1">{i > 0 && <span className="text-slate-300 rtl:rotate-180">→</span>}<span className="rounded bg-brand-50 px-1.5 py-0.5 text-brand-700">{s.step_name}</span></span>)}
            </div>
            <div className="mt-3 text-xs text-slate-500">Used by: {w.forms.map((f) => f.title).join(', ') || '—'}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
