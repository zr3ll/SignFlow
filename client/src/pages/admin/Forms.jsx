import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { PageHeader, PageLoader } from '../../components/ui';

export default function Forms() {
  const { t } = useI18n();
  const [forms, setForms] = useState(null);
  const load = () => api.get('/admin/forms').then((r) => setForms(r.data));
  useEffect(() => { load(); }, []);
  if (!forms) return <PageLoader />;
  return (
    <>
      <PageHeader title={t('forms')} subtitle="Editing a form saves a new version. Requests already submitted keep the version they used." actions={<Link className="btn-primary" to="/admin/forms/new">{t('add')}</Link>} />
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>{t('form')}</th><th>Code</th><th>Version</th><th>{t('workflows')}</th><th>Requests</th><th>{t('status')}</th><th /></tr></thead>
          <tbody>
            {forms.map((f) => (
              <tr key={f.id}>
                <td className="font-medium">{f.title}<div className="text-xs text-slate-400" dir="rtl">{f.title_ar}</div></td>
                <td className="font-mono text-xs">{f.code}</td><td>v{f.version}</td><td className="text-slate-600">{f.workflow_name || '—'}</td><td>{f.requestCount}</td>
                <td><button onClick={() => api.post(`/admin/forms/${f.id}/toggle`).then(load)} className={`badge ${f.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{f.is_active ? 'Published' : 'Hidden'}</button></td>
                <td className="text-end"><Link className="btn-ghost btn-sm" to={`/admin/forms/${f.id}`}>{t('edit')}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
