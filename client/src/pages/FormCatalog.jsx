import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useI18n } from '../lib/i18n';
import { PageHeader, PageLoader } from '../components/ui';
import Icon from '../components/Icon';

export default function FormCatalog() {
  const { t, pick } = useI18n();
  const [forms, setForms] = useState(null);
  useEffect(() => { api.get('/forms').then((r) => setForms(r.data)); }, []);
  if (!forms) return <PageLoader />;
  return (
    <>
      <PageHeader title={t('newRequest')} subtitle={t('chooseForm')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {forms.map((f) => (
          <Link key={f.id} to={`/new/${f.id}`} className="card card-pad group flex flex-col gap-3 transition hover:border-brand-300 hover:shadow-md">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon name="file" /></div>
              <div>
                <div className="font-semibold text-slate-900">{pick(f.title, f.title_ar)}</div>
                <div className="text-sm text-slate-500">{pick(f.title_ar, f.title)}</div>
              </div>
            </div>
            <p className="text-sm text-slate-600">{pick(f.description, f.description_ar)}</p>
            <div className="mt-auto">
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{t('approvalChain')}</div>
              <div className="flex flex-wrap items-center gap-1 text-xs text-slate-600">
                {f.steps.map((s, i) => (
                  <span key={i} className="flex items-center gap-1">{i > 0 && <span className="text-slate-300 rtl:rotate-180">→</span>}<span className="rounded bg-slate-100 px-1.5 py-0.5">{s}</span></span>
                ))}
              </div>
            </div>
            <span className="text-sm font-medium text-brand-600 group-hover:underline">{t('start')} →</span>
          </Link>
        ))}
      </div>
    </>
  );
}
