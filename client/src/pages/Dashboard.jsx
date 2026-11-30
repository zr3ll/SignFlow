import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { Alert, PageHeader, PageLoader } from '../components/ui';
import RequestsTable from '../components/RequestsTable';
import Icon from '../components/Icon';

function Stat({ label, value, tone = 'text-slate-900', icon }) {
  return (
    <div className="card card-pad flex items-center gap-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon name={icon} /></div>
      <div><div className={`text-2xl font-semibold ${tone}`}>{value}</div><div className="text-sm text-slate-500">{label}</div></div>
    </div>
  );
}

export default function Dashboard() {
  const { user, isStudent, isAdmin } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      if (isStudent) setData({ mine: (await api.get('/requests')).data });
      else {
        const [inbox, history] = await Promise.all([api.get('/inbox'), api.get('/inbox/history')]);
        const report = isAdmin ? (await api.get('/admin/reports')).data : null;
        setData({ inbox: inbox.data, history: history.data, report });
      }
    })().catch(() => setData({ mine: [], inbox: [], history: [] }));
  }, [isStudent, isAdmin]);

  if (!data) return <PageLoader />;
  const first = user.full_name.split(' ')[0];

  if (isStudent) {
    const mine = data.mine;
    const count = (s) => mine.filter((r) => s.includes(r.status)).length;
    const returned = mine.filter((r) => r.status === 'RETURNED');
    return (
      <>
        <PageHeader title={t('hello', { name: first })} subtitle={`${user.profile?.student_no || ''} · ${user.profile?.major || ''}`}
          actions={<Link to="/new" className="btn-primary"><Icon name="plus" className="h-4 w-4" />{t('newRequest')}</Link>} />
        {returned.length > 0 && <div className="mb-6"><Alert tone="warning">{t('returnedNotice')} {returned.map((r) => <Link key={r.id} className="ms-2 font-medium underline" to={`/requests/${r.id}`}>{r.reference_no}</Link>)}</Alert></div>}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat icon="list" label={t('totalRequests')} value={mine.filter((r) => r.status !== 'DRAFT').length} />
          <Stat icon="clock" label={t('inProgress')} value={count(['IN_PROGRESS'])} tone="text-sky-700" />
          <Stat icon="check" label={t('approved')} value={count(['APPROVED'])} tone="text-emerald-700" />
          <Stat icon="undo" label={t('needsAction')} value={count(['RETURNED', 'DRAFT'])} tone="text-amber-700" />
        </div>
        <div className="card">
          <div className="flex items-center justify-between px-5 py-4"><h2>{t('myRequests')}</h2><Link to="/requests" className="text-sm text-brand-600 hover:underline">{t('view')} →</Link></div>
          <RequestsTable rows={mine.slice(0, 6)} empty={<Link to="/new" className="text-brand-600 underline">{t('newRequest')}</Link>} />
        </div>
      </>
    );
  }

  const overdue = data.inbox.filter((r) => r.overdue).length;
  return (
    <>
      <PageHeader title={t('hello', { name: `${user.title ? `${user.title} ` : ''}${first}` })} subtitle={user.roles?.join(' · ')} />
      {!user.hasSignature && <div className="mb-6"><Alert tone="warning">{t('noSignature')} <Link className="font-medium underline" to="/signature">{t('mySignature')}</Link></Alert></div>}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat icon="inbox" label={t('pending')} value={data.inbox.length} tone="text-sky-700" />
        <Stat icon="clock" label={t('overdue')} value={overdue} tone={overdue ? 'text-red-600' : ''} />
        <Stat icon="check" label={t('decided')} value={data.history.length} />
        {data.report && <Stat icon="chart" label={t('totalRequests')} value={data.report.total} />}
      </div>
      <div className="card">
        <div className="flex items-center justify-between px-5 py-4"><h2>{t('inbox')}</h2><Link to="/inbox" className="text-sm text-brand-600 hover:underline">{t('view')} →</Link></div>
        <RequestsTable rows={data.inbox.slice(0, 6)} showStudent link={(r) => `/inbox/${r.id}`} />
      </div>
    </>
  );
}
